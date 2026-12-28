import { create } from 'zustand';
import type { Language } from '../../contract/language';
import { useUi } from '../../contract/uiState';

export interface Progress {
  gameId: string;
  status: 'running' | 'done' | 'skipped';
  /** 0 to 7. */
  step: number;
  /** When the current step began, in game hours. */
  stepHour: number;
  /** Time has been running during the current step. */
  ran: boolean;
  /** The last step has been done; only the goodbye is left. */
  finished: boolean;
  /** What the step just done showed. */
  note: string;
  /** The language of the note. A note in the other language is not shown. */
  language?: Language;
}

const key = (gameId: string): string => `powerup.tutorial.${gameId}`;
const TIPS_KEY = 'powerup.tips';

function read(name: string): unknown {
  try { return JSON.parse(localStorage.getItem(name) ?? 'null') as unknown; } catch { return null; }
}
function write(name: string, value: unknown): void {
  try { localStorage.setItem(name, JSON.stringify(value)); } catch { /* Private browsing: kept until the page closes. */ }
}

export function storedProgress(gameId: string): Progress | null {
  const value = read(key(gameId)) as Partial<Progress> | null;
  return value && value.gameId === gameId && typeof value.step === 'number' && value.step >= 0 && value.step < 8 ? value as Progress : null;
}

export function seenTips(): string[] {
  const value = read(TIPS_KEY);
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

interface LearnState {
  /** The glossary entry to show, or the numbers page. */
  entryId: string;
  progress: Progress | null;
  seen: string[];
  setEntry(entryId: string): void;
  setProgress(progress: Progress | null): void;
  markSeen(tipId: string): void;
}

export const useLearn = create<LearnState>((set, get) => ({
  entryId: 'power-energy',
  progress: null,
  seen: seenTips(),
  setEntry: (entryId) => set({ entryId }),
  setProgress: (progress) => {
    if (progress) write(key(progress.gameId), progress);
    set({ progress });
  },
  markSeen: (tipId) => {
    const seen = [...new Set([...get().seen, tipId])];
    write(TIPS_KEY, seen);
    set({ seen });
  },
}));

export function freshProgress(gameId: string, hour: number): Progress {
  return { gameId, status: 'running', step: 0, stepHour: hour, ran: false, finished: false, note: '' };
}

/** Opens the glossary at one entry. */
export function openGlossary(entryId: string): void {
  useLearn.getState().setEntry(entryId);
  useUi.getState().go({ panel: 'glossary' });
}

/** Starts the tutorial again in the game being played. */
export function replayTutorial(gameId: string, hour: number): void {
  useLearn.getState().setProgress(freshProgress(gameId, hour));
  useUi.getState().setTutorial('running');
  useUi.getState().go(null);
}
