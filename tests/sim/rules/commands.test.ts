import { describe, expect, it } from 'vitest';
import type { Command } from '../../../src/contract/commands';
import { answerQuery } from '../../../src/sim/rules';
import { alertOf, ask, cfg, COAL_ID, DAM_ID, DAY, ledgerErrors, newGame, play, rich, send, station } from './helpers';

const SOLAR: Command = { type: 'build', plotId: 'south-meadow', technologyId: 'solar', units: 2 };

describe('refused commands change nothing and say why', () => {
  const retired = () => { const state = rich(newGame()); send(state, { type: 'retire', assetId: COAL_ID, atHour: null }); return state; };
  const cases: [string, () => ReturnType<typeof newGame>, Command, string][] = [
    ['unknown plot', newGame, { ...SOLAR, plotId: 'moon' }, 'unknown'],
    ['too big', () => rich(newGame()), { ...SOLAR, units: 5 }, 'too_big'],
    ['too big even once', () => rich(newGame()), { type: 'build', plotId: 'south-meadow', technologyId: 'gas_cc', units: 1 }, 'too_big'],
    ['too expensive', newGame, { type: 'build', plotId: 'river-gorge', technologyId: 'hydro', units: 1 }, 'too_expensive'],
    ['occupied', () => { const state = rich(newGame()); send(state, SOLAR); return state; }, { ...SOLAR, units: 1 }, 'occupied'],
    ['unknown project', newGame, { type: 'cancelProject', projectId: 'p99' }, 'unknown'],
    ['unknown station', newGame, { type: 'mothball', assetId: 'a99' }, 'unknown'],
    ['running station restarted', newGame, { type: 'reactivate', assetId: COAL_ID }, 'wrong_state'],
    ['no closing date to undo', newGame, { type: 'keepOpen', assetId: COAL_ID }, 'wrong_state'],
    ['closing date in the past', newGame, { type: 'retire', assetId: COAL_ID, atHour: 0 }, 'wrong_state'],
    ['closing without the cash', () => { const state = newGame(); state.money.cashUSD = 4_999_999; return state; }, { type: 'retire', assetId: COAL_ID, atHour: null }, 'too_expensive'],
    ['closed station restarted', retired, { type: 'reactivate', assetId: COAL_ID }, 'wrong_state'],
    ['closed station closed again', retired, { type: 'retire', assetId: COAL_ID, atHour: null }, 'wrong_state'],
    ['bad limit', newGame, { type: 'setLimit', assetId: COAL_ID, limitMW: Number.NaN }, 'wrong_state'],
    ['target too big', newGame, { type: 'setSavingsTarget', target: { plotId: 'south-meadow', technologyId: 'gas_cc', units: 1 } }, 'too_big'],
    ['target on a used plot', () => { const state = rich(newGame()); send(state, SOLAR); return state; }, { type: 'setSavingsTarget', target: { plotId: 'south-meadow', technologyId: 'battery', units: 1 } }, 'occupied'],
    ['unknown alert', newGame, { type: 'dismissAlert', alertId: 'n99' }, 'unknown'],
  ];
  it.each(cases)('%s', (_name, setUp, command, code) => {
    const state = setUp();
    const before = structuredClone(state);
    const result = send(state, command);
    expect(result).toMatchObject({ ok: false, code });
    expect(!result.ok && result.message.length).toBeGreaterThan(10);
    expect(state).toEqual(before);
  });
});

