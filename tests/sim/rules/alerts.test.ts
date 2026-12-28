import { describe, expect, it } from 'vitest';
import type { GameState } from '../../../src/contract/state';
import { hourOfMonth } from '../../../src/sim/calendar';
import { alertOf, ask, cfg, COAL_ID, DAM_ID, DAY, newGame, play, send, station, YEAR } from './helpers';

const COAL = { byAsset: { [COAL_ID]: 30 } };
const dismiss = (state: GameState, kind: string) => send(state, { type: 'dismissAlert', alertId: alertOf(state, kind)?.id ?? 'none' });
const at = (hour: number) => { const state = newGame(); state.hour = hour; state.money.lastFunding = { hour, amountUSD: 1, fullAmountUSD: 1, reliabilityFactor: 1 }; return state; };

describe('shortage alert', () => {
  it('appears once however long the shortage lasts, names the cause and leads to it', () => {
    const state = play(newGame(), 17, COAL);
    send(state, { type: 'mothball', assetId: COAL_ID });
    play(state, 1, { demandMW: 96, shortMW: 14 });
    const first = alertOf(state, 'shortage');
    expect(first).toMatchObject({ severity: 'danger', title: 'Not enough electricity', destination: { panel: 'station', assetId: COAL_ID } });
    expect(first?.text).toBe('Up to 14 MW short since 17:00. Part of the valley is dark. Why: the coal plant is paused and there is too little water for the dam.');
    expect(first?.suggestion).toContain('Restart the coal plant');
    play(state, 30, { demandMW: 96, shortMW: 20 });
    expect(state.alerts.active.filter((alert) => alert.kind === 'shortage')).toHaveLength(1);
    expect(alertOf(state, 'shortage')).toMatchObject({ id: first?.id, sinceHour: first?.sinceHour });
    expect(alertOf(state, 'shortage')?.text).toContain('Up to 20 MW');
  });
  it('stays one alert when shortages flicker, then goes away after a quiet week', () => {
    const state = newGame();
    const ids = new Set<string>();
    play(state, 5 * DAY, (now) => { const alert = alertOf(now, 'shortage'); if (alert) ids.add(alert.id); return { shortMW: now.hour % 3 === 0 ? 5 : 0 }; });
    expect(ids.size).toBe(1);
    expect(alertOf(state, 'shortage')?.title).toBe('The lights are back on');
    play(state, 8 * DAY);
    expect(alertOf(state, 'shortage')).toBeUndefined();
  });
  it('stays away for a while after being dismissed, but a new shortage later is announced', () => {
    const state = play(newGame(), 5, { shortMW: 5 });
    dismiss(state, 'shortage');
    play(state, 2 * DAY, { shortMW: 5 });
    expect(alertOf(state, 'shortage')).toBeUndefined();
    play(state, 2 * DAY, { shortMW: 5 });
    expect(alertOf(state, 'shortage')).toBeDefined();
    dismiss(state, 'shortage');
    play(state, 9 * DAY);
    play(state, 1, { shortMW: 5 });
    expect(alertOf(state, 'shortage')).toBeDefined();
  });
  it.each<[string, (state: GameState) => void, string]>([
    ['a closed station', (state) => { send(state, { type: 'retire', assetId: COAL_ID, atHour: null }); }, 'the coal plant is closed'],
    ['a limit', (state) => { send(state, { type: 'setLimit', assetId: COAL_ID, limitMW: 0 }); }, 'you limited the coal plant'],
    ['weak wind', (state) => { state.assets.push({ ...station(state, DAM_ID), id: 'w', technologyId: 'onshore_wind', reservoirId: null, name: 'North Ridge wind farm', plotId: 'north-ridge' }); }, 'the wind is weak'],
    ['night', (state) => { state.assets.push({ ...station(state, DAM_ID), id: 's', technologyId: 'solar', reservoirId: null, name: 'South Meadow solar farm', plotId: 'south-meadow' }); }, 'solar makes nothing at night'],
    ['an empty battery', (state) => { state.assets.push({ ...station(state, DAM_ID), id: 'b', technologyId: 'battery', reservoirId: null, name: 'Town Edge battery', plotId: 'town-edge' }); }, 'Town Edge battery is empty'],
  ])('names %s as a reason', (_name, change, words) => {
    const state = newGame();
    change(state);
    // The dam runs at its maximum, so water is not the problem.
    play(state, 1, { demandMW: 120, shortMW: 20, byAsset: { [DAM_ID]: 100 } });
    expect(alertOf(state, 'shortage')?.text).toContain(words);
  });
  it('ignores a shortage too small to show', () => { expect(alertOf(play(newGame(), 5, { shortMW: 0.2 }), 'shortage')).toBeUndefined(); });
});

