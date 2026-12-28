// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { GameClientContext } from '../../src/contract/client';
import { createFakeClient, EXAMPLES, type ExampleName } from '../../src/contract/fixtures';
import { useUi } from '../../src/contract/uiState';
import { MapView } from '../../src/map';

class NoResize { observe() {} unobserve() {} disconnect() {} }

/** jsdom has no WebGL, so this also proves that the map can be used without its picture. */
function show(name: ExampleName) {
  const client = createFakeClient(name);
  render(<StrictMode><GameClientContext value={client}><MapView /></GameClientContext></StrictMode>);
  return client;
}
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', NoResize);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1180);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(820);
  act(() => { useUi.getState().go(null); useUi.getState().setHighlight(null); useUi.getState().setSetting('lessMovement', true); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('MapView', () => {
  it('shows nothing before a game starts', () => {
    show('start');
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('says when the picture cannot be drawn and keeps every place usable', () => {
    show('main');
    expect(screen.getByRole('status').textContent).toContain('cannot be drawn');
    expect(document.querySelectorAll('[data-place]')).toHaveLength(11);
    fireEvent.click(screen.getByRole('button', { name: /^East Ridge/ }));
    expect(useUi.getState().open).toEqual({ panel: 'build', plotId: 'east-ridge' });
    fireEvent.click(screen.getByRole('button', { name: /^North Ridge/ }));
    expect(useUi.getState().open).toEqual({ panel: 'station', assetId: 'a1' });
    fireEvent.click(screen.getByRole('button', { name: /^Town: 82 MW used/ }));
    expect(useUi.getState().open).toEqual({ panel: 'plan' });
  });
  it('opens a project', () => {
    show('busy');
    fireEvent.click(screen.getByRole('button', { name: /^South Meadow, Solar: 50% built/ }));
    expect(useUi.getState().open).toEqual({ panel: 'project', projectId: 'p1' });
  });
  it('follows the game', () => {
    const client = show('main');
    act(() => client.setSnapshot(EXAMPLES.shortage));
    expect(screen.getByRole('button', { name: /^Town: 14 MW short/ })).toBeTruthy();
    expect(document.querySelector('[data-place="coal-plant"]')?.textContent).toContain('Paused');
  });
  it('marks the open and the pointed-at place', () => {
    show('busy');
    act(() => { useUi.getState().go({ panel: 'station', assetId: 'a1' }); useUi.getState().setHighlight('town-edge'); });
    expect(document.querySelector('[data-selected]')?.getAttribute('data-place')).toBe('north-ridge');
    expect(document.querySelector('[data-highlight]')?.getAttribute('data-place')).toBe('town-edge');
  });
  it('treats a press on the ground as a tap and a drag as a movement', () => {
    show('main');
    const surface = document.querySelector('.map-surface')!;
    const coal = document.querySelector<HTMLElement>('[data-place="coal-plant"]')!;
    const press = (type: string, clientX: number, clientY: number, buttons = 1) => fireEvent(surface, new MouseEvent(type, { bubbles: true, clientX, clientY, buttons }));
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    const before = coal.style.transform;
    press('pointerdown', 600, 400); press('pointermove', 560, 380); press('pointerup', 560, 380, 0);
    expect(coal.style.transform).not.toBe(before);
    expect(useUi.getState().open).toBeNull();
    const [, x, y] = /translate\((-?\d+)px, (-?\d+)px\)/.exec(coal.style.transform)!.map(Number);
    press('pointerdown', x, y - 60); press('pointermove', x + 3, y - 58); press('pointerup', x + 3, y - 58, 0);
    expect(useUi.getState().open).toEqual({ panel: 'station', assetId: 'coal-plant' });
  });
});
