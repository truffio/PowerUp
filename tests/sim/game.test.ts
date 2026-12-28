import { describe, expect, it } from 'vitest';
import type { Command } from '../../src/contract/commands';
import { loadGameConfig } from '../../src/contract/config';
import type { GameState } from '../../src/contract/state';
import { advance, createGame, runCommand } from '../../src/sim/engine';

const cfg = loadGameConfig();
const YEAR = 8760;

/** A busy five years using every kind of command. */
const PLAN: [number, Command][] = [
  [0, { type: 'build', plotId: 'north-ridge', technologyId: 'onshore_wind', units: 1 }],
  [3000, { type: 'build', plotId: 'town-edge', technologyId: 'solar', units: 1 }],
  [3500, { type: 'cancelProject', projectId: 'last' }],
  [7000, { type: 'build', plotId: 'old-quarry', technologyId: 'battery', units: 1 }],
  [15_000, { type: 'setLimit', assetId: 'coal-plant', limitMW: 60 }],
  [20_000, { type: 'mothball', assetId: 'coal-plant' }],
  [20_300, { type: 'reactivate', assetId: 'coal-plant' }],
  [22_000, { type: 'setLimit', assetId: 'coal-plant', limitMW: 100 }],
  [30_001, { type: 'build', plotId: 'south-meadow', technologyId: 'solar', units: 2 }],
];
const HOURS = 5 * YEAR;

describe('a command while the game is paused', () => {
  it('is seen at once in the figures, and changes nothing that is counted', () => {
    const state = createGame(cfg, 1);
    advance(state, cfg, 100);
    expect(state.last.byAsset['coal-plant']).toBeGreaterThan(0);
    const counted = () => JSON.stringify([state.hour, state.reservoirs, state.money, state.carbon, state.reliability, state.history, state.rng, state.weather]);
    const before = counted();
    const { demandMW, hour } = state.last;
    expect(runCommand(state, cfg, { type: 'mothball', assetId: 'coal-plant' })).toEqual({ ok: true });
    expect(state.last).toMatchObject({ hour, demandMW, servedMW: demandMW, shortMW: 0, co2Tonnes: 0 });
    expect(state.last.bySource.hydro).toBeCloseTo(demandMW);
    expect(runCommand(state, cfg, { type: 'mothball', assetId: 'dam' })).toEqual({ ok: true });
    expect(state.last).toMatchObject({ servedMW: 0, shortMW: demandMW });
    for (const asset of state.assets) expect(asset.outputMW).toBe(0);
    expect(counted()).toBe(before);
  });
});

function play(batches: () => number, onStep?: (state: GameState) => void, resume = false): GameState {
  let state = createGame(cfg, 7);
  let next = 0;
  while (state.hour < HOURS) {
    while (next < PLAN.length && PLAN[next][0] === state.hour) {
      const command = { ...PLAN[next][1] };
      if (command.type === 'cancelProject') command.projectId = state.projects.at(-1)!.id;
      expect(runCommand(state, cfg, command), JSON.stringify(command)).toEqual({ ok: true });
      next += 1;
    }
    const until = next < PLAN.length ? PLAN[next][0] : HOURS;
    if (advance(state, cfg, Math.min(batches(), until - state.hour)) === 0) throw new Error(`Ended early: ${JSON.stringify(state.outcome)}`);
    onStep?.(state);
    if (resume && state.hour % 700 < 24) state = JSON.parse(JSON.stringify(state)) as GameState;
  }
  return state;
}

describe('a whole game', () => {
  it('adds up in every hour: energy, water, batteries, cash and carbon', () => {
    const start = createGame(cfg, 7);
    let carbon = 0;
    let level = start.reservoirs[0].levelMWh;
    let stored = 0;
    const wrong: string[] = [];
    const near = (name: string, a: number, b: number, tolerance: number) => { if (!(Math.abs(a - b) <= tolerance)) wrong.push(`${name}: ${a} and ${b}`); };
    const efficiency = Math.sqrt(cfg.technologies.battery.roundTripEfficiency);
    let hours = 0;
    const end = play(() => 1, (state) => {
      hours += 1;
      const { last } = state;
      const made = Object.values(last.byAsset).reduce((sum, value) => sum + value, 0);
      near('energy', made, last.servedMW + last.chargingMW, 1e-6);
      near('demand', last.demandMW, last.servedMW + last.shortMW, 1e-6);
      for (const [name, value] of Object.entries({ served: last.servedMW, short: last.shortMW, unused: last.curtailedMW, charging: last.chargingMW, spill: last.spilledMWh })) if (value < -1e-9) wrong.push(`${name} is negative`);
      const water = state.reservoirs[0];
      near('water', water.levelMWh, level + last.inflowMWh - last.spilledMWh - (last.byAsset.dam ?? 0), 1e-6);
      level = water.levelMWh;
      const nowStored = state.assets.reduce((sum, asset) => sum + asset.storedMWh, 0);
      near('battery', nowStored, stored + last.chargingMW * efficiency - (last.bySource.battery ?? 0) / efficiency, 1e-6);
      stored = nowStored;
      if (state.carbon.usedTonnes < carbon) wrong.push('carbon went down');
      near('carbon', state.carbon.usedTonnes, carbon + last.co2Tonnes, 1e-6);
      carbon = state.carbon.usedTonnes;
      const ledger = state.money.ledger.reduce((sum, month) => sum + Object.values(month.lines).reduce((a, b) => a + b, 0), cfg.initialCashUSD);
      if (state.hour % 97 === 0) near('cash', state.money.cashUSD, ledger, 0.001);
      if (wrong.length > 5) throw new Error(`Hour ${state.hour}: ${wrong.join('; ')}`);
    });
    expect(wrong).toEqual([]);
    expect(hours).toBe(HOURS);
    expect(end.reliability.totalUnservedMWh).toBeGreaterThanOrEqual(0);
  });

  it('gives the same result for any batch size, and after saving and resuming', () => {
    const expected = play(() => 24);
    let turn = 0;
    expect(play(() => 1)).toEqual(expected);
    expect(play(() => 168)).toEqual(expected);
    expect(play(() => [1, 24, 168, 5][turn++ % 4])).toEqual(expected);
    expect(play(() => 24, undefined, true)).toEqual(expected);
  });
});

describe('doing nothing', () => {
  it('meets all demand, then loses on carbon after about 8 years, with earlier warnings', () => {
    const state = createGame(cfg, 1);
    advance(state, cfg, 7 * YEAR);
    expect(state.reliability.totalUnservedMWh).toBe(0);
    expect(state.alerts.active.some((alert) => alert.kind.includes('carbon'))).toBe(true);
    advance(state, cfg, 3 * YEAR);
    expect(state.outcome).toMatchObject({ kind: 'lost', reason: 'carbon' });
    expect(state.hour / YEAR).toBeGreaterThan(7);
    expect(state.hour / YEAR).toBeLessThan(9);
  });
});
