import { loadGameConfig, type GameConfig } from '../../../src/contract/config';
import type { Command } from '../../../src/contract/commands';
import type { Asset, GameState, HourResult } from '../../../src/contract/state';
import { COAL_ID, createGame, DAM_ID } from '../../../src/sim/engine';
import { answerQuery, applyCommand, applyMoneyAndCarbon, recordHour, updateLifecycle, updateProgress } from '../../../src/sim/rules';

export const cfg = loadGameConfig();
export const DAY = 24;
export const YEAR = 8760;
export { COAL_ID, DAM_ID };

/** The real configuration with a few values changed. */
export function configWith(change: (copy: GameConfig) => void): GameConfig {
  const copy = structuredClone(cfg);
  change(copy);
  return copy;
}

export const newGame = (config = cfg): GameState => createGame(config, 1);

export interface Hour { demandMW?: number; shortMW?: number; byAsset?: Record<string, number> }
export type Plan = Hour | ((state: GameState) => Hour);

/** An hour written by hand. What the listed stations do not cover comes from the dam. */
export function hourResult(state: GameState, { demandMW = 80, shortMW = 0, byAsset = {} }: Hour, config = cfg): HourResult {
  const servedMW = demandMW - shortMW;
  const listed = Object.values(byAsset).reduce((sum, output) => sum + output, 0);
  const all: Record<string, number> = { ...byAsset };
  if (listed < servedMW) all[DAM_ID] = (all[DAM_ID] ?? 0) + servedMW - listed;
  const result: HourResult = { hour: state.hour, demandMW, servedMW, shortMW, curtailedMW: 0, chargingMW: 0, bySource: {}, byAsset: all, co2Tonnes: 0, inflowMWh: 0, spilledMWh: 0, lossMWh: 0 };
  for (const asset of state.assets) {
    const output = all[asset.id] ?? 0;
    result.bySource[asset.technologyId] = (result.bySource[asset.technologyId] ?? 0) + output;
    result.co2Tonnes += output * config.technologies[asset.technologyId].co2TonnesPerMWh;
  }
  return result;
}

/** The same order as `stepHour`, with hours written by hand instead of weather and dispatch. */
export function play(state: GameState, hours: number, plan: Plan = {}, config = cfg): GameState {
  for (let i = 0; i < hours && !state.outcome; i += 1) {
    updateLifecycle(state, config);
    const result = hourResult(state, typeof plan === 'function' ? plan(state) : plan, config);
    state.last = result;
    for (const asset of state.assets) asset.outputMW = result.byAsset[asset.id] ?? 0;
    applyMoneyAndCarbon(state, config, result);
    recordHour(state, config, result);
    state.hour += 1;
    updateProgress(state, config);
  }
  return state;
}

export const send = (state: GameState, command: Command, config = cfg) => applyCommand(state, config, command);
export const ask: typeof answerQuery = answerQuery;
export const alertOf = (state: GameState, kind: string) => state.alerts.active.find((alert) => alert.kind === kind);

export function station(state: GameState, id: string): Asset {
  const asset = state.assets.find((item) => item.id === id);
  if (!asset) throw new Error(`No station ${id}`);
  return asset;
}
export const rich = (state: GameState): GameState => { state.money.cashUSD = 5e9; return state; };

/** Fails unless every month's lines add up exactly, and months join without a gap. */
export function ledgerErrors(state: GameState): string[] {
  const errors: string[] = [];
  const { ledger, cashUSD } = state.money;
  ledger.forEach((month, index) => {
    const closing = ledger[index + 1]?.openingCashUSD ?? cashUSD;
    const lines = Object.values(month.lines).reduce((sum, amount) => sum + amount, 0);
    if (month.openingCashUSD + lines !== closing) errors.push(`month ${index}: ${month.openingCashUSD} + ${lines} is not ${closing}`);
  });
  return errors;
}
