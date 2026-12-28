import { loadGameConfig, RAW_CONFIG, TECHNOLOGY_IDS, type TechnologyId } from '../../contract/config';
import { duration, money, mw, mwh, percent, SOURCE_NAMES, tonnes } from '../common';
import { tr } from '../../contract/language';

/** The sources from the design document (§20) that stand behind figures shown here. */
export const SOURCES = {
  R1: { name: 'U.S. EIA, Annual Energy Outlook 2026, Electricity Market Module', url: 'https://www.eia.gov/Outlooks/Aeo/assumptions/pdf/EMM_Assumptions.pdf' },
  R2: { name: 'Sargent & Lundy for EIA, Capital Cost and Performance Characteristics (2024, 2023 dollars)', url: 'https://www.eia.gov/analysis/studies/powerplants/capitalcost/pdf/capital_cost_AEO2025.pdf' },
  R3: { name: 'U.S. EIA, AEO2023 cost and performance assumptions', url: 'https://www.eia.gov/outlooks/aeo/assumptions/pdf/elec_cost_perf.pdf' },
  R4: { name: 'U.S. EIA, Electric Power Annual, Table 7.1 (fuel prices)', url: 'https://www.eia.gov/electricity/annual/table.php?t=epa_07_01.html' },
  R5: { name: 'Nuclear Energy Institute / EUCG, Nuclear Costs in Context (2026)', url: 'https://www.nei.org/getContentAsset/47fa8caa-9b0d-4029-932c-07f902e82f4f/8d8ff8d6-b2ae-401b-a63c-f6b108e809d2/2024-Costs-in-Context-final.pdf?disposition=inline&language=en-US' },
  R6: { name: 'U.S. EIA, CO₂ emissions coefficients (2024)', url: 'https://www.eia.gov/environment/emissions/CO2_vol_mass.php' },
  R8: { name: 'NREL, 2024 Annual Technology Baseline: Utility-Scale Battery Storage', url: 'https://atb.nlr.gov/electricity/2024b/utility-scale_battery_storage' },
} as const;
export type SourceId = keyof typeof SOURCES;

export interface Figure {
  name: string;
  /** Before any help from the game's level. */
  reference: string;
  /** What the game uses at Elementary. */
  game: string;
  /** Empty for a game assumption. */
  sources: SourceId[];
  /** Why the game's value differs, or what was assumed. */
  note?: string;
}
export interface TechnologyFigures { id: TechnologyId; name: string; figures: Figure[] }

const HOURS_PER_YEAR = 8760;
const tonnesPerMWh = (value: number): string => tr(`${value.toFixed(value === 0 ? 0 : 2)} tonnes of CO₂ for each MWh`, `${value.toFixed(value === 0 ? 0 : 2).replace('.', ',')} tonne de CO₂ par MWh`);

export function technologyFigures(): TechnologyFigures[] {
  const config = loadGameConfig();
  const raw = (RAW_CONFIG.technologies as { technologies: { id: string; ratedMW: number; purchasable: boolean }[] }).technologies;
  const { capitalSubsidy, leadTimeMultiplier } = config.difficulty;
  return TECHNOLOGY_IDS.map((id) => {
    const tech = config.technologies[id];
    const item = raw.find((candidate) => candidate.id === id)!;
    const legacy = id === 'legacy_coal';
    const coal = id === 'coal' || legacy;
    const gas = id === 'gas_cc' || id === 'gas_peaker';
    const same = (name: string, value: string, sources: SourceId[], note?: string): Figure => ({ name, reference: value, game: value, sources, note });
    const figures: Figure[] = [
      { name: tr('Size of one unit', "Taille d'une unité"), reference: mw(item.ratedMW), game: mw(tech.unitMW), sources: [], note: tr('Sizes are chosen to suit a small valley.', 'Les tailles sont choisies pour convenir à une petite vallée.') },
    ];
    if (tech.overnightUSDPerKW === null || tech.leadYears === null) {
      figures.push(same(tr('Building cost and time', 'Coût et durée des travaux'), tr('Already built; no more can be bought', "Déjà construite ; on ne peut pas en acheter d'autre"), []));
    } else {
      const price = tech.overnightUSDPerKW * tech.unitMW * 1000;
      figures.push(
        { name: tr('Building cost of one unit', "Coût de construction d'une unité"), reference: money(price), game: money(price * (1 - capitalSubsidy)), sources: [id === 'coal' ? 'R2' : 'R1'],
          note: tr(`The game takes off a ${percent(capitalSubsidy)} subsidy (game simplification). Scaling the price to a small size is a game assumption.`, `Le jeu retire une subvention de ${percent(capitalSubsidy)} (simplification du jeu). Adapter le prix à une petite taille est une hypothèse du jeu.`) },
        { name: tr('Building time', 'Durée des travaux'), reference: duration(tech.leadYears * HOURS_PER_YEAR), game: duration(tech.leadYears * leadTimeMultiplier * HOURS_PER_YEAR),
          sources: [id === 'coal' ? 'R3' : 'R1'],
          note: leadTimeMultiplier === 0.5 ? tr('Building times are halved (game simplification).', 'La durée des travaux est divisée par deux (simplification du jeu).') : tr('Building times are shortened (game simplification).', 'La durée des travaux est raccourcie (simplification du jeu).') },
      );
    }
    figures.push(
      same(tr('Upkeep of one unit each year', "Entretien annuel d'une unité"), money(tech.fixedUSDPerMWYear * tech.unitMW), [coal ? 'R2' : 'R1']),
      legacy
        ? same(tr('Fuel and running cost for each MWh', 'Combustible et fonctionnement par MWh'), money(tech.variableUSDPerMWh), [], tr('Assumes an old plant that burns more coal than a new one.', "Suppose une vieille centrale qui brûle plus de charbon qu'une neuve."))
        : same(tr('Fuel and running cost for each MWh', 'Combustible et fonctionnement par MWh'), money(tech.variableUSDPerMWh), gas ? ['R1', 'R4'] : id === 'coal' ? ['R2', 'R4'] : id === 'nuclear_smr' ? ['R1', 'R5'] : ['R1']),
      gas || id === 'coal'
        ? same(tr('Carbon', 'Carbone'), tonnesPerMWh(tech.co2TonnesPerMWh), id === 'coal' ? ['R6', 'R2'] : ['R6', 'R1'])
        : same(tr('Carbon', 'Carbone'), tonnesPerMWh(tech.co2TonnesPerMWh), [], legacy ? tr('Assumes an old plant that burns more coal than a new one.', "Suppose une vieille centrale qui brûle plus de charbon qu'une neuve.") : tr('Only smoke from burning fuel is counted, not building or materials.', 'Seule la fumée des combustibles compte, pas la construction ni les matériaux.')),
    );
    if (id === 'battery') {
      figures.push(
        same(tr('Energy one unit holds', 'Énergie contenue dans une unité'), mwh(tech.energyMWhPerUnit), ['R1']),
        same(tr('Energy given back out of energy put in', "Part de l'énergie rendue"), percent(tech.roundTripEfficiency), ['R8']),
      );
    }
    const name = item.purchasable ? SOURCE_NAMES[id] : tr('Old coal plant', 'Vieille centrale au charbon');
    return { id, name: id === 'offshore_wind' ? tr(`${name} (not in this game yet)`, `${name} (pas encore dans le jeu)`) : name, figures };
  });
}

