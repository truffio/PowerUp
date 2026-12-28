import { describe, expect, it } from 'vitest';
import { buildGameConfig, RAW_CONFIG } from '../../../src/contract/config';
import type { GameState, Project } from '../../../src/contract/state';
import { hourOfMonth, monthStart } from '../../../src/sim/calendar';
import { COAL_ID, createGame } from '../../../src/sim/engine';
import { forecastMonths } from '../../../src/sim/physical';
import { add, cfg, coal, dam, game, run, station, YEAR } from './helpers';

const failing = (state: GameState, withoutAssetId?: string, months = 12) => forecastMonths(state, cfg, { withoutAssetId, months }).filter((month) => month.shortMW > 0);

function plan(state: GameState, technologyId: Project['technologyId'], plotId: string, units: number, opensAtHour: number): void {
  state.projects.push({
    id: `p-${plotId}`, technologyId, plotId, name: plotId, units, ratedMW: cfg.technologies[technologyId].unitMW * units,
    startedAtHour: state.hour, opensAtHour, fullPriceUSD: 1, subsidyUSD: 0, paidUSD: 1,
  });
}

describe('supply forecast', () => {
  it('covers 24 months from the current one, and never changes the game', () => {
    const state = game(1, 2, (s) => { add(s, 'battery', 'town-edge', 1); add(s, 'hydro', 'river-gorge', 1); });
    run(state, 40 * 24 + 5);
    const before = structuredClone(state);
    const months = forecastMonths(state, cfg);
    expect(state).toEqual(before);
    expect(months.map((month) => month.startHour)).toEqual(Array.from({ length: 24 }, (_, i) => monthStart(state.hour, i)));
    for (const month of months) {
      expect(month.shortMW).toBeCloseTo(Math.max(0, month.peakDemandMW - month.dependableMW), 6);
      expect(month.peakDemandMW).toBeGreaterThan(50);
    }
    expect(forecastMonths(state, cfg, { months: 3 })).toHaveLength(3);
  });

  it('is quick', () => {
    const state = game(1, 2, (s) => { add(s, 'battery', 'town-edge', 2); add(s, 'onshore_wind', 'north-ridge', 3); add(s, 'solar', 'south-meadow', 4); });
    forecastMonths(state, cfg);
    const start = performance.now();
    for (let i = 0; i < 20; i += 1) forecastMonths(state, cfg);
    expect((performance.now() - start) / 20).toBeLessThan(20);
  });

  it('passes the starting system, and fails it clearly in winter without coal', () => {
    for (const year of [1, 2, 4]) {
      const state = game(1, year);
      expect(failing(state)).toHaveLength(0);
      const months = forecastMonths(state, cfg, { withoutAssetId: COAL_ID, months: 12 });
      expect(Math.max(months[0].shortMW, months[1].shortMW, months[11].shortMW)).toBeGreaterThan(10);
    }
  });

  it('accepts more than one way to run without coal', () => {
    const fleets: ((s: GameState) => void)[] = [
      (s) => { add(s, 'onshore_wind', 'north-ridge', 3); add(s, 'hydro', 'river-gorge', 1); },
      (s) => { add(s, 'onshore_wind', 'north-ridge', 3); add(s, 'onshore_wind', 'east-ridge', 3); add(s, 'solar', 'south-meadow', 4); add(s, 'battery', 'town-edge', 2); },
    ];
    for (const build of fleets) {
      const state = game(1, 5, build);
      expect(failing(state, COAL_ID)).toHaveLength(0);
      coal(state).status = 'retired';
      expect(failing(state)).toHaveLength(0);
      expect(run(state, YEAR).short).toBe(0);
    }
  });

  it('does not count wind and solar at their maximum', () => {
    const plain = forecastMonths(game(1, 5), cfg);
    const state = game(1, 5, (s) => { add(s, 'onshore_wind', 'north-ridge', 3); add(s, 'solar', 'south-meadow', 4); });
    forecastMonths(state, cfg).forEach((month, i) => expect(month.dependableMW - plain[i].dependableMW).toBeLessThan(0.3 * 170));
  });

  it('counts a project from the first full month after it opens', () => {
    const state = game(1, 5);
    plan(state, 'gas_cc', 'riverside-flats', 1, hourOfMonth(5, 4) + 24);
    const months = forecastMonths(state, cfg);
    expect(months[3].dependableMW).toBeLessThan(210);
    expect(months[4].dependableMW).toBeCloseTo(300, 0);
  });

  it('includes planned closures, restarts, paused stations and player limits', () => {
    const state = game(1, 5);
    coal(state).retiresAtHour = hourOfMonth(5, 6);
    let months = forecastMonths(state, cfg);
    expect(months[4].dependableMW).toBeCloseTo(200, 0);
    expect(months[5].dependableMW).toBeLessThan(110);
    coal(state).retiresAtHour = null;
    coal(state).status = 'reactivating';
    coal(state).reactivatesAtHour = hourOfMonth(5, 2);
    months = forecastMonths(state, cfg);
    expect(months[0].dependableMW).toBeLessThan(110);
    expect(months[1].dependableMW).toBeCloseTo(200, 0);
    coal(state).status = 'mothballed';
    expect(forecastMonths(state, cfg)[1].dependableMW).toBeLessThan(110);
    coal(state).status = 'operating';
    coal(state).limitMW = 40;
    expect(forecastMonths(state, cfg)[1].dependableMW).toBeCloseTo(140, 0);
  });

  it('limits batteries by energy, not only by power', () => {
    const build = (units: number) => game(1, 5, (s) => { coal(s).status = 'retired'; dam(s).limitMW = 60; s.reservoirs[0].annualInflowMWh = 1_000_000; add(s, 'battery', 'town-edge', units); });
    const one = forecastMonths(build(1), cfg)[0];
    expect(one.shortMW).toBeGreaterThan(0);
    // One battery has 50 MW, but four hours of energy cannot cover the whole day.
    expect(one.dependableMW).toBeLessThan(one.peakDemandMW - 20);
  });

  it('counts water that runs out, and carries it from month to month', () => {
    const state = game(1, 5, (s) => { coal(s).status = 'retired'; add(s, 'battery', 'town-edge', 2); });
    const full = forecastMonths(state, cfg);
    state.reservoirs[0].levelMWh = 0;
    const empty = forecastMonths(state, cfg);
    expect(empty[0].shortMW).toBeGreaterThan(full[0].shortMW + 20);
    expect(full.some((month) => month.shortMW > 40)).toBe(true);
  });

  it('foresees the announced dry season and cold winter from the configuration', () => {
    const calmRaw = structuredClone(RAW_CONFIG) as { scenarioData: { stressEvent: { inflowFactor: number; demandFactor: number } } };
    calmRaw.scenarioData.stressEvent.inflowFactor = 1;
    calmRaw.scenarioData.stressEvent.demandFactor = 1;
    const calm = buildGameConfig(calmRaw as never);
    const worst = (config: typeof cfg) => {
      const state = createGame(config, 1);
      state.hour = hourOfMonth(3, 3);
      add(state, 'onshore_wind', 'north-ridge', 3, 0.5, config);
      const months = forecastMonths(state, config, { withoutAssetId: COAL_ID, months: 12 });
      return { short: Math.max(...months.map((month) => month.shortMW)), december: months[9].peakDemandMW };
    };
    expect(worst(cfg).short).toBeGreaterThan(worst(calm).short + 5);
    expect(worst(cfg).december / worst(calm).december).toBeCloseTo(1.08, 6);
  });

  it('handles a fleet without any dam', () => {
    const state = game(1, 2, (s) => { add(s, 'nuclear_smr', 'forest-slope', 1); dam(s).status = 'retired'; coal(s).status = 'retired'; });
    expect(failing(state)).toHaveLength(0);
    expect(failing(state, station(state, 'nuclear_smr@forest-slope').id)).toHaveLength(12);
  });
});
