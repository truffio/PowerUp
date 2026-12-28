import { isDrag } from './camera';
import type { Point } from './art/kit';

export interface GestureTargets {
  pan(dx: number, dy: number): void;
  zoom(factor: number, at: Point): void;
  /** A press on the picture itself. Labels are buttons and handle their own clicks. */
  tap(at: Point): void;
}

/** Drag, pinch, wheel and tap on one element. Returns a function that stops listening. */
export function listenToGestures(element: HTMLElement, targets: GestureTargets): () => void {
  const fingers = new Map<number, Point>();
  let start: Point = [0, 0];
  let dragged = false;
  let onLabel = false;
  const place = (event: MouseEvent): Point => { const box = element.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
  const spread = (): { middle: Point; distance: number } => {
    const [a, b] = [...fingers.values()];
    return { middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], distance: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])) };
  };

  const down = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const at = place(event);
    if (fingers.size === 0) { start = at; dragged = false; onLabel = event.target instanceof Element && event.target.closest('button') !== null; }
    fingers.set(event.pointerId, at);
    if (fingers.size === 2) dragged = true;
  };
  const move = (event: PointerEvent) => {
    const before = fingers.get(event.pointerId);
    if (!before) return;
    // The button was let go outside the window.
    if (event.pointerType === 'mouse' && event.buttons === 0) { fingers.delete(event.pointerId); return; }
    const at = place(event);
    if (fingers.size === 1) {
      if (!dragged) {
        if (!isDrag(at[0] - start[0], at[1] - start[1])) return;
        dragged = true;
        // Fails when the finger has already gone; the drag then simply ends at the edge.
        try { element.setPointerCapture(event.pointerId); } catch { /* Nothing to do. */ }
      }
      fingers.set(event.pointerId, at);
      targets.pan(at[0] - before[0], at[1] - before[1]);
    } else if (fingers.size === 2) {
      const old = spread();
      fingers.set(event.pointerId, at);
      const now = spread();
      targets.pan(now.middle[0] - old.middle[0], now.middle[1] - old.middle[1]);
      targets.zoom(now.distance / old.distance, now.middle);
    }
  };
  const up = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return;
    if (event.type === 'pointerup' && fingers.size === 0 && !dragged && !onLabel) targets.tap(start);
  };
  // A drag that began on a label must not press it.
  const click = (event: MouseEvent) => { if (dragged && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); } dragged = false; };
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? 400 : 1);
    targets.zoom(Math.exp(-Math.max(-300, Math.min(300, pixels)) * (event.ctrlKey ? 0.01 : 0.0016)), place(event));
  };
  element.addEventListener('pointerdown', down);
  element.addEventListener('pointermove', move);
  element.addEventListener('pointerup', up);
  element.addEventListener('pointercancel', up);
  element.addEventListener('click', click, true);
  element.addEventListener('wheel', wheel, { passive: false });
  return () => {
    element.removeEventListener('pointerdown', down);
    element.removeEventListener('pointermove', move);
    element.removeEventListener('pointerup', up);
    element.removeEventListener('pointercancel', up);
    element.removeEventListener('click', click, true);
    element.removeEventListener('wheel', wheel);
  };
}
