// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { HistoryReport } from '../../../src/contract/queries';
import type { HistoryRecord } from '../../../src/contract/state';
import { axisTicks, tickText } from '../../../src/ui/charts';
import { PlanPanel } from '../../../src/ui/plan';
import { record, renderWith } from './helpers';

afterEach(cleanup);

const report = (records: HistoryRecord[], unit: HistoryReport['unit'] = 'day', totalUnservedMWh = 0): HistoryReport => ({
  range: 'month', unit, records, totalUnservedMWh, carbonBudgetTonnes: 2_100_000,
});
const POWER = /Power made and needed/;

async function open(history: HistoryReport, tab = 'Last month') {
  const view = renderWith(<PlanPanel />, { history });
  fireEvent.click(screen.getByRole('button', { name: tab }));
  if (history.records.length) await screen.findByRole('slider', { name: POWER });
  return view;
}
const asTable = (title: RegExp) => {
  const button = screen.getAllByRole('button', { name: /^Show as a table:/ }).find((item) => title.test(item.getAttribute('aria-label') ?? ''));
  fireEvent.click(button!);
  return screen.getByRole('table', { name: title });
};

describe('history', () => {
  const day = 24;
  const records = [record(0, day), record(24, day, { shortMWh: 48, servedMWh: 80 * day - 48 }), record(48, day)];

  it('marks a shortage with a triangle and lists it, not by colour alone', async () => {
    const { container } = await open(report(records, 'day', 48));
    expect(container.querySelectorAll('[data-mark="shortage"] path')).toHaveLength(1);
    const list = screen.getByRole('region', { name: 'Shortages' });
    expect(list.textContent).toContain('▲ 2 January, Year 1: 48 MWh not delivered');
    expect(list.textContent).toContain('Not delivered since the start of the game: 48 MWh');
  });

  it('gives the same figures as a table with units, as averages for days', async () => {
    await open(report(records));
    const table = asTable(POWER);
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(
      ['Day', 'Demand (average MW)', 'Coal (average MW)', 'Dam (average MW)', 'Not delivered (MWh)'],
    );
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(rows[2].textContent).toBe('2 January, Year 180 MW30 MW50 MW▲ 48 MWh');
  });

  it('shows plain MW for hours', async () => {
    await open(report([record(0, 1), record(1, 1)], 'hour'), 'Last day');
    const table = asTable(POWER);
    expect(within(table).getByRole('columnheader', { name: 'Demand (MW)' })).toBeTruthy();
    expect(within(table).queryByRole('columnheader', { name: /average/ })).toBeNull();
  });

  it('lets exact values be read with the arrow keys and the step buttons', async () => {
    await open(report(records));
    const chart = screen.getByRole('slider', { name: POWER });
    expect(chart.getAttribute('aria-valuetext')).toBe('3 January, Year 1: Dam 50 MW, Coal 30 MW, Demand 80 MW');
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(chart.getAttribute('aria-valuetext')).toContain('2 January, Year 1');
    expect(chart.getAttribute('aria-valuetext')).toContain('shortage, 48 MWh not delivered');
    fireEvent.keyDown(chart, { key: 'Home' });
    expect(chart.getAttribute('aria-valuenow')).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: /^Later value, Power made/ }));
    expect(chart.getAttribute('aria-valuenow')).toBe('2');
  });

  it('keeps stored energy and carbon on their own charts in their own units', async () => {
    await open(report([record(0, day, { batteryMWh: 120 })]));
    for (const [title, header] of [
      [/reservoir/i, 'Stored in the reservoir (MWh)'], [/batteries/i, 'Stored in batteries (MWh)'], [/Carbon used/, 'Carbon used so far (tonnes)'],
    ] as const) {
      expect(within(asTable(title)).getByRole('columnheader', { name: header })).toBeTruthy();
    }
  });

  it('says so when there is no battery', async () => {
    await open(report(records));
    expect(screen.getByText('You have no battery, so nothing was stored.')).toBeTruthy();
  });

  it('copes with no history at hour 0', async () => {
    await open(report([]));
    expect(await screen.findByText(/Nothing to show yet/)).toBeTruthy();
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it('copes with a single record', async () => {
    const { container } = await open(report([record(0, 1)], 'hour'));
    expect(within(asTable(POWER)).getAllByRole('row')).toHaveLength(2);
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });

  it('copes with all zeros, including a record of no hours', async () => {
    const zero = { demandMWh: 0, servedMWh: 0, peakDemandMW: 0, bySource: {}, reservoirMWh: 0, carbonUsedTonnes: 0 };
    const { container } = await open(report([record(0, day, zero), record(24, 0, zero)]));
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    expect(screen.getByText('✓ No shortages in this time.')).toBeTruthy();
  });

  it('copes with a very long game', async () => {
    const many = Array.from({ length: 1200 }, (_, i) => record(i * 730, 730, { shortMWh: i % 3 ? 0 : 5 }));
    const { container } = await open(report(many, 'month', 2000), 'Since the start');
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    // Axis labels are thinned instead of piling up.
    expect(container.querySelector('svg')!.querySelectorAll('text').length).toBeLessThan(40);
    expect(within(asTable(POWER)).getAllByRole('row')).toHaveLength(1201);
  }, 30_000);
});

describe('axis', () => {
  it('always covers the largest value, also when there is nothing to show', () => {
    expect(axisTicks(0)).toEqual([0, 1]);
    for (const max of [0.3, 7, 96, 100, 120_000, 2_100_000]) expect(axisTicks(max).at(-1)).toBeGreaterThanOrEqual(max);
    expect([tickText(150), tickText(80_000), tickText(1_500_000)]).toEqual(['150', '80K', '1.5M']);
  });
});
