import type { GameConfig, PlotConfig, TechnologyId } from '../../contract/config';
import type { Asset, GameState, Reservoir } from '../../contract/state';
import { hourOfMonth, HOURS_PER_YEAR, MONTH_DAYS } from '../calendar';
import { expectedDemandMW, growthFactor, inColdSpell, inDrySeason } from './demand';
import { solarShareAt, windShareAt } from './weather';

/** What the operator can expect in the coming months, from normal weather only. Shared by dispatch and forecast. */

/** A calm spell, as a share of the month's normal wind. Used wherever supply must be counted on. */
export const CALM_WIND = 0.35;
/** Demand on a cold day compared with a normal day. */
export const COLD_DAY = 1.05;
/** Three wind levels that together have the average and spread of the real wind. */
const WIND_CASES = [{ strength: 0.5, weight: 0.27 }, { strength: 1, weight: 0.46 }, { strength: 1.5, weight: 0.27 }];

export const isWind = (id: TechnologyId): boolean => id === 'onshore_wind' || id === 'offshore_wind';
export const isFossil = (id: TechnologyId): boolean => id === 'coal' || id === 'legacy_coal' || id === 'gas_cc' || id === 'gas_peaker';

export function plotOf(cfg: GameConfig, plotId: string | null): PlotConfig | null {
  return cfg.plots.find((plot) => plot.id === plotId) ?? null;
}

/** Share of output left in hot, dry spells. Inherited plants have cooling water. */
export function heatFactor(cfg: GameConfig, technologyId: TechnologyId, plot: PlotConfig | null): number {
  if (!isFossil(technologyId) && technologyId !== 'nuclear_smr') return 1;
  if (!plot || plot.coolingWater) return 1;
  return Math.max(0, 1 - cfg.siting.hotDryOutputLossWithoutWater * cfg.difficulty.sitingSeverity);
}

/** A station, open or planned, and the hours between which it can be counted on. */
export interface Unit {
  technologyId: TechnologyId;
  plot: PlotConfig | null;
  ratedMW: number;
  limitMW: number;
  fromHour: number;
  untilHour: number;
  energyMWh: number;
  efficiency: number;
  waterCapacityMWh: number;
  annualInflowMWh: number;
}

export function unitOf(state: GameState, cfg: GameConfig, asset: Asset): Unit {
  const water: Reservoir | undefined = state.reservoirs.find((item) => item.id === asset.reservoirId);
  return {
    technologyId: asset.technologyId, plot: plotOf(cfg, asset.plotId), ratedMW: asset.ratedMW, limitMW: Math.min(asset.limitMW, asset.ratedMW),
    fromHour: asset.status === 'reactivating' ? asset.reactivatesAtHour ?? Infinity : 0, untilHour: asset.retiresAtHour ?? Infinity,
    energyMWh: asset.energyCapacityMWh, efficiency: cfg.technologies[asset.technologyId].roundTripEfficiency,
    waterCapacityMWh: water?.capacityMWh ?? 0, annualInflowMWh: water?.annualInflowMWh ?? 0,
  };
}

const profiles = new WeakMap<GameConfig, number[][]>();
/** Normal hourly demand in each month, before growth and cold winters. */
export function demandProfile(cfg: GameConfig, month: number): number[] {
  let table = profiles.get(cfg);
  if (!table) {
    table = MONTH_DAYS.map((_, index) => Array.from({ length: 24 }, (_unused, time) => {
      const hour = hourOfMonth(1, index + 1) + time;
      return expectedDemandMW(cfg, hour) / growthFactor(cfg, hour) / (inColdSpell(cfg, hour) ? cfg.stressEvent.demandFactor : 1);
    }));
    profiles.set(cfg, table);
  }
  return table[month - 1];
}

export function inflowPerHour(cfg: GameConfig, annualInflowMWh: number, month: number, hour: number): number {
  const normal = annualInflowMWh * cfg.reservoir.inflowMonthlyShare[month - 1] / (MONTH_DAYS[month - 1] * 24);
  return inDrySeason(cfg, hour) ? normal * cfg.stressEvent.inflowFactor : normal;
}

/** One calendar month, or what is left of it, with the stations that run throughout. */
export interface MonthOutlook {
  startHour: number;
  hours: number;
  /** Hours in which fossil plants can still save water. */
  backupHours: number;
  inflowMWh: number;
  /** Water used if the dams cover everything that sun, wind, nuclear and stored surplus do not. */
  wantedMWh: number;
  waterCapacityMWh: number;
  hydroMW: number;
  fossilMW: number;
}

