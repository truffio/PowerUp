/** What a plot offers: prices, times, consequences and better places (spec §5.3). */
import { BUILDABLE, type BuildableId, type GameConfig, type PlotConfig, type SiteRating } from '../../contract/config';
import type { BuildQuote, Consequence, PlotOptions } from '../../contract/queries';
import type { GameState } from '../../contract/state';
import { HOURS_PER_YEAR } from '../calendar';
import { plotView } from '../snapshot';
import { duration, money, moneyNeeded, mwh, number, percent, stationWord } from './words';

const NEEDS_COOLING: readonly BuildableId[] = ['gas_cc', 'gas_peaker', 'coal', 'nuclear_smr'];
const RATING_ORDER = { good: 2, fair: 1, poor: 0 } as const;

export function findPlot(cfg: GameConfig, plotId: string): PlotConfig | undefined {
  return cfg.plots.find((plot) => plot.id === plotId);
}
export function isFree(state: GameState, plotId: string): boolean {
  return !state.assets.some((asset) => asset.plotId === plotId && asset.status !== 'retired') && !state.projects.some((project) => project.plotId === plotId);
}
export function maxUnits(cfg: GameConfig, plot: PlotConfig, id: BuildableId): number {
  return Math.min(plot.maxUnits, Math.floor(plot.maxRatedMW / cfg.technologies[id].unitMW));
}
/** What the river of this plot brings in a year. Several units share the same river. */
const riverMWh = (plot: PlotConfig): number => plot.hydro?.annualInflowMWh ?? 0;

/** Expected yearly output, or null when it depends on how the player uses the station. */
export function expectedMWhPerYear(plot: PlotConfig, id: BuildableId, ratedMW: number): number | null {
  if (id === 'solar') return ratedMW * plot.solarPotentialCF * HOURS_PER_YEAR;
  if (id === 'onshore_wind') return ratedMW * plot.windPotentialCF * HOURS_PER_YEAR;
  if (id === 'hydro') return Math.min(riverMWh(plot), ratedMW * HOURS_PER_YEAR);
  return null;
}

function siteText(plot: PlotConfig, id: BuildableId): string {
  const site = plot.siteRating[id];
  const flood = plot.floodRisk ? ' It can flood.' : '';
  if (id === 'hydro') {
    if (!plot.hydro) return 'No river here, so a dam would make no electricity.';
    return site === 'good' ? 'Good match: a strong river in a narrow valley.' : 'There is a river, but the land is too flat to store much water.';
  }
  const reason: Record<Exclude<BuildableId, 'hydro'>, string> = {
    solar: 'plenty of sun and room for panels', onshore_wind: 'strong, steady wind',
    battery: 'firm ground, easy to reach', gas_cc: 'cooling water and space', gas_peaker: 'cooling water and space',
    coal: 'cooling water and space', nuclear_smr: 'cooling water and firm ground',
  };
  if (site === 'good') return `Good match: ${reason[id]}.${flood}`;
  return `${site === 'fair' ? 'It works here, but other places suit it better.' : 'This is a poor place for it.'}${flood}`;
}

