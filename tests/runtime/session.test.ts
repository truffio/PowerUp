import { describe, expect, it } from 'vitest';
import type { Speed } from '../../src/contract/snapshot';
import * as real from '../../src/sim/engine';
import { nextRandom } from '../../src/sim/random';
import { AUTOSAVE_GAP_MS, MAX_CATCH_UP_MS, type Engine } from '../../src/runtime/session';
import { cfg, endingAt, memoryStore, setLimit, setUp, tinyEngine, type Setup } from './helpers';

const [slow, , fast] = cfg.rules.speedsHoursPerSecond;
const MONTH = 31 * 24;

/** Plays to an exact hour with random speeds and random delays, ending paused. */
async function playTo(game: Setup, hour: number, seed: number) {
  let random = seed;
  const draw = () => { const next = nextRandom(random); random = next.state; return next.value; };
  while ((game.latest()?.hour ?? 0) < hour) {
    const left = hour - (await game.state()).hour;
    if (left <= 0) break;
    const near = left < 120;
    await game.session.handle({ op: 'setSpeed', speed: near ? 1 : (1 + Math.floor(draw() * 3)) as Speed });
    // Close to the target, stop exactly on it: one hour at a time.
    game.wait(near ? 1000 / slow / 2 : 20 + draw() * 600, near ? 1000 : 5 + draw() * 200);
  }
  await game.session.handle({ op: 'setSpeed', speed: 0 });
}

describe('speed', () => {
  it.each([['the real engine', real as Engine], ['the tiny engine', tinyEngine]])('gives the same state for any batch size (%s)', (_name, engine) => {
    const states = [1, 24, 168].map((batch) => {
      const state = engine.createGame(cfg, 5);
      while (state.hour < 168 * 20) engine.advance(state, cfg, batch);
      return state;
    });
    expect(states[1]).toEqual(states[0]);
    expect(states[2]).toEqual(states[0]);
  });

  it('gives the same state whatever the speeds and delays, with commands at the same hours', async () => {
    const results = [];
    for (const seed of [1, 2, 3]) {
      const game = setUp();
      await game.session.handle({ op: 'newGame', seed: 9 });
      await playTo(game, 500, seed);
      await game.session.handle(setLimit(40));
      await playTo(game, 1300, seed + 10);
      results.push(await game.state());
    }
    expect(results[0].hour).toBe(1300);
    expect(results[0].commandLog).toEqual([{ hour: 500, command: setLimit(40).command }]);
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
  });

  it('starts paused and runs at the configured hours per second', async () => {
    const game = setUp();
    await game.session.handle({ op: 'newGame' });
    game.wait(1000);
    expect(game.latest()).toMatchObject({ hour: 0, speed: 0 });
    for (const [index, hours] of cfg.rules.speedsHoursPerSecond.entries()) {
      await game.session.handle({ op: 'newGame' });
      await game.session.handle({ op: 'setSpeed', speed: (index + 1) as Speed });
      game.wait(2000);
      await game.session.handle({ op: 'setSpeed', speed: 0 });
      expect(Math.abs(game.latest()!.hour - hours * 2)).toBeLessThanOrEqual(1);
    }
  });

  it('does not leap ahead after a stall', async () => {
    const game = setUp();
    await game.session.handle({ op: 'newGame' });
    await game.session.handle({ op: 'setSpeed', speed: 3 });
    game.wait(60_000, 60_000);
    expect(game.latest()!.hour).toBeLessThanOrEqual(fast * MAX_CATCH_UP_MS / 1000);
    expect(game.latest()!.hour).toBeGreaterThan(0);
  });

  it('gives up a slow batch, so commands do not wait', async () => {
    const steps: number[] = [];
    const game: Setup = setUp({ engine: { ...tinyEngine, advance: (state, config, hours) => { steps.push(hours); game.clock.ms += 50; return tinyEngine.advance(state, config, hours); } } });
    await game.session.handle({ op: 'newGame' });
    await game.session.handle({ op: 'setSpeed', speed: 3 });
    game.wait(250, 250);
    expect(steps).toHaveLength(1);
    expect(steps[0]).toBeLessThanOrEqual(6);
  });

  it('pauses while the page is hidden and then goes on at the same speed', async () => {
    const game = setUp();
    await game.session.handle({ op: 'newGame' });
    await game.session.handle({ op: 'setSpeed', speed: 2 });
    game.wait(500);
    await game.session.handle({ op: 'setVisible', visible: false });
    const { hour, speed } = game.latest()!;
    expect(speed).toBe(0);
    game.wait(5000);
    expect(game.latest()!.hour).toBe(hour);
    game.clock.ms += 100_000;
    await game.session.handle({ op: 'setVisible', visible: true });
    expect(game.latest()).toMatchObject({ hour, speed: 2 });
    game.wait(500);
    expect(game.latest()!.hour).toBeLessThanOrEqual(hour + 13);
    expect(game.latest()!.hour).toBeGreaterThan(hour);
  });

  it('sends about ten snapshots a second at most, and at once after a change', async () => {
    const game = setUp();
    await game.session.handle({ op: 'newGame' });
    await game.session.handle({ op: 'setSpeed', speed: 3 });
    const before = game.snapshots.length;
    game.wait(5000);
    expect(game.snapshots.length - before).toBeLessThanOrEqual(50);
    expect(game.snapshots.length - before).toBeGreaterThan(30);
    const count = game.snapshots.length;
    await game.session.handle(setLimit(10));
    await game.session.handle(setLimit(20));
    expect(game.snapshots.length).toBe(count + 2);
    expect(game.latest()!.stations[0].limitMW).toBe(20);
  });
});

