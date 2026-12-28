import { create } from 'zustand';
import { currentLanguage, isLanguage, setLanguage, type Language } from './language';
import type { Destination } from './state';

export interface Settings { biggerText: boolean; lessMovement: boolean; sound: boolean; detailedFigures: boolean; showTips: boolean; language: Language }

const KEY = 'powerup.settings';

function initialSettings(): Settings {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const defaults: Settings = { biggerText: false, lessMovement: reduced, sound: true, detailedFigures: false, showTips: true, language: currentLanguage() };
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (typeof stored !== 'object' || stored === null) return defaults;
    const valid = Object.entries(stored).filter(([key, value]) => (key === 'language' ? isLanguage(value) : key in defaults && typeof value === 'boolean'));
    return { ...defaults, ...Object.fromEntries(valid) };
  } catch {
    return defaults;
  }
}

/** Shared by the map and the screens. Holds only what is on display, never game facts. */
export interface UiState {
  open: Destination | null;
  settings: Settings;
  /** Something the tutorial points at: a plot or station ID on the map, or an element's `data-guide` value. */
  highlight: string | null;
  tutorial: 'off' | 'running';
  go(destination: Destination | null): void;
  setHighlight(target: string | null): void;
  setTutorial(value: 'off' | 'running'): void;
  setSetting<K extends keyof Settings>(key: K, value: Settings[K]): void;
}

const settings = initialSettings();
setLanguage(settings.language);

export const useUi = create<UiState>((set, get) => ({
  open: null,
  settings,
  highlight: null,
  tutorial: 'off',
  go: (open) => set({ open }),
  setHighlight: (highlight) => set({ highlight }),
  setTutorial: (tutorial) => set({ tutorial }),
  setSetting: (key, value) => {
    const settings = { ...get().settings, [key]: value };
    // Before anything is drawn again.
    setLanguage(settings.language);
    set({ settings });
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* Private browsing: the setting lasts until the page closes. */ }
  },
}));