describe('cash, carbon and water', () => {
  it('warns about low cash without flickering', () => {
    const state = newGame();
    state.money.cashUSD = 2_990_000;
    play(state, 1);
    expect(alertOf(state, 'low-cash')).toMatchObject({ severity: 'warning', destination: { panel: 'money' } });
    state.money.cashUSD = 3_500_000;
    play(state, 1);
    expect(alertOf(state, 'low-cash')).toBeDefined();
    state.money.cashUSD = 5_000_000;
    play(state, 1);
    expect(alertOf(state, 'low-cash')).toBeUndefined();
  });
  it('tells once at each configured share of the carbon budget', () => {
    const state = play(newGame(), DAY, COAL);
    const seen: string[] = [];
    for (const left of [0.51, 0.499, 0.49, 0.249, 0.099]) {
      // As if this much had been used long ago, so that the present rate stays the same.
      const more = cfg.carbonBudgetTonnes * (1 - left) - state.carbon.usedTonnes;
      state.carbon.usedTonnes += more;
      for (const record of [...state.history.hours, ...state.history.days]) record.carbonUsedTonnes += more;
      play(state, 1, COAL);
      const alert = alertOf(state, 'carbon');
      seen.push(alert ? alert.title : 'none');
      if (left !== 0.099 && alert) dismiss(state, 'carbon');
    }
    expect(seen).toEqual(['none', 'Less than 50% of the carbon budget is left', 'none', 'Less than 25% of the carbon budget is left', 'The carbon budget is almost used up']);
    expect(alertOf(state, 'carbon')?.text).toMatch(/^207,000 tonnes left\. At the present rate that lasts about/);
    expect(alertOf(state, 'carbon')?.suggestion).toContain('coal plant');
  });
  it('warns about a low reservoir and clears when it recovers', () => {
    const state = newGame();
    state.reservoirs[0].levelMWh = 0.24 * 120_000;
    play(state, 1);
    expect(alertOf(state, 'low-reservoir')).toMatchObject({ destination: { panel: 'station', assetId: DAM_ID } });
    expect(alertOf(state, 'low-reservoir')?.text).toContain('24% full');
    state.reservoirs[0].levelMWh = 0.27 * 120_000;
    play(state, 1);
    expect(alertOf(state, 'low-reservoir')).toBeDefined();
    state.reservoirs[0].levelMWh = 0.31 * 120_000;
    play(state, 1);
    expect(alertOf(state, 'low-reservoir')).toBeUndefined();
  });
});

