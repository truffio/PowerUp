import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ForecastMonth } from '../../../src/contract/queries';
import type { GameState } from '../../../src/contract/state';
import { hourOfMonth, monthStart } from '../../../src/sim/calendar';
import { alertOf, ask, cfg, COAL_ID, configWith, DAM_ID, DAY, newGame, play, rich, send, YEAR, type Plan } from './helpers';

/** The supply forecast belongs to another part of the game. Here it says whatever a test needs. */
const outlook = vi.hoisted(() => ({ shortMW: (_startHour: number, _without?: string): number => 0 }));
vi.mock('../../../src/sim/physical/forecast', () => ({
  forecastMonths: (state: GameState, _cfg: unknown, options: { withoutAssetId?: string; months?: number } = {}): ForecastMonth[] =>
    Array.from({ length: options.months ?? 24 }, (_, index) => {
      const startHour = monthStart(state.hour, index);
      const shortMW = outlook.shortMW(startHour, options.withoutAssetId);
      return { startHour, peakDemandMW: 110, dependableMW: 110 - shortMW, shortMW };
    }),
}));
beforeEach(() => { outlook.shortMW = () => 0; });

const month = (count: number) => hourOfMonth(1, count + 1);

describe('winning', () => {
  it('takes exactly 12 months in a row with all five goals met', () => {
    const state = play(newGame(), YEAR - 1);
    expect(state.outcome).toBeNull();
    expect(state.goals.monthsInARow).toBe(11);
    play(state, 1);
    expect(state.outcome).toEqual({ kind: 'won', hour: YEAR });
    expect(state.goals).toMatchObject({ monthsInARow: 12, lastMonth: { reliable: true, clean: true, carbon: true, money: true, ready: true } });
  });

  const misses: [string, string, Plan, (state: GameState) => void][] = [
    ['reliable', 'Keep the lights on', { demandMW: 80, shortMW: 1 }, () => {}],
    ['clean', 'Run clean', { byAsset: { [COAL_ID]: 1 } }, () => {}],
    ['money', 'Live within your means', {}, (state) => { state.assets[0].ratedMW = 20_000; rich(state); }],
    ['ready', 'Be ready for next year', {}, () => { outlook.shortMW = () => 5; }],
  ];
  it.each(misses)('starts again when "%s" is missed, and says so', (id, title, plan, change) => {
    const state = play(newGame(), month(3));
    expect(state.goals.monthsInARow).toBe(3);
    change(state);
    play(state, 30 * DAY, plan);
    expect(state.goals).toMatchObject({ monthsInARow: 0, lastReset: { hour: month(4), missed: [id], monthsLost: 3 } });
    expect(state.goals.lastMonth).toMatchObject({ [id]: false });
    expect(alertOf(state, 'goals-lost')?.text).toBe(`"${title}" was missed in April, Year 1, after 3 months in a row.`);
    const report = ask(state, cfg, { type: 'goals' });
    expect(report.reset).toContain(title);
    expect(report.goals.find((goal) => goal.id === id)?.met).toBe(false);
  });

  it('accepts exactly 99% served and 0.01 tonnes per MWh, and nothing worse', () => {
    const results = (plan: Plan) => play(newGame(), month(1), plan).goals.lastMonth;
    expect(results({ demandMW: 100, shortMW: 1 })?.reliable).toBe(true);
    expect(results({ demandMW: 100, shortMW: 1.01 })?.reliable).toBe(false);
    expect(results({ demandMW: 96, byAsset: { [COAL_ID]: 1 } })?.clean).toBe(true);
    expect(results({ demandMW: 95, byAsset: { [COAL_ID]: 1 } })?.clean).toBe(false);
  });
  it('is checked at the end of a month only, and looks 12 months ahead', () => {
    const state = play(newGame(), month(1) - 1);
    expect(state.goals.lastMonth).toBeNull();
    outlook.shortMW = (startHour) => (startHour >= month(13) ? 50 : 0);
    play(state, 1);
    expect(state.goals.lastMonth?.ready).toBe(true);
    play(state, 28 * DAY);
    expect(state.goals.lastMonth?.ready).toBe(false);
  });
  it('cannot be won once lost', () => {
    const state = play(newGame(), YEAR - 1);
    state.carbon.usedTonnes = cfg.carbonBudgetTonnes;
    play(state, 1);
    expect(state.outcome).toEqual({ kind: 'lost', reason: 'carbon', hour: YEAR });
  });
});