/** The rules the game's makers invented, in words. */
export function inventedRules(): string[] {
  const config = loadGameConfig();
  const { rules, difficulty, siting, funding } = config;
  const extra = (site: 'fair' | 'poor') =>
    tr(`A ${site} site costs about ${percent(siting[site].extraCost * difficulty.sitingSeverity)} more and takes about ${percent(siting[site].extraTime * difficulty.sitingSeverity)} longer to build.`,
      `Un ${site === 'fair' ? 'terrain moyen' : 'mauvais terrain'} coûte environ ${percent(siting[site].extraCost * difficulty.sitingSeverity)} de plus, et les travaux y durent environ ${percent(siting[site].extraTime * difficulty.sitingSeverity)} de plus.`);
  return [
    tr(`You start with ${money(config.initialCashUSD)} and a carbon budget of ${(config.carbonBudgetTonnes / 1e6).toFixed(1)} million tonnes.`, `Vous commencez avec ${money(config.initialCashUSD)} et un budget carbone de ${tonnes(config.carbonBudgetTonnes)}.`),
    tr(`The government pays every ${funding.intervalMonths} months: ${money(funding.usdPerReferenceDemandMWh)} for each MWh the town is expected to use. Shortages reduce it, but never below ${percent(funding.minimumReliabilityFactor)}.`, `L'État paie tous les ${funding.intervalMonths} mois : ${money(funding.usdPerReferenceDemandMWh)} pour chaque MWh que la ville devrait utiliser. Les pénuries réduisent ce montant, mais jamais sous ${percent(funding.minimumReliabilityFactor)}.`),
    extra('fair'),
    extra('poor'),
    tr(`Cancelling a project pays back ${percent(rules.cancel.refundShareOfRemainingWork)} of the work not yet done.`, `Annuler un projet rembourse ${percent(rules.cancel.refundShareOfRemainingWork)} des travaux pas encore faits.`),
    tr(`Closing a station costs ${percent(rules.retire.shareOfFullPrice)} of its full price. Closing the old coal plant costs ${money(rules.retire.legacyCoalUSD)}.`, `Fermer une centrale coûte ${percent(rules.retire.shareOfFullPrice)} de son prix total. Fermer la vieille centrale au charbon coûte ${money(rules.retire.legacyCoalUSD)}.`),
    tr(`A paused station still costs ${percent(rules.mothball.fixedCostShare)} of its upkeep and takes ${rules.mothball.reactivationDays} days to start again.`, `Une centrale en pause coûte encore ${percent(rules.mothball.fixedCostShare)} de son entretien et met ${rules.mothball.reactivationDays} jours à redémarrer.`),
    tr(`You lose if less than ${percent(rules.defeat.servedShareBelow)} of demand is met over ${rules.defeat.rollingDays} days (with ${rules.defeat.graceDays} days to recover), if you stay out of money for ${rules.defeat.negativeCashDays} days, or if the carbon budget runs out.`, `Vous perdez si moins de ${percent(rules.defeat.servedShareBelow)} de la demande est couverte sur ${rules.defeat.rollingDays} jours (sans compter les ${rules.defeat.graceDays} premiers jours de la partie), si vous restez sans argent pendant ${rules.defeat.negativeCashDays} jours, ou si le budget carbone est épuisé.`),
    tr(`You win after ${rules.victory.monthsInARow} months in a row with every goal met. A clean month releases at most ${rules.victory.maximumTonnesPerMWh} tonnes of CO₂ for each MWh.`, `Vous gagnez après ${rules.victory.monthsInARow} mois de suite avec tous les objectifs atteints. Un mois propre émet au plus ${String(rules.victory.maximumTonnesPerMWh).replace('.', ',')} tonne de CO₂ par MWh.`),
    tr('How demand, sunshine, wind and rain change over time is made up to feel like a mountain valley. It is not measured data.', 'Les variations de la demande, du soleil, du vent et de la pluie sont inventées pour ressembler à une vallée de montagne. Ce ne sont pas des mesures.'),
  ];
}
