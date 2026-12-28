/** Plays whole games with scripted players, through the same commands and answers the screens use. */
import type { Command, CommandResult } from '../../src/contract/commands';
import { loadGameConfig, type GameConfig } from '../../src/contract/config';
import type { AnswerTo, Query } from '../../src/contract/queries';
import type { Snapshot } from '../../src/contract/snapshot';
import type { GameState, GoalId, Outcome } from '../../src/contract/state';
import { hourOfMonth, HOURS_PER_YEAR, isMonthStart, monthStart } from '../../src/sim/calendar';
import { advance, answer, createGame, DAM_ID, MAIN_RESERVOIR_ID, runCommand, snapshotOf } from '../../src/sim/engine';

export const cfg = loadGameConfig();
export const SEEDS = Array.from({ length: 20 }, (_, index) => index + 1);
export const YEAR = HOURS_PER_YEAR;

/** All a strategy may use: what is on the screens, and the buttons. The state and the weather to come stay hidden. */
export interface Player {
  see(): Snapshot;
  ask<Q extends Query>(query: Q): AnswerTo<Q>;
  do(command: Command): CommandResult;
}
/** Called at the start of every month while the game is paused. May keep its own memory between calls. */
export type Turn = (player: Player, month: number) => void;
export interface Strategy { name: string; create(): Turn }

export interface RunOptions { config?: GameConfig; years?: number; /** Close every message at each monthly check. */ dismiss?: boolean }

export interface MonthNote {
  hour: number;
  cashUSD: number;
  /** Paid for building since the start. */
  spentUSD: number;
  goals: Record<GoalId, boolean> | null;
  coalMWh: number;
  demandMWh: number;
  shortMWh: number;
  damShare: number;
  batteryMWh: number;
  curtailedMWh: number;
}
export interface Run {
  strategy: string;
  seed: number;
  outcome: Outcome | null;
  years: number;
  hoursShort: number;
  unservedMWh: number;
  /** Lowest level of the valley's own reservoir, as a share. */
  lowestShare: number;
  carbonLeftShare: number;
  alerts: { kind: string; severity: string; hour: number; title: string }[];
  months: MonthNote[];
  commands: { hour: number; command: Command }[];
  firstShortHour: number | null;
  resets: number;
  challenge: { hoursShort: number; unservedMWh: number; demandMWh: number; lowestShare: number; coalMWh: number; worst30DayShare: number };
  finalState: GameState;
}

const FOSSIL = ['coal', 'legacy_coal', 'gas_cc', 'gas_peaker'] as const;

export function playerOf(state: GameState, config: GameConfig): Player {
  return {
    see: () => snapshotOf(state, config, 0, 'balance'),
    ask: <Q extends Query>(query: Q) => answer(state, config, query) as AnswerTo<Q>,
    do: (command) => runCommand(state, config, command),
  };
}

export function play(strategy: Strategy, seed: number, options: RunOptions = {}): Run {
  const config = options.config ?? cfg;
  return playFrom(createGame(config, seed), strategy.name, strategy.create(), options);
}

