// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MoneyReport } from '../../../src/contract/queries';
import { MoneyPanel } from '../../../src/ui/money';
import { ledgerText } from '../../../src/ui/money/ledger';
import { exampleAnswer, renderWith } from './helpers';

afterEach(cleanup);

const value = (text: string) => Number(text.replace('−', '-').replace(/[$,+M]/g, '')) * (text.endsWith('M') ? 1e6 : 1);
const money = async (over: Partial<MoneyReport> = {}, name: 'main' | 'busy' = 'main') => ({ ...(await exampleAnswer({ type: 'money' }, name)), ...over });
const carbon = async () => exampleAnswer({ type: 'carbon' });

describe('money lines', () => {
  it('shows each line and a total that adds up', async () => {
    renderWith(<MoneyPanel />);
    const table = await screen.findByRole('table', { name: /Last three months/ });
    const rows = within(table).getAllByRole('row').map((row) => [row.children[0].textContent, row.children[1].textContent!]);
    expect(rows.map((row) => row[0])).toEqual([
      'Cash at the start', 'Government funding', 'Coal plant: fuel and upkeep', 'Dam: upkeep', 'North Ridge wind farm: upkeep', 'Building',
      'Change in cash (saved)', 'Cash at the end',
    ]);
    const amounts = rows.map((row) => value(row[1]));
    expect(amounts.slice(1, 6).reduce((sum, item) => sum + item, 0)).toBeCloseTo(amounts[6], 3);
    expect(amounts[0] + amounts[6]).toBeCloseTo(amounts[7], 3);
  });

  it('still adds up after rounding, for large, tiny and lopsided amounts', () => {
    const cases = [
      [29_149_999, [14_050_000, -3_449_999, -1_450_001, -350_000, 0]],
      [200_000_000, [54_449_999, -10_449_999, -10_449_999, -10_449_999]],
      [1_000, [1_400, -1_400, -600, 20_499]],
      [-5_000_000, [-150_000, -150_000, -150_000, -150_000]],
      [0, [0, 0]],
      [0, []],
    ] as const;
    for (const [opening, lines] of cases) {
      const closing = lines.reduce<number>((sum, item) => sum + item, opening);
      const text = ledgerText(opening, closing, [...lines]);
      expect(text.lines.reduce((sum, item) => sum + value(item), 0)).toBeCloseTo(value(text.change), 3);
      expect(value(text.opening) + value(text.change)).toBeCloseTo(value(text.closing), 3);
      text.lines.forEach((item, i) => expect(Math.abs(value(item) - lines[i])).toBeLessThanOrEqual(150_000));
    }
  });
});

describe('funding and cash', () => {
  it('shows the next payment and days to go', async () => {
    renderWith(<MoneyPanel />);
    expect(await screen.findByText('1 January, Year 3: about $18M')).toBeTruthy();
    expect(screen.getByText('81 days to go')).toBeTruthy();
    expect(screen.queryByText(/Reduced by/)).toBeNull();
  });

  it('explains a reduced payment: how much and why', async () => {
    const report = await money();
    renderWith(<MoneyPanel />, {
      money: { ...report, nextFunding: { ...report.nextFunding, amountUSD: 17_400_000, reliabilityFactor: 0.97, text: 'Reduced by 3%, because 3% of demand was not met this quarter.' } },
    });
    expect(await screen.findByText('▲ Reduced by $600,000.')).toBeTruthy();
    expect(screen.getByText(/because 3% of demand was not met/)).toBeTruthy();
  });

  it('warns with the days left when cash is below zero', async () => {
    renderWith(<MoneyPanel />, { money: await money({ cashUSD: -2_000_000, negative: { daysLeft: 12 } }) });
    expect((await screen.findByRole('alert')).textContent).toContain('12 days left');
  });
});

