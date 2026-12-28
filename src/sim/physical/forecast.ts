import type { GameConfig } from '../../contract/config';
import type { ForecastMonth } from '../../contract/queries';
import type { GameState } from '../../contract/state';
import { dateOf, HOURS_PER_DAY, monthStart } from '../calendar';
import { growthFactor, inColdSpell } from './demand';
import { CALM_WIND, COLD_DAY, demandProfile, heatFactor, inflowPerHour, isFossil, isWind, outlook, plotOf, unitOf, waterSavingMW, type MonthOutlook, type Unit } from './outlook';
import { solarShareAt, windShareAt } from './weather';

export interface ForecastOptions {
  /** Pretend this station is closed from now on. */
  withoutAssetId?: string;
  months?: number;
}

const DIFFICULT_DAYS = 3;
const OVERCAST = 0.85;
/** Wind, sun and rain over a whole month, as a share of normal. */
const POOR_MONTH = 0.9;
/** Batteries start the difficult days half full. */
const STARTING_CHARGE = 0.5;

/** Every station the player has or is building, with the hours between which it can be counted on. */
function futureUnits(state: GameState, cfg: GameConfig, withoutAssetId: string | undefined): Unit[] {
  const units = state.assets
    .filter((asset) => (asset.status === 'operating' || asset.status === 'reactivating') && asset.id !== withoutAssetId)
    .map((asset) => unitOf(state, cfg, asset));
  for (const project of state.projects) {
    const technology = cfg.technologies[project.technologyId];
    const plot = plotOf(cfg, project.plotId);
    const water = project.technologyId === 'hydro' ? plot?.hydro : null;
    units.push({
      technologyId: project.technologyId, plot, ratedMW: project.ratedMW, limitMW: project.ratedMW, fromHour: project.opensAtHour, untilHour: Infinity,
      energyMWh: technology.energyMWhPerUnit * project.units, efficiency: technology.roundTripEfficiency,
      waterCapacityMWh: water?.capacityMWh ?? 0, annualInflowMWh: water?.annualInflowMWh ?? 0,
    });
  }
  return units;
}

/**
 * Three cold, calm and cloudy days in a row. Returns the highest demand, and the smallest gap in any hour
 * between what could be supplied and what is needed (negative when the lights would go out).
 */