/** What to expect from a fair or poor site, as far as it matters at this level. */
function consequences(cfg: GameConfig, plot: PlotConfig, id: BuildableId, quote: Pick<BuildQuote, 'ratedMW' | 'priceUSD' | 'buildHours'>, good: { priceUSD: number; buildHours: number }): Consequence[] {
  const site = plot.siteRating[id];
  if (site === 'good') return [];
  const items: Consequence[] = [];
  if (quote.priceUSD > good.priceUSD) items.push({ kind: 'price', title: 'Price', text: `${money(quote.priceUSD)} instead of ${money(good.priceUSD)}` });
  if (quote.buildHours > good.buildHours) items.push({ kind: 'time', title: 'Building time', text: `${duration(quote.buildHours)} instead of ${duration(good.buildHours)}` });

  if (id === 'hydro') {
    items.push({ kind: 'output', title: 'Electricity', text: plot.hydro ? `The river is small: at most about ${mwh(expectedMWhPerYear(plot, id, quote.ratedMW) ?? 0)} a year` : 'There is no river, so the dam will make nothing' });
  } else if (id === 'solar' || id === 'onshore_wind') {
    const key = id === 'solar' ? 'solarPotentialCF' : 'windPotentialCF';
    const best = Math.max(...cfg.plots.map((item) => item[key]));
    if (plot[key] < best) items.push({ kind: 'output', title: 'Electricity', text: `On average ${percent(plot[key])} of its maximum. The best place gives ${percent(best)}` });
  }
  const severity = cfg.difficulty.sitingSeverity;
  const loss = Math.min(1, cfg.siting.hotDryOutputLossWithoutWater * severity);
  if (NEEDS_COOLING.includes(id) && !plot.coolingWater && loss > 0) {
    items.push({ kind: 'water', title: 'Water', text: `No cooling water: ${percent(loss)} less power in hot, dry spells` });
  }
  if (NEEDS_COOLING.includes(id) && plot.nearHomes && severity > 0) {
    items.push({ kind: 'neighbours', title: 'Neighbours', text: id === 'nuclear_smr' ? 'Residents will complain about living next to it' : 'Residents will complain about noise and smoke' });
  }
  if (plot.floodRisk) items.push({ kind: 'flood', title: 'Floods', text: 'This land can flood. At this level it is only a warning' });
  return items;
}

/** A free plot with a better rating and enough room, with its good and bad sides. */
function betterPlot(state: GameState, cfg: GameConfig, plot: PlotConfig, id: BuildableId, units: number): BuildQuote['betterPlot'] {
  const quality = (item: PlotConfig): number =>
    id === 'solar' ? item.solarPotentialCF : id === 'onshore_wind' ? item.windPotentialCF : id === 'hydro' ? riverMWh(item) : item.coolingWater ? 1 : 0;
  const rank = (item: PlotConfig) => RATING_ORDER[item.siteRating[id]];
  const [best] = cfg.plots
    .filter((item) => rank(item) > rank(plot) && maxUnits(cfg, item, id) >= units && isFree(state, item.id))
    .sort((a, b) => rank(b) - rank(a) || quality(b) - quality(a));
  if (!best) return null;

  let reason: string;
  if (id === 'solar') reason = best.solarPotentialCF > plot.solarPotentialCF ? 'It gets more sun' : 'It is easier to build there';
  else if (id === 'onshore_wind') reason = best.windPotentialCF > plot.windPotentialCF ? 'It is windier' : 'It is easier to build there';
  else if (id === 'hydro') reason = 'It has a stronger river';
  else {
    const goodSides = [
      NEEDS_COOLING.includes(id) && best.coolingWater && !plot.coolingWater ? 'has cooling water' : '',
      NEEDS_COOLING.includes(id) && plot.nearHomes && !best.nearHomes ? 'is away from homes' : '',
    ].filter(Boolean);
    reason = goodSides.length > 0 ? `It ${goodSides.join(' and ')}` : 'It is easier to build there';
  }
  return { plotId: best.id, name: best.name, reason: `${reason}${best.floodRisk ? ', but it can flood' : ''}.` };
}

function blockedReason(state: GameState, plot: PlotConfig, quote: Pick<BuildQuote, 'technologyId' | 'units' | 'maxUnits' | 'ratedMW' | 'priceUSD'>): BuildQuote['blocked'] {
  if (!isFree(state, plot.id)) return { code: 'occupied', message: `${plot.name} is already in use.`, shortfallUSD: 0 };
  if (quote.units > quote.maxUnits) {
    const message = quote.ratedMW > plot.maxRatedMW
      ? `Needs room for ${number(quote.ratedMW)} MW. ${plot.name} has room for ${number(plot.maxRatedMW)} MW.`
      : `${plot.name} has space for at most ${quote.maxUnits}.`;
    return { code: 'too_big', message, shortfallUSD: 0 };
  }
  const shortfallUSD = quote.priceUSD - state.money.cashUSD;
  return shortfallUSD > 0 ? { code: 'too_expensive', message: `You need ${moneyNeeded(shortfallUSD)} more.`, shortfallUSD } : null;
}

