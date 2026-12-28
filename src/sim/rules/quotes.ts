/** What a plot offers: prices, times, consequences and better places (spec §5.3). */
import { BUILDABLE, type BuildableId, type GameConfig, type PlotConfig, type SiteRating } from '../../contract/config';
import type { BuildQuote, Consequence, PlotOptions } from '../../contract/queries';
import type { GameState } from '../../contract/state';
import { HOURS_PER_YEAR } from '../calendar';
import { plotView } from '../snapshot';
import { technologyLabel } from '../../contract/names';
import { duration, money, moneyNeeded, mwh, number, percent, plotName, stationWord } from './words';
import { tr } from '../../contract/language';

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
  const flood = plot.floodRisk ? tr(' It can flood.', ' Cet endroit peut être inondé.') : '';
  if (id === 'hydro') {
    if (!plot.hydro) return tr('No river here, so a dam would make no electricity.', "Pas de rivière ici : un barrage ne produirait pas d'électricité.");
    return site === 'good' ? tr('Good match: a strong river in a narrow valley.', 'Bon endroit : une rivière puissante dans une vallée étroite.') : tr('There is a river, but the land is too flat to store much water.', "Il y a une rivière, mais le terrain est trop plat pour stocker beaucoup d'eau.");
  }
  const reason: Record<Exclude<BuildableId, 'hydro'>, string> = {
    solar: tr('plenty of sun and room for panels', 'beaucoup de soleil et de place pour les panneaux'), onshore_wind: tr('strong, steady wind', 'un vent fort et régulier'),
    battery: tr('firm ground, easy to reach', "un sol ferme, facile d'accès"), gas_cc: tr('cooling water and space', "de l'eau pour refroidir et de la place"), gas_peaker: tr('cooling water and space', "de l'eau pour refroidir et de la place"),
    coal: tr('cooling water and space', "de l'eau pour refroidir et de la place"), nuclear_smr: tr('cooling water and firm ground', "de l'eau pour refroidir et un sol ferme"),
  };
  if (site === 'good') return tr(`Good match: ${reason[id]}.${flood}`, `Bon endroit : ${reason[id]}.${flood}`);
  return `${site === 'fair' ? tr('It works here, but other places suit it better.', "Cela fonctionne ici, mais d'autres endroits conviennent mieux.") : tr('This is a poor place for it.', "C'est un mauvais endroit pour cela.")}${flood}`;
}