function difficultDays(cfg: GameConfig, units: readonly Unit[], month: MonthOutlook, startLevelMWh: number): { peakMW: number; gapMW: number } {
  const { startHour } = month;
  const endHour = startHour + month.hours;
  const calendarMonth = dateOf(startHour).month;
  const profile = demandProfile(cfg, calendarMonth);
  const scale = COLD_DAY * growthFactor(cfg, endHour - 1) * (inColdSpell(cfg, startHour) ? cfg.stressEvent.demandFactor : 1);
  const middle = startHour - startHour % HOURS_PER_DAY + Math.floor(month.hours / 48) * HOURS_PER_DAY;
  const hot = cfg.rules.hotDrySpell.months.includes(calendarMonth);

  const renewable = new Array<number>(HOURS_PER_DAY).fill(0);
  let nuclearMW = 0;
  let fossilMW = 0;
  let batteryMW = 0;
  let batteryMWh = 0;
  let inflow = 0;
  let efficiency = 1;
  for (const unit of units) {
    if (unit.fromHour > startHour || unit.untilHour < endHour) continue;
    const { technologyId, plot, ratedMW, limitMW } = unit;
    if (isWind(technologyId)) {
      const output = plot ? Math.min(limitMW, ratedMW * windShareAt(cfg, plot, calendarMonth, CALM_WIND)) : 0;
      for (let time = 0; time < HOURS_PER_DAY; time += 1) renewable[time] += output;
    } else if (technologyId === 'solar') {
      if (plot) for (let time = 0; time < HOURS_PER_DAY; time += 1) renewable[time] += Math.min(limitMW, ratedMW * solarShareAt(cfg, plot, middle + time, OVERCAST));
    } else if (technologyId === 'battery') {
      batteryMW += limitMW;
      batteryMWh += unit.energyMWh;
      efficiency = Math.sqrt(unit.efficiency);
    } else if (technologyId === 'hydro') {
      if (unit.waterCapacityMWh > 0) inflow += POOR_MONTH * inflowPerHour(cfg, unit.annualInflowMWh, calendarMonth, startHour);
    } else {
      const output = hot ? Math.min(limitMW, ratedMW * heatFactor(cfg, technologyId, plot)) : limitMW;
      if (isFossil(technologyId)) fossilMW += output; else nuclearMW += output;
    }
  }

  let water = startLevelMWh;
  let stored = batteryMWh * STARTING_CHARGE;
  let peakMW = 0;
  let gapMW = Infinity;
  for (let hour = 0; hour < DIFFICULT_DAYS * HOURS_PER_DAY; hour += 1) {
    const time = hour % HOURS_PER_DAY;
    const demand = profile[time] * scale;
    water = Math.min(month.waterCapacityMWh, water + inflow);
    const damMW = Math.min(month.hydroMW, water);
    const storageMW = Math.min(batteryMW, stored * efficiency);
    const clean = renewable[time] + nuclearMW;
    peakMW = Math.max(peakMW, demand);
    gapMW = Math.min(gapMW, clean + fossilMW + damMW + storageMW - demand);

    const fromDam = Math.min(damMW, Math.max(0, demand - clean - fossilMW));
    const fromStorage = Math.min(storageMW, Math.max(0, demand - clean - fossilMW - fromDam));
    water -= fromDam;
    stored = Math.max(0, stored - fromStorage / efficiency);
    // Only spare clean output refills the batteries: wind, sun and nuclear first, then idle turbines.
    const spare = Math.max(0, clean + damMW - demand);
    if (fromStorage === 0 && spare > 0 && batteryMWh > 0) {
      const charge = Math.min(spare, batteryMW, (batteryMWh - stored) / efficiency);
      stored += charge * efficiency;
      const freeSurplus = Math.max(0, clean - demand);
      water = Math.max(0, water - Math.max(0, Math.min(charge - freeSurplus, damMW - fromDam)));
    }
  }
  return { peakMW, gapMW };
}

/**
 * Can dependable supply meet each month's highest demand? Runs representative difficult days, so it
 * respects battery energy, reservoir water, projects opening and planned closures. Never changes `state`.
 * A station counts in a month only if it runs for all of it. `dependableMW` is the peak plus the smallest
 * gap in any hour, so it is below `peakDemandMW` exactly when `shortMW` is above 0.
 */
export function forecastMonths(state: GameState, cfg: GameConfig, options: ForecastOptions = {}): ForecastMonth[] {
  const count = options.months ?? 24;
  const units = futureUnits(state, cfg, options.withoutAssetId);
  const months = outlook(cfg, units, state.hour, count + 12, POOR_MONTH);

  // Water carried from month to month, with the same water rule as the dispatch.
  let level = 0;
  for (const asset of state.assets) {
    if (asset.status !== 'operating' || asset.id === options.withoutAssetId) continue;
    level += state.reservoirs.find((item) => item.id === asset.reservoirId)?.levelMWh ?? 0;
  }
  let capacity = months[0].waterCapacityMWh;
  return months.slice(0, count).map((month, index) => {
    // A dam that closes takes its water with it. A new one starts empty.
    if (month.waterCapacityMWh < capacity) level *= month.waterCapacityMWh / capacity;
    capacity = month.waterCapacityMWh;
    const saving = Math.min(month.fossilMW, waterSavingMW(cfg, level, months, index, index + 12));
    const balance = level + month.inflowMWh - month.wantedMWh + saving * month.backupHours;
    const end = Math.min(capacity, Math.max(0, balance));
    const { peakMW, gapMW } = difficultDays(cfg, units, month, Math.min(level, end));
    level = end;
    return { startHour: monthStart(state.hour, index), peakDemandMW: peakMW, dependableMW: Math.max(0, peakMW + gapMW), shortMW: Math.max(0, -gapMW) };
  });
}