describe('the dry season and the cold winter', () => {
  const dry = hourOfMonth(3, 6);
  it('is announced exactly 12 months ahead and again when it starts', () => {
    const state = at(hourOfMonth(2, 6) - 1);
    expect(play(state, 0, COAL).alerts.active).toEqual([]);
    state.hour -= 1;
    play(state, 1, COAL);
    expect(alertOf(state, 'dry-season')).toBeUndefined();
    play(state, 1, COAL);
    expect(alertOf(state, 'dry-season')).toMatchObject({ severity: 'info', title: 'Dry season expected from June, Year 3', destination: { panel: 'plan' } });
    dismiss(state, 'dry-season');
    play(state, 60 * DAY, COAL);
    expect(alertOf(state, 'dry-season')).toBeUndefined();
    const start = at(dry - 1);
    play(start, 1, COAL);
    expect(alertOf(start, 'dry-season')?.title).toBe('The dry season has begun');
  });
  it('sums up how the player coped', () => {
    const well = play(at(dry), 274 * DAY, COAL);
    expect(alertOf(well, 'challenge-over')).toMatchObject({ severity: 'good', text: 'The lights stayed on all the way through. The lowest your water got was 75% full.' });
    expect(alertOf(well, 'dry-season')).toBeUndefined();
    expect(alertOf(well, 'cold-winter')).toBeUndefined();
    const badly = play(at(dry), 274 * DAY, (now) => ({ ...COAL, shortMW: now.hour % (10 * DAY) === 0 ? 20 : 0 }));
    expect(alertOf(badly, 'challenge-over')?.text).toMatch(/^You met 99\.9% of demand\. Some homes went dark on \d+ days, and \d+ MWh was not delivered\./);
  });
});

it('every alert has a title, a reason, a suggestion and somewhere to go, and no kind appears twice', () => {
  const state = newGame();
  send(state, { type: 'build', plotId: 'south-meadow', technologyId: 'solar', units: 1 });
  play(state, 4 * YEAR, (now) => {
    const kinds = now.alerts.active.map((alert) => alert.kind);
    if (new Set(kinds).size !== kinds.length) throw new Error(`Twice: ${kinds.join()}`);
    for (const alert of now.alerts.active) if (!alert.title || !alert.text || !alert.suggestion || !alert.destination) throw new Error(`Incomplete: ${alert.kind}`);
    if (kinds.length > 8) throw new Error(`Too many: ${kinds.join()}`);
    return { demandMW: 80, shortMW: now.hour % 50 === 0 ? 10 : 0, byAsset: { [COAL_ID]: 25 } };
  });
  expect(state.hour).toBe(4 * YEAR);
});

describe('history', () => {
  it('keeps a bounded number of hours and days, and every month', () => {
    const state = play(newGame(), 420 * DAY + 5, COAL);
    const { hours, days, months } = state.history;
    expect([hours.length, days.length, months.length]).toEqual([48, 400, 14]);
    expect(days.at(-1)).toMatchObject({ startHour: 420 * DAY, hours: 5 });
    expect(months[1]).toMatchObject({ startHour: 31 * DAY, hours: 28 * DAY, peakDemandMW: 80 });
    expect(months[0].demandMWh).toBe(31 * DAY * 80);
    expect(months[0].bySource).toEqual({ legacy_coal: 31 * DAY * 30, hydro: 31 * DAY * 50 });
    expect(state.assets[0].monthlyMWh).toHaveLength(13);
    expect(state.reliability.days).toHaveLength(30);
  });
  it('answers for a day, a month, a year and all, with whole periods', () => {
    const state = play(newGame(), 420 * DAY + 5, COAL);
    const history = (range: 'day' | 'month' | 'year' | 'all') => ask(state, cfg, { type: 'history', range });
    expect(history('day')).toMatchObject({ unit: 'hour', carbonBudgetTonnes: 2_100_000 });
    expect((['day', 'month', 'year', 'all'] as const).map((range) => history(range).records.length)).toEqual([24, 30, 12, 13]);
    expect(history('month').records.every((record) => record.hours === 24)).toBe(true);
  });
  it('shows what there is at the very beginning', () => {
    expect(ask(newGame(), cfg, { type: 'history', range: 'year' }).records).toEqual([]);
    expect(ask(play(newGame(), 5, COAL), cfg, { type: 'history', range: 'year' }).records).toMatchObject([{ hours: 5 }]);
  });
  it('records energy not delivered', () => {
    const state = play(newGame(), 10, { shortMW: 4 });
    expect(state.reliability).toMatchObject({ totalUnservedMWh: 40, hoursShort: 10, shortSinceHour: 0 });
    play(state, 1);
    expect(state.reliability.shortSinceHour).toBeNull();
    expect(ask(state, cfg, { type: 'history', range: 'day' }).totalUnservedMWh).toBe(40);
  });
});
