import { describe, expect, it } from 'vitest';
import type { GameState } from '../../../src/contract/state';
import { hourOfMonth } from '../../../src/sim/calendar';
import { availableMW } from '../../../src/sim/physical';
import { add, cfg, coal, dam, game, run, station, step, YEAR } from './helpers';

const EFFICIENCY = Math.sqrt(cfg.technologies.battery.roundTripEfficiency);
const water = (state: GameState) => state.reservoirs.reduce((sum, item) => sum + item.levelMWh, 0);
const stored = (state: GameState) => state.assets.reduce((sum, item) => sum + item.storedMWh, 0);

/** Runs a game and checks the books after every hour. */
function auditedRun(state: GameState, hours: number): { charged: number; discharged: number; lost: number; short: number } {
  const seen = { charged: 0, discharged: 0, lost: 0, short: 0 };
  const worst = { energy: 0, demand: 0, water: 0, battery: 0, co2: 0, limit: 0, lowest: 0, both: 0, sums: 0 };
  for (let i = 0; i < hours; i += 1) {
    const waterBefore = water(state);
    const storedBefore = stored(state);
    const result = step(state);
    let output = 0;
    let discharge = 0;
    let hydro = 0;
    let co2 = 0;
    let bySource = 0;
    for (const value of Object.values(result.bySource)) bySource += value;
    for (const asset of state.assets) {
      output += asset.outputMW;
      co2 += asset.outputMW * cfg.technologies[asset.technologyId].co2TonnesPerMWh;
      if (asset.technologyId === 'hydro') hydro += asset.outputMW;
      if (asset.technologyId === 'battery') { discharge += asset.outputMW; if (asset.outputMW > 0 && asset.chargingMW > 0) worst.both += 1; }
      worst.limit = Math.max(worst.limit, asset.outputMW - asset.limitMW, asset.chargingMW - asset.limitMW, asset.storedMWh - asset.energyCapacityMWh);
      worst.lowest = Math.min(worst.lowest, asset.outputMW, asset.chargingMW, asset.storedMWh);
    }
    for (const item of state.reservoirs) {
      worst.lowest = Math.min(worst.lowest, item.levelMWh);
      worst.limit = Math.max(worst.limit, item.levelMWh - item.capacityMWh, item.recentLevelsMWh.length - 8);
    }
    worst.lowest = Math.min(worst.lowest, result.servedMW, result.shortMW, result.curtailedMW, result.chargingMW, result.lossMWh, result.spilledMWh, result.co2Tonnes);
    worst.energy = Math.max(worst.energy, Math.abs(output - result.servedMW - result.chargingMW));
    worst.demand = Math.max(worst.demand, Math.abs(result.demandMW - result.servedMW - result.shortMW));
    worst.water = Math.max(worst.water, Math.abs(waterBefore + result.inflowMWh - hydro - result.spilledMWh - water(state)));
    worst.battery = Math.max(worst.battery, Math.abs(storedBefore + result.chargingMW - discharge - result.lossMWh - stored(state)));
    worst.co2 = Math.max(worst.co2, Math.abs(co2 - result.co2Tonnes));
    worst.sums = Math.max(worst.sums, Math.abs(bySource - output));
    seen.charged += result.chargingMW;
    seen.discharged += discharge;
    seen.lost += result.lossMWh;
    seen.short += result.shortMW;
  }
  for (const key of ['energy', 'demand', 'water', 'battery', 'co2', 'limit', 'sums'] as const) expect(worst[key], key).toBeLessThan(1e-6);
  expect(worst.lowest, 'nothing negative').toBeGreaterThan(-1e-9);
  expect(worst.both, 'charging and supplying at once').toBe(0);
  return seen;
}

