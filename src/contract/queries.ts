import type { BuildableId, SiteRating, TechnologyId } from './config';
import type { GoalId, HistoryRecord, Outcome } from './state';
import type { PlotView, StationView } from './snapshot';

export type Query =
  | { type: 'plotOptions'; plotId: string }
  | { type: 'quote'; plotId: string; technologyId: BuildableId; units: number }
  | { type: 'station'; assetId: string }
  | { type: 'project'; projectId: string }
  | { type: 'forecast' }
  | { type: 'history'; range: HistoryRange }
  | { type: 'money' }
  | { type: 'carbon' }
  | { type: 'goals' }
  | { type: 'results' };

export type HistoryRange = 'day' | 'month' | 'year' | 'all';

export interface Answers {
  plotOptions: PlotOptions;
  quote: BuildQuote;
  station: StationReport;
  project: ProjectReport;
  forecast: Forecast;
  history: HistoryReport;
  money: MoneyReport;
  carbon: CarbonReport;
  goals: GoalsReport;
  results: ResultsReport;
}
export type AnswerTo<Q extends Query> = Answers[Q['type']];

export interface Consequence { kind: 'price' | 'time' | 'output' | 'water' | 'neighbours' | 'flood'; title: string; text: string }

export interface BuildQuote {
  technologyId: BuildableId;
  label: string;
  units: number;
  maxUnits: number;
  unitMW: number;
  ratedMW: number;
  energyMWh: number;
  site: SiteRating;
  /** Including any extra cost of the site, before the subsidy. */
  fullPriceUSD: number;
  siteExtraUSD: number;
  subsidyUSD: number;
  /** What the player pays. */
  priceUSD: number;
  buildHours: number;
  opensAtHour: number;
  fixedCostUSDPerYear: number;
  variableUSDPerMWh: number;
  /** null when it depends on how the player uses it (gas, coal, nuclear, battery). */
  expectedMWhPerYear: number | null;
  co2TonnesPerMWh: number;
  co2Level: 'none' | 'medium' | 'high';
  /** Set when it cannot be bought now, in words for the player. */
  blocked: { code: 'occupied' | 'too_big' | 'too_expensive'; message: string; shortfallUSD: number } | null;
  /** One line on how the site suits it. */
  siteText: string;
  /** What to expect from a fair or poor site. Empty on a good one. */
  consequences: Consequence[];
  betterPlot: { plotId: string; name: string; reason: string } | null;
}
export interface PlotOptions { plot: PlotView; options: BuildQuote[] }

export interface StationReport {
  station: StationView;
  fixedCostUSDPerYear: number;
  lastMonthCostUSD: number;
  variableUSDPerMWh: number;
  co2TonnesPerHour: number;
  highestEmitter: boolean;
  /** Average output over the last 12 months as a share of the maximum; null when new. */
  yearShare: number | null;
  /** What closing it now would do. */
  closing: { costUSD: number; worstShortMW: number; worstHour: number | null; text: string };
  mothball: { savesUSDPerYear: number; restartDays: number; worstShortMW: number };
}
export interface ProjectReport {
  id: string; technologyId: TechnologyId; name: string; plotId: string; plotName: string; units: number; ratedMW: number;
  startedAtHour: number; opensAtHour: number; progress: number; paidUSD: number; refundUSD: number;
}

export interface ForecastMonth { startHour: number; peakDemandMW: number; dependableMW: number; shortMW: number }
export interface UpcomingEvent { hour: number; kind: 'dry' | 'cold' | 'opens' | 'closes' | 'restarts'; title: string; text: string }
export interface Forecast {
  /** The next 24 months, starting with the current one. */
  months: ForecastMonth[];
  events: UpcomingEvent[];
  /** Winning reserve test over the next 12 months. */
  reserve: { passed: boolean; worstShortMW: number; worstHour: number | null };
}

export interface HistoryReport { range: HistoryRange; unit: 'hour' | 'day' | 'month'; records: HistoryRecord[]; totalUnservedMWh: number; carbonBudgetTonnes: number }

export interface MoneyLine { key: string; label: string; amountUSD: number; assetId: string | null }
export interface MoneyReport {
  cashUSD: number;
  nextFunding: { hour: number; amountUSD: number; fullAmountUSD: number; reliabilityFactor: number; text: string };
  /** Most recent three calendar months, including the current one. Lines add up to closing minus opening. */
  period: { fromHour: number; toHour: number; openingUSD: number; closingUSD: number; lines: MoneyLine[] };
  negative: { daysLeft: number } | null;
  savings: { name: string; plotId: string; technologyId: BuildableId; units: number; priceUSD: number; toGoUSD: number; progress: number; estimatedHour: number | null; reached: boolean } | null;
}

export interface CarbonReport {
  budgetTonnes: number; usedTonnes: number; leftTonnes: number;
  /** At the average rate of the last 12 months; null when nothing is emitted. */
  yearsLeft: number | null;
  lastYear: { assetId: string; name: string; tonnes: number }[];
  soFar: { hour: number; leftTonnes: number }[];
  ifNothingChanges: { hour: number; leftTonnes: number }[];
  advice: string;
}

export interface GoalReport { id: GoalId; title: string; met: boolean; status: string; target: string }
export interface GoalsReport { goals: GoalReport[]; monthsInARow: number; monthsNeeded: number; reset: string | null; nextStep: string }

export interface ResultsReport {
  outcome: Outcome;
  headline: string;
  reason: string;
  carbonLeftShare: number;
  servedShare: number;
  unservedMWh: number;
  buildingUSD: number;
  hours: number;
  mixByYear: { year: number; bySource: Partial<Record<TechnologyId, number>> }[];
  why: { title: string; text: string }[];
  tryNext: string[];
  seed: number;
}
