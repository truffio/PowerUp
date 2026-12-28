import { z } from 'zod';
import alpineJson from '../../config/scenarios/alpine-river-valley.json';
import difficultyJson from '../../config/difficulty-levels.json';
import rulesJson from '../../config/game-rules.json';
import scenariosJson from '../../config/scenarios/scenarios.json';
import technologiesJson from '../../config/technologies.json';

const share = z.number().min(0).max(1);
const positive = z.number().positive();
const nonnegative = z.number().nonnegative();
const list = (length: number) => z.array(nonnegative).length(length);

export const TECHNOLOGY_IDS = [
  'solar', 'onshore_wind', 'offshore_wind', 'hydro', 'gas_cc', 'gas_peaker', 'nuclear_smr', 'battery', 'coal', 'legacy_coal',
] as const;
export const technologyIdSchema = z.enum(TECHNOLOGY_IDS);
export type TechnologyId = z.infer<typeof technologyIdSchema>;

/** Technologies the player can choose in the first playable, in display order. */
export const BUILDABLE = ['solar', 'onshore_wind', 'battery', 'gas_cc', 'gas_peaker', 'hydro', 'coal', 'nuclear_smr'] as const;
export type BuildableId = (typeof BUILDABLE)[number];

const technologySchema = z.object({
  id: technologyIdSchema,
  label: z.string().min(1),
  ratedMW: positive,
  overnightUSDPerKW: positive.nullable(),
  leadYears: positive.nullable(),
  fixedOMUSDPerKWYear: nonnegative,
  variableOMUSDPerMWh: nonnegative,
  heatRateMMBtuPerMWh: nonnegative,
  operationalCO2TonnesPerMWh: nonnegative,
  source: z.string(),
  purchasable: z.boolean(),
  extension: z.boolean().optional(),
  energyCapacityMWh: positive.optional(),
  roundTripEfficiency: share.optional(),
});

const technologiesSchema = z.object({
  schemaVersion: z.literal(1),
  parameterSet: z.string(),
  fuel: z.object({ naturalGasUSDPerMMBtu: nonnegative, coalUSDPerMMBtu: nonnegative, nuclearUSDPerMWh: nonnegative }),
  technologies: z.array(technologySchema),
});

export const siteRatingSchema = z.enum(['good', 'fair', 'poor']);
export type SiteRating = z.infer<typeof siteRatingSchema>;

const plotSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  terrain: z.enum(['ridge', 'gorge', 'open', 'rock', 'floodplain', 'town', 'steep']),
  maxRatedMW: positive,
  maxUnits: z.number().int().positive(),
  windPotentialCF: share,
  solarPotentialCF: share,
  hydro: z.object({ annualInflowMWh: positive, capacityMWh: positive }).nullable(),
  siteRating: z.record(z.enum(BUILDABLE), siteRatingSchema),
  coolingWater: z.boolean(),
  floodRisk: z.boolean(),
  nearHomes: z.boolean(),
  note: z.string(),
});
export type PlotConfig = z.infer<typeof plotSchema>;

const yearMonth = z.object({ year: z.number().int().positive(), month: z.number().int().min(1).max(12) });
const sectors = <T extends z.ZodType>(item: T) => z.object({ residential: item, commercial: item, industrial: item });

const scenarioDataSchema = z.object({
  schemaVersion: z.literal(1),
  parameterSet: z.string(),
  scenarioId: z.string(),
  demand: z.object({
    sectorShare: sectors(share),
    hourlyProfile: sectors(list(24)),
    monthlyFactor: sectors(list(12)),
  }),
  weather: z.object({
    windMonthlyFactor: list(12),
    windDailyPersistence: share,
    solarMonthlyFactor: list(12),
    cloudDailyPersistence: share,
  }),
  reservoir: z.object({ capacityMWh: positive, startLevel: share, annualInflowMWh: positive, inflowMonthlyShare: list(12) }),
  stressEvent: z.object({
    name: z.string(), dryStart: yearMonth, dryEnd: yearMonth, inflowFactor: share,
    coldStart: yearMonth, coldEnd: yearMonth, demandFactor: positive, warningMonths: z.number().int().nonnegative(),
  }),
  plots: z.array(plotSchema).min(1),
  tierOverrides: z.record(z.string(), z.object({ initialCashUSD: positive, carbonBudgetTonnes: positive })),
});