describe('the books balance every hour', () => {
  it('over six years with a varied fleet', () => {
    const state = game(11, 1, (s) => {
      add(s, 'onshore_wind', 'north-ridge', 3);
      add(s, 'onshore_wind', 'east-ridge', 3);
      add(s, 'solar', 'south-meadow', 4);
      add(s, 'solar', 'old-quarry', 3);
      add(s, 'battery', 'town-edge', 1);
      add(s, 'battery', 'forest-slope', 1);
      add(s, 'gas_cc', 'riverside-flats', 1);
      add(s, 'hydro', 'river-gorge', 1).limitMW = 15;
      // Small dams make the batteries and the gas plant work too.
      dam(s).limitMW = 25;
    });
    const seen = auditedRun(state, 6 * YEAR);
    expect(seen.charged).toBeGreaterThan(10_000);
    expect(seen.discharged).toBeGreaterThan(0.8 * seen.charged);
    expect(seen.discharged).toBeLessThan(0.9 * seen.charged);
  });

  it('over three years of shortages without the coal plant', () => {
    const state = game(12, 6, (s) => {
      add(s, 'onshore_wind', 'north-ridge', 2);
      add(s, 'solar', 'old-quarry', 3);
      add(s, 'battery', 'town-edge', 1);
      coal(s).status = 'retired';
    });
    const seen = auditedRun(state, 3 * YEAR);
    expect(seen.short).toBeGreaterThan(0);
    expect(seen.discharged).toBeGreaterThan(0);
    expect(seen.discharged).toBeLessThan(seen.charged);
  });

  it('with a nuclear plant and full batteries', () => {
    const state = game(13, 2, (s) => { add(s, 'nuclear_smr', 'forest-slope', 1); add(s, 'battery', 'town-edge', 1); });
    auditedRun(state, YEAR);
  });
});

describe('dispatch order', () => {
  it('uses wind and sun, then nuclear, then the dam, then the cleanest fossil plant', () => {
    const state = game(1, 2, (s) => {
      add(s, 'onshore_wind', 'north-ridge', 1);
      add(s, 'nuclear_smr', 'forest-slope', 1).limitMW = 50;
      add(s, 'gas_cc', 'riverside-flats', 1);
      add(s, 'gas_peaker', 'old-quarry', 1);
    });
    state.reservoirs[0].levelMWh = state.reservoirs[0].capacityMWh;
    state.hour += 1; // A new day's weather is drawn at midnight.
    const wind = availableMW(state, cfg, 'onshore_wind@north-ridge');
    const low = structuredClone(state);
    expect(step(low, wind + 30).bySource).toMatchObject({ onshore_wind: wind, hydro: 0, gas_cc: 0, legacy_coal: 0 });
    const middle = structuredClone(state);
    expect(step(middle, wind + 150)).toMatchObject({ co2Tonnes: 0, shortMW: 0 });
    const high = structuredClone(state);
    const result = step(high, wind + 50 + 100 + 120);
    expect(result.bySource.gas_cc).toBeCloseTo(100, 6);
    expect(result.bySource.gas_peaker).toBeCloseTo(20, 6);
    expect(result.bySource.legacy_coal).toBe(0);
    expect(result.co2Tonnes).toBeCloseTo(100 * 0.329 + 20 * 0.5, 6);
  });

  it('respects the player limit and status, and records what is missing', () => {
    const state = game(1);
    dam(state).limitMW = 20;
    coal(state).limitMW = 30;
    expect(step(state, 90)).toMatchObject({ servedMW: 50, shortMW: 40 });
    for (const status of ['mothballed', 'reactivating', 'retired'] as const) {
      coal(state).status = status;
      expect(availableMW(state, cfg, coal(state).id)).toBe(0);
      expect(step(state, 90)).toMatchObject({ servedMW: 20, shortMW: 70, co2Tonnes: 0 });
    }
  });

  it('reports clean output nobody can use', () => {
    const state = game(1, 2, (s) => { add(s, 'nuclear_smr', 'forest-slope', 1).limitMW = 200; });
    const result = step(state, 80);
    expect(result.curtailedMW).toBeCloseTo(120, 6);
    expect(result.bySource.nuclear_smr).toBeCloseTo(80, 6);
  });

  it('cuts plants without cooling water by 10% in hot, dry spells', () => {
    const state = game(1, 1, (s) => { add(s, 'gas_cc', 'old-quarry', 1); add(s, 'gas_peaker', 'riverside-flats', 2); add(s, 'nuclear_smr', 'forest-slope', 1); });
    state.hour = hourOfMonth(1, 7) + 1;
    state.weather.cloudiness = 0.1;
    expect(availableMW(state, cfg, 'gas_cc@old-quarry')).toBeCloseTo(90, 9);
    expect(availableMW(state, cfg, 'nuclear_smr@forest-slope')).toBeCloseTo(270, 9);
    expect(availableMW(state, cfg, 'gas_peaker@riverside-flats')).toBe(100);
    expect(availableMW(state, cfg, coal(state).id)).toBe(100);
    state.weather.cloudiness = 0.6;
    expect(availableMW(state, cfg, 'gas_cc@old-quarry')).toBe(100);
  });
});

