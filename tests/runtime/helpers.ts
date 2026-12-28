import { loadGameConfig } from '../../src/contract/config';
import type { Snapshot } from '../../src/contract/snapshot';
import * as real from '../../src/sim/engine';
import { nextRandom } from '../../src/sim/random';
import { Session, type Engine } from '../../src/runtime/session';
import type { SaveStore } from '../../src/runtime/storage';

export const cfg = loadGameConfig();

/** The real starting game with a tiny simulation: random cash and water each hour, and limits as the only command. */
export const tinyEngine: Engine = {
  createGame: real.createGame,
  snapshotOf: real.snapshotOf,
  advance(state, _cfg, hours) {
    let done = 0;
    while (done < hours && !state.outcome) {
      const draw = nextRandom(state.rng.wind);
      state.rng.wind = draw.state;
      state.money.cashUSD += (draw.value - 0.5) * 1000 * state.assets[0].limitMW;
      state.reservoirs[0].levelMWh = state.reservoirs[0].capacityMWh * draw.value;
      state.hour += 1;
      done += 1;
    }
    return done;
  },
  runCommand(state, _cfg, command) {
    if (command.type !== 'setLimit') return { ok: false, code: 'unknown', message: 'Not in the tiny engine' };
    state.assets[0].limitMW = command.limitMW;
    state.commandLog.push({ hour: state.hour, command });
    return { ok: true };
  },
  answer: (state) => ({ hour: state.hour }) as never,
};
export const endingAt = (hour: number): Engine => ({
  ...tinyEngine,
  advance(state, config, hours) {
    const done = tinyEngine.advance(state, config, Math.min(hours, hour - state.hour));
    if (state.hour >= hour) state.outcome = { kind: 'lost', reason: 'cash', hour: state.hour };
    return done;
  },
});

export function memoryStore(): SaveStore & { data: Map<string, unknown>; puts: string[] } {
  const data = new Map<string, unknown>();
  const puts: string[] = [];
  return {
    data, puts,
    ids: async () => [...data.keys()],
    get: async (id) => structuredClone(data.get(id)),
    put: async (id, value) => { puts.push(id); data.set(id, structuredClone(value)); },
    delete: async (id) => { data.delete(id); },
  };
}

export function setUp({ engine = tinyEngine, store = memoryStore() as SaveStore } = {}) {
  const clock = { ms: 0 };
  const snapshots: (Snapshot | null)[] = [];
  const problems: unknown[] = [];
  let random = 1;
  const session = new Session({
    cfg, engine, store, now: () => clock.ms, wallClock: () => 1_800_000_000_000 + clock.ms,
    random32: () => { random += 1; return random; },
    publish: (snapshot) => { snapshots.push(structuredClone(snapshot)); },
    report: (problem) => { problems.push(problem); },
  });
  return {
    session, clock, snapshots, problems, store,
    latest: () => snapshots.at(-1) ?? null,
    /** Lets real time pass, in steps of `step` milliseconds. */
    wait(ms: number, step = 25) { for (let left = ms; left > 1e-9; left -= step) { clock.ms += Math.min(step, left); session.tick(); } },
    async state() { return JSON.parse((await session.handle({ op: 'exportGame' }) as { text: string }).text).state; },
  };
}
export type Setup = ReturnType<typeof setUp>;
export const setLimit = (limitMW: number) => ({ op: 'send', gameId: null, command: { type: 'setLimit', assetId: 'dam', limitMW } }) as const;