interface Price { fullPriceUSD: number; siteExtraUSD: number; priceUSD: number; buildHours: number }
/** Whole dollars and hours, so that what is shown is exactly what happens. */
function priceOn(cfg: GameConfig, site: SiteRating, id: BuildableId, units: number): Price {
  const tech = cfg.technologies[id];
  const { sitingSeverity, leadTimeMultiplier, capitalSubsidy } = cfg.difficulty;
  const extra = site === 'good' ? { extraCost: 0, extraTime: 0 } : cfg.siting[site];
  const baseUSD = (tech.overnightUSDPerKW ?? 0) * 1000 * tech.unitMW * units;
  const fullPriceUSD = Math.round(baseUSD * (1 + extra.extraCost * sitingSeverity));
  const buildHours = Math.round((tech.leadYears ?? 0) * leadTimeMultiplier * (1 + extra.extraTime * sitingSeverity) * HOURS_PER_YEAR);
  return { fullPriceUSD, siteExtraUSD: fullPriceUSD - Math.round(baseUSD), priceUSD: Math.round(fullPriceUSD * (1 - capitalSubsidy)), buildHours: Math.max(1, buildHours) };
}

export function quoteFor(state: GameState, cfg: GameConfig, plot: PlotConfig, id: BuildableId, units: number): BuildQuote {
  const tech = cfg.technologies[id];
  const site = plot.siteRating[id];
  const ratedMW = tech.unitMW * units;
  const { fullPriceUSD, siteExtraUSD, priceUSD, buildHours } = priceOn(cfg, site, id, units);
  const shared = { technologyId: id, units, maxUnits: maxUnits(cfg, plot, id), ratedMW, priceUSD, buildHours };
  return {
    ...shared,
    label: tech.label, unitMW: tech.unitMW, energyMWh: tech.energyMWhPerUnit * units, site,
    fullPriceUSD, siteExtraUSD, subsidyUSD: fullPriceUSD - priceUSD,
    opensAtHour: state.hour + buildHours,
    fixedCostUSDPerYear: tech.fixedUSDPerMWYear * ratedMW, variableUSDPerMWh: tech.variableUSDPerMWh,
    expectedMWhPerYear: expectedMWhPerYear(plot, id, ratedMW),
    co2TonnesPerMWh: tech.co2TonnesPerMWh, co2Level: tech.co2TonnesPerMWh === 0 ? 'none' : tech.co2TonnesPerMWh < 0.6 ? 'medium' : 'high',
    blocked: blockedReason(state, plot, shared),
    siteText: siteText(plot, id),
    consequences: consequences(cfg, plot, id, shared, priceOn(cfg, 'good', id, units)),
    betterPlot: site === 'good' ? null : betterPlot(state, cfg, plot, id, units),
  };
}

export function plotOptions(state: GameState, cfg: GameConfig, plot: PlotConfig): PlotOptions {
  return { plot: plotView(state, plot), options: BUILDABLE.map((id) => quoteFor(state, cfg, plot, id, 1)) };
}

/** What the savings target costs, or 0 without a target. */
export function savingsPrice(state: GameState, cfg: GameConfig): number {
  const target = state.savingsTarget;
  const plot = target && findPlot(cfg, target.plotId);
  return target && plot ? priceOn(cfg, plot.siteRating[target.technologyId], target.technologyId, target.units).priceUSD : 0;
}
/** `dam at River Gorge`. */
export const targetName = (plot: PlotConfig, id: BuildableId): string => `${stationWord(id)} at ${plot.name}`;