describe('requests', () => {
  it('take effect in the order sent', async () => {
    const game = setUp();
    await Promise.all([game.session.handle({ op: 'newGame', seed: 1 }), ...[30, 20, 10].map((mw) => game.session.handle(setLimit(mw)))]);
    const { commandLog, assets } = await game.state();
    expect(commandLog.map((entry: { command: { limitMW: number } }) => entry.command.limitMW)).toEqual([30, 20, 10]);
    expect(assets[0].limitMW).toBe(10);
  });

  it('refuses commands meant for another game, without a game, or that make no sense', async () => {
    const game = setUp();
    expect(await game.session.handle(setLimit(1))).toMatchObject({ ok: false, code: 'unknown' });
    await game.session.handle({ op: 'newGame' });
    const old = game.latest()!.gameId;
    await game.session.handle({ op: 'newGame' });
    expect(game.latest()!.gameId).not.toBe(old);
    expect(await game.session.handle({ ...setLimit(1), gameId: old })).toMatchObject({ ok: false });
    expect(await game.session.handle(setLimit(NaN))).toMatchObject({ ok: false });
    expect((await game.state()).commandLog).toEqual([]);
  });

  it('undoes a command that fails halfway', async () => {
    const game = setUp({ engine: { ...tinyEngine, runCommand: (state) => { state.money.cashUSD = 0; throw new Error('bug'); } } });
    await game.session.handle({ op: 'newGame' });
    const before = (await game.state()).money.cashUSD;
    expect(before).toBeGreaterThan(0);
    await expect(game.session.handle(setLimit(1))).rejects.toThrow();
    expect((await game.state()).money.cashUSD).toBe(before);
  });

  it('keeps the last good autosave when the simulation breaks', async () => {
    const store = memoryStore();
    const game = setUp({ store, engine: { ...tinyEngine, advance: (state, config, hours) => { if (state.hour > 100) throw new Error('bug'); return tinyEngine.advance(state, config, hours); } } });
    await game.session.handle({ op: 'newGame' });
    await game.session.handle({ op: 'setSpeed', speed: 2 });
    game.wait(500);
    await game.session.handle({ op: 'setSpeed', speed: 0 });
    const saved = structuredClone(store.data.get('auto'));
    await game.session.handle({ op: 'setSpeed', speed: 3 });
    game.wait(3000);
    expect(game.latest()!.speed).toBe(0);
    await game.session.handle({ op: 'leave' });
    expect(saved).toBeTruthy();
    expect(store.data.get('auto')).toEqual(saved);
  });

  it('chooses a new seed for each game and refuses an impossible one', async () => {
    const game = setUp();
    await game.session.handle({ op: 'newGame' });
    const { seed } = game.latest()!;
    await game.session.handle({ op: 'newGame' });
    expect(game.latest()!.seed).not.toBe(seed);
    await expect(game.session.handle({ op: 'newGame', seed: 1.5 })).rejects.toThrow('whole number');
  });

  it('opens only the last of two games asked for quickly', async () => {
    const game = setUp();
    await game.session.handle({ op: 'newGame', seed: 1 });
    await game.session.handle({ op: 'save', name: 'One' });
    const [save] = await game.session.handle({ op: 'listSaves' }) as { id: string }[];
    const load = game.session.handle({ op: 'load', id: save.id });
    await game.session.handle({ op: 'newGame', seed: 2 });
    expect(await load).toMatchObject({ ok: false });
    expect(game.latest()!.seed).toBe(2);
  });
});

