import { useEffect, useState, type RefObject } from 'react';
import type { Destination } from '../contract/state';
import type { Insets } from './camera';

/** Same rule as `.app-panel.side` in App.css. Used only until the panel is there to be measured: some panels become a sheet earlier. */
const SHEET = '(max-width: 64rem), (orientation: portrait)';
const NONE: Omit<Insets, 'top'> = { left: 0, right: 0, bottom: 0 };

const isBesideMap = (open: Destination | null): boolean => open !== null && (open.panel === 'build' || open.panel === 'station' || open.panel === 'project');

/** How much of the map an open side panel and the screen buttons cover. Uses the panel's real size, or its planned size until it is there. */
export function usePanelInsets(root: RefObject<HTMLElement | null>, open: Destination | null): Omit<Insets, 'top'> {
  const [insets, setInsets] = useState(NONE);
  const beside = isBesideMap(open);
  useEffect(() => {
    const map = root.current;
    if (!map || !beside) { setInsets(NONE); return; }
    const app = map.closest('.app');
    let panel: Element | null = null;
    const measure = () => {
      const area = map.getBoundingClientRect();
      const box = panel?.getBoundingClientRect();
      const sheet = box && box.width > 0 ? box.width > area.width * 0.9 : typeof matchMedia === 'function' && matchMedia(SHEET).matches;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const next = sheet ? { ...NONE, bottom: Math.max(0, Math.round(box?.height ?? area.height * 0.62)) } : { ...NONE, bottom: 5 * rem, right: Math.round(box?.width ?? Math.min(area.width, 30 * rem)) };
      setInsets((old) => (old.right === next.right && old.bottom === next.bottom ? old : next));
    };
    const resized = new ResizeObserver(measure);
    resized.observe(map);
    const find = () => {
      const found = app?.querySelector(':scope > .app-panel.side') ?? null;
      if (found !== panel) {
        if (panel) resized.unobserve(panel);
        if (found) resized.observe(found);
        panel = found;
      }
      measure();
    };
    const changed = new MutationObserver(find);
    if (app) changed.observe(app, { childList: true });
    find();
    return () => { resized.disconnect(); changed.disconnect(); };
  }, [root, beside]);
  return insets;
}