describe('building', () => {
  it('is paid once, produces nothing until it opens, then is announced', () => {
    const state = newGame();
    const { priceUSD, opensAtHour } = ask(state, cfg, { type: 'quote', plotId: 'south-meadow', technologyId: 'solar', units: 2 });
    const cash = state.money.cashUSD;
    expect(send(state, SOLAR)).toEqual({ ok: true });
    expect(state.money.cashUSD).toBe(cash - priceUSD);
    expect(state.projects).toMatchObject([{ name: 'South Meadow solar farm', units: 2, ratedMW: 40, opensAtHour, paidUSD: priceUSD }]);

    // Some coal, so that the game is not won on the way.
    play(state, opensAtHour, { byAsset: { [COAL_ID]: 30 } });
    expect(state.projects).toHaveLength(1);
    expect(state.assets).toHaveLength(2);
    play(state, 1);
    expect(state.projects).toHaveLength(0);
    const built = state.assets[2];
    expect(built).toMatchObject({ name: 'South Meadow solar farm', plotId: 'south-meadow', openedAtHour: opensAtHour, status: 'operating', limitMW: 40 });
    expect(alertOf(state, `opened:${built.id}`)?.destination).toEqual({ panel: 'station', assetId: built.id });
    expect(send(state, { type: 'cancelProject', projectId: 'p1' })).toMatchObject({ ok: false, code: 'unknown' });
  });
  it('opens batteries empty, and gives a dam its own reservoir', () => {
    const state = rich(newGame());
    send(state, { type: 'build', plotId: 'town-edge', technologyId: 'battery', units: 2 });
    send(state, { type: 'build', plotId: 'river-gorge', technologyId: 'hydro', units: 1 });
    send(state, { type: 'build', plotId: 'south-meadow', technologyId: 'hydro', units: 1 });
    for (const project of state.projects) project.opensAtHour = 1;
    play(state, 2);
    const byPlot = (plotId: string) => state.assets.find((asset) => asset.plotId === plotId);
    const lakeOf = (plotId: string) => state.reservoirs.find((item) => item.id === byPlot(plotId)?.reservoirId);
    expect(byPlot('town-edge')).toMatchObject({ energyCapacityMWh: 400, storedMWh: 0, reservoirId: null });
    expect(lakeOf('river-gorge')).toMatchObject({ capacityMWh: 50_000, levelMWh: 25_000, annualInflowMWh: 210_000 });
    expect(lakeOf('south-meadow')).toMatchObject({ capacityMWh: 0, levelMWh: 0, annualInflowMWh: 0 });
    expect(new Set(state.reservoirs.map((item) => item.id)).size).toBe(3);
  });
});

describe('cancelling', () => {
  it('pays the refund that was shown and frees the plot', () => {
    const state = newGame();
    send(state, SOLAR);
    play(state, 4380);
    const report = ask(state, cfg, { type: 'project', projectId: 'p1' });
    expect(report.progress).toBeCloseTo(0.5);
    expect(report.refundUSD).toBeCloseTo(report.paidUSD * 0.8 * 0.5, -1);
    const cash = state.money.cashUSD;
    expect(send(state, { type: 'cancelProject', projectId: 'p1' }).ok).toBe(true);
    expect(state.money.cashUSD).toBe(cash + report.refundUSD);
    expect(ask(state, cfg, { type: 'quote', plotId: 'south-meadow', technologyId: 'solar', units: 1 }).blocked?.code).not.toBe('occupied');
    expect(ledgerErrors(state)).toEqual([]);
  });
});