/** Continues `state` (and changes it) until the game ends or `years` have passed since the start of the game. */
export function playFrom(state: GameState, name: string, turn: Turn, options: RunOptions = {}): Run {
  const config = options.config ?? cfg;
  const end = (options.years ?? 20) * YEAR;
  const player = playerOf(state, config);
  const { stressEvent: event } = config;
  const challengeFrom = hourOfMonth(event.dryStart.year, event.dryStart.month);
  const challengeTo = hourOfMonth(event.coldEnd.year, event.coldEnd.month + 1);
  const run: Run = {
    strategy: name, seed: state.seed, outcome: null, years: 0, hoursShort: 0, unservedMWh: 0, lowestShare: 1, carbonLeftShare: 1,
    alerts: [], months: [], commands: [], firstShortHour: null, resets: 0,
    challenge: { hoursShort: 0, unservedMWh: 0, demandMWh: 0, lowestShare: 1, coalMWh: 0, worst30DayShare: 1 }, finalState: state,
  };
  const seen = new Set<string>();
  let lastId = -1;
  let lastResetHour = state.goals.lastReset?.hour ?? -1;
  let month = 0;
  const dam = state.reservoirs.find((item) => item.id === MAIN_RESERVOIR_ID)!;
  let coalMWh = 0, demandMWh = 0, shortMWh = 0, batteryMWh = 0, curtailedMWh = 0;
  const noteAlerts = (): void => {
    if (state.nextId === lastId) return;
    lastId = state.nextId;
    for (const alert of state.alerts.active) {
      if (seen.has(alert.id)) continue;
      seen.add(alert.id);
      run.alerts.push({ kind: alert.kind.split(':')[0], severity: alert.severity, hour: state.hour, title: alert.title });
    }
  };
  while (state.hour < end && !state.outcome) {
    if (isMonthStart(state.hour)) {
      if (options.dismiss) for (const { id } of [...state.alerts.active]) player.do({ type: 'dismissAlert', alertId: id });
      turn(player, month);
      month += 1;
      noteAlerts();
    }
    advance(state, config, 1);
    noteAlerts();
    const { last } = state;
    let fossil = 0;
    for (const id of FOSSIL) fossil += last.bySource[id] ?? 0;
    coalMWh += fossil; demandMWh += last.demandMW; shortMWh += last.shortMW;
    batteryMWh += last.bySource.battery ?? 0; curtailedMWh += last.curtailedMW;
    const share = dam.levelMWh / dam.capacityMWh;
    const hasDam = state.assets.some((asset) => asset.id === DAM_ID && asset.status !== 'retired');
    if (hasDam) run.lowestShare = Math.min(run.lowestShare, share);
    if (last.shortMW > 0) run.firstShortHour ??= last.hour;
    if (last.hour >= challengeFrom && last.hour < challengeTo) {
      const { challenge } = run;
      if (last.shortMW > 0) challenge.hoursShort += 1;
      challenge.unservedMWh += last.shortMW; challenge.demandMWh += last.demandMW; challenge.coalMWh += fossil;
      if (hasDam) challenge.lowestShare = Math.min(challenge.lowestShare, share);
      if (state.hour % 24 === 0) {
        const { days } = state.reliability;
        const demand = days.reduce((sum, day) => sum + day.demandMWh, 0);
        challenge.worst30DayShare = Math.min(challenge.worst30DayShare, days.reduce((sum, day) => sum + day.servedMWh, 0) / Math.max(1, demand));
      }
    }
    if (isMonthStart(state.hour)) {
      const spentUSD = -state.money.ledger.reduce((sum, item) => sum + (item.lines.building ?? 0), 0);
      run.months.push({ hour: monthStart(state.hour, -1), cashUSD: state.money.cashUSD, spentUSD, goals: state.goals.lastMonth, coalMWh, demandMWh, shortMWh, damShare: share, batteryMWh, curtailedMWh });
      coalMWh = 0; demandMWh = 0; shortMWh = 0; batteryMWh = 0; curtailedMWh = 0;
      const { lastReset } = state.goals;
      if (lastReset && lastReset.hour !== lastResetHour) { run.resets += 1; lastResetHour = lastReset.hour; }
    }
  }
  run.outcome = state.outcome;
  run.years = state.hour / YEAR;
  run.hoursShort = state.reliability.hoursShort;
  run.unservedMWh = state.reliability.totalUnservedMWh;
  run.carbonLeftShare = Math.max(0, 1 - state.carbon.usedTonnes / config.carbonBudgetTonnes);
  run.commands = state.commandLog.filter(({ command }) => command.type !== 'dismissAlert');
  return run;
}

export const playAll = (strategy: Strategy, options: RunOptions = {}, seeds = SEEDS): Run[] => seeds.map((seed) => play(strategy, seed, options));
export const wins = (runs: Run[]): Run[] => runs.filter((run) => run.outcome?.kind === 'won');
export const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0 ? NaN : (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
};

/** A changed copy of the configuration, to try a proposal without touching the files. */
export function changed(change: (config: GameConfig) => void): GameConfig {
  const copy = structuredClone(cfg);
  change(copy);
  return copy;
}
