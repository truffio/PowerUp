// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ResultsReport } from '../../../src/contract/queries';
import type { DefeatReason } from '../../../src/contract/state';
import { ResultsScreen } from '../../../src/ui/results';
import { exampleAnswer, renderWith } from './helpers';

afterEach(cleanup);

const results = async (over: Partial<ResultsReport> = {}) => ({ ...(await exampleAnswer({ type: 'results' }, 'won')), ...over });

describe('results', () => {
  it('shows a win with its numbers, reasons and the mix by year', async () => {
    renderWith(<ResultsScreen />, {}, 'won');
    expect(await screen.findByRole('heading', { level: 1, name: 'You did it! The valley runs clean.' })).toBeTruthy();
    expect(screen.getByText('✓ You won')).toBeTruthy();
    const page = screen.getByRole('main').textContent;
    for (const text of ['Carbon budget left67%', 'Demand met100%', 'Spent on building$398M', 'Time taken5 years 2 months', 'Why it worked', 'You started early.', 'Try next time']) {
      expect(page).toContain(text);
    }
    fireEvent.click(screen.getByRole('button', { name: /^Show as a table/ }));
    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Wind (MWh)' })).toBeTruthy();
    expect(within(table).getAllByRole('row')).toHaveLength(7);
  });

  it.each<[DefeatReason, string, string]>([
    ['carbon', 'the carbon budget ran out', 'The carbon budget is used up.'],
    ['shortage', 'too much of the town went without power', 'The town was in the dark too long.'],
    ['cash', 'the money ran out', 'There is no money left.'],
  ])('states a defeat by %s plainly', async (reason, words, headline) => {
    renderWith(<ResultsScreen />, {
      results: await results({ outcome: { kind: 'lost', reason, hour: 9000 }, headline, reason: 'This is why.', servedShare: 0.9996, unservedMWh: 40 }),
    }, 'lost');
    expect(await screen.findByRole('heading', { level: 1, name: headline })).toBeTruthy();
    expect(screen.getByText(`✗ Game over: ${words}`)).toBeTruthy();
    expect(screen.getByText(/This is why\./)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Why it ended' })).toBeTruthy();
    // Almost all demand is never shown as all of it.
    expect(screen.getByRole('main').textContent).toContain('Demand met99.9%40 MWh not delivered');
  });

  it('plays again with the same or new weather, or goes back to the start', async () => {
    const { client } = renderWith(<ResultsScreen />, { results: await results({ seed: 4242 }) }, 'won');
    client.newGame = vi.fn(async () => {});
    client.leave = vi.fn(async () => {});
    await screen.findByText('Why it worked');
    const press = async (name: string) => {
      const button = screen.getByRole('button', { name });
      await waitFor(() => expect(button).toHaveProperty('disabled', false));
      fireEvent.click(button);
    };
    await press('Play again, same weather');
    expect(client.newGame).toHaveBeenLastCalledWith({ seed: 4242 });
    await press('Play again, new weather');
    expect(client.newGame).toHaveBeenLastCalledWith();
    await press('Back to start');
    expect(client.leave).toHaveBeenCalledOnce();
  });

  it('copes with a game that ended at once', async () => {
    const { container } = renderWith(<ResultsScreen />, {
      results: await results({ hours: 0, buildingUSD: 0, mixByYear: [], why: [], tryNext: [], servedShare: 0, carbonLeftShare: -0.01 }),
    }, 'won');
    expect(await screen.findByText(/ended before there was a year to show/)).toBeTruthy();
    expect(screen.getByRole('main').textContent).toContain('Carbon budget left0%');
    expect(screen.getByRole('main').textContent).toContain('Time taken0 days');
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });

  it('copes with a year in which nothing was made', async () => {
    const { container } = renderWith(<ResultsScreen />, { results: await results({ mixByYear: [{ year: 1, bySource: {} }] }) }, 'won');
    await screen.findByRole('slider');
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });
});
