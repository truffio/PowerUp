import type { GameConfig } from '../../contract/config';
import { dateOf, HOURS_PER_YEAR, hourOfMonth, MONTH_DAYS } from '../calendar';

const SECTORS = ['residential', 'commercial', 'industrial'] as const;
const yearlyMean = new WeakMap<GameConfig, number>();

function shape(cfg: GameConfig, month: number, hourOfDay: number): number {
  let sum = 0;
  for (const sector of SECTORS) {
    sum += cfg.demand.sectorShare[sector] * cfg.demand.hourlyProfile[sector][hourOfDay] * cfg.demand.monthlyFactor[sector][month - 1];
  }
  return sum;
}

function meanShape(cfg: GameConfig): number {
  let mean = yearlyMean.get(cfg);
  if (mean === undefined) {
    let sum = 0;
    MONTH_DAYS.forEach((days, index) => {
      for (let hour = 0; hour < 24; hour += 1) sum += days * shape(cfg, index + 1, hour);
    });
    mean = sum / HOURS_PER_YEAR;
    yearlyMean.set(cfg, mean);
  }
  return mean;
}

/** Growth since the start, smooth within each year. Year 1 averages 1. */
export function growthFactor(cfg: GameConfig, hour: number): number {
  const growth = cfg.annualDemandGrowth;
  const years = Math.floor(hour / HOURS_PER_YEAR);
  let factor = 1 / (1 + growth / 2);
  for (let i = 0; i < years; i += 1) factor *= 1 + growth;
  return factor * (1 + growth * (hour / HOURS_PER_YEAR - years));
}

export function inColdSpell(cfg: GameConfig, hour: number): boolean {
  const { coldStart, coldEnd } = cfg.stressEvent;
  return hour >= hourOfMonth(coldStart.year, coldStart.month) && hour < hourOfMonth(coldEnd.year, coldEnd.month + 1);
}

export function inDrySeason(cfg: GameConfig, hour: number): boolean {
  const { dryStart, dryEnd } = cfg.stressEvent;
  return hour >= hourOfMonth(dryStart.year, dryStart.month) && hour < hourOfMonth(dryEnd.year, dryEnd.month + 1);
}

/** Demand on a typical day, including growth and the announced cold winter. */
export function expectedDemandMW(cfg: GameConfig, hour: number): number {
  const date = dateOf(hour);
  const base = cfg.averageDemandMW * growthFactor(cfg, hour) * shape(cfg, date.month, date.hour) / meanShape(cfg);
  return inColdSpell(cfg, hour) ? base * cfg.stressEvent.demandFactor : base;
}

/** Scheduled demand between two hours. Funding is based on this. */
export function referenceDemandMWh(cfg: GameConfig, fromHour: number, toHour: number): number {
  let sum = 0;
  for (let hour = fromHour; hour < toHour; hour += 1) sum += expectedDemandMW(cfg, hour);
  return sum;
}