describe('goals report', () => {
  it('answers before the first hour and during the first month', () => {
    const start = ask(newGame(), cfg, { type: 'goals' });
    expect(start.goals.map((goal) => goal.id)).toEqual(['reliable', 'clean', 'carbon', 'money', 'ready']);
    expect(start.goals[0].status).toBe('100% of demand met right now');
    expect(start).toMatchObject({ monthsInARow: 0, monthsNeeded: 12, reset: null });
    outlook.shortMW = (_startHour, without) => (without === COAL_ID ? 40 : 0);
    const early = ask(play(newGame(), 3 * DAY, { byAsset: { [COAL_ID]: 40 } }), cfg, { type: 'goals' });
    expect(early.goals[1]).toMatchObject({ met: false, status: '0.48 tonnes of carbon per MWh this month so far' });
    expect(early.nextStep).toBe('Replace the 40 MW that the coal plant makes on average with cleaner supply.');
  });
  it('says to pause or close a fuel station the valley can manage without, and not to build more', () => {
    const state = play(newGame(), 10 * DAY, { byAsset: { [COAL_ID]: 8 } });
    expect(ask(state, cfg, { type: 'goals' }).nextStep).toBe('Your other stations can manage without the coal plant (estimate). Tap it on the map, then pause it or close it.');
    outlook.shortMW = (startHour, without) => (without === COAL_ID && startHour >= month(20) ? 5 : 0);
    expect(ask(state, cfg, { type: 'goals' }).nextStep).toContain('Replace the 8 MW');
    expect(send(state, { type: 'mothball', assetId: COAL_ID }).ok).toBe(true);
    expect(ask(state, cfg, { type: 'goals' }).nextStep).toBe('Keep stations that burn fuel switched off for a whole month.');
  });
  it('shows the last month while the new one is young', () => {
    const state = play(newGame(), month(1), { byAsset: { [COAL_ID]: 40 } });
    play(state, 2 * DAY);
    expect(ask(state, cfg, { type: 'goals' }).goals[1].status).toBe('0.48 tonnes of carbon per MWh last month');
    play(state, 6 * DAY);
    expect(ask(state, cfg, { type: 'goals' }).goals[1].status).toBe('0 tonnes of carbon per MWh this month so far');
  });
  it('names the month and size of an expected shortage', () => {
    outlook.shortMW = (startHour) => (startHour === month(11) ? 9.6 : 0);
    const report = ask(newGame(), cfg, { type: 'goals' });
    expect(report.goals[4]).toMatchObject({ met: false, status: 'Up to 10 MW short in December, Year 1 (estimate)' });
  });
});

describe('losing by carbon', () => {
  const small = configWith((copy) => { copy.carbonBudgetTonnes = 96_000; });
  it('is immediate, at exactly the budget, and warned about at every step', () => {
    const state = newGame(small);
    const titles = new Set<string>();
    let firstDanger = 0;
    // 100 MW of coal makes 96 tonnes an hour, so the budget lasts exactly 1000 hours.
    play(state, 999, (now) => {
      const alert = alertOf(now, 'carbon');
      if (alert) titles.add(alert.title);
      if (alert?.severity === 'danger' && !firstDanger) firstDanger = now.hour;
      return { demandMW: 100, byAsset: { [COAL_ID]: 100 } };
    }, small);
    expect(state.outcome).toBeNull();
    expect(titles.size).toBeGreaterThanOrEqual(1);
    expect(firstDanger).toBeGreaterThan(0);
    expect(firstDanger).toBeLessThan(950);
    play(state, 1, { demandMW: 100, byAsset: { [COAL_ID]: 100 } }, small);
    expect(state.outcome).toEqual({ kind: 'lost', reason: 'carbon', hour: 1000 });
    expect(ask(state, small, { type: 'results' })).toMatchObject({ carbonLeftShare: 0, headline: 'The carbon budget is used up.', reason: 'Burning coal used the last of the 96,000 tonnes.' });
  });
});

