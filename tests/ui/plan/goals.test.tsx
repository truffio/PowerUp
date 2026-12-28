// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GoalsPanel } from '../../../src/ui/goals';
import { exampleAnswer, renderWith } from './helpers';

afterEach(cleanup);

describe('goals', () => {
  it('lists each goal with a mark, words, status and target, and the months counted', async () => {
    const { container } = renderWith(<GoalsPanel />, {}, 'busy');
    await screen.findByText('Keep the lights on');
    const goals = within(container.querySelector('.goals-list') as HTMLElement).getAllByRole('listitem');
    expect(goals).toHaveLength(5);
    expect(goals[0].textContent).toContain('✓');
    expect(goals[0].textContent).toContain('Met: 100% of demand met');
    expect(goals[0].textContent).toContain('Goal: At least 99%');
    expect(goals[1].textContent).toContain('✗');
    expect(goals[1].textContent).toContain('Not met:');
    expect(screen.getByText('Months in a row with all goals met: 4 of 12')).toBeTruthy();
    expect(container.querySelectorAll('.goals-months li')).toHaveLength(12);
    expect(container.querySelectorAll('.goals-months li.goals-done')).toHaveLength(4);
    expect(screen.getByText(/Replace the coal plant|replace the coal plant/i)).toBeTruthy();
  });

  it('says what was missed at the last reset', async () => {
    const report = await exampleAnswer({ type: 'goals' });
    renderWith(<GoalsPanel />, { goals: { ...report, monthsInARow: 0, reset: 'The count started again: Run clean was missed.' } });
    expect(await screen.findByText('The count started again: Run clean was missed.')).toBeTruthy();
    expect(screen.getByText('Months in a row with all goals met: 0 of 12')).toBeTruthy();
  });
});