describe('batteries', () => {
  const calmGame = () => {
    const state = game(1, 1, (s) => { add(s, 'battery', 'town-edge', 1); coal(s).status = 'retired'; dam(s).status = 'mothballed'; });
    return { state, battery: station(state, 'battery@town-edge') };
  };

  it('supply at most their power and stored energy, then nothing', () => {
    const { state, battery } = calmGame();
    battery.storedMWh = 200;
    const outputs = Array.from({ length: 6 }, () => step(state, 80).servedMW);
    expect(outputs.slice(0, 3)).toEqual([50, 50, 50]);
    expect(outputs.reduce((sum, value) => sum + value, 0)).toBeCloseTo(200 * EFFICIENCY, 6);
    expect(outputs[5]).toBe(0);
    expect(battery.storedMWh).toBeCloseTo(0, 9);
  });

  it('charge from spare clean energy within their limits, and lose some of it', () => {
    const { state, battery } = calmGame();
    add(state, 'nuclear_smr', 'forest-slope', 1).limitMW = 60;
    const first = step(state, 40);
    expect(first.chargingMW).toBeCloseTo(20, 9);
    expect(battery.storedMWh).toBeCloseTo(20 * EFFICIENCY, 9);
    expect(first.lossMWh).toBeCloseTo(20 * (1 - EFFICIENCY), 9);
    expect(first.curtailedMW).toBeCloseTo(0, 9);
    station(state, 'nuclear_smr@forest-slope').limitMW = 300;
    for (let i = 0; i < 10; i += 1) expect(step(state, 40).chargingMW).toBeLessThanOrEqual(50);
    expect(battery.storedMWh).toBeCloseTo(200, 6);
    expect(step(state, 40).chargingMW).toBeCloseTo(0, 6);
  });

  it('never charge while a fossil plant runs', () => {
    const state = game(3, 5, (s) => { add(s, 'battery', 'town-edge', 2); add(s, 'onshore_wind', 'north-ridge', 3); coal(s).limitMW = 25; });
    let both = 0;
    let charged = 0;
    run(state, 2 * YEAR, (result) => { charged += result.chargingMW; if (result.chargingMW > 0 && result.co2Tonnes > 0) both += 1; });
    expect(charged).toBeGreaterThan(0);
    expect(both).toBe(0);
  });

  it('are topped up by idle turbines at night to cover peaks above the dam', () => {
    const state = game(4, 5, (s) => { add(s, 'battery', 'town-edge', 1); coal(s).status = 'retired'; });
    state.reservoirs[0].levelMWh = state.reservoirs[0].capacityMWh;
    let peak = 0;
    const totals = run(state, 14 * 24, (result) => { peak = Math.max(peak, result.demandMW); });
    expect(peak).toBeGreaterThan(105);
    expect(totals.short).toBeCloseTo(0, 6);
  });
});

