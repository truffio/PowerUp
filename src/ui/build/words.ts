/** Wording only. Every figure comes from the simulation. */
import type { BuildableId, SiteRating } from '../../contract/config';
import type { BuildQuote } from '../../contract/queries';
import type { PlotView } from '../../contract/snapshot';
import { exactMoney, money, mw, mwh, SOURCE_NAMES } from '../common';
import { tr, wordTable } from '../../contract/language';

const TERRAIN: Record<string, string> = wordTable({
  ridge: 'Ridge', gorge: 'River gorge', open: 'Open land', rock: 'Rocky ground', floodplain: 'Flood plain', town: 'Edge of town', steep: 'Steep forest',
}, {
  ridge: 'Crête', gorge: 'Gorge', open: 'Terrain dégagé', rock: 'Sol rocheux', floodplain: 'Zone inondable', town: 'Bord de la ville', steep: 'Forêt en pente',
});
const RATING: Record<SiteRating, string> = wordTable({ good: 'good', fair: 'fair', poor: 'poor' }, { good: 'bon', fair: 'moyen', poor: 'faible' });

export function plotFacts(plot: PlotView): string {
  return [
    TERRAIN[plot.terrain] ?? plot.terrain, tr(`room for ${mw(plot.maxRatedMW)}`, `place pour ${mw(plot.maxRatedMW)}`),
    tr('sun: ', 'soleil : ') + RATING[plot.sun], tr('wind: ', 'vent : ') + RATING[plot.wind],
    plot.river ? tr('has a river', 'avec rivière') : tr('no river', 'sans rivière'),
  ].join(' · ');
}

/** For buttons and sentences: "Build solar", "a gas plant". */
export const PLAIN_NAMES: Record<BuildableId, { short: string; withArticle: string }> = wordTable({
  solar: { short: 'solar', withArticle: 'a solar farm' },
  onshore_wind: { short: 'wind', withArticle: 'a wind farm' },
  battery: { short: 'battery', withArticle: 'a battery' },
  gas_cc: { short: 'gas', withArticle: 'a gas plant' },
  gas_peaker: { short: 'quick gas', withArticle: 'a quick gas plant' },
  hydro: { short: 'dam', withArticle: 'a dam' },
  coal: { short: 'new coal', withArticle: 'a new coal plant' },
  nuclear_smr: { short: 'nuclear', withArticle: 'a nuclear plant' },
}, {
  solar: { short: 'du solaire', withArticle: 'un parc solaire' },
  onshore_wind: { short: 'de l’éolien', withArticle: 'un parc éolien' },
  battery: { short: 'une batterie', withArticle: 'une batterie' },
  gas_cc: { short: 'du gaz', withArticle: 'une centrale au gaz' },
  gas_peaker: { short: 'du gaz rapide', withArticle: 'une centrale au gaz rapide' },
  hydro: { short: 'un barrage', withArticle: 'un barrage' },
  coal: { short: 'du charbon neuf', withArticle: 'une nouvelle centrale au charbon' },
  nuclear_smr: { short: 'du nucléaire', withArticle: 'une centrale nucléaire' },
});

export const CO2_WORDS: Record<BuildQuote['co2Level'], string> = wordTable({ none: 'None', medium: 'Medium', high: 'High' }, { none: 'Aucun', medium: 'Moyen', high: 'Élevé' });

export const typeName = (id: BuildableId): string => SOURCE_NAMES[id];

export function priceLine(quote: BuildQuote): string {
  return quote.subsidyUSD > 0
    ? tr(`Price ${exactMoney(quote.fullPriceUSD)}, government pays ${exactMoney(quote.subsidyUSD)}, you pay ${exactMoney(quote.priceUSD)}`, `Prix ${exactMoney(quote.fullPriceUSD)}, l'État paie ${exactMoney(quote.subsidyUSD)}, vous payez ${exactMoney(quote.priceUSD)}`)
    : tr(`You pay ${exactMoney(quote.priceUSD)}`, `Vous payez ${exactMoney(quote.priceUSD)}`);
}

export function runningLine(quote: BuildQuote): string {
  const fuel = quote.variableUSDPerMWh > 0 ? tr(`, plus about ${money(quote.variableUSDPerMWh)} for each MWh it makes`, `, plus environ ${money(quote.variableUSDPerMWh)} par MWh produit`) : '';
  return tr(`Running cost about ${money(quote.fixedCostUSDPerYear)} a year${fuel}.`, `Fonctionnement : environ ${money(quote.fixedCostUSDPerYear)} par an${fuel}.`);
}

/** Rounded, because it is only an estimate. */
const roughly = (value: number): string => mwh(value >= 1000 ? Math.round(value / 1000) * 1000 : value);

/** `dams`: how many dams are running. They serve the evening before batteries do. */
export function energyLine(quote: BuildQuote, dams = 0): string {
  const expected = quote.expectedMWhPerYear;
  const about = expected === null ? '' : tr(`Makes about ${roughly(expected)} a year (estimate).`, `Produit environ ${roughly(expected)} par an (estimation).`);
  switch (quote.technologyId) {
    case 'solar': return `${about} ${tr('Nothing at night.', 'Rien la nuit.')}`.trim();
    case 'onshore_wind': return `${about} ${tr('Nothing when the air is still.', "Rien quand il n'y a pas de vent.")}`.trim();
    case 'battery': return tr(`Holds ${mwh(quote.energyMWh)}. It stores electricity but does not make any, and loses some on the way.`, `Contient ${mwh(quote.energyMWh)}. Elle stocke l'électricité mais n'en produit pas, et en perd un peu au passage.`)
      + (dams === 0 ? '' : tr(` Your ${dams === 1 ? 'dam already covers' : 'dams already cover'} most evenings, so a battery helps most when you have more sun or wind than you can use.`,
        ` ${dams === 1 ? 'Votre barrage couvre' : 'Vos barrages couvrent'} déjà la plupart des soirées : une batterie aide surtout quand vous avez plus de soleil ou de vent que vous ne pouvez en utiliser.`));
    case 'hydro': return expected === 0 ? tr('There is no river here, so a dam makes nothing.', "Il n'y a pas de rivière ici, donc un barrage ne produit rien.") : `${about} ${tr('It depends on how much water the river brings.', "Cela dépend de l'eau apportée par la rivière.")}`.trim();
    default: return `${about || tr('How much it makes depends on how much you let it run.', 'Sa production dépend de combien vous la faites tourner.')} ${tr('It needs fuel.', 'Elle a besoin de combustible.')}`;
  }
}
