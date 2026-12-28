// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useUi } from '../../../src/contract/uiState';
import { freshUi, show } from './setup';

freshUi();

/** The settings as a newly loaded page would find them. */
async function reload() {
  vi.resetModules();
  return (await import('../../../src/contract/uiState')).useUi.getState().settings;
}
const devicePrefersLessMovement = (matches: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: matches && query.includes('reduced-motion') }));

describe('settings', () => {
  it('are five switches that say On or Off', async () => {
    const user = userEvent.setup();
    useUi.setState({ open: { panel: 'menu' } });
    show();
    const switches = screen.getAllByRole('switch');
    expect(switches.map((item) => item.getAttribute('aria-labelledby')).map((id) => document.getElementById(id!)!.textContent))
      .toEqual(['Bigger text', 'Less movement', 'Sound', 'Show detailed figures', 'Show tips']);
    for (const item of switches) {
      const before = item.getAttribute('aria-checked');
      expect(item.textContent).toBe(before === 'true' ? 'On' : 'Off');
      await user.click(item);
      expect(item.getAttribute('aria-checked')).toBe(before === 'true' ? 'false' : 'true');
      expect(item.textContent).toBe(before === 'true' ? 'Off' : 'On');
    }
  });

  it('are remembered after a reload', async () => {
    const user = userEvent.setup();
    useUi.setState({ open: { panel: 'menu' } });
    show();
    await user.click(screen.getByRole('switch', { name: 'Bigger text' }));
    await user.click(screen.getByRole('switch', { name: 'Show tips' }));
    expect(await reload()).toMatchObject({ biggerText: true, showTips: false });
  });

  it('follow the device preference for movement at first, then the choice made', async () => {
    devicePrefersLessMovement(true);
    expect((await reload()).lessMovement).toBe(true);
    devicePrefersLessMovement(false);
    expect((await reload()).lessMovement).toBe(false);
    devicePrefersLessMovement(true);
    localStorage.setItem('powerup.settings', JSON.stringify({ lessMovement: false }));
    expect((await reload()).lessMovement).toBe(false);
  });
});
