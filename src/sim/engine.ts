import type { Command, CommandResult } from '../contract/commands';
import type { GameConfig } from '../contract/config';
import type { Answers, Query } from '../contract/queries';
import { STATE_VERSION, type Asset, type GameState } from '../contract/state';
import { createWeather, dispatchHour, emptyHour, expectedDemandMW, updateWeather } from './physical';
import { answerQuery, applyCommand, startRules } from './rules';
import { stepHour } from './step';
import { tr } from '../contract/language';

export { snapshotOf } from './snapshot';

export const DAM_ID = 'dam';
export const COAL_ID = 'coal-plant';
export const MAIN_RESERVOIR_ID = 'reservoir';

export function createGame(cfg: GameConfig, seed: number): GameState {
  const { weather, rng } = createWeather(cfg, seed);
  const inherited = cfg.initialAssets.map(({ technology, ratedMW }): Asset => ({
    id: technology === 'hydro' ? DAM_ID : technology === 'legacy_coal' ? COAL_ID : `start-${technology}`,
    technologyId: technology,
    name: technology === 'hydro' ? 'Dam' : technology === 'legacy_coal' ? 'Coal plant' : cfg.technologies[technology].label,
    plotId: null, units: 1, ratedMW, limitMW: ratedMW, status: 'operating', openedAtHour: 0,
    reactivatesAtHour: null, retiresAtHour: null, retiredAtHour: null, fullPriceUSD: 0,
    energyCapacityMWh: 0, storedMWh: 0, reservoirId: technology === 'hydro' ? MAIN_RESERVOIR_ID : null,
    outputMW: 0, chargingMW: 0, monthlyMWh: [],
  }));
  const level = cfg.reservoir.capacityMWh * cfg.reservoir.startLevel;
  const state: GameState = {
    version: STATE_VERSION, parameterSet: cfg.parameterSet, scenarioId: cfg.scenarioId, difficultyId: cfg.difficulty.id,
    seed, hour: 0, nextId: 1, rng, weather, assets: inherited, projects: [],
    reservoirs: [{ id: MAIN_RESERVOIR_ID, name: 'Reservoir', capacityMWh: cfg.reservoir.capacityMWh, levelMWh: level, annualInflowMWh: cfg.reservoir.annualInflowMWh, recentLevelsMWh: [] }],
    last: emptyHour(0),
    money: { cashUSD: cfg.initialCashUSD, ledger: [], lastFunding: null, negativeSinceHour: null },
    carbon: { usedTonnes: 0, byAsset: {}, monthly: [] },
    reliability: { days: [], quarter: { demandMWh: 0, servedMWh: 0 }, month: { demandMWh: 0, servedMWh: 0 }, totalUnservedMWh: 0, hoursShort: 0, shortSinceHour: null },
    goals: { monthsInARow: 0, lastMonth: null, lastReset: null },
    history: { hours: [], days: [], months: [] },
    alerts: { active: [], silenced: {}, announced: [] },
    savingsTarget: null, outcome: null, commandLog: [],
  };
  startRules(state, cfg);
  showFirstHour(state, cfg);
  return state;
}

/** Works out the first hour on a copy, so the player sees real figures before time starts. */
function showFirstHour(state: GameState, cfg: GameConfig): void {
  const copy = structuredClone(state);
  updateWeather(copy, cfg);
  state.last = dispatchHour(copy, cfg, expectedDemandMW(cfg, 0) * copy.weather.demandFactor);
  copy.assets.forEach((asset, index) => { state.assets[index].outputMW = asset.outputMW; });
}

/**
 * After a command that changes what a station may give, works out the present hour again on a copy, with the
 * same demand. The figures on screen are then right while the game is paused. Water, stored energy, money and
 * history do not change, and the next hour replaces these figures.
 */
function showCommandAtOnce(state: GameState, cfg: GameConfig): void {
  const { hour, demandMW } = state.last;
  const { assets, reservoirs } = structuredClone({ assets: state.assets, reservoirs: state.reservoirs });
  const copy: GameState = { ...state, hour, assets, reservoirs };
  state.last = dispatchHour(copy, cfg, demandMW);
  assets.forEach(({ outputMW, chargingMW }, index) => { Object.assign(state.assets[index], { outputMW, chargingMW }); });
}

/** Simulates up to `hours` hours and stops early when the game ends. Returns the hours simulated. */
export function advance(state: GameState, cfg: GameConfig, hours: number): number {
  let done = 0;
  while (done < hours && !state.outcome) {
    stepHour(state, cfg);
    done += 1;
  }
  return done;
}

export function runCommand(state: GameState, cfg: GameConfig, command: Command): CommandResult {
  if (state.outcome) return { ok: false, code: 'game_over', message: tr('This game has ended.', 'Cette partie est terminée.') };
  const result = applyCommand(state, cfg, command);
  if (!result.ok) return result;
  if (command.type === 'mothball' || command.type === 'setLimit' || (command.type === 'retire' && command.atHour === null)) showCommandAtOnce(state, cfg);
  state.commandLog.push({ hour: state.hour, command });
  return result;
}

export function answer<Q extends Query>(state: GameState, cfg: GameConfig, query: Q): Answers[Q['type']] {
  return answerQuery(state, cfg, query);
}