describe('running, pausing and closing stations', () => {
  it('limits output, and the rated size means no limit', () => {
    const state = newGame();
    send(state, { type: 'setLimit', assetId: COAL_ID, limitMW: 40 });
    expect(station(state, COAL_ID).limitMW).toBe(40);
    send(state, { type: 'setLimit', assetId: COAL_ID, limitMW: 500 });
    expect(station(state, COAL_ID).limitMW).toBe(100);
  });
  it('costs 30% while paused and restarts after 30 days', () => {
    const state = newGame();
    const costOf = (hours: number) => { const before = state.money.ledger[0].lines[`run:${COAL_ID}`] ?? 0; play(state, hours); return before - state.money.ledger[0].lines[`run:${COAL_ID}`]; };
    const full = costOf(24);
    send(state, { type: 'mothball', assetId: COAL_ID });
    expect(station(state, COAL_ID)).toMatchObject({ status: 'mothballed', outputMW: 0 });
    expect(costOf(24) / full).toBeCloseTo(0.3, 3);
    expect(send(state, { type: 'mothball', assetId: COAL_ID }).ok).toBe(false);
    send(state, { type: 'reactivate', assetId: COAL_ID });
    const restart = state.hour + 30 * DAY;
    expect(station(state, COAL_ID)).toMatchObject({ status: 'reactivating', reactivatesAtHour: restart });
    play(state, 30 * DAY);
    expect(station(state, COAL_ID).status).toBe('reactivating');
    play(state, 1);
    expect(station(state, COAL_ID)).toMatchObject({ status: 'operating', reactivatesAtHour: null });
    expect(alertOf(state, `restarted:${COAL_ID}`)).toBeDefined();
  });
  it('closes the coal plant now for $5M and keeps it for the statistics', () => {
    const state = newGame();
    const cash = state.money.cashUSD;
    send(state, { type: 'retire', assetId: COAL_ID, atHour: null });
    expect(state.money.cashUSD).toBe(cash - 5_000_000);
    expect(station(state, COAL_ID)).toMatchObject({ status: 'retired', retiredAtHour: 0, outputMW: 0 });
    play(state, 24);
    expect(state.money.ledger[0].lines[`run:${COAL_ID}`]).toBeUndefined();
  });
  it('closes on a planned date, unless the player changes their mind', () => {
    const state = newGame();
    send(state, { type: 'retire', assetId: COAL_ID, atHour: 100 });
    send(state, { type: 'keepOpen', assetId: COAL_ID });
    play(state, 101);
    expect(station(state, COAL_ID).status).toBe('operating');
    send(state, { type: 'retire', assetId: COAL_ID, atHour: 200 });
    play(state, 99);
    expect(station(state, COAL_ID).status).toBe('operating');
    play(state, 1);
    expect(station(state, COAL_ID)).toMatchObject({ status: 'retired', retiredAtHour: 200, retiresAtHour: null });
    expect(state.money.ledger[0].lines.closing).toBe(-5_000_000);
    expect(alertOf(state, `closed:${COAL_ID}`)).toBeDefined();
  });
  it('charges 5% of the full price for a built station, frees its plot and removes its lake', () => {
    const state = rich(newGame());
    send(state, { type: 'build', plotId: 'river-gorge', technologyId: 'hydro', units: 1 });
    state.projects[0].opensAtHour = 0;
    play(state, 1);
    const dam = state.assets[2];
    const cash = state.money.cashUSD;
    send(state, { type: 'retire', assetId: dam.id, atHour: null });
    expect(state.money.cashUSD).toBe(cash - 164_000_000 * 0.05);
    expect(state.reservoirs).toHaveLength(1);
    expect(send(state, { type: 'build', plotId: 'river-gorge', technologyId: 'hydro', units: 1 }).ok).toBe(true);
  });
  it('keeps the valley reservoir when the old dam closes', () => {
    const state = rich(newGame());
    send(state, { type: 'retire', assetId: DAM_ID, atHour: null });
    expect(state.reservoirs).toHaveLength(1);
  });
});

describe('savings target', () => {
  const target = { plotId: 'river-gorge', technologyId: 'hydro', units: 1 } as const;
  it('shows progress and a date, tells when it is reached, and buys nothing', () => {
    const state = newGame();
    expect(send(state, { type: 'setSavingsTarget', target }).ok).toBe(true);
    const { savings } = ask(state, cfg, { type: 'money' });
    expect(savings).toMatchObject({ name: 'Dam at River Gorge', priceUSD: 106_600_000, reached: false });
    expect(savings?.toGoUSD).toBe(106_600_000 - state.money.cashUSD);
    expect(savings?.estimatedHour).toBeGreaterThan(0);
    state.money.cashUSD = 106_600_000 + 1e6;
    play(state, 1);
    expect(state.savingsTarget?.reached).toBe(true);
    expect(alertOf(state, 'savings')?.destination).toEqual({ panel: 'build', plotId: 'river-gorge' });
    expect(state.projects).toHaveLength(0);
    expect(state.money.ledger[0].lines.building).toBeUndefined();
    send(state, { type: 'setSavingsTarget', target: null });
    expect(state.savingsTarget).toBeNull();
    expect(alertOf(state, 'savings')).toBeUndefined();
  });
  it('gives an estimated date close to the real one, and none when cash never grows', () => {
    const state = newGame();
    play(state, 24, { byAsset: { [COAL_ID]: 30 } });
    send(state, { type: 'setSavingsTarget', target });
    const estimate = answerQuery(state, cfg, { type: 'money' }).savings?.estimatedHour ?? 0;
    while (!state.savingsTarget?.reached && state.hour < 4 * 8760) play(state, 1, { byAsset: { [COAL_ID]: 30 } });
    expect(Math.abs(state.hour - estimate)).toBeLessThanOrEqual(24);
    const poor = newGame();
    poor.assets[0].ratedMW = 50_000;
    send(poor, { type: 'setSavingsTarget', target });
    expect(answerQuery(poor, cfg, { type: 'money' }).savings?.estimatedHour).toBeNull();
  });
  it('ends when something is built on its plot', () => {
    const state = rich(newGame());
    send(state, { type: 'setSavingsTarget', target });
    send(state, { type: 'build', plotId: 'river-gorge', technologyId: 'solar', units: 1 });
    expect(state.savingsTarget).toBeNull();
  });
});
