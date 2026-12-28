import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Command, CommandResult } from './commands';
import type { Language } from './language';
import type { AnswerTo, Query } from './queries';
import type { Snapshot, Speed } from './snapshot';

export interface SaveInfo { id: string; name: string; kind: 'auto' | 'named'; savedAt: number; hour: number; damaged: boolean }
export type SaveResult = { ok: true } | { ok: false; message: string };

/** The only way the screens and the map reach the simulation. */
export interface GameClient {
  /** null until a game is started or loaded. A new object after every change. */
  getSnapshot(): Snapshot | null;
  subscribe(listener: () => void): () => void;
  /** Starts paused. A new random seed is chosen when none is given. */
  newGame(options?: { seed?: number }): Promise<void>;
  send(command: Command): Promise<CommandResult>;
  ask<Q extends Query>(query: Q): Promise<AnswerTo<Q>>;
  setSpeed(speed: Speed): void;
  /** The language of everything the simulation writes. The page's own is set with the settings. */
  setLanguage(language: Language): void;
  /** Back to the start screen. The game is autosaved first. */
  leave(): Promise<void>;
  listSaves(): Promise<SaveInfo[]>;
  save(name: string): Promise<SaveResult>;
  load(id: string): Promise<SaveResult>;
  deleteSave(id: string): Promise<void>;
  exportGame(): Promise<{ fileName: string; text: string }>;
  importGame(text: string): Promise<SaveResult>;
}

export const GameClientContext = createContext<GameClient | null>(null);

export function useClient(): GameClient {
  const client = useContext(GameClientContext);
  if (!client) throw new Error('GameClientContext is missing');
  return client;
}
/** Redraws the component on every snapshot. */
export function useSnapshot(): Snapshot | null {
  const client = useClient();
  return useSyncExternalStore((listener) => client.subscribe(listener), () => client.getSnapshot());
}
