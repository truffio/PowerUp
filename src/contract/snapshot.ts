import type { SiteRating, TechnologyId } from './config';
import type { SavingsTarget } from './commands';
import type { Alert, AssetStatus, Outcome } from './state';

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export interface GameDate { year: number; month: number; day: number; hour: number; season: Season }
export type Speed = 0 | 1 | 2 | 3;

export interface StationView {
  id: string;
  technologyId: TechnologyId;
  name: string;
  plotId: string | null;
  units: number;
  ratedMW: number;
  limitMW: number;
  outputMW: number;
  status: AssetStatus;
  reactivatesAtHour: number | null;
  retiresAtHour: number | null;
  battery: { storedMWh: number; capacityMWh: number; mode: 'charging' | 'supplying' | 'idle'; chargingMW: number } | null;
  reservoir: ReservoirView | null;
}

export interface ReservoirView { levelMWh: number; capacityMWh: number; share: number; trend: 'rising' | 'falling' | 'steady' }

export interface ProjectView {
  id: string; technologyId: TechnologyId; name: string; plotId: string; units: number; ratedMW: number;
  startedAtHour: number; opensAtHour: number; progress: number;
}

export interface PlotView {
  id: string; name: string; terrain: string; note: string; maxRatedMW: number;
  sun: SiteRating; wind: SiteRating; river: boolean;
  occupant: { kind: 'station' | 'project'; id: string } | null;
}

/** All that the map and the always-visible parts of the screen need. Small enough to send ten times a second. */
export interface Snapshot {
  gameId: string;
  scenarioName: string;
  difficultyLabel: string;
  seed: number;
  speed: Speed;
  hour: number;
  date: GameDate;
  weather: { sky: 'clear' | 'cloudy' | 'overcast'; wind: 'calm' | 'light' | 'strong'; daylight: number; dry: boolean; cold: boolean };
  balance: { demandMW: number; suppliedMW: number; shortMW: number; surplusMW: number; shortSinceHour: number | null };
  sources: { technologyId: TechnologyId; outputMW: number }[];
  stations: StationView[];
  projects: ProjectView[];
  plots: PlotView[];
  cashUSD: number;
  nextFunding: { hour: number; amountUSD: number; fullAmountUSD: number };
  carbon: { budgetTonnes: number; leftTonnes: number; tonnesPerHour: number };
  goalsMonths: number;
  savingsTarget: (SavingsTarget & { name: string; priceUSD: number; reached: boolean }) | null;
  alerts: Alert[];
  /** Something outside the game rules went wrong (saving failed, or the game stopped), in words for the player. */
  problem: string | null;
  outcome: Outcome | null;
}