const scenariosSchema = z.object({
  governmentFunding: z.object({
    intervalMonths: z.literal(3), usdPerReferenceDemandMWh: positive, minimumReliabilityFactor: share, firstPaymentAtStart: z.literal(true),
  }),
  scenarios: z.array(z.object({
    id: z.string(), name: z.string(), averageDemandMW: positive, peakDemandMW: positive, annualDemandGrowth: nonnegative,
    initialAssets: z.array(z.object({ technology: technologyIdSchema, ratedMW: positive })),
  })),
});

const difficultySchema = z.object({
  modes: z.array(z.object({
    id: z.string(), label: z.string(), capitalSubsidy: share, leadTimeMultiplier: positive,
    reliabilityTarget: share, forecastWarningMonths: z.number().int().nonnegative().nullable(), sitingSeverity: nonnegative,
  })),
  siting: z.object({
    fair: z.object({ extraCost: nonnegative, extraTime: nonnegative }),
    poor: z.object({ extraCost: nonnegative, extraTime: nonnegative }),
    hotDryOutputLossWithoutWater: share,
  }),
});

const rulesSchema = z.object({
  purchase: z.object({ unitMW: z.partialRecord(z.enum(BUILDABLE), positive) }),
  cancel: z.object({ refundShareOfRemainingWork: share }),
  retire: z.object({ shareOfFullPrice: share, legacyCoalUSD: nonnegative }),
  mothball: z.object({ fixedCostShare: share, reactivationDays: z.number().int().positive() }),
  hotDrySpell: z.object({ months: z.array(z.number().int().min(1).max(12)), maximumCloudiness: share }),
  defeat: z.object({ servedShareBelow: share, rollingDays: positive, graceDays: nonnegative, negativeCashDays: positive }),
  victory: z.object({ monthsInARow: positive, maximumTonnesPerMWh: nonnegative }),
  warnings: z.object({ lowCashUSD: nonnegative, carbonLeftShares: z.array(share), lowReservoirShare: share, servedShareBelow: share }),
  speedsHoursPerSecond: z.tuple([positive, positive, positive]),
});

export interface TechnologyConfig {
  id: TechnologyId;
  label: string;
  /** Size of one purchased unit. */
  unitMW: number;
  overnightUSDPerKW: number | null;
  leadYears: number | null;
  fixedUSDPerMWYear: number;
  /** Fuel plus other running cost for each MWh produced. */
  variableUSDPerMWh: number;
  co2TonnesPerMWh: number;
  energyMWhPerUnit: number;
  roundTripEfficiency: number;
  source: string;
}

/** Everything the simulation needs, with the map, the level and the rules already combined. */
export interface GameConfig {
  parameterSet: string;
  scenarioId: string;
  scenarioName: string;
  averageDemandMW: number;
  peakDemandMW: number;
  annualDemandGrowth: number;
  initialAssets: { technology: TechnologyId; ratedMW: number }[];
  initialCashUSD: number;
  carbonBudgetTonnes: number;
  demand: z.infer<typeof scenarioDataSchema>['demand'];
  weather: z.infer<typeof scenarioDataSchema>['weather'];
  reservoir: z.infer<typeof scenarioDataSchema>['reservoir'];
  stressEvent: z.infer<typeof scenarioDataSchema>['stressEvent'];
  plots: PlotConfig[];
  technologies: Record<TechnologyId, TechnologyConfig>;
  difficulty: z.infer<typeof difficultySchema>['modes'][number];
  siting: z.infer<typeof difficultySchema>['siting'];
  funding: z.infer<typeof scenariosSchema>['governmentFunding'];
  rules: z.infer<typeof rulesSchema>;
}

export interface RawConfig { technologies: unknown; difficulty: unknown; scenarios: unknown; scenarioData: unknown; rules: unknown }

