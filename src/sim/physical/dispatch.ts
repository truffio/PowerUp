import type { GameConfig } from '../../contract/config';
import type { Asset, GameState, HourResult, Reservoir } from '../../contract/state';
import { dateOf, HOURS_PER_DAY, HOURS_PER_YEAR } from '../calendar';
import { growthFactor, inColdSpell } from './demand';
import { CALM_WIND, COLD_DAY, demandProfile, heatFactor, inflowPerHour, isFossil, isWind, outlook, plotOf, unitOf, waterSavingMW } from './outlook';
import { isHotDrySpell, solarShare, windShare, windShareAt } from './weather';

const RECENT_LEVELS = 8;
/** Rounding dust, far below anything a player can see. */
const TINY = 1e-9;

export function emptyHour(hour: number): HourResult {
  return { hour, demandMW: 0, servedMW: 0, shortMW: 0, curtailedMW: 0, chargingMW: 0, bySource: {}, byAsset: {}, co2Tonnes: 0, inflowMWh: 0, spilledMWh: 0, lossMWh: 0 };
}

function assetAvailableMW(state: GameState, cfg: GameConfig, asset: Asset): number {
  if (asset.status !== 'operating') return 0;
  const limit = Math.min(asset.ratedMW, asset.limitMW);
  if (asset.technologyId === 'battery') return limit;
  const plot = plotOf(cfg, asset.plotId);
  if (isWind(asset.technologyId)) return plot ? Math.min(limit, asset.ratedMW * windShare(state, cfg, plot)) : 0;
  if (asset.technologyId === 'solar') return plot ? Math.min(limit, asset.ratedMW * solarShare(state, cfg, plot)) : 0;
  if (asset.technologyId === 'hydro') return (reservoirOf(state, asset)?.capacityMWh ?? 0) > 0 ? limit : 0;
  const kept = heatFactor(cfg, asset.technologyId, plot);
  return kept < 1 && isHotDrySpell(state, cfg) ? Math.min(limit, asset.ratedMW * kept) : limit;
}

/** Most a station could supply this hour, before storage and water run out. Respects status and the player's limit. */
export function availableMW(state: GameState, cfg: GameConfig, assetId: string): number {
  const asset = state.assets.find((item) => item.id === assetId);
  return asset ? assetAvailableMW(state, cfg, asset) : 0;
}

function reservoirOf(state: GameState, asset: Asset): Reservoir | undefined {
  return state.reservoirs.find((item) => item.id === asset.reservoirId);
}

let remembered: { cfg: GameConfig; inputs: (string | number | null)[]; savingMW: number } | undefined;

/**
 * Today's use of the water rule. It depends only on the fleet and on the level at the end of yesterday, so a
 * saved game continues exactly the same; the remembered answer only avoids repeating the sum every hour.
 */
function savingToday(state: GameState, cfg: GameConfig): number {
  const today = state.hour - state.hour % HOURS_PER_DAY;
  const inputs: (string | number | null)[] = [today];
  let levelMWh = 0;
  for (const asset of state.assets) {
    if (asset.status !== 'operating') continue;
    inputs.push(asset.id, asset.technologyId, asset.plotId, asset.ratedMW, asset.limitMW, asset.retiresAtHour, asset.energyCapacityMWh);
    const water = asset.technologyId === 'hydro' ? reservoirOf(state, asset) : undefined;
    if (!water) continue;
    const level = water.recentLevelsMWh.length > 0 ? water.recentLevelsMWh[water.recentLevelsMWh.length - 1] : water.levelMWh;
    levelMWh += level;
    inputs.push(level, water.capacityMWh, water.annualInflowMWh);
  }
  if (remembered && remembered.cfg === cfg && remembered.inputs.length === inputs.length && remembered.inputs.every((value, i) => value === inputs[i])) {
    return remembered.savingMW;
  }
  const units = state.assets.filter((asset) => asset.status === 'operating').map((asset) => unitOf(state, cfg, { ...asset, retiresAtHour: isFossil(asset.technologyId) ? asset.retiresAtHour : null }));
  const savingMW = waterSavingMW(cfg, levelMWh, outlook(cfg, units, today, 12));
  remembered = { cfg, inputs, savingMW };
  return savingMW;
}