describe('autosave', () => {
  it('happens each month, but not too often at top speed', async () => {
    const store = memoryStore();
    const game = setUp({ store });
    await game.session.handle({ op: 'newGame' });
    await game.session.handle({ op: 'setSpeed', speed: 2 });
    game.wait((MONTH + 24) / 24 * 1000);
    expect(store.puts).toEqual(['auto']);
    expect((store.data.get('auto') as { hour: number }).hour).toBeGreaterThanOrEqual(MONTH);
    expect((store.data.get('auto') as { hour: number }).hour).toBeLessThan(MONTH + 6);
    await game.session.handle({ op: 'setSpeed', speed: 3 });
    const before = store.puts.length;
    game.wait(60_000);
    expect(store.puts.length - before).toBeLessThanOrEqual(60_000 / AUTOSAVE_GAP_MS);
    expect(store.puts.length - before).toBeGreaterThan(10);
  });

  it('happens when pausing, hiding the page and leaving', async () => {
    const store = memoryStore();
    const game = setUp({ store });
    await game.session.handle({ op: 'newGame' });
    const savedHour = () => (store.data.get('auto') as { hour: number } | undefined)?.hour;
    const run = async () => { await game.session.handle({ op: 'setSpeed', speed: 2 }); game.wait(1000); };
    await run();
    await game.session.handle({ op: 'setSpeed', speed: 0 });
    expect(savedHour()).toBe(game.latest()!.hour);
    await run();
    await game.session.handle({ op: 'setVisible', visible: false });
    expect(savedHour()).toBe(game.latest()!.hour);
    await game.session.handle({ op: 'setVisible', visible: true });
    game.wait(1000);
    await game.session.handle({ op: 'leave' });
    expect(game.latest()).toBeNull();
    expect(savedHour()).toBeGreaterThanOrEqual(71);
  });

  it('does not replace an earlier game with one in which nothing happened', async () => {
    const store = memoryStore();
    const game = setUp({ store });
    await game.session.handle({ op: 'newGame', seed: 1 });
    await game.session.handle(setLimit(10));
    await game.session.handle({ op: 'leave' });
    await game.session.handle({ op: 'newGame', seed: 2 });
    await game.session.handle({ op: 'leave' });
    expect((store.data.get('auto') as { state: { seed: number } }).state.seed).toBe(1);
  });

  it('is removed when the game ends, while named saves stay', async () => {
    const store = memoryStore();
    const game = setUp({ store, engine: endingAt(100) });
    await game.session.handle({ op: 'newGame' });
    await game.session.handle({ op: 'setSpeed', speed: 2 });
    game.wait(1000);
    await game.session.handle({ op: 'setSpeed', speed: 0 });
    await game.session.handle({ op: 'save', name: 'Before the end' });
    expect(store.data.has('auto')).toBe(true);
    await game.session.handle({ op: 'setSpeed', speed: 3 });
    game.wait(2000);
    expect(game.latest()).toMatchObject({ hour: 100, speed: 0, outcome: { kind: 'lost' } });
    await game.session.handle({ op: 'setSpeed', speed: 1 });
    expect(game.latest()!.speed).toBe(0);
    await game.session.handle({ op: 'leave' });
    expect(await game.session.handle({ op: 'listSaves' })).toMatchObject([{ name: 'Before the end' }]);
  });
});