/** Expected water and demand for `count` calendar months from `fromHour`. `caution` scales wind, sun and rain. */
export function outlook(cfg: GameConfig, units: readonly Unit[], fromHour: number, count: number, caution = 1): MonthOutlook[] {
  const year = Math.floor(fromHour / HOURS_PER_YEAR) + 1;
  let first = 12;
  while (hourOfMonth(year, first) > fromHour) first -= 1;
  const fossilEnds = units.reduce((end, unit) => (isFossil(unit.technologyId) ? Math.max(end, unit.untilHour) : end), -1);
  return Array.from({ length: count }, (_, index) => {
    const start = Math.max(fromHour, hourOfMonth(year, first + index));
    const end = hourOfMonth(year, first + index + 1);
    const month = (first + index - 1) % 12 + 1;
    const hours = end - start;
    const growth = growthFactor(cfg, (start + end) / 2) * (inColdSpell(cfg, start) ? cfg.stressEvent.demandFactor : 1);
    const profile = demandProfile(cfg, month);
    const midMonth = Math.floor((start + end) / 48) * 24;

    const wind = [0, 0, 0];
    const steady = new Array<number>(24).fill(0);
    let inflow = 0;
    let hydroMW = 0;
    let fossilMW = 0;
    let waterCapacityMWh = 0;
    let batteryMWh = 0;
    for (const unit of units) {
      // Counted only when it runs for the whole month, so the outlook errs on the safe side.
      if (unit.fromHour > start || unit.untilHour < end) continue;
      const { plot, ratedMW, limitMW } = unit;
      if (isWind(unit.technologyId)) {
        if (plot) WIND_CASES.forEach((item, i) => { wind[i] += Math.min(limitMW, ratedMW * windShareAt(cfg, plot, month, item.strength * caution)); });
      } else if (unit.technologyId === 'solar') {
        if (plot) for (let time = 0; time < 24; time += 1) steady[time] += Math.min(limitMW, ratedMW * caution * solarShareAt(cfg, plot, midMonth + time, 0.5));
      } else if (unit.technologyId === 'nuclear_smr') {
        for (let time = 0; time < 24; time += 1) steady[time] += limitMW;
      } else if (unit.technologyId === 'battery') {
        batteryMWh += unit.energyMWh * unit.efficiency;
      } else if (unit.technologyId === 'hydro') {
        if (unit.waterCapacityMWh <= 0) continue;
        hydroMW += limitMW;
        waterCapacityMWh += unit.waterCapacityMWh;
        inflow += inflowPerHour(cfg, unit.annualInflowMWh, month, start) * hours * caution;
      } else {
        fossilMW += limitMW;
      }
    }

    let wantedPerDay = 0;
    for (let i = 0; i < WIND_CASES.length; i += 1) {
      let wanted = 0;
      let surplus = 0;
      for (let time = 0; time < 24; time += 1) {
        const rest = profile[time] * growth - steady[time] - wind[i];
        if (rest > 0) wanted += Math.min(hydroMW, rest); else surplus -= rest;
      }
      wantedPerDay += WIND_CASES[i].weight * Math.max(0, wanted - Math.min(batteryMWh, surplus * 0.85));
    }
    return {
      startHour: start, hours, backupHours: fossilEnds < 0 ? hours : Math.max(0, Math.min(end, fossilEnds) - start),
      inflowMWh: inflow, wantedMWh: wantedPerDay * hours / 24, waterCapacityMWh, hydroMW, fossilMW,
    };
  });
}

/** Keep this much water in hand: a little above the level at which the player is warned. */
const spareWaterShare = (cfg: GameConfig): number => Math.min(1, cfg.rules.warnings.lowReservoirShare + 0.05);
/** Leave a little room for a wet or windy week. */
const FULL_SHARE = 0.95;
/** Correct a low reservoir over at least two weeks, not in a rush at the end of a month. */
const SHORTEST_CORRECTION_HOURS = 14 * 24;

/**
 * The water rule. Looks at the coming months and asks: if the dams did all the remaining work, would the
 * water fall below the reserve? If so, returns the lowest steady help (MW) from other sources that
 * prevents it. Returns less, or nothing, when the reservoir would overflow first.
 */
export function waterSavingMW(cfg: GameConfig, levelMWh: number, months: readonly MonthOutlook[], from = 0, to = months.length): number {
  let level = levelMWh;
  let hours = 0;
  let atLeast = 0;
  let atMost = Infinity;
  for (let index = from; index < to; index += 1) {
    const month = months[index];
    if (month.waterCapacityMWh <= 0) break;
    level += month.inflowMWh - month.wantedMWh;
    hours += month.backupHours;
    if (hours <= 0) continue;
    const needed = (month.waterCapacityMWh * spareWaterShare(cfg) - level) / Math.max(hours, SHORTEST_CORRECTION_HOURS);
    const room = (month.waterCapacityMWh * FULL_SHARE - level) / hours;
    if (needed > atMost) return Math.max(0, atMost);
    atLeast = Math.max(atLeast, needed);
    if (room < atLeast) return atLeast;
    atMost = Math.min(atMost, room);
  }
  return atLeast;
}
