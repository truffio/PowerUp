import type { GameConfig } from '../contract/config';
import type { GameState } from '../contract/state';
import { dispatchHour, expectedDemandMW, updateWeather } from './physical';
import { applyMoneyAndCarbon, recordHour, updateLifecycle, updateProgress } from './rules';

/** Simulates one hour, in the order of spec §4.1. Changes `state`. */
export function stepHour(state: GameState, cfg: GameConfig): void {
  updateLifecycle(state, cfg);
  updateWeather(state, cfg);
  const demandMW = expectedDemandMW(cfg, state.hour) * state.weather.demandFactor;
  const result = dispatchHour(state, cfg, demandMW);
  state.last = result;
  applyMoneyAndCarbon(state, cfg, result);
  recordHour(state, cfg, result);
  state.hour += 1;
  updateProgress(state, cfg);
}