describe('losing by shortage', () => {
  /** Runs until the end of the game and returns the hour, and the hour of the first warning. */
  const run = (state: GameState, plan: Plan, limit = 90 * DAY) => {
    let warned: number | null = null;
    play(state, limit, (now) => { if (warned === null && alertOf(now, 'defeat-shortage')) warned = now.hour; return typeof plan === 'function' ? plan(now) : plan; });
    return { lostAt: state.outcome?.kind === 'lost' && state.outcome.reason === 'shortage' ? state.outcome.hour : null, warned };
  };
  it('never happens in the first seven days, even without any electricity', () => {
    const { lostAt, warned } = run(newGame(), { demandMW: 80, shortMW: 80 });
    expect(lostAt).toBe(7 * DAY);
    expect(warned).toBeLessThanOrEqual(2 * DAY);
  });
  it('needs a tenth of 30 days of demand to be missing, also early in the game', () => {
    // Half of demand missing uses up the allowance of three full days in six; then one more day tips it over.
    const state = play(newGame(), 10 * DAY);
    const { lostAt, warned } = run(state, { demandMW: 80, shortMW: 40 });
    expect(lostAt).toBe(17 * DAY);
    expect(warned).toBeLessThan(15 * DAY);
  });
  it('allows exactly 90% over 30 days, and not less', () => {
    expect(run(newGame(), { demandMW: 100, shortMW: 10 }).lostAt).toBeNull();
    expect(run(newGame(), { demandMW: 100, shortMW: 10.01 }).lostAt).toBe(30 * DAY);
  });
  it('forgets shortages after 30 days', () => {
    const state = newGame();
    play(state, 60 * DAY, (now) => ({ demandMW: 80, shortMW: now.hour % (35 * DAY) < 2 * DAY ? 80 : 0 }));
    expect(state.outcome).toBeNull();
  });
  it('gives the margin and the days left', () => {
    const state = play(newGame(), 10 * DAY);
    play(state, 4 * DAY, { demandMW: 80, shortMW: 40 });
    const alert = alertOf(state, 'defeat-shortage');
    expect(alert?.text).toContain('93.3% of demand was met');
    expect(alert?.text).toContain('about 2 days away');
    play(state, 40 * DAY);
    expect(alertOf(state, 'defeat-shortage')).toBeUndefined();
  });
});

describe('losing by cash', () => {
  const broke = () => { const state = play(newGame(), 10 * DAY); state.money.cashUSD = 1; return state; };
  it('comes after exactly 30 days below zero, with a countdown', () => {
    const state = broke();
    play(state, 1);
    expect(state.money.negativeSinceHour).toBe(10 * DAY);
    expect(alertOf(state, 'negative-cash')?.title).toBe('Cash is below zero: 30 days left');
    expect(ask(state, cfg, { type: 'money' }).negative).toEqual({ daysLeft: 30 });
    play(state, 30 * DAY - 2);
    expect(state.outcome).toBeNull();
    expect(ask(state, cfg, { type: 'money' }).negative).toEqual({ daysLeft: 1 });
    play(state, 1);
    expect(state.outcome).toEqual({ kind: 'lost', reason: 'cash', hour: 40 * DAY });
  });
  it('starts counting again after a recovery, even while paused', () => {
    const state = newGame();
    send(state, { type: 'build', plotId: 'south-meadow', technologyId: 'solar', units: 1 });
    state.money.cashUSD = 1;
    play(state, 20 * DAY);
    expect(alertOf(state, 'negative-cash')?.destination).toEqual({ panel: 'project', projectId: 'p1' });
    send(state, { type: 'cancelProject', projectId: 'p1' });
    expect(state.money.negativeSinceHour).toBeNull();
    expect(alertOf(state, 'negative-cash')).toBeUndefined();
  });
  it('warns again shortly before the end, even if the warning was dismissed', () => {
    const state = broke();
    play(state, 19 * DAY);
    send(state, { type: 'dismissAlert', alertId: alertOf(state, 'negative-cash')?.id ?? '' });
    play(state, DAY / 2);
    expect(alertOf(state, 'negative-cash')).toBeUndefined();
    play(state, 2 * DAY);
    expect(alertOf(state, 'negative-cash')?.title).toContain('9 days left');
  });
});

describe('station report', () => {
  it('compares closing with the forecast as it is', () => {
    outlook.shortMW = (startHour, without) => (without === COAL_ID && startHour === month(12) ? 45 : 0);
    const state = play(newGame(), month(2), { byAsset: { [COAL_ID]: 25 } });
    const report = ask(state, cfg, { type: 'station', assetId: COAL_ID });
    expect(report.closing).toEqual({
      costUSD: 5_000_000, worstShortMW: 45, worstHour: month(12),
      text: 'Winter could be up to 45 MW short, worst in January, Year 2 (estimate). Build about 45 MW of supply you can count on first.',
    });
    expect(report.mothball).toMatchObject({ restartDays: 30, worstShortMW: 45 });
    expect(report.mothball.savesUSDPerYear).toBeCloseTo(6_160_000 * 0.7);
    expect(report).toMatchObject({ highestEmitter: true, co2TonnesPerHour: 24 });
    expect(report.yearShare).toBeCloseTo(0.25);
    // February has 28 days.
    expect(report.lastMonthCostUSD).toBeCloseTo(28 * DAY * (6_160_000 / YEAR + 25 * 30.6), -2);
    expect(ask(state, cfg, { type: 'station', assetId: DAM_ID }).closing.text).toContain('no shortage');
  });
  it('says when closing makes no difference to a shortage that is coming anyway', () => {
    outlook.shortMW = () => 12;
    expect(ask(newGame(), cfg, { type: 'station', assetId: COAL_ID }).closing.text).toContain('the same if the coal plant stays open');
  });
});