describe('water', () => {
  it('limits the dam: without inflow the level falls and output drops to what is left', () => {
    const state = game(1, 1, (s) => { s.reservoirs[0].annualInflowMWh = 0; s.reservoirs[0].levelMWh = 250; coal(s).status = 'retired'; });
    expect(Array.from({ length: 4 }, () => step(state, 100).servedMW)).toEqual([100, 100, 50, 0]);
    expect(state.reservoirs[0].levelMWh).toBe(0);
  });

  it('spills above the brim and reports it', () => {
    const state = game(1);
    state.reservoirs[0].levelMWh = state.reservoirs[0].capacityMWh;
    const result = step(state, 0);
    expect(result.inflowMWh).toBeGreaterThan(0);
    expect(result.spilledMWh).toBeCloseTo(result.inflowMWh, 9);
    expect(state.reservoirs[0].levelMWh).toBe(state.reservoirs[0].capacityMWh);
  });

  it('brings in the configured yearly amount, and 40% less in the dry season', () => {
    const inflow = (year: number, month: number) => { const state = game(1); state.hour = hourOfMonth(year, month); return step(state, 0).inflowMWh; };
    let total = 0;
    run(game(1), YEAR, (result) => { total += result.inflowMWh; });
    expect(total).toBeCloseTo(cfg.reservoir.annualInflowMWh, 3);
    expect(inflow(3, 8) / inflow(2, 8)).toBeCloseTo(0.6, 9);
    expect(inflow(3, 5) / inflow(2, 5)).toBeCloseTo(1, 9);
  });

  it('runs a second dam from its own reservoir', () => {
    const state = game(1, 2, (s) => { add(s, 'hydro', 'river-gorge', 1, 1); coal(s).status = 'retired'; });
    state.reservoirs[0].levelMWh = 0;
    state.reservoirs[0].annualInflowMWh = 0;
    const result = step(state, 100);
    expect(result.byAsset['hydro@river-gorge']).toBeCloseTo(50, 9);
    expect(result.shortMW).toBeCloseTo(50, 9);
  });

  it('makes nothing from a dam without a river', () => {
    const state = game(1, 1, (s) => { add(s, 'hydro', 'old-quarry', 1); });
    const totals = run(state, 60 * 24);
    expect(station(state, 'hydro@old-quarry').outputMW).toBe(0);
    expect(totals.short).toBe(0);
    expect(state.reservoirs[1].levelMWh).toBe(0);
  });

  it('remembers one level a day, at most eight', () => {
    const state = game(1);
    run(state, 23);
    expect(state.reservoirs[0].recentLevelsMWh).toHaveLength(0);
    step(state);
    expect(state.reservoirs[0].recentLevelsMWh).toEqual([state.reservoirs[0].levelMWh]);
    run(state, 20 * 24);
    expect(state.reservoirs[0].recentLevelsMWh).toHaveLength(8);
  });

  it('saves water with coal, but uses the water rather than let the lights go out', () => {
    const state = game(1, 2);
    state.reservoirs[0].levelMWh = 20_000;
    const saving = step(structuredClone(state), 100);
    expect(saving.bySource.legacy_coal).toBeGreaterThan(20);
    expect(saving.shortMW).toBe(0);
    const peak = step(structuredClone(state), 195);
    expect(peak.shortMW).toBe(0);
  });

  it('burns no coal while the reservoir is about to overflow', () => {
    const state = game(1, 2);
    state.hour = hourOfMonth(2, 5);
    state.reservoirs[0].levelMWh = state.reservoirs[0].capacityMWh * 0.97;
    expect(step(state).co2Tonnes).toBe(0);
  });
});

describe('whole systems', () => {
  it('starting system: no shortage in eight years, little spill, and coal uses up the budget in about eight years', () => {
    for (const seed of [1, 2, 3]) {
      const totals = run(game(seed), 8 * YEAR);
      expect(totals.short).toBe(0);
      expect(totals.lowestWater).toBeGreaterThan(5000);
      expect(totals.spilled).toBeLessThan(0.02 * 8 * cfg.reservoir.annualInflowMWh);
      expect(totals.co2 / cfg.carbonBudgetTonnes).toBeGreaterThan(0.85);
      expect(totals.co2 / cfg.carbonBudgetTonnes).toBeLessThan(1.15);
    }
  });

  it.each([
    ['wind and a second dam', (s: GameState) => { add(s, 'onshore_wind', 'north-ridge', 3); add(s, 'hydro', 'river-gorge', 1); }],
    ['wind, solar and batteries', (s: GameState) => { add(s, 'onshore_wind', 'north-ridge', 3); add(s, 'onshore_wind', 'east-ridge', 3); add(s, 'solar', 'south-meadow', 4); add(s, 'battery', 'town-edge', 2); }],
  ])('%s leaves the coal plant as an unused backup', (_name, build) => {
    for (const seed of [1, 2, 3]) {
      const state = game(seed, 5, build);
      const totals = run(state, 3 * YEAR);
      expect(totals.co2 / totals.demand).toBeLessThan(0.01);
      expect(totals.short).toBe(0);
    }
  });

  it('gives the same result after saving in the middle of a day', () => {
    const build = (s: GameState) => { add(s, 'onshore_wind', 'north-ridge', 1); add(s, 'battery', 'town-edge', 1); };
    const straight = game(5, 2, build);
    run(straight, 40 * 24);
    const state = game(5, 2, build);
    run(state, 10 * 24 + 7);
    const loaded = JSON.parse(JSON.stringify(state)) as GameState;
    // Another game in between must not disturb this one.
    run(game(6, 4), 30);
    run(loaded, 30 * 24 - 7);
    expect(loaded).toEqual(straight);
  });
});
