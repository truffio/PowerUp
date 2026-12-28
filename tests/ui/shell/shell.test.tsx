// @vitest-environment jsdom
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EXAMPLES, createFakeClient } from '../../../src/contract/fixtures';
import type { Alert } from '../../../src/contract/state';
import { useUi } from '../../../src/contract/uiState';
import { change, freshUi, show, snapshotNow } from './setup';

freshUi();

const balance = () => document.querySelector('[data-guide="balance"]')!;
const symbol = (element: Element) => element.querySelector('[data-icon]')?.getAttribute('data-icon');
const alert = (id: string, severity: Alert['severity'] = 'info', sinceHour = 0): Alert => ({
  id, kind: id, severity, title: `Alert ${id}`, text: `Text ${id}`, suggestion: `Try ${id}`, destination: { panel: 'goals' }, sinceHour,
});

describe('top bar', () => {
  it('shows date, time, season, weather and the level', () => {
    show();
    const bar = screen.getByRole('banner').textContent!;
    for (const part of ['12 October, Year 2', '18:00', 'Autumn', 'cloudy', 'light wind', 'Elementary level']) expect(bar).toContain(part);
  });

  it('says demand is met, in words and with a symbol', () => {
    show();
    expect(balance().textContent).toContain('Demand met');
    expect(balance().textContent).toContain('Needs 82 · supplied 82 MW');
    expect(symbol(balance())).toBe('met');
  });

  it('says how much is missing in a shortage, with another symbol', () => {
    show('shortage');
    expect(balance().textContent).toContain('Short by 14 MW');
    expect(balance().textContent).toContain('Needs 96 · supplied 82 MW');
    expect(symbol(balance())).toBe('short');
  });

  it('never calls a tiny shortage met', () => {
    const { client } = show();
    change(client, { balance: { demandMW: 82.3, suppliedMW: 82, shortMW: 0.3, surplusMW: 0, shortSinceHour: 1 } });
    expect(balance().textContent).toContain('Short by less than 1 MW');
  });

  it('shows cash with the next funding, and warns in words when cash is low or below zero', () => {
    const { client } = show();
    const cash = () => document.querySelector('[data-guide="cash"]')!;
    expect(cash().textContent).toContain('Cash $38M');
    expect(cash().textContent).toContain('Next: about $18M, 1 Jan');
    expect(symbol(cash())).toBeUndefined();
    change(client, { cashUSD: 2_000_000 });
    expect(cash().textContent).toContain('Cash $2M, low');
    expect(symbol(cash())).toBe('short');
    change(client, { cashUSD: -1_000_000 });
    expect(cash().textContent).toContain('below zero');
  });

  it('shows the carbon left and warns when little remains', () => {
    const { client } = show();
    const carbon = () => document.querySelector('[data-guide="carbon"]')!;
    expect(carbon().textContent).toContain('Carbon left 1.8 Mt');
    expect(carbon().textContent).toContain('86% of the budget');
    change(client, { carbon: { ...snapshotNow(client).carbon, leftTonnes: 200_000 } });
    expect(carbon().textContent).toContain('low');
    expect(symbol(carbon())).toBe('short');
  });

  it('opens money from cash and carbon, and the menu from Menu', async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole('button', { name: /Cash/ }));
    expect(useUi.getState().open).toEqual({ panel: 'money' });
    useUi.setState({ open: null });
    await user.click(screen.getByRole('button', { name: /Carbon left/ }));
    expect(useUi.getState().open).toEqual({ panel: 'money' });
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    expect(useUi.getState().open).toEqual({ panel: 'menu' });
  });

  it('has pause and three speeds as pressed buttons', async () => {
    const user = userEvent.setup();
    const { client } = show();
    const button = (name: string) => screen.getByRole('button', { name });
    expect(button('1× speed').getAttribute('aria-pressed')).toBe('true');
    for (const [name, speed, guide] of [['2× speed', 2, 'speed-2'], ['3× speed', 3, 'speed-3'], ['Pause', 0, 'pause'], ['1× speed', 1, 'speed-1']] as const) {
      await user.click(button(name));
      expect(snapshotNow(client).speed).toBe(speed);
      expect(button(name).getAttribute('aria-pressed')).toBe('true');
      expect(button(name).getAttribute('data-guide')).toBe(guide);
    }
  });

  it('keeps --bar at the real height of the bar', () => {
    let resize = () => {};
    vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { resize = callback; } observe() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(131);
    const view = show();
    act(() => resize());
    expect(document.documentElement.style.getPropertyValue('--bar')).toBe('131px');
    view.unmount();
    expect(document.documentElement.style.getPropertyValue('--bar')).toBe('');
  });
});

describe('where power comes from', () => {
  it('lists each source with its output, batteries included, and can be folded away', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const user = userEvent.setup();
    const { client } = show();
    change(client, { sources: [...EXAMPLES.main.sources, { technologyId: 'battery', outputMW: 9 }] });
    const box = screen.getByRole('region', { name: 'Where power comes from' });
    expect(within(box).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Dam40 MW', 'Coal30 MW', 'Wind12 MW', 'Battery9 MW']);
    await user.click(within(box).getByRole('button'));
    expect(within(box).queryByRole('listitem')).toBeNull();
    expect(within(box).getByRole('button').getAttribute('aria-expanded')).toBe('false');
  });

  it.each([['on a tablet', true, false], ['with bigger text', false, true]])('starts folded %s, so that it hides no place on the map', async (_name, small, biggerText) => {
    vi.stubGlobal('matchMedia', () => ({ matches: small }));
    useUi.setState((ui) => ({ settings: { ...ui.settings, biggerText } }));
    show();
    const box = screen.getByRole('region', { name: 'Where power comes from' });
    expect(within(box).queryByRole('listitem')).toBeNull();
    await userEvent.setup().click(within(box).getByRole('button'));
    expect(within(box).getAllByRole('listitem').length).toBeGreaterThan(0);
  });
});

