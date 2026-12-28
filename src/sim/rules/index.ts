// STUB owned by T2. Signatures are fixed; split into files as needed and keep exporting them here.
import type { Command, CommandResult } from '../../contract/commands';
import type { GameConfig } from '../../contract/config';
import type { Answers, Query } from '../../contract/queries';
import type { GameState, HourResult } from '../../contract/state';

const notReady = (): never => { throw new Error('Not built yet (T2)'); };

/** First funding payment, ledger and starting goals. Called once by `createGame`. */
export function startRules(_state: GameState, _cfg: GameConfig): void {}
/** Spec §4.1 steps 1 and 2: planned closures, restarts and projects that open at `state.hour`. */
export function updateLifecycle(_state: GameState, _cfg: GameConfig): void {}
/** Step 7: running costs, and any funding due at the start of this hour. Carbon totals too. */
export function applyMoneyAndCarbon(_state: GameState, _cfg: GameConfig, _result: HourResult): void {}
/** Step 8, first part: hour, day and month history, reliability and each asset's monthly output. */
export function recordHour(_state: GameState, _cfg: GameConfig, _result: HourResult): void {}
/** Step 8, after `state.hour` has moved on: monthly goals, victory and defeat, savings target, alerts. */
export function updateProgress(_state: GameState, _cfg: GameConfig): void {}
/** Changes `state` only when accepted. Does not write the command log. */
export function applyCommand(_state: GameState, _cfg: GameConfig, _command: Command): CommandResult { return notReady(); }
export function nextFunding(_state: GameState, _cfg: GameConfig): { hour: number; amountUSD: number; fullAmountUSD: number; reliabilityFactor: number } {
  return { hour: 2160, amountUSD: 0, fullAmountUSD: 0, reliabilityFactor: 1 };
}
export function savingsPrice(_state: GameState, _cfg: GameConfig): number { return 0; }
export function answerQuery<Q extends Query>(_state: GameState, _cfg: GameConfig, _query: Q): Answers[Q['type']] { return notReady(); }
