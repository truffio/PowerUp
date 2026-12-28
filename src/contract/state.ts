import type { Command, SavingsTarget } from './commands';
import type { TechnologyId } from './config';

export const STATE_VERSION = 1;

/**
 * The whole game as plain JSON. This is exactly what is saved.
 * `hour` counts simulated hours since 1 January, Year 1, 00:00. Every year has 365 days.
 * While an hour is being simulated, `hour` is the hour in progress; it then moves on by one.
 */
export interface GameState {
  version: typeof STATE_VERSION;
  parameterSet: string;
  scenarioId: string;
  difficultyId: string;
  seed: number;
  hour: number;
  nextId: number;
  /** One independent random stream per subject, each a 32-bit number. */
  rng: { wind: number; cloud: number; demand: number };
  weather: WeatherState;
  assets: Asset[];
  projects: Project[];
  reservoirs: Reservoir[];
  last: HourResult;
  money: MoneyState;
  carbon: CarbonState;
  reliability: ReliabilityState;
  goals: GoalsState;
  history: HistoryState;
  alerts: AlertState;
  savingsTarget: (SavingsTarget & { reached: boolean }) | null;
  outcome: Outcome | null;
  /** Every accepted command, for replay. */
  commandLog: { hour: number; command: Command }[];
}

/** Drawn once a day; hourly values are worked out from it. */
export interface WeatherState {
  /** Regional wind strength as a multiple of the month's normal. Shared by all sites. */
  windToday: number;
  windTomorrow: number;
  /** 0 is a clear sky, 1 is fully overcast. */
  cloudiness: number;
  /** Day-to-day change in demand, close to 1. */
  demandFactor: number;
  /** Internal memory of the daily random processes. */
  memory: { wind: number; cloud: number; demand: number };
}

export type AssetStatus = 'operating' | 'mothballed' | 'reactivating' | 'retired';

export interface Asset {
  id: string;
  technologyId: TechnologyId;
  name: string;
  /** null for the dam and coal plant the player inherits. */
  plotId: string | null;
  units: number;
  ratedMW: number;
  limitMW: number;
  status: AssetStatus;
  openedAtHour: number;
  reactivatesAtHour: number | null;
  retiresAtHour: number | null;
  retiredAtHour: number | null;
  /** Full price before the subsidy; 0 for inherited stations. */
  fullPriceUSD: number;
  energyCapacityMWh: number;
  storedMWh: number;
  reservoirId: string | null;
  /** Average over the last simulated hour. Power supplied, so never negative. */
  outputMW: number;
  chargingMW: number;
  /** Output per calendar month, newest last, at most 13 entries. */
  monthlyMWh: number[];
}

export interface Project {
  id: string;
  technologyId: TechnologyId;
  plotId: string;
  name: string;
  units: number;
  ratedMW: number;
  startedAtHour: number;
  opensAtHour: number;
  fullPriceUSD: number;
  subsidyUSD: number;
  paidUSD: number;
}

export interface Reservoir {
  id: string;
  name: string;
  capacityMWh: number;
  levelMWh: number;
  annualInflowMWh: number;
  /** Level at the end of each of the last 8 days, newest last. */
  recentLevelsMWh: number[];
}

/** What happened in one simulated hour. One hour, so MW and MWh have the same value. */
export interface HourResult {
  hour: number;
  demandMW: number;
  servedMW: number;
  shortMW: number;
  /** Available clean output that nobody could use or store. */
  curtailedMW: number;
  chargingMW: number;
  /** Output by technology, including battery discharge under `battery`. */
  bySource: Partial<Record<TechnologyId, number>>;
  /** Output by station. */
  byAsset: Record<string, number>;
  co2Tonnes: number;
  inflowMWh: number;
  spilledMWh: number;
  /** Energy lost inside batteries. */
  lossMWh: number;
}

/** `funding`, `building`, `refund`, `closing`, or `run:<assetId>`. Positive is money in. */
export type LedgerKey = string;
export interface LedgerMonth { startHour: number; openingCashUSD: number; lines: Record<LedgerKey, number> }

export interface MoneyState {
  cashUSD: number;
  /** One entry per calendar month since the start, newest last. */
  ledger: LedgerMonth[];
  lastFunding: { hour: number; amountUSD: number; fullAmountUSD: number; reliabilityFactor: number } | null;
  negativeSinceHour: number | null;
}

export interface CarbonState { usedTonnes: number; byAsset: Record<string, number>; monthly: { startHour: number; tonnes: number; byAsset: Record<string, number> }[] }

export interface ReliabilityState {
  /** Newest last, at most `rollingDays` entries. */
  days: { demandMWh: number; servedMWh: number }[];
  quarter: { demandMWh: number; servedMWh: number };
  month: { demandMWh: number; servedMWh: number };
  totalUnservedMWh: number;
  hoursShort: number;
  /** Start of the shortage in progress. */
  shortSinceHour: number | null;
}

export const GOAL_IDS = ['reliable', 'clean', 'carbon', 'money', 'ready'] as const;
export type GoalId = (typeof GOAL_IDS)[number];

export interface GoalsState {
  monthsInARow: number;
  /** Result of the last finished month. */
  lastMonth: Record<GoalId, boolean> | null;
  lastReset: { hour: number; missed: GoalId[]; monthsLost: number } | null;
}

/** Totals over a period of one hour, one day or one calendar month. */
export interface HistoryRecord {
  startHour: number;
  hours: number;
  demandMWh: number;
  servedMWh: number;
  shortMWh: number;
  peakDemandMW: number;
  bySource: Partial<Record<TechnologyId, number>>;
  /** At the end of the period. */
  batteryMWh: number;
  reservoirMWh: number;
  carbonUsedTonnes: number;
}
export interface HistoryState { hours: HistoryRecord[]; days: HistoryRecord[]; months: HistoryRecord[] }

/** Where tapping an alert or button leads. */
export type Destination =
  | { panel: 'plan' | 'money' | 'goals' | 'glossary' | 'menu' }
  | { panel: 'build'; plotId: string }
  | { panel: 'station'; assetId: string }
  | { panel: 'project'; projectId: string };

export interface Alert {
  id: string;
  /** Only one alert of each kind is active, e.g. `shortage`, `opened:<assetId>`. */
  kind: string;
  severity: 'info' | 'good' | 'warning' | 'danger';
  title: string;
  text: string;
  /** Something the player could do. */
  suggestion: string;
  destination: Destination;
  sinceHour: number;
  /** The same words in French. Only in the saved state, and missing in games saved before there was French. */
  fr?: { title: string; text: string; suggestion: string };
}
/** `silenced` maps an alert kind the player dismissed to the hour until which it stays away. */
export interface AlertState { active: Alert[]; silenced: Record<string, number>; announced: string[] }

export type DefeatReason = 'carbon' | 'shortage' | 'cash';
export type Outcome = { kind: 'won'; hour: number } | { kind: 'lost'; reason: DefeatReason; hour: number };
