import { describe, expect, it } from 'vitest';
import { advance, createGame } from '../../src/sim/engine';
import { cfg, play, playAll, YEAR } from './player';
import { doNothing } from './strategies';

describe('doing nothing', () => {
  it('has no shortage in the first 30 days, in 100 weather patterns', () => {
    for (let seed = 1; seed <= 100; seed += 1) {
      const state = createGame(cfg, seed);
      advance(state, cfg, 30 * 24);
      expect(state.reliability.hoursShort, `seed ${seed}`).toBe(0);
    }
  });

  it('loses on carbon after 7 to 9 years, with no shortage before and at least a year of warning', () => {
    for (const run of playAll(doNothing)) {
      expect(run.outcome).toMatchObject({ kind: 'lost', reason: 'carbon' });
      expect(run.years).toBeGreaterThan(7);
      expect(run.years).toBeLessThan(9);
      expect(run.hoursShort).toBe(0);
      expect(run.alerts.find((alert) => alert.kind === 'carbon')!.hour).toBeLessThan(run.outcome!.hour - YEAR);
    }
  });

  it('goes the same way every time with the same weather', () => {
    expect(play(doNothing, 3, { years: 4 }).finalState).toEqual(play(doNothing, 3, { years: 4 }).finalState);
  });
});
