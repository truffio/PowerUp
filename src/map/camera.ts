import type { Point } from './art/kit';
import { areaOf, WORLD, type Place, type Rect } from './layout';

/** Where the camera looks: the world point in the middle of the screen, and screen pixels per world unit. */
export interface View { x: number; y: number; zoom: number }
export interface Size { width: number; height: number }
/** Parts of the screen covered by the top bar and an open panel, in pixels. */
export interface Insets { top: number; right: number; bottom: number; left: number }

export const LARGEST_ZOOM = 2.4;
/** Moving further than this while pressing is a drag, never a tap. */
export const DRAG_DISTANCE = 8;
/** Room kept for a label under a place, in pixels. */
const LABEL = { width: 190, height: 84 };
const MARGIN = 14;

const between = (value: number, low: number, high: number): number => low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value));

/** The zoom at which the valley just fills the screen below the top bar. */
export function smallestZoom(size: Size, top: number): number {
  return Math.min(LARGEST_ZOOM, Math.max(size.width / WORLD.width, Math.max(1, size.height - top) / WORLD.height));
}

/** Keeps the uncovered part of the screen inside the valley. */
export function keepInside(view: View, size: Size, insets: Insets): View {
  const zoom = between(view.zoom, smallestZoom(size, insets.top), LARGEST_ZOOM);
  const left = (size.width / 2 - insets.left) / zoom;
  const right = (size.width / 2 - insets.right) / zoom;
  const up = (size.height / 2 - insets.top) / zoom;
  const down = (size.height / 2 - insets.bottom) / zoom;
  return { x: between(view.x, left, WORLD.width - right), y: between(view.y, up, WORLD.height - down), zoom };
}

export const toScreen = (view: View, size: Size, [x, y]: Point): Point => [(x - view.x) * view.zoom + size.width / 2, (y - view.y) * view.zoom + size.height / 2];
export const toWorld = (view: View, size: Size, [x, y]: Point): Point => [(x - size.width / 2) / view.zoom + view.x, (y - size.height / 2) / view.zoom + view.y];

export function panBy(view: View, dx: number, dy: number, size: Size, insets: Insets): View {
  return keepInside({ ...view, x: view.x - dx / view.zoom, y: view.y - dy / view.zoom }, size, insets);
}
/** Zooms while the world point under `point` stays under it, as far as the edges allow. */
export function zoomAt(view: View, factor: number, point: Point, size: Size, insets: Insets): View {
  const zoom = between(view.zoom * factor, smallestZoom(size, insets.top), LARGEST_ZOOM);
  const [x, y] = toWorld(view, size, point);
  return keepInside({ x: x - (point[0] - size.width / 2) / zoom, y: y - (point[1] - size.height / 2) / zoom, zoom }, size, insets);
}

/** The whole valley, or on an upright screen its middle. */
export function openingView(size: Size, insets: Insets): View {
  return keepInside({ x: WORLD.width / 2, y: 0, zoom: smallestZoom(size, insets.top) }, size, insets);
}

/** The screen area a place and its label take up. */
export function screenArea(view: View, size: Size, place: Place, textScale = 1): Rect {
  const area = areaOf(place);
  const [left, top] = toScreen(view, size, [area.x, area.y]);
  const [labelX, labelY] = toScreen(view, size, place.label);
  const half = LABEL.width * textScale / 2;
  const x = Math.min(left, labelX - half);
  const y = Math.min(top, labelY);
  return { x, y, width: Math.max(left + area.width * view.zoom, labelX + half) - x, height: Math.max(top + area.height * view.zoom, labelY + LABEL.height * textScale) - y };
}

/** Moves the camera just far enough that a place and its label can be seen beside the open panel. */
export function bringIntoView(view: View, place: Place, size: Size, insets: Insets, textScale = 1): View {
  const start = keepInside(view, size, insets);
  const area = screenArea(start, size, place, textScale);
  const shift = (from: number, length: number, low: number, high: number): number => {
    // Too big to fit: show its end, where the label is.
    if (length > high - low) return high - (from + length);
    return from < low ? low - from : from + length > high ? high - from - length : 0;
  };
  const dx = shift(area.x, area.width, insets.left + MARGIN, size.width - insets.right - MARGIN);
  const dy = shift(area.y, area.height, insets.top + MARGIN, size.height - insets.bottom - MARGIN);
  return panBy(start, dx, dy, size, insets);
}

export const isDrag = (dx: number, dy: number): boolean => Math.hypot(dx, dy) > DRAG_DISTANCE;
