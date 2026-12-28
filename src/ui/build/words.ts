/** Wording only. Every figure comes from the simulation. */
import type { BuildableId, SiteRating } from '../../contract/config';
import type { BuildQuote } from '../../contract/queries';
import type { PlotView } from '../../contract/snapshot';
import { exactMoney, money, mw, mwh, SOURCE_NAMES } from '../common';

const TERRAIN: Record<string, string> = {
  ridge: 'Ridge', gorge: 'River gorge', open: 'Open land', rock: 'Rocky ground', floodplain: 'Flood plain', town: 'Edge of town', steep: 'Steep forest',
};
const RATING: Record<SiteRating, string> = { good: 'good', fair: 'fair', poor: 'poor' };

export function plotFacts(plot: PlotView): string {
  return [
    TERRAIN[plot.terrain] ?? plot.terrain, `room for ${mw(plot.maxRatedMW)}`, `sun: ${RATING[plot.sun]}`, `wind: ${RATING[plot.wind]}`,
    plot.river ? 'has a river' : 'no river',
  ].join(' · ');
}

/** For buttons and sentences: "Build solar", "a gas plant". */
export const PLAIN_NAMES: Record<BuildableId, { short: string; withArticle: string }> = {
  solar: { short: 'solar', withArticle: 'a solar farm' },
  onshore_wind: { short: 'wind', withArticle: 'a wind farm' },
  battery: { short: 'battery', withArticle: 'a battery' },
  gas_cc: { short: 'gas', withArticle: 'a gas plant' },
  gas_peaker: { short: 'quick gas', withArticle: 'a quick gas plant' },
  hydro: { short: 'dam', withArticle: 'a dam' },
  coal: { short: 'new coal', withArticle: 'a new coal plant' },
  nuclear_smr: { short: 'nuclear', withArticle: 'a nuclear plant' },
};

export const CO2_WORDS: Record<BuildQuote['co2Level'], string> = { none: 'None', medium: 'Medium', high: 'High' };

export const typeName = (id: BuildableId): string => SOURCE_NAMES[id];

export function priceLine(quote: BuildQuote): string {
  return quote.subsidyUSD > 0
    ? `Price ${exactMoney(quote.fullPriceUSD)}, government pays ${exactMoney(quote.subsidyUSD)}, you pay ${exactMoney(quote.priceUSD)}`
    : `You pay ${exactMoney(quote.priceUSD)}`;
}

export function runningLine(quote: BuildQuote): string {
  const fuel = quote.variableUSDPerMWh > 0 ? `, plus about ${money(quote.variableUSDPerMWh)} for each MWh it makes` : '';
  return `Running cost about ${money(quote.fixedCostUSDPerYear)} a year${fuel}.`;
}

/** Rounded, because it is only an estimate. */
const roughly = (value: number): string => mwh(value >= 1000 ? Math.round(value / 1000) * 1000 : value);

/** `dams`: how many dams are running. They serve the evening before batteries do. */
export function energyLine(quote: BuildQuote, dams = 0): string {
  const expected = quote.expectedMWhPerYear;
  const about = expected === null ? '' : `Makes about ${roughly(expected)} a year (estimate).`;
  switch (quote.technologyId) {
    case 'solar': return `${about} Nothing at night.`.trim();
    case 'onshore_wind': return `${about} Nothing when the air is still.`.trim();
    case 'battery': return `Holds ${mwh(quote.energyMWh)}. It stores electricity but does not make any, and loses some on the way.${dams === 0 ? '' : ` Your ${dams === 1 ? 'dam already covers' : 'dams already cover'} most evenings, so a battery helps most when you have more sun or wind than you can use.`}`;
    case 'hydro': return expected === 0 ? 'There is no river here, so a dam makes nothing.' : `${about} It depends on how much water the river brings.`.trim();
    default: return `${about || 'How much it makes depends on how much you let it run.'} It needs fuel.`;
  }
}
