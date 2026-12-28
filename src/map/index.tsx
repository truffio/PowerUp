import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSnapshot } from '../contract/client';
import type { Snapshot } from '../contract/snapshot';
import { useUi } from '../contract/uiState';
import { idOf, labelFor, lookOf, movementOf, type Label } from './appearance';
import { bringIntoView, keepInside, openingView, panBy, smallestZoom, toScreen, toWorld, zoomAt, type Insets, type Size, type View } from './camera';
import { listenToGestures } from './gestures';
import { isOnPlace, LAKE_LABEL, type Place } from './layout';
import './map.css';
import { PlaceLabel } from './PlaceLabel';
import type { Stage } from './scene';
import { usePanelInsets } from './usePanelInsets';
import { tr } from '../contract/language';

const GLIDE_MS = 320;
const RESERVOIR = 'reservoir';

function hasWebGL(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch { return false; }
}
const textScale = (): number => (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;

/** The valley: a drawn picture with real buttons over it. Fills its parent. */
export function MapView() {
  const snapshot = useSnapshot();
  return snapshot && <Valley snapshot={snapshot} />;
}

function Valley({ snapshot }: { snapshot: Snapshot }) {
  const go = useUi((ui) => ui.go);
  const open = useUi((ui) => ui.open);
  const highlight = useUi((ui) => ui.highlight);
  const lessMovement = useUi((ui) => ui.settings.lessMovement);

  const look = useMemo(() => lookOf(snapshot), [snapshot]);
  const latest = useRef({ look, speed: snapshot.speed });
  const root = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const labels = useRef(new Map<string, HTMLElement>());
  const size = useRef<Size>({ width: 0, height: 0 });
  const view = useRef<View | null>(null);
  const insets = useRef<Insets>({ top: 0, right: 0, bottom: 0, left: 0 });
  const glide = useRef(0);
  const [state, setState] = useState<'loading' | 'ready' | 'no-webgl' | 'failed'>('loading');
  const [edges, setEdges] = useState({ closest: false, widest: true });
  const covered = usePanelInsets(root, open);

  /** Puts the picture and every label where the camera says. No React work, so it can run on every frame. */
  const draw = useCallback(() => {
    const now = view.current;
    if (!now) return;
    stage.current?.look(now, size.current);
    const put = (id: string, at: readonly [number, number]) => {
      const element = labels.current.get(id);
      if (!element) return;
      const [x, y] = toScreen(now, size.current, at);
      element.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translateX(-50%)`;
    };
    for (const label of latest.current.look.labels) put(label.id, label.place.label);
    put(RESERVOIR, LAKE_LABEL);
  }, []);

  const moveTo = useCallback((next: View) => {
    view.current = next;
    draw();
    const least = smallestZoom(size.current, insets.current.top);
    const [closest, widest] = [next.zoom >= 2.39, next.zoom <= least * 1.005];
    setEdges((old) => (old.closest === closest && old.widest === widest ? old : { closest, widest }));
  }, [draw]);

  const glideTo = useCallback((next: View) => {
    cancelAnimationFrame(glide.current);
    const from = view.current;
    if (!from || useUi.getState().settings.lessMovement) { moveTo(next); return; }
    const begun = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - begun) / GLIDE_MS));
      const eased = 1 - (1 - t) ** 3;
      moveTo({ x: from.x + (next.x - from.x) * eased, y: from.y + (next.y - from.y) * eased, zoom: from.zoom + (next.zoom - from.zoom) * eased });
      if (t < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  }, [moveTo]);

  const choose = useCallback((label: Label) => go(label.destination), [go]);
  const register = useCallback((id: string, element: HTMLElement | null) => {
    if (element) labels.current.set(id, element); else labels.current.delete(id);
  }, []);

  // Size of the map and of the top bar over it.
  useLayoutEffect(() => {
    const [element, probe] = [root.current!, bar.current!];
    const measure = () => {
      const [width, height] = [element.clientWidth, element.clientHeight];
      if (width === 0 || height === 0) return;
      const wasWidest = view.current !== null && view.current.zoom <= smallestZoom(size.current, insets.current.top) * 1.01;
      size.current = { width, height };
      insets.current = { ...insets.current, top: Math.min(probe.offsetHeight, height / 3) };
      const old = view.current;
      moveTo(old === null ? openingView(size.current, insets.current) : keepInside(wasWidest ? { ...old, zoom: 0 } : old, size.current, insets.current));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(probe);
    return () => { observer.disconnect(); cancelAnimationFrame(glide.current); };
  }, [moveTo]);

  useEffect(() => listenToGestures(root.current!, {
    pan(dx, dy) { cancelAnimationFrame(glide.current); if (view.current) moveTo(panBy(view.current, dx, dy, size.current, insets.current)); },
    zoom(factor, at) { cancelAnimationFrame(glide.current); if (view.current) moveTo(zoomAt(view.current, factor, at, size.current, insets.current)); },
    tap(at) {
      if (!view.current) return;
      const point = toWorld(view.current, size.current, at);
      const label = latest.current.look.labels.find(({ place }) => isOnPlace(place, point));
      if (label) choose(label);
    },
  }), [choose, moveTo]);

  // The drawing engine is large, so it is loaded only when a game is on screen.
  useEffect(() => {
    let cancelled = false;
    if (!hasWebGL()) { setState('no-webgl'); return; }
    const fail = (reason: unknown) => { console.error('The map could not be drawn', reason); if (!cancelled) setState('failed'); };
    import('./scene').then(({ openStage }) => {
      if (cancelled || !picture.current) return;
      const opened = openStage(picture.current, latest.current.look, fail);
      stage.current = opened;
      opened.show(latest.current.look, latest.current.speed);
      opened.setMovement(movementOf(useUi.getState().settings));
      setState('ready');
      draw();
    }).catch(fail);
    return () => { cancelled = true; stage.current?.destroy(); stage.current = null; };
  }, [draw]);

  useLayoutEffect(() => {
    latest.current = { look, speed: snapshot.speed };
    stage.current?.show(look, snapshot.speed);
    draw();
  }, [look, snapshot.speed, draw]);
  useEffect(() => stage.current?.setMovement(movementOf({ lessMovement })), [lessMovement, state]);

  const selectedLabel = labelFor(look.labels, idOf(open));
  const highlightedLabel = labelFor(look.labels, highlight);
  const [selectedPlace, highlightedPlace]: (Place | null)[] = [selectedLabel?.place ?? null, highlightedLabel?.place ?? null];
  useEffect(() => stage.current?.mark(selectedPlace, highlightedPlace), [selectedPlace, highlightedPlace, state]);

  // Keeps the chosen or pointed-at place clear of the panel. It does not fight the player's own movements afterwards.
  useEffect(() => {
    insets.current = { ...insets.current, ...covered };
    const place = selectedPlace ?? highlightedPlace;
    if (!view.current) return;
    glideTo(place ? bringIntoView(view.current, place, size.current, insets.current, textScale()) : keepInside(view.current, size.current, insets.current));
  }, [covered, selectedPlace, highlightedPlace, glideTo]);

  const zoomBy = (factor: number) => {
    const { top, right, bottom, left } = insets.current;
    const { width, height } = size.current;
    if (view.current) glideTo(zoomAt(view.current, factor, [(left + width - right) / 2, (top + height - bottom) / 2], size.current, insets.current));
  };
  // With the keyboard, a label outside the screen is brought in when it gets the focus.
  const showFocused = (event: React.FocusEvent) => {
    const id = event.target instanceof HTMLElement && event.target.matches(':focus-visible') ? event.target.dataset.place : undefined;
    const label = id ? labelFor(latest.current.look.labels, id) : null;
    if (label && view.current) glideTo(bringIntoView(view.current, label.place, size.current, insets.current, textScale()));
  };

  return (
    <section className="map" aria-label={tr('Map of the valley', 'Carte de la vallée')}>
      <div className="map-bar" ref={bar} aria-hidden="true" />
      <p className="visually-hidden">{look.weather}</p>
      <div className="map-surface" ref={root} onFocus={showFocused}>
        <div className="map-picture" ref={picture} aria-hidden="true" />
        {look.reservoir && (
          <p className="map-water" ref={(element) => { register(RESERVOIR, element); return () => register(RESERVOIR, null); }} data-reservoir="">
            <span className="map-label-title">{tr('Reservoir', 'Réservoir')}</span><span>{look.reservoir.text}</span>
          </p>
        )}
        {look.labels.map((label) => (
          <PlaceLabel key={label.id} label={label} selected={label === selectedLabel} highlighted={label === highlightedLabel} onChoose={choose} register={register} />
        ))}
      </div>
      {(state === 'no-webgl' || state === 'failed') && (
        <p className="map-message" role="status">{tr('The map picture cannot be drawn on this device. You can still play: use the labels to choose a place.', "L'image de la carte ne peut pas être dessinée sur cet appareil. Vous pouvez quand même jouer : utilisez les étiquettes pour choisir un endroit.")}</p>
      )}
      <div className="map-zoom" style={{ bottom: `calc(${covered.right > 0 ? 0 : covered.bottom}px + 0.6rem)` }}>
        <button type="button" className="button" aria-label={tr('Zoom in', 'Agrandir')} disabled={edges.closest} onClick={() => zoomBy(1.4)}>+</button>
        <button type="button" className="button" aria-label={tr('Zoom out', 'Réduire')} disabled={edges.widest} onClick={() => zoomBy(1 / 1.4)}>−</button>
      </div>
    </section>
  );
}
