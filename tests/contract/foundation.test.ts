import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { loadGameConfig } from '../../src/contract/config';
import { createFakeClient, EXAMPLES } from '../../src/contract/fixtures';
import { dateOf, hourOfMonth, monthStart, quarterStart } from '../../src/sim/calendar';
import { createGame, snapshotOf } from '../../src/sim/engine';
import { expectedDemandMW, referenceDemandMWh } from '../../src/sim/physical/demand';
import { nextNormal, nextRandom } from '../../src/sim/random';

const cfg = loadGameConfig();

describe('calendar', () => {
  it('names dates', () => {
    expect(dateOf(0)).toEqual({ year: 1, month: 1, day: 1, hour: 0, season: 'winter' });
    expect(dateOf(8759)).toEqual({ year: 1, month: 12, day: 31, hour: 23, season: 'winter' });
    expect(dateOf(EXAMPLES.main.hour)).toEqual(EXAMPLES.main.date);
  });
  it('moves by months and quarters across years', () => {
    expect(hourOfMonth(1, 13)).toBe(8760);
    expect(monthStart(8760, -1)).toBe(hourOfMonth(1, 12));
    expect(monthStart(0, -1)).toBe(-31 * 24);
    expect(quarterStart(hourOfMonth(1, 5) + 5)).toBe(hourOfMonth(1, 4));
    expect(quarterStart(hourOfMonth(1, 12), 1)).toBe(8760);
  });
});

describe('demand', () => {
  it('averages the agreed 70 MW in year 1 and grows 3% a year', () => {
    const first = referenceDemandMWh(cfg, 0, 8760);
    expect(first / 8760).toBeCloseTo(70, 0);
    expect(referenceDemandMWh(cfg, 8760, 17520) / first).toBeCloseTo(1.03, 3);
  });
  it('peaks on winter evenings near 110 MW', () => {
    let peak = 0;
    let at = 0;
    for (let hour = 0; hour < 8760; hour += 1) if (expectedDemandMW(cfg, hour) > peak) { peak = expectedDemandMW(cfg, hour); at = hour; }
    expect(peak).toBeGreaterThan(98);
    expect(peak).toBeLessThan(115);
    expect(dateOf(at).season).toBe('winter');
    expect(dateOf(at).hour).toBeGreaterThanOrEqual(17);
  });
});

describe('random numbers', () => {
  it('repeats from the same start and stays in range', () => {
    expect(nextRandom(5)).toEqual(nextRandom(5));
    let state = 1;
    let sum = 0;
    for (let i = 0; i < 5000; i += 1) { const next = nextNormal(state); state = next.state; sum += next.value; }
    expect(Math.abs(sum / 5000)).toBeLessThan(0.05);
  });
});

describe('starting a game', () => {
  it('is plain JSON and shows real figures before time starts', () => {
    const state = createGame(cfg, 1);
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    const snapshot = snapshotOf(state, cfg, 0, 'test');
    expect(snapshot.balance.demandMW).toBeGreaterThan(40);
    expect(snapshot.balance.shortMW).toBe(0);
    expect(Object.keys(snapshot).sort()).toEqual(Object.keys(EXAMPLES.main).sort());
  });
});

describe('example client', () => {
  it('answers every question', async () => {
    const client = createFakeClient('busy');
    for (const type of ['forecast', 'money', 'carbon', 'goals', 'results'] as const) expect(await client.ask({ type })).toBeTruthy();
    expect((await client.ask({ type: 'plotOptions', plotId: 'south-meadow' })).options).toHaveLength(8);
    const wind = await client.ask({ type: 'quote', plotId: 'south-meadow', technologyId: 'onshore_wind', units: 1 });
    expect(Math.round(wind.priceUSD / 1e6)).toBe(35);
  });
});

describe('simulation rules for code', () => {
  it.each(['Math.random()', 'Date.now()', 'window.name', 'Math.sin(1)', '2 ** 0.5'])('lint refuses %s', async (code) => {
    const [report] = await new ESLint().lintText(`export const value = ${code};\n`, { filePath: 'src/sim/example.ts' });
    expect(report.errorCount).toBeGreaterThan(0);
  });
});