/** What to expect from a fair or poor site, as far as it matters at this level. */
function consequences(cfg: GameConfig, plot: PlotConfig, id: BuildableId, quote: Pick<BuildQuote, 'ratedMW' | 'priceUSD' | 'buildHours'>, good: { priceUSD: number; buildHours: number }): Consequence[] {
  const site = plot.siteRating[id];
  if (site === 'good') return [];
  const items: Consequence[] = [];
  if (quote.priceUSD > good.priceUSD) items.push({ kind: 'price', title: tr('Price', 'Prix'), text: tr(`${money(quote.priceUSD)} instead of ${money(good.priceUSD)}`, `${money(quote.priceUSD)} au lieu de ${money(good.priceUSD)}`) });
  if (quote.buildHours > good.buildHours) items.push({ kind: 'time', title: tr('Building time', 'Durée des travaux'), text: tr(`${duration(quote.buildHours)} instead of ${duration(good.buildHours)}`, `${duration(quote.buildHours)} au lieu de ${duration(good.buildHours)}`) });

  if (id === 'hydro') {
    items.push({ kind: 'output', title: tr('Electricity', 'Électricité'), text: plot.hydro ? tr(`The river is small: at most about ${mwh(expectedMWhPerYear(plot, id, quote.ratedMW) ?? 0)} a year`, `La rivière est petite : au plus environ ${mwh(expectedMWhPerYear(plot, id, quote.ratedMW) ?? 0)} par an`) : tr('There is no river, so the dam will make nothing', "Il n'y a pas de rivière, donc le barrage ne produira rien") });
  } else if (id === 'solar' || id === 'onshore_wind') {
    const key = id === 'solar' ? 'solarPotentialCF' : 'windPotentialCF';
    const best = Math.max(...cfg.plots.map((item) => item[key]));
    if (plot[key] < best) items.push({ kind: 'output', title: tr('Electricity', 'Électricité'), text: tr(`On average ${percent(plot[key])} of its maximum. The best place gives ${percent(best)}`, `En moyenne ${percent(plot[key])} de son maximum. Le meilleur endroit donne ${percent(best)}`) });
  }
  const severity = cfg.difficulty.sitingSeverity;
  const loss = Math.min(1, cfg.siting.hotDryOutputLossWithoutWater * severity);
  if (NEEDS_COOLING.includes(id) && !plot.coolingWater && loss > 0) {
    items.push({ kind: 'water', title: tr('Water', 'Eau'), text: tr(`No cooling water: ${percent(loss)} less power in hot, dry spells`, `Pas d'eau pour refroidir : ${percent(loss)} de puissance en moins par temps chaud et sec`) });
  }
  if (NEEDS_COOLING.includes(id) && plot.nearHomes && severity > 0) {
    items.push({ kind: 'neighbours', title: tr('Neighbours', 'Voisins'), text: id === 'nuclear_smr' ? tr('Residents will complain about living next to it', 'Les habitants se plaindront de vivre à côté') : tr('Residents will complain about noise and smoke', 'Les habitants se plaindront du bruit et de la fumée') });
  }
  if (plot.floodRisk) items.push({ kind: 'flood', title: tr('Floods', 'Inondations'), text: tr('This land can flood. At this level it is only a warning', "Ce terrain peut être inondé. À ce niveau, c'est seulement un avertissement") });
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
  if (id === 'solar') reason = best.solarPotentialCF > plot.solarPotentialCF ? tr('It gets more sun', 'Il y a plus de soleil') : tr('It is easier to build there', "Il est plus facile d'y construire");
  else if (id === 'onshore_wind') reason = best.windPotentialCF > plot.windPotentialCF ? tr('It is windier', 'Il y a plus de vent') : tr('It is easier to build there', "Il est plus facile d'y construire");
  else if (id === 'hydro') reason = tr('It has a stronger river', 'La rivière y est plus puissante');
  else {
    const goodSides = [
      NEEDS_COOLING.includes(id) && best.coolingWater && !plot.coolingWater ? tr('has cooling water', "de l'eau pour refroidir") : '',
      NEEDS_COOLING.includes(id) && plot.nearHomes && !best.nearHomes ? tr('is away from homes', 'de la distance avec les maisons') : '',
    ].filter(Boolean);
    reason = goodSides.length > 0 ? tr(`It ${goodSides.join(' and ')}`, `Il y a ${goodSides.join(' et ')}`) : tr('It is easier to build there', "Il est plus facile d'y construire");
  }
  return { plotId: best.id, name: plotName(best), reason: `${reason}${best.floodRisk ? tr(', but it can flood', ', mais des inondations sont possibles') : ''}.` };
}

function blockedReason(state: GameState, plot: PlotConfig, quote: Pick<BuildQuote, 'technologyId' | 'units' | 'maxUnits' | 'ratedMW' | 'priceUSD'>): BuildQuote['blocked'] {
  if (!isFree(state, plot.id)) return { code: 'occupied', message: tr(`${plot.name} is already in use.`, `${plotName(plot)} est déjà occupé.`), shortfallUSD: 0 };
  if (quote.units > quote.maxUnits) {
    const message = quote.ratedMW > plot.maxRatedMW
      ? tr(`Needs room for ${number(quote.ratedMW)} MW. ${plot.name} has room for ${number(plot.maxRatedMW)} MW.`, `Il faut de la place pour ${number(quote.ratedMW)} MW. Place disponible à ${plotName(plot)} : ${number(plot.maxRatedMW)} MW.`)
      : tr(`${plot.name} has space for at most ${quote.maxUnits}.`, `Nombre maximum à ${plotName(plot)} : ${quote.maxUnits}.`);
    return { code: 'too_big', message, shortfallUSD: 0 };
  }
  const shortfallUSD = quote.priceUSD - state.money.cashUSD;
  return shortfallUSD > 0 ? { code: 'too_expensive', message: tr(`You need ${moneyNeeded(shortfallUSD)} more.`, `Il vous manque ${moneyNeeded(shortfallUSD)}.`), shortfallUSD } : null;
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
    label: technologyLabel(tech), unitMW: tech.unitMW, energyMWh: tech.energyMWhPerUnit * units, site,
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
export const targetName = (plot: PlotConfig, id: BuildableId): string => tr(`${stationWord(id)} at ${plot.name}`, `${stationWord(id)} (${plotName(plot)})`);
