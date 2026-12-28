import { describe, expect, it } from 'vitest';
import type { Command } from '../../src/contract/commands';
import * as real from '../../src/sim/engine';
import { setUp, type Setup } from './helpers';

const send = (game: Setup, command: Command) => game.session.handle({ op: 'send', gameId: null, command });
const alerts = (game: Setup, kind: string) => game.latest()!.alerts.filter((alert) => alert.kind === kind);

/** Without any station the lights go out at once. */
async function inTheDark(speed: 1 | 2 | 3): Promise<Setup> {
  const game = setUp({ engine: real });
  await game.session.handle({ op: 'newGame', seed: 1 });
  for (const assetId of ['dam', 'coal-plant']) await send(game, { type: 'mothball', assetId });
  await game.session.handle({ op: 'setSpeed', speed });
  game.wait(1000);
  return game;
}

describe('a new danger stops time', () => {
  it.each([1, 2, 3] as const)('in the hour in which it appears, at speed %i', async (speed) => {
    const game = await inTheDark(speed);
    expect(game.latest()).toMatchObject({ speed: 0, hour: 1 });
    expect(alerts(game, 'shortage')).toHaveLength(1);
  });

  it('once: after going on, the same danger does not stop time again, but the next one does', async () => {
    const game = await inTheDark(2);
    await game.session.handle({ op: 'setSpeed', speed: 2 });
    game.wait(3000);
    expect(game.latest()!.speed).toBe(0);
    expect(game.latest()!.hour).toBeGreaterThan(24);
    expect(alerts(game, 'defeat-shortage')).toHaveLength(1);
  });

  it('but not when a dismissed one only comes back as a reminder', async () => {
    const game = setUp({ engine: { ...real, advance: (state, config, hours) => {
      const done = real.advance(state, config, hours);
      state.alerts.active = state.alerts.active.filter((alert) => alert.kind === 'shortage');
      return done;
    } } });
    await game.session.handle({ op: 'newGame', seed: 1 });
    await send(game, { type: 'mothball', assetId: 'coal-plant' });
    await send(game, { type: 'setLimit', assetId: 'dam', limitMW: 45 });
    await game.session.handle({ op: 'setSpeed', speed: 1 });
    game.wait(5000);
    expect(game.latest()!.speed).toBe(0);
    const [first] = alerts(game, 'shortage');
    await send(game, { type: 'dismissAlert', alertId: first.id });
    await game.session.handle({ op: 'setSpeed', speed: 2 });
    game.wait(4000);
    const [again] = alerts(game, 'shortage');
    expect(again.id).not.toBe(first.id);
    expect(game.latest()!.speed).toBe(2);
  });

  it('and a warning does not', async () => {
    const game = setUp({ engine: real });
    await game.session.handle({ op: 'newGame', seed: 1 });
    await game.session.handle({ op: 'setSpeed', speed: 3 });
    game.wait(20_000);
    expect(game.latest()!.hour).toBeGreaterThan(2000);
    expect(game.latest()!.speed).toBe(3);
  });
});