describe('forecast', () => {
  it('lists what is coming in order, and tests the next 12 months only', () => {
    outlook.shortMW = (startHour) => (startHour === hourOfMonth(3, 12) ? 10 : 0);
    const state = newGame();
    state.hour = hourOfMonth(2, 10);
    rich(state);
    send(state, { type: 'build', plotId: 'south-meadow', technologyId: 'solar', units: 2 });
    send(state, { type: 'retire', assetId: COAL_ID, atHour: hourOfMonth(3, 1) });
    send(state, { type: 'mothball', assetId: DAM_ID });
    send(state, { type: 'reactivate', assetId: DAM_ID });
    const forecast = ask(state, cfg, { type: 'forecast' });
    expect(forecast.months).toHaveLength(24);
    expect(forecast.events.map((event) => event.kind)).toEqual(['restarts', 'closes', 'dry', 'opens', 'cold']);
    expect(forecast.events[2].text).toBe('Rivers bring 40% less water until the end of November.');
    expect(forecast.events[4].title).toBe('Cold winter: up to 10 MW short');
    expect(forecast.reserve).toEqual({ passed: true, worstShortMW: 0, worstHour: null });
    outlook.shortMW = (startHour) => (startHour === hourOfMonth(3, 1) ? 7 : 0);
    expect(ask(state, cfg, { type: 'forecast' }).reserve).toEqual({ passed: false, worstShortMW: 7, worstHour: hourOfMonth(3, 1) });
  });
});

describe('results', () => {
  it('explains a win from what happened', () => {
    const state = newGame();
    send(state, { type: 'build', plotId: 'north-ridge', technologyId: 'onshore_wind', units: 1 });
    state.projects[0].opensAtHour = 1000;
    play(state, 3 * YEAR, (now) => ({ demandMW: 80, byAsset: now.assets[2] ? { [now.assets[2].id]: 20 } : {} }));
    const results = ask(state, cfg, { type: 'results' });
    expect(results).toMatchObject({ outcome: { kind: 'won' }, servedShare: 1, unservedMWh: 0, hours: YEAR, seed: 1 });
    expect(results.buildingUSD).toBeCloseTo(33_384_000, 0);
    expect(results.why.map((item) => item.title)).toEqual(['You started early.', 'You mixed your sources.', 'The lights never went out.']);
    expect(results.why[1].text).toMatch(/came from water and \d+% came from wind/);
    expect(results.mixByYear).toHaveLength(1);
    expect(results.tryNext.length).toBeGreaterThan(0);
  });
  it('explains a shortage by the station that closed', () => {
    const state = play(newGame(), 40 * DAY);
    send(state, { type: 'retire', assetId: COAL_ID, atHour: null });
    play(state, 30 * DAY, { demandMW: 90, shortMW: 45 });
    const results = ask(state, cfg, { type: 'results' });
    expect(results.outcome).toMatchObject({ kind: 'lost', reason: 'shortage' });
    expect(results.why[0].text).toBe('Shortages followed soon after the coal plant closed in February, Year 1.');
    expect(results.why.some((item) => item.title === 'No new station opened.')).toBe(true);
    expect(results.unservedMWh).toBe(state.reliability.totalUnservedMWh);
  });
  it('explains running out of cash', () => {
    const state = newGame();
    send(state, { type: 'build', plotId: 'south-meadow', technologyId: 'solar', units: 3 });
    state.money.cashUSD = 0;
    play(state, 40 * DAY);
    const results = ask(state, cfg, { type: 'results' });
    expect(results).toMatchObject({ headline: 'The money ran out.', outcome: { reason: 'cash' } });
    expect(results.why[0].text).toContain('$58M');
  });
  it('is refused while the game goes on', () => { expect(() => ask(newGame(), cfg, { type: 'results' })).toThrow('not ended'); });
});