/** Stored energy to hold back for the next day's peaks, in case the wind drops. */
function peakReserveMWh(state: GameState, cfg: GameConfig, firmMW: number): number {
  const { month, hour } = dateOf(state.hour);
  const profile = demandProfile(cfg, month);
  const scale = COLD_DAY * growthFactor(cfg, state.hour) * (inColdSpell(cfg, state.hour) ? cfg.stressEvent.demandFactor : 1);
  let sum = 0;
  for (let ahead = 1; ahead < HOURS_PER_DAY; ahead += 1) sum += Math.max(0, profile[(hour + ahead) % HOURS_PER_DAY] * scale - firmMW);
  return sum;
}

/**
 * Serves one hour of demand (spec §8.2). Changes battery and reservoir levels and each
 * asset's `outputMW` and `chargingMW`. Does not touch money, carbon totals or history.
 */
export function dispatchHour(state: GameState, cfg: GameConfig, demandMW: number): HourResult {
  const result = emptyHour(state.hour);
  result.demandMW = demandMW;
  const { month } = dateOf(state.hour);
  let left = demandMW;
  let spare = 0;

  for (const water of state.reservoirs) {
    const inflow = inflowPerHour(cfg, water.annualInflowMWh, month, state.hour);
    water.levelMWh += inflow;
    result.inflowMWh += inflow;
  }

  // 1. Wind and sun first, then nuclear. Nothing here can be kept for later, except in batteries.
  const dams: { asset: Asset; water: Reservoir; maxMW: number; hoursToFull: number }[] = [];
  const batteries: { asset: Asset; maxMW: number; efficiency: number }[] = [];
  const fossils: { asset: Asset; maxMW: number }[] = [];
  const reactors: { asset: Asset; maxMW: number }[] = [];
  let calmMW = 0;
  /** Stations whose unused output is lost: wind, sun and nuclear. */
  const freeRunning: { asset: Asset; maxMW: number }[] = [];
  const takeFree = (asset: Asset, maxMW: number): void => {
    freeRunning.push({ asset, maxMW });
    asset.outputMW = Math.min(left, maxMW);
    left -= asset.outputMW;
    spare += maxMW - asset.outputMW;
  };
  for (const asset of state.assets) {
    asset.outputMW = 0;
    asset.chargingMW = 0;
    if (asset.status !== 'operating') continue;
    const maxMW = assetAvailableMW(state, cfg, asset);
    if (asset.technologyId === 'hydro') {
      const water = reservoirOf(state, asset);
      if (water) dams.push({ asset, water, maxMW, hoursToFull: (water.capacityMWh - water.levelMWh) / Math.max(TINY, water.annualInflowMWh / HOURS_PER_YEAR) });
    } else if (asset.technologyId === 'battery') {
      batteries.push({ asset, maxMW, efficiency: Math.sqrt(cfg.technologies.battery.roundTripEfficiency) });
    } else if (isFossil(asset.technologyId)) {
      fossils.push({ asset, maxMW });
    } else if (asset.technologyId === 'nuclear_smr') {
      reactors.push({ asset, maxMW });
    } else {
      takeFree(asset, maxMW);
      const plot = isWind(asset.technologyId) ? plotOf(cfg, asset.plotId) : null;
      if (plot) calmMW += Math.min(maxMW, asset.ratedMW * windShareAt(cfg, plot, month, CALM_WIND));
    }
  }
  for (const { asset, maxMW } of reactors) takeFree(asset, maxMW);

  // The dam that would overflow first works first.
  if (dams.length > 1) dams.sort((a, b) => a.hoursToFull - b.hoursToFull);
  if (fossils.length > 1) fossils.sort((a, b) => cfg.technologies[a.asset.technologyId].co2TonnesPerMWh - cfg.technologies[b.asset.technologyId].co2TonnesPerMWh);

  /** Runs the dams for up to `wantedMW` more, within turbines and water. Returns what they gave. */
  const runDams = (wantedMW: number): number => {
    let given = 0;
    for (const { asset, water, maxMW } of dams) {
      const output = Math.max(0, Math.min(wantedMW - given, maxMW - asset.outputMW, water.levelMWh));
      asset.outputMW += output;
      water.levelMWh -= output;
      given += output;
    }
    return given;
  };
  /** Takes up to `budgetMWh` out of the batteries to serve demand. */
  const runBatteries = (budgetMWh: number): void => {
    let budget = budgetMWh;
    for (const { asset, maxMW, efficiency } of batteries) {
      const output = Math.max(0, Math.min(left, maxMW - asset.outputMW, Math.min(asset.storedMWh, budget) * efficiency));
      const taken = Math.min(asset.storedMWh, output / efficiency);
      asset.outputMW += output;
      asset.storedMWh -= taken;
      budget -= taken;
      left -= output;
      result.lossMWh += taken - output;
    }
  };
  /** Fills the batteries with up to `offeredMW`, but not beyond `goalMWh` in all. Returns the power used. */
  const charge = (offeredMW: number, goalMWh: number): number => {
    let used = 0;
    let stored = 0;
    for (const { asset } of batteries) stored += asset.storedMWh;
    for (const { asset, maxMW, efficiency } of batteries) {
      const room = Math.min(asset.energyCapacityMWh - asset.storedMWh, goalMWh - stored) / efficiency;
      const input = Math.max(0, Math.min(offeredMW - used, maxMW - asset.chargingMW, room));
      asset.chargingMW += input;
      asset.storedMWh = Math.min(asset.energyCapacityMWh, asset.storedMWh + input * efficiency);
      stored += input * efficiency;
      used += input;
      result.lossMWh += input * (1 - efficiency);
    }
    return used;
  };

  let storedMWh = 0;
  let reserveMWh = 0;
  if (batteries.length > 0) {
    let firmMW = calmMW;
    let capacity = 0;
    for (const item of batteries) { storedMWh += item.asset.storedMWh; capacity += item.asset.energyCapacityMWh; }
    for (const item of dams) firmMW += Math.min(item.maxMW, item.water.levelMWh);
    for (const item of fossils) firmMW += item.maxMW;
    for (const item of reactors) firmMW += item.maxMW;
    reserveMWh = Math.min(capacity, peakReserveMWh(state, cfg, firmMW) / batteries[0].efficiency);
  }

  let fossilMW = 0;
  if (left > 0) {
    // 2. Dams, holding back only what the water rule wants to save.
    const saving = dams.length > 0 && (fossils.length > 0 || batteries.length > 0) && storedMWh >= reserveMWh - TINY ? savingToday(state, cfg) : 0;
    left -= runDams(Math.max(0, left - saving));
    // 3. Batteries, keeping enough for the next peak.
    runBatteries(Math.max(0, storedMWh - reserveMWh));
    // 4. Fossil plants, cleanest first.
    for (const { asset, maxMW } of fossils) {
      asset.outputMW = Math.min(left, maxMW);
      left -= asset.outputMW;
      fossilMW += asset.outputMW;
      result.co2Tonnes += asset.outputMW * cfg.technologies[asset.technologyId].co2TonnesPerMWh;
    }
    // 5. Use the saved water and the last stored energy rather than let the lights go out.
    left -= runDams(left);
    runBatteries(Infinity);
    if (left < TINY) left = 0;
  }

  // 6. Store spare clean output. If a coming peak needs it, idle turbines top the batteries up too.
  if (batteries.length > 0 && left === 0 && !batteries.some((item) => item.asset.outputMW > 0)) {
    if (spare > 0) {
      const stored = charge(spare, Infinity);
      spare = Math.max(0, spare - stored);
      let toShare = stored;
      for (const { asset, maxMW } of freeRunning) {
        const extra = Math.min(toShare, maxMW - asset.outputMW);
        asset.outputMW += extra;
        toShare -= extra;
      }
    }
    if (fossilMW === 0 && reserveMWh > 0) {
      let idleMW = 0;
      for (const { asset, water, maxMW } of dams) idleMW += Math.max(0, Math.min(maxMW - asset.outputMW, water.levelMWh));
      if (idleMW > 0) runDams(charge(idleMW, reserveMWh));
    }
    for (const { asset } of batteries) result.chargingMW += asset.chargingMW;
  }

  for (const water of state.reservoirs) {
    const spilled = Math.max(0, water.levelMWh - water.capacityMWh);
    water.levelMWh -= spilled;
    result.spilledMWh += spilled;
    if (state.hour % HOURS_PER_DAY === HOURS_PER_DAY - 1) {
      water.recentLevelsMWh.push(water.levelMWh);
      if (water.recentLevelsMWh.length > RECENT_LEVELS) water.recentLevelsMWh.shift();
    }
  }
  for (const asset of state.assets) {
    if (asset.status === 'retired') continue;
    result.byAsset[asset.id] = asset.outputMW;
    result.bySource[asset.technologyId] = (result.bySource[asset.technologyId] ?? 0) + asset.outputMW;
  }
  result.curtailedMW = spare;
  result.servedMW = demandMW - left;
  result.shortMW = left;
  return result;
}
