import { describe, expect, it } from 'vitest';
import { hourOfMonth, quarterStart } from '../../../src/sim/calendar';
import { advance, runCommand } from '../../../src/sim/engine';
import { referenceDemandMWh } from '../../../src/sim/physical/demand';
import { nextFunding } from '../../../src/sim/rules';
import { alertOf, ask, cfg, COAL_ID, configWith, DAM_ID, DAY, ledgerErrors, newGame, play, send, YEAR } from './helpers';

const full = (quarterHour: number) => Math.round(referenceDemandMWh(cfg, quarterHour, quarterStart(quarterHour, 1)) * 100);
const COAL = { byAsset: { [COAL_ID]: 30 } };

describe('government funding', () => {
  it('starts on top of the starting cash, then comes every January, April, July and October', () => {
    const state = newGame();
    expect(state.money.cashUSD).toBe(60_000_000 + full(0));
    expect(state.money.ledger).toMatchObject([{ startHour: 0, openingCashUSD: 60_000_000, lines: { funding: full(0) } }]);
    const paid: number[] = [];
    let last = state.money.lastFunding?.hour;
    while (state.hour < 2 * YEAR) {
      play(state, 1, COAL);
      if (state.money.lastFunding?.hour !== last) { last = state.money.lastFunding?.hour; paid.push(last ?? -1); }
    }
    expect(paid).toEqual([4, 7, 10, 13, 16, 19, 22].map((month) => hourOfMonth(1, month)));
  });
  it('follows demand, which grows, and always tells the next date and amount', () => {
    const state = newGame();
    expect(nextFunding(state, cfg)).toEqual({ hour: 2160, amountUSD: full(2160), fullAmountUSD: full(2160), reliabilityFactor: 1 });
    play(state, 2160, COAL);
    // The payment is due this very hour and has not been made yet.
    expect(nextFunding(state, cfg).hour).toBe(2160);
    const cash = state.money.cashUSD;
    play(state, 1, COAL);
    expect(state.money.lastFunding).toEqual({ hour: 2160, amountUSD: full(2160), fullAmountUSD: full(2160), reliabilityFactor: 1 });
    expect(state.money.cashUSD - cash).toBeGreaterThan(full(2160) - 10_000);
    expect(nextFunding(state, cfg).hour).toBe(hourOfMonth(1, 7));
    expect(full(YEAR)).toBeGreaterThan(full(0) * 1.029);
  });
  it('is reduced by the share not served, with the reason, and the estimate becomes exact', () => {
    const state = newGame();
    play(state, 2160, (now) => ({ demandMW: 80, shortMW: now.hour >= 1000 && now.hour < 1100 ? 40 : 0, ...COAL }));
    const factor = 1 - (100 * 40) / (2160 * 80);
    const estimate = nextFunding(state, cfg);
    expect(estimate.reliabilityFactor).toBeCloseTo(factor, 9);
    play(state, 1, COAL);
    expect(state.money.lastFunding?.amountUSD).toBe(estimate.amountUSD);
    expect(state.money.lastFunding?.amountUSD).toBe(Math.round(full(2160) * estimate.reliabilityFactor));
    expect(alertOf(state, 'funding-reduced')?.text).toContain('2.3% lower');
    // Shortages count once: the next payment is back to normal.
    expect(nextFunding(state, cfg).reliabilityFactor).toBe(1);
  });
  it('estimates a reduction without overreacting early in the quarter', () => {
    const state = play(newGame(), 48, { shortMW: 40 });
    const { reliabilityFactor } = nextFunding(state, cfg);
    expect(reliabilityFactor).toBeLessThan(1);
    expect(reliabilityFactor).toBeGreaterThan(0.98);
    expect(ask(state, cfg, { type: 'money' }).nextFunding.text).toContain('estimate');
  });
  it('is never cut below 75%', () => {
    const state = play(newGame(), 60, {});
    state.reliability.quarter = { demandMWh: 1000, servedMWh: 100 };
    state.hour = 2160;
    expect(nextFunding(state, cfg)).toMatchObject({ reliabilityFactor: 0.75, amountUSD: Math.round(full(2160) * 0.75) });
    expect(ask(state, cfg, { type: 'money' }).nextFunding.text).toContain('never cut by more than 25%');
  });
  it('is more than running costs at the start, so cash grows', () => {
    const state = play(newGame(), 2160, { demandMW: 78, byAsset: { [COAL_ID]: 38 } });
    expect(state.money.cashUSD).toBeGreaterThan(60_000_000);
  });
});

