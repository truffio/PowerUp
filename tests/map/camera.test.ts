import { describe, expect, it } from 'vitest';
import { bringIntoView, isDrag, keepInside, LARGEST_ZOOM, openingView, panBy, screenArea, smallestZoom, toScreen, toWorld, zoomAt, type Insets, type Size, type View } from '../../src/map/camera';
import { COAL, DAM, PLOTS, TOWN, WORLD } from '../../src/map/layout';

const BAR = 76;
const NO_PANEL: Insets = { top: BAR, right: 0, bottom: 0, left: 0 };
const SCREENS: Size[] = [{ width: 1440, height: 900 }, { width: 1180, height: 820 }, { width: 820, height: 1180 }];
const panelOn = (size: Size): Insets => size.width > size.height ? { ...NO_PANEL, right: 480 } : { ...NO_PANEL, bottom: Math.round(size.height * 0.62) };

/** The uncovered part of the screen must show only the valley. */
function expectInside(view: View, size: Size, insets: Insets) {
  const [left, top] = toWorld(view, size, [insets.left, insets.top]);
  const [right, bottom] = toWorld(view, size, [size.width - insets.right, size.height - insets.bottom]);
  expect(left).toBeGreaterThanOrEqual(-0.01);
  expect(top).toBeGreaterThanOrEqual(-0.01);
  expect(right).toBeLessThanOrEqual(WORLD.width + 0.01);
  expect(bottom).toBeLessThanOrEqual(WORLD.height + 0.01);
}

describe.each(SCREENS)('camera on a $width by $height screen', (size) => {
  it('opens inside the valley, just below the top bar', () => {
    const view = openingView(size, NO_PANEL);
    expectInside(view, size, NO_PANEL);
    expect(toScreen(view, size, [0, 0])[1]).toBeCloseTo(BAR);
  });
  it('stays inside however far it is dragged or zoomed', () => {
    for (const insets of [NO_PANEL, panelOn(size)]) {
      let view = keepInside(openingView(size, NO_PANEL), size, insets);
      for (const [dx, dy, factor] of [[9999, 9999, 1.7], [-9999, 50, 0.2], [30, -9999, 9], [-9999, -9999, 0.6], [9999, 9999, 0.01]]) {
        view = panBy(view, dx, dy, size, insets);
        expectInside(view, size, insets);
        view = zoomAt(view, factor, [size.width * 0.8, size.height * 0.3], size, insets);
        expectInside(view, size, insets);
        expect(view.zoom).toBeGreaterThanOrEqual(smallestZoom(size, BAR));
        expect(view.zoom).toBeLessThanOrEqual(LARGEST_ZOOM);
      }
    }
  });
  it('keeps every chosen place and its label beside the open panel', () => {
    const insets = panelOn(size);
    for (const place of [...Object.values(PLOTS), DAM, COAL, TOWN]) {
      for (const start of [openingView(size, NO_PANEL), { x: 0, y: 0, zoom: 1.2 }, { x: 1600, y: 1000, zoom: 1.2 }]) {
        const view = bringIntoView(start, place, size, insets);
        expectInside(view, size, insets);
        const [x, y] = toScreen(view, size, place.label);
        expect(x).toBeGreaterThan(insets.left);
        expect(x).toBeLessThan(size.width - insets.right);
        expect(y).toBeGreaterThan(insets.top);
        expect(y + 44).toBeLessThan(size.height - insets.bottom);
        const area = screenArea(view, size, place);
        if (area.width < size.width - insets.right - 30) {
          expect(area.x).toBeGreaterThanOrEqual(0);
          expect(area.x + area.width).toBeLessThanOrEqual(size.width - insets.right);
        }
      }
    }
  });
});

describe('camera movements', () => {
  const size = SCREENS[0];
  it('zooms around the pointer', () => {
    const view: View = { x: 800, y: 500, zoom: 1.4 };
    const before = toWorld(view, size, [600, 400]);
    const after = toWorld(zoomAt(view, 1.2, [600, 400], size, NO_PANEL), size, [600, 400]);
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeCloseTo(before[1]);
  });
  it('does not move when the chosen place can already be seen', () => {
    const view = openingView(size, NO_PANEL);
    expect(bringIntoView(view, COAL, size, NO_PANEL)).toEqual(view);
  });
  it('tells a tap from a drag', () => {
    expect(isDrag(3, 4)).toBe(false);
    expect(isDrag(9, 0)).toBe(true);
  });
});