describe('screens and pointing', () => {
  it('opens and closes each screen from the bottom buttons', async () => {
    const user = userEvent.setup();
    show();
    for (const [name, panel] of [['Plan and history', 'plan'], ['Money and carbon', 'money'], ['Goals', 'goals'], ['Glossary', 'glossary']] as const) {
      const button = screen.getByRole('button', { name });
      await user.click(button);
      expect(useUi.getState().open).toEqual({ panel });
      expect(button.getAttribute('aria-pressed')).toBe('true');
      await user.click(button);
      expect(useUi.getState().open).toBeNull();
    }
  });

  it('highlights exactly what is pointed at', () => {
    show();
    for (const id of ['nav-plan', 'nav-money', 'nav-goals', 'nav-glossary', 'speed-1', 'speed-2', 'speed-3', 'pause', 'carbon', 'cash', 'sources', 'balance']) {
      act(() => useUi.getState().setHighlight(id));
      const lit = document.querySelectorAll('[data-highlight="true"]');
      expect([...lit].map((element) => element.getAttribute('data-guide'))).toEqual([id]);
    }
  });
});

describe('alerts', () => {
  it('lead to their target', async () => {
    const user = userEvent.setup();
    show('shortage');
    await user.click(screen.getByRole('button', { name: 'Show options' }));
    expect(useUi.getState().open).toEqual({ panel: 'station', assetId: 'coal-plant' });
    await user.click(screen.getByRole('button', { name: 'Open the plan' }));
    expect(useUi.getState().open).toEqual({ panel: 'plan' });
  });

  it('name the plot, station or project they lead to', async () => {
    const user = userEvent.setup();
    const { client } = show('busy');
    change(client, {
      alerts: [
        { ...alert('a'), destination: { panel: 'build', plotId: 'north-ridge' } },
        { ...alert('b'), destination: { panel: 'project', projectId: 'p1' } },
        { ...alert('c'), destination: { panel: 'station', assetId: 'dam' } },
      ],
    });
    await user.click(screen.getByRole('button', { name: 'Show North Ridge' }));
    expect(useUi.getState().open).toEqual({ panel: 'build', plotId: 'north-ridge' });
    await user.click(screen.getByRole('button', { name: 'Show South Meadow solar farm' }));
    expect(useUi.getState().open).toEqual({ panel: 'project', projectId: 'p1' });
    expect(screen.getByRole('button', { name: 'Show Dam' })).toBeTruthy();
  });

  it('give text and a suggestion, and can be dismissed', async () => {
    const user = userEvent.setup();
    const { client } = show();
    const list = screen.getByRole('region', { name: 'Alerts' });
    expect(list.textContent).toContain('Rivers will bring 40% less water');
    expect(list.textContent).toContain('See how to prepare');
    await user.click(screen.getByRole('button', { name: 'Dismiss: Dry season expected next June' }));
    expect(client.sent).toEqual([{ type: 'dismissAlert', alertId: 'n1' }]);
  });

  it('show three at most, the urgent ones first', async () => {
    const user = userEvent.setup();
    const { client } = show();
    change(client, { alerts: [alert('a'), alert('b', 'warning'), alert('c'), alert('d', 'danger'), alert('e')] });
    const titles = () => screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent!.trim()).filter((text) => text.includes('Alert'));
    expect(titles()).toEqual(['Urgent: Alert d', 'Warning: Alert b', 'Note: Alert a']);
    await user.click(screen.getByRole('button', { name: 'and 2 more' }));
    expect(titles()).toHaveLength(5);
  });

  it('show a prominent shortage card that can pause time', async () => {
    const user = userEvent.setup();
    const { client } = show('shortage');
    expect(screen.getByRole('region', { name: 'Alerts' }).textContent).toContain('Next funding is reduced');
    await user.click(screen.getByRole('button', { name: 'Pause time' }));
    expect(snapshotNow(client).speed).toBe(0);
    expect(screen.getByRole('button', { name: 'Time is paused' }).hasAttribute('disabled')).toBe(true);
  });

  it('announce a new urgent alert politely, once', () => {
    const { client } = show();
    const announcer = screen.getByTestId('shell-announcer');
    expect(announcer.getAttribute('aria-live')).toBe('polite');
    expect(announcer.textContent).toBe('');
    change(client, { alerts: EXAMPLES.shortage.alerts });
    const said = announcer.textContent;
    expect(said).toContain('Not enough electricity');
    change(client, { alerts: EXAMPLES.shortage.alerts.map((item) => ({ ...item, text: 'Now 20 MW short.' })) });
    expect(announcer.textContent).toBe(said);
  });

  it('show nothing when there is nothing to say', () => {
    const client = createFakeClient('main');
    client.setSnapshot({ ...client.getSnapshot()!, alerts: [] });
    show(client);
    expect(screen.queryByRole('region', { name: 'Alerts' })).toBeNull();
  });
});
