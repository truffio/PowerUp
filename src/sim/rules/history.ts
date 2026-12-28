/** Totals by hour, day and month, reliability counters and each station's monthly output. */
import type { GameConfig } from '../../contract/config';
import type { Asset, GameState, HistoryRecord, HourResult } from '../../contract/state';
import { HOURS_PER_DAY, isMonthStart, monthStart } from '../calendar';

export const KEPT_HOURS = 48;
export const KEPT_DAYS = 400;
export const KEPT_STATION_MONTHS = 13;
/** Smaller amounts are rounding noise, not a shortage. */
const TINY_MW = 1e-6;

function emptyRecord(startHour: number): HistoryRecord {
  return { startHour, hours: 0, demandMWh: 0, servedMWh: 0, shortMWh: 0, peakDemandMW: 0, bySource: {}, batteryMWh: 0, reservoirMWh: 0, carbonUsedTonnes: 0 };
}

/** Adds to the last record of a list, or starts a new one. The last day and month are therefore still in progress. */
function add(records: HistoryRecord[], isNew: boolean, keep: number, result: HourResult, levels: Pick<HistoryRecord, 'batteryMWh' | 'reservoirMWh' | 'carbonUsedTonnes'>): void {
  if (isNew || records.length === 0) records.push(emptyRecord(result.hour));
  if (records.length > keep) records.shift();
  const record = records[records.length - 1];
  record.hours += 1;
  record.demandMWh += result.demandMW;
  record.servedMWh += result.servedMW;
  record.shortMWh += result.shortMW;
  record.peakDemandMW = Math.max(record.peakDemandMW, result.demandMW);
  for (const [id, output] of Object.entries(result.bySource)) {
    const source = id as keyof HistoryRecord['bySource'];
    if (output > 0) record.bySource[source] = (record.bySource[source] ?? 0) + output;
  }
  Object.assign(record, levels);
}

export function recordHour(state: GameState, cfg: GameConfig, result: HourResult): void {
  const { hour } = state;
  const isNewDay = hour % HOURS_PER_DAY === 0;
  const isNewMonth = isNewDay && isMonthStart(hour);

  let batteryMWh = 0;
  for (const asset of state.assets) {
    if (asset.status === 'retired') continue;
    batteryMWh += asset.storedMWh;
    if (isNewMonth || asset.monthlyMWh.length === 0) asset.monthlyMWh.push(0);
    if (asset.monthlyMWh.length > KEPT_STATION_MONTHS) asset.monthlyMWh.shift();
    asset.monthlyMWh[asset.monthlyMWh.length - 1] += result.byAsset[asset.id] ?? 0;
  }
  const levels = {
    batteryMWh, reservoirMWh: state.reservoirs.reduce((sum, item) => sum + item.levelMWh, 0), carbonUsedTonnes: state.carbon.usedTonnes,
  };
  const { hours, days, months } = state.history;
  add(hours, true, KEPT_HOURS, result, levels);
  add(days, isNewDay, KEPT_DAYS, result, levels);
  add(months, isNewMonth, Infinity, result, levels);

  const { reliability } = state;
  if (isNewDay || reliability.days.length === 0) reliability.days.push({ demandMWh: 0, servedMWh: 0 });
  if (reliability.days.length > cfg.rules.defeat.rollingDays) reliability.days.shift();
  for (const total of [reliability.days[reliability.days.length - 1], reliability.quarter, reliability.month]) {
    total.demandMWh += result.demandMW;
    total.servedMWh += result.servedMW;
  }
  if (result.shortMW > TINY_MW) {
    reliability.totalUnservedMWh += result.shortMW;
    reliability.hoursShort += 1;
    reliability.shortSinceHour ??= hour;
  } else reliability.shortSinceHour = null;
}

/** Average output over the last calendar months, counting the one in progress; null before the first hour. */
export function averageMW(state: GameState, asset: Asset, monthCount: number): number | null {
  const months = asset.monthlyMWh.slice(-monthCount);
  if (months.length === 0) return null;
  const start = Math.max(asset.openedAtHour, monthStart(state.hour - 1, 1 - months.length));
  return months.reduce((sum, value) => sum + value, 0) / Math.max(1, state.hour - start);
}