export const RAW_CONFIG: RawConfig = {
  technologies: technologiesJson, difficulty: difficultyJson, scenarios: scenariosJson, scenarioData: alpineJson, rules: rulesJson,
};

function noDuplicates(kind: string, ids: string[]): void {
  const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
  if (repeated !== undefined) throw new Error(`Configuration: ${kind} "${repeated}" appears more than once`);
}

/** Checks the raw files and combines them. Throws a readable error if anything is wrong. */
export function buildGameConfig(raw: RawConfig, difficultyId = 'elementary'): GameConfig {
  const technologies = technologiesSchema.parse(raw.technologies);
  const difficulty = difficultySchema.parse(raw.difficulty);
  const scenarios = scenariosSchema.parse(raw.scenarios);
  const data = scenarioDataSchema.parse(raw.scenarioData);
  const rules = rulesSchema.parse(raw.rules);
  noDuplicates('technology', technologies.technologies.map((item) => item.id));
  noDuplicates('plot', data.plots.map((item) => item.id));
  noDuplicates('scenario', scenarios.scenarios.map((item) => item.id));

  const scenario = scenarios.scenarios.find((item) => item.id === data.scenarioId);
  if (!scenario) throw new Error(`Configuration: unknown scenario "${data.scenarioId}"`);
  const mode = difficulty.modes.find((item) => item.id === difficultyId);
  if (!mode) throw new Error(`Configuration: unknown level "${difficultyId}"`);
  const start = data.tierOverrides[difficultyId];
  if (!start) throw new Error(`Configuration: ${scenario.name} has no starting values for "${difficultyId}"`);

  const fuelPrice = (id: TechnologyId, heatRate: number): number => {
    if (id === 'nuclear_smr') return technologies.fuel.nuclearUSDPerMWh;
    if (id === 'gas_cc' || id === 'gas_peaker') return heatRate * technologies.fuel.naturalGasUSDPerMMBtu;
    if (id === 'coal' || id === 'legacy_coal') return heatRate * technologies.fuel.coalUSDPerMMBtu;
    return 0;
  };
  const byId = {} as Record<TechnologyId, TechnologyConfig>;
  for (const id of TECHNOLOGY_IDS) {
    const item = technologies.technologies.find((candidate) => candidate.id === id);
    if (!item) throw new Error(`Configuration: technology "${id}" is missing`);
    byId[id] = {
      id,
      label: item.label,
      unitMW: rules.purchase.unitMW[id as BuildableId] ?? item.ratedMW,
      overnightUSDPerKW: item.overnightUSDPerKW,
      leadYears: item.leadYears,
      fixedUSDPerMWYear: item.fixedOMUSDPerKWYear * 1000,
      variableUSDPerMWh: item.variableOMUSDPerMWh + fuelPrice(id, item.heatRateMMBtuPerMWh),
      co2TonnesPerMWh: item.operationalCO2TonnesPerMWh,
      energyMWhPerUnit: item.energyCapacityMWh ?? 0,
      roundTripEfficiency: item.roundTripEfficiency ?? 1,
      source: item.source,
    };
  }

  return {
    parameterSet: data.parameterSet,
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    averageDemandMW: scenario.averageDemandMW,
    peakDemandMW: scenario.peakDemandMW,
    annualDemandGrowth: scenario.annualDemandGrowth,
    initialAssets: scenario.initialAssets,
    initialCashUSD: start.initialCashUSD,
    carbonBudgetTonnes: start.carbonBudgetTonnes,
    demand: data.demand,
    weather: data.weather,
    reservoir: data.reservoir,
    stressEvent: data.stressEvent,
    plots: data.plots,
    technologies: byId,
    difficulty: mode,
    siting: difficulty.siting,
    funding: scenarios.governmentFunding,
    rules,
  };
}

let cached: GameConfig | undefined;
/** The checked configuration of Alpine River Valley at Elementary. */
export function loadGameConfig(): GameConfig {
  cached ??= buildGameConfig(RAW_CONFIG);
  return cached;
}
