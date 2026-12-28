import { describe, expect, it } from 'vitest';
import { loadGameConfig } from '../../src/contract/config';
import { drawSprites } from '../../src/map/art/sprites';
import { openingView, smallestZoom, toScreen, type Size } from '../../src/map/camera';
import { areaOf, BLACKOUT_ORDER, BUILDINGS, COAL, DAM, GRID, isOnPlace, LAKE_LABEL, PLOTS, TOWN, unitSlots, WORLD } from '../../src/map/layout';
import { DETAIL, pack, SHEET } from '../../src/map/textures';

const cfg = loadGameConfig();
const places = { ...PLOTS, dam: DAM, coal: COAL, town: TOWN };

describe('layout', () => {
  it('has a place for every plot in the scenario', () => {
    expect(Object.keys(PLOTS).sort()).toEqual(cfg.plots.map((plot) => plot.id).sort());
    expect(Object.keys(GRID).sort()).toEqual(Object.keys(PLOTS).sort());
  });
  it('keeps every place inside the valley and at least 44 px to tap at the smallest zoom', () => {
    const zoom = smallestZoom({ width: 1024, height: 768 }, 76);
    for (const place of Object.values(places)) {
      const area = areaOf(place);
      expect(area.x).toBeGreaterThanOrEqual(0);
      expect(area.y).toBeGreaterThanOrEqual(0);
      expect(area.x + area.width).toBeLessThanOrEqual(WORLD.width);
      expect(area.y + area.height).toBeLessThanOrEqual(WORLD.height);
      expect(Math.min(...place.reach) * 2 * zoom).toBeGreaterThanOrEqual(44);
    }
  });
  it('finds one place under each centre', () => {
    for (const place of Object.values(places)) expect(Object.values(places).filter((other) => isOnPlace(other, place.at))).toEqual([place]);
    expect(Object.values(places).some((place) => isOnPlace(place, [1560, 960]))).toBe(false);
  });
  // The largest label measured in the browser: a full battery, with normal and with bigger text.
  it.each<[Size, number, number]>([[{ width: 1440, height: 900 }, 190, 74], [{ width: 1180, height: 820 }, 190, 74], [{ width: 1180, height: 820 }, 228, 92]])('labels never overlap on %o', (size, width, height) => {
    const view = openingView(size, { top: 76, right: 0, bottom: 0, left: 0 });
    const boxes = [...Object.values(places).map((place) => place.label), LAKE_LABEL].map((label) => { const [x, y] = toScreen(view, size, label); return { x: x - width / 2, y }; });
    boxes.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + width).toBeLessThanOrEqual(size.width);
      expect(a.y).toBeGreaterThan(76);
      for (const b of boxes.slice(i + 1)) expect(Math.abs(a.x - b.x) >= width || Math.abs(a.y - b.y) >= height).toBe(true);
    });
  });
  it('draws more objects for more units and keeps them on their plot', () => {
    for (const plot of cfg.plots) {
      for (const id of ['solar', 'onshore_wind', 'battery', 'gas_cc', 'gas_peaker', 'nuclear_smr', 'coal'] as const) {
        let last = 0;
        for (let units = 1; units <= Math.min(plot.maxUnits, Math.floor(plot.maxRatedMW / cfg.technologies[id].unitMW)); units += 1) {
          const slots = unitSlots(id, units);
          expect(slots.length).toBeGreaterThan(last);
          last = slots.length;
          for (const { dx, dy } of slots) { expect(Math.abs(dx)).toBeLessThan(PLOTS[plot.id].reach[0]); expect(Math.abs(dy)).toBeLessThan(PLOTS[plot.id].reach[1]); }
        }
      }
    }
  });
});

describe('pictures', () => {
  it('has a picture for every building and lists each one once in the blackout order', () => {
    const sprites = drawSprites(false);
    for (const { kind } of BUILDINGS) { expect(sprites[kind]).toBeDefined(); expect(sprites[`${kind}:lights`]).toBeDefined(); }
    expect([...BLACKOUT_ORDER].sort((a, b) => a - b)).toEqual(BUILDINGS.map((_, i) => i));
  });
  it.each([true, false])('packs every picture without overlap (snow: %s)', (snow) => {
    const sprites = drawSprites(snow);
    const sheets = pack(sprites);
    expect(sheets.flat().map((frame) => frame.name).sort()).toEqual(Object.keys(sprites).sort());
    for (const frames of sheets) {
      frames.forEach((a, i) => {
        expect(a.width).toBeGreaterThanOrEqual((sprites[a.name].left + sprites[a.name].right) * DETAIL);
        expect(a.x + a.width).toBeLessThanOrEqual(SHEET);
        expect(a.y + a.height).toBeLessThanOrEqual(SHEET);
        for (const b of frames.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
      });
    }
  });
});