describe('costs', () => {
  it('charges fixed cost by the hour and fuel only for what is made', () => {
    const state = play(newGame(), YEAR / 73, { demandMW: 50, byAsset: { [COAL_ID]: 50 } });
    const { lines } = state.money.ledger[0];
    const hours = YEAR / 73;
    expect(-lines[`run:${COAL_ID}`] / hours).toBeCloseTo(100 * 61_600 / YEAR + 50 * (6.4 + 10 * 2.42), 1);
    expect(-lines[`run:${DAM_ID}`] / hours).toBeCloseTo(100 * 51_300 / YEAR, 1);
  });
  it('adds up exactly over four busy years', () => {
    const state = newGame();
    play(state, 3 * YEAR, (now) => {
      if (now.hour === 500) send(now, { type: 'build', plotId: 'north-ridge', technologyId: 'onshore_wind', units: 1 });
      if (now.hour === 700) send(now, { type: 'build', plotId: 'south-meadow', technologyId: 'solar', units: 1 });
      if (now.hour === 2000) send(now, { type: 'cancelProject', projectId: now.projects[1]?.id ?? '' });
      if (now.hour === 20_000) send(now, { type: 'mothball', assetId: COAL_ID });
      if (now.hour === 21_000) send(now, { type: 'reactivate', assetId: COAL_ID });
      if (now.hour === 25_000) send(now, { type: 'retire', assetId: COAL_ID, atHour: 25_500 });
      return { demandMW: 60 + (now.hour % 24) * 1.7, shortMW: now.hour % 97 === 0 ? 3.3 : 0, byAsset: { [COAL_ID]: now.hour < 20_000 ? 11.37 : 0 } };
    });
    expect(state.hour).toBe(3 * YEAR);
    const keys = new Set(state.money.ledger.flatMap((month) => Object.keys(month.lines)));
    for (const key of ['funding', 'building', 'refund', 'closing', `run:${COAL_ID}`]) expect(keys).toContain(key);
    expect(ledgerErrors(state)).toEqual([]);
    expect(state.money.ledger).toHaveLength(36);
    const all = state.money.ledger.flatMap((month) => Object.values(month.lines)).reduce((sum, amount) => sum + amount, 0);
    expect(60_000_000 + all).toBe(state.money.cashUSD);
  });
});

it('adds up in the real engine too, whatever the weather', () => {
  const state = newGame();
  expect(runCommand(state, cfg, { type: 'build', plotId: 'north-ridge', technologyId: 'onshore_wind', units: 1 }).ok).toBe(true);
  advance(state, cfg, 2 * YEAR);
  expect(ledgerErrors(state)).toEqual([]);
  const made = state.assets.map((asset) => [asset.id, asset.monthlyMWh.at(-1) ?? 0] as const);
  const month = state.history.months.at(-1);
  expect(made.reduce((sum, [, energy]) => sum + energy, 0)).toBeCloseTo(Object.values(month?.bySource ?? {}).reduce((sum, energy) => sum + energy, 0), 3);
});

describe('money report', () => {
  it('covers three calendar months, with lines that add up and clear labels', () => {
    const state = newGame();
    play(state, 100 * DAY, COAL);
    send(state, { type: 'build', plotId: 'south-meadow', technologyId: 'solar', units: 1 });
    const { period, cashUSD } = ask(state, cfg, { type: 'money' });
    expect(period).toMatchObject({ fromHour: hourOfMonth(1, 2), toHour: 100 * DAY, closingUSD: cashUSD });
    expect(period.openingUSD + period.lines.reduce((sum, line) => sum + line.amountUSD, 0)).toBe(period.closingUSD);
    expect(period.lines.map((line) => line.label)).toEqual(['Government funding', 'Coal plant: fuel and upkeep', 'Dam: upkeep', 'Building']);
    expect(period.lines[1].assetId).toBe(COAL_ID);
  });
  it('works before the first hour', () => {
    const { period, negative, savings } = ask(newGame(), cfg, { type: 'money' });
    expect(period).toMatchObject({ fromHour: 0, toHour: 0, openingUSD: 60_000_000 });
    expect(negative).toBeNull();
    expect(savings).toBeNull();
  });
});

describe('carbon', () => {
  it('counts only electricity made from fuel, by station and month, and never falls', () => {
    const state = newGame();
    let before = 0;
    play(state, 60 * DAY, (now) => {
      expect(now.carbon.usedTonnes).toBeGreaterThanOrEqual(before);
      before = now.carbon.usedTonnes;
      return COAL;
    });
    expect(state.carbon.usedTonnes).toBeCloseTo(60 * DAY * 30 * 0.96, 3);
    expect(state.carbon.byAsset).toEqual({ [COAL_ID]: state.carbon.usedTonnes });
    expect(state.carbon.monthly.reduce((sum, month) => sum + month.tonnes, 0)).toBeCloseTo(state.carbon.usedTonnes, 6);
    expect(state.carbon.monthly).toHaveLength(3);
    const used = state.carbon.usedTonnes;
    send(state, { type: 'retire', assetId: COAL_ID, atHour: null });
    play(state, 10 * DAY);
    expect(state.carbon.usedTonnes).toBe(used);
  });
  it('estimates the time left and names the stations', () => {
    const state = play(newGame(), 60 * DAY, COAL);
    const report = ask(state, cfg, { type: 'carbon' });
    const perYear = 30 * 0.96 * YEAR;
    expect(report.usedTonnes + report.leftTonnes).toBeCloseTo(2_100_000, 6);
    expect(report.yearsLeft).toBeCloseTo(report.leftTonnes / perYear, 6);
    expect(report.lastYear.map((item) => item.name)).toEqual(['Coal plant', 'Dam']);
    expect(report.soFar.at(-1)).toEqual({ hour: state.hour, leftTonnes: report.leftTonnes });
    expect(report.ifNothingChanges.at(-1)?.leftTonnes).toBeCloseTo(0, 3);
    expect(report.advice).toContain('coal plant');
  });
  it('has no end date when nothing is emitted', () => {
    const report = ask(play(newGame(), DAY), cfg, { type: 'carbon' });
    expect(report.yearsLeft).toBeNull();
    expect(report.ifNothingChanges.at(-1)?.leftTonnes).toBe(2_100_000);
  });
});

it('uses the configured rates, not fixed numbers', () => {
  const double = configWith((copy) => { copy.funding.usdPerReferenceDemandMWh = 200; });
  expect(newGame(double).money.lastFunding?.amountUSD).toBeCloseTo(2 * full(0), -1);
});