describe('savings target', () => {
  const free = async () => (await exampleAnswer({ type: 'plotOptions', plotId: 'east-ridge' }));

  it('is set from a free plot, a technology that fits and a number', async () => {
    const options = await free();
    const { client } = renderWith(<MoneyPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choose a target' }));
    const plots = screen.getByRole('combobox', { name: 'Plot' });
    expect(within(plots).queryByRole('option', { name: 'North Ridge' })).toBeNull();
    fireEvent.change(plots, { target: { value: 'east-ridge' } });
    const what = await screen.findByRole('combobox', { name: 'What to build' });
    const fits = options.options.filter((option) => option.maxUnits >= 1 && option.blocked?.code !== 'too_big');
    expect(within(what).getAllByRole('option')).toHaveLength(fits.length + 1);
    const choice = fits.find((option) => option.maxUnits >= 2)!;
    fireEvent.change(what, { target: { value: choice.technologyId } });
    const more = await screen.findByRole('button', { name: 'One more' });
    await waitFor(() => expect(more).toHaveProperty('disabled', false));
    fireEvent.click(more);
    const save = screen.getByRole('button', { name: 'Save for this' });
    await waitFor(() => expect(save).toHaveProperty('disabled', false));
    fireEvent.click(save);
    await waitFor(() => expect(client.sent).toEqual([
      { type: 'setSavingsTarget', target: { plotId: 'east-ridge', technologyId: choice.technologyId, units: 2 } },
    ]));
    expect(screen.getByText(/Nothing is bought automatically/)).toBeTruthy();
  });

  it('shows progress, the amount to go and an estimated date', async () => {
    renderWith(<MoneyPanel />, {}, 'busy');
    expect(await screen.findByText('Dam at River Gorge, $107M')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('35');
    expect(screen.getByText('35% saved, $69M to go')).toBeTruthy();
    expect(screen.getByText(/At this rate: about .+ \(estimate\)/)).toBeTruthy();
  });

  it('can be changed, starting from the present choice, and cleared', async () => {
    const { client } = renderWith(<MoneyPanel />, {}, 'busy');
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    expect(screen.getByRole('combobox', { name: 'Plot' })).toHaveProperty('value', 'river-gorge');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(client.sent).toEqual([{ type: 'setSavingsTarget', target: null }]));
  });

  it('says when it is reached, and when no date can be estimated', async () => {
    const report = await money({}, 'busy');
    renderWith(<MoneyPanel />, { money: { ...report, savings: { ...report.savings!, reached: true, toGoUSD: 0, progress: 1.2 } } }, 'busy');
    expect(await screen.findByText(/✓ Target reached/)).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
    cleanup();
    renderWith(<MoneyPanel />, { money: { ...report, savings: { ...report.savings!, estimatedHour: null } } }, 'busy');
    expect(await screen.findByText(/No date can be estimated/)).toBeTruthy();
  });

  it('shows the reason when the game refuses', async () => {
    const { client } = renderWith(<MoneyPanel />, {}, 'busy');
    client.send = async () => ({ ok: false, code: 'game_over', message: 'This game has ended.' });
    fireEvent.click(await screen.findByRole('button', { name: 'Clear' }));
    expect((await screen.findByRole('alert')).textContent).toBe('This game has ended.');
  });
});

describe('carbon', () => {
  it('shows what is left, that it never refills, an estimate of time and who emits it', async () => {
    renderWith(<MoneyPanel />);
    const column = await screen.findByRole('region', { name: 'Carbon' });
    await within(column).findByText('It never refills.');
    expect(column.textContent).toContain('1.8 million tonnes of 2.1 million tonnes');
    expect(column.textContent).toContain('Right now: 29 tonnes an hour.');
    expect(column.textContent).toContain('about 9 more years (estimate)');
    expect(column.textContent).toContain('Coal plant200,000 tonnes');
    expect(column.textContent).toContain('If nothing changes (estimate)');
    fireEvent.click(within(column).getByRole('button', { name: /^Show as a table/ }));
    expect(within(column).getByRole('columnheader', { name: 'So far (tonnes left)' })).toBeTruthy();
  });

  it('copes with nothing emitted and nothing to chart', async () => {
    const report = await carbon();
    const { container } = renderWith(<MoneyPanel />, {
      carbon: { ...report, usedTonnes: 0, leftTonnes: report.budgetTonnes, yearsLeft: null, lastYear: [], soFar: [], ifNothingChanges: [] },
    });
    expect(await screen.findByText(/not running down \(estimate\)/)).toBeTruthy();
    expect(screen.getByText('No stations yet.')).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });
});
