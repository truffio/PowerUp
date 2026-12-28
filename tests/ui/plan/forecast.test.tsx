// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useUi } from '../../../src/contract/uiState';
import { PlanPanel } from '../../../src/ui/plan';
import { exampleAnswer, renderWith } from './helpers';

afterEach(cleanup);

const loaded = () => screen.findByRole('slider', { name: /Supply and highest demand/ });

describe('forecast', () => {
  it('is marked as an estimate and says wind and solar are counted low', async () => {
    renderWith(<PlanPanel />);
    const chart = await loaded();
    expect(screen.getByRole('heading', { name: /\(estimate\)/ })).toBeTruthy();
    expect(screen.getByText(/Wind and solar are counted low on purpose/)).toBeTruthy();
    expect(chart.getAttribute('aria-valuetext')).toContain('(estimate)');
  });

  it('marks months at risk with a shape and words, in the chart and the table', async () => {
    const { container } = renderWith(<PlanPanel />);
    await loaded();
    expect(container.querySelectorAll('[data-mark="risk"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-mark="shortage"]')).toHaveLength(3);
    expect(screen.getByRole('list', { name: 'Months at risk' }).textContent).toMatch(/▲ At risk: .+ to .+About \d+ MW short at worst/);
    fireEvent.click(screen.getByRole('button', { name: /^Show as a table/ }));
    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Highest demand (MW)' })).toBeTruthy();
    expect(within(table).getAllByRole('row')).toHaveLength(25);
    expect(within(table).getAllByText('▲ At risk')).toHaveLength(3);
  });

  it('says so when no month is at risk', async () => {
    const forecast = await exampleAnswer({ type: 'forecast' });
    const { container } = renderWith(<PlanPanel />, {
      forecast: { ...forecast, events: [], months: forecast.months.map((month) => ({ ...month, shortMW: 0 })), reserve: { passed: true, worstShortMW: 0, worstHour: null } },
    });
    await loaded();
    expect(screen.getByText('✓ No month looks at risk (estimate).')).toBeTruthy();
    expect(container.querySelector('[data-mark]')).toBeNull();
    expect(screen.getByText('Nothing special is expected.')).toBeTruthy();
  });

  it('lists events and projects in order of time', async () => {
    renderWith(<PlanPanel />);
    await loaded();
    const coming = screen.getByRole('complementary');
    const titles = [...coming.querySelectorAll('strong')].map((item) => item.textContent);
    expect(titles.slice(0, 3)).toEqual(['South Meadow solar farm opens', 'Dry season begins', 'Cold winter']);
  });

  it('adds a project that opens after the forecast ends, and offers no plot search while one is under way', async () => {
    const forecast = await exampleAnswer({ type: 'forecast' });
    renderWith(<PlanPanel />, { forecast: { ...forecast, events: [] } }, 'busy');
    await loaded();
    expect(screen.getByText('South Meadow solar farm opens')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Find a plot' })).toBeNull();
  });

  it('leads back to the map to find a plot when nothing is under way', async () => {
    useUi.getState().go({ panel: 'plan' });
    renderWith(<PlanPanel />);
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Find a plot' }));
    expect(useUi.getState().open).toBeNull();
  });
});
