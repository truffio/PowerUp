// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useUi } from '../../../src/contract/uiState';
import { freshUi, show, snapshotNow } from './setup';

freshUi();

describe('keyboard shortcuts', () => {
  it('pauses and resumes at the same speed with Space', async () => {
    const user = userEvent.setup();
    const { client } = show();
    await user.keyboard('3');
    await user.keyboard(' ');
    expect(snapshotNow(client).speed).toBe(0);
    await user.keyboard(' ');
    expect(snapshotNow(client).speed).toBe(3);
  });

  it('sets the speed with 1, 2 and 3', async () => {
    const user = userEvent.setup();
    const { client } = show();
    for (const speed of [2, 3, 1]) {
      await user.keyboard(String(speed));
      expect(snapshotNow(client).speed).toBe(speed);
    }
  });

  it('opens and closes plan, money and goals, and closes with Esc', async () => {
    const user = userEvent.setup();
    show();
    for (const [key, panel] of [['p', 'plan'], ['m', 'money'], ['g', 'goals']] as const) {
      await user.keyboard(key);
      expect(useUi.getState().open).toEqual({ panel });
      await user.keyboard(key.toUpperCase());
      expect(useUi.getState().open).toBeNull();
    }
    await user.keyboard('m');
    await user.keyboard('{Escape}');
    expect(useUi.getState().open).toBeNull();
  });

  it('leaves browser shortcuts alone', async () => {
    const user = userEvent.setup();
    show();
    await user.keyboard('{Control>}p{/Control}');
    expect(useUi.getState().open).toBeNull();
  });

  it('ignores keys while typing in a field', async () => {
    const user = userEvent.setup();
    const { client } = show();
    for (const field of [document.createElement('input'), document.createElement('textarea')]) {
      document.body.append(field);
      field.focus();
      await user.keyboard('2 pmg');
      expect(field.value).toBe('2 pmg');
    }
    expect(snapshotNow(client).speed).toBe(1);
    expect(useUi.getState().open).toBeNull();
  });

  it('pauses, without pressing it again, when Space follows a click on a button', async () => {
    const user = userEvent.setup();
    const { client } = show();
    await user.click(screen.getByRole('button', { name: '2× speed' }));
    await user.keyboard(' ');
    expect(snapshotNow(client).speed).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Goals' }));
    await user.keyboard(' ');
    expect(useUi.getState().open).toEqual({ panel: 'goals' });
    expect(snapshotNow(client).speed).toBe(2);
  });

  it('only presses the button when Space is used on one reached with the Tab key', async () => {
    const user = userEvent.setup();
    const { client } = show();
    const goals = screen.getByRole('button', { name: 'Goals' });
    await user.tab();
    act(() => goals.focus());
    await user.keyboard(' ');
    expect(useUi.getState().open).toEqual({ panel: 'goals' });
    expect(snapshotNow(client).speed).toBe(1);
  });

  it('keeps time stopped while the menu is open, and restores it on closing', async () => {
    const user = userEvent.setup();
    const { client } = show();
    await user.keyboard('2');
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    expect(snapshotNow(client).speed).toBe(0);
    await user.keyboard('3');
    await user.keyboard(' ');
    expect(snapshotNow(client).speed).toBe(0);
    expect(screen.getByRole('button', { name: '3× speed' }).hasAttribute('disabled')).toBe(true);
    await user.keyboard('{Escape}');
    expect(useUi.getState().open).toBeNull();
    expect(snapshotNow(client).speed).toBe(2);
  });
});
