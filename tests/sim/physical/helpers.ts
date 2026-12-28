import { loadGameConfig, type GameConfig, type TechnologyId } from '../../../src/contract/config';
import type { Asset, GameState, HourResult } from '../../../src/contract/state';
import { COAL_ID, createGame, DAM_ID } from '../../../src/sim/engine';
import { dispatchHour, expectedDemandMW, updateWeather } from '../../../src/sim/physical';

export const cfg = loadGameConfig();
export const YEAR = 8760;

/** Adds an open station without going through the building rules. */
export function add(state: GameState, technologyId: TechnologyId, plotId: string, units: number, waterShare = 0.5, config: GameConfig = cfg): Asset {
  const technology = config.technologies[technologyId];
  const plot = config.plots.find((item) => item.id === plotId)!;
  const id = `${technologyId}@${plotId}`;
  const ratedMW = technology.unitMW * units;
  if (technologyId === 'hydro') {
    const capacityMWh = plot.hydro?.capacityMWh ?? 0;
    state.reservoirs.push({ id: `water@${plotId}`, name: plot.name, capacityMWh, levelMWh: capacityMWh * waterShare, annualInflowMWh: plot.hydro?.annualInflowMWh ?? 0, recentLevelsMWh: [] });
  }
  const asset: Asset = {
    id, technologyId, name: id, plotId, units, ratedMW, limitMW: ratedMW, status: 'operating', openedAtHour: state.hour,
    reactivatesAtHour: null, retiresAtHour: null, retiredAtHour: null, fullPriceUSD: 1,
    energyCapacityMWh: technology.energyMWhPerUnit * units, storedMWh: 0, reservoirId: technologyId === 'hydro' ? `water@${plotId}` : null,
    outputMW: 0, chargingMW: 0, monthlyMWh: [],
  };
  state.assets.push(asset);
  return asset;
}

export const station = (state: GameState, id: string): Asset => state.assets.find((asset) => asset.id === id)!;
export const coal = (state: GameState): Asset => station(state, COAL_ID);
export const dam = (state: GameState): Asset => station(state, DAM_ID);

/** One hour of weather and dispatch only, without the rules. */
export function step(state: GameState, demandMW?: number, config: GameConfig = cfg): HourResult {
  updateWeather(state, config);
  const result = dispatchHour(state, config, demandMW ?? expectedDemandMW(config, state.hour) * state.weather.demandFactor);
  state.last = result;
  state.hour += 1;
  return result;
}

/** A game that starts at the beginning of a year, with chosen stations. */
export function game(seed: number, year = 1, build?: (state: GameState) => void): GameState {
  const state = createGame(cfg, seed);
  state.hour = (year - 1) * YEAR;
  build?.(state);
  return state;
}

export interface Totals { demand: number; short: number; co2: number; spilled: number; lowestWater: number; bySource: Record<string, number> }
export function run(state: GameState, hours: number, each?: (result: HourResult) => void): Totals {
  const totals: Totals = { demand: 0, short: 0, co2: 0, spilled: 0, lowestWater: Infinity, bySource: {} };
  for (let i = 0; i < hours; i += 1) {
    const result = step(state);
    totals.demand += result.demandMW;
    totals.short += result.shortMW;
    totals.co2 += result.co2Tonnes;
    totals.spilled += result.spilledMWh;
    totals.lowestWater = Math.min(totals.lowestWater, state.reservoirs[0].levelMWh);
    for (const [source, output] of Object.entries(result.bySource)) totals.bySource[source] = (totals.bySource[source] ?? 0) + output;
    each?.(result);
  }
  return totals;
}
