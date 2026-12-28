import type { Command, CommandResult } from '../contract/commands';
import type { SaveInfo, SaveResult } from '../contract/client';
import type { Answers, Query } from '../contract/queries';
import { tr, type Language } from '../contract/language';
import type { Snapshot, Speed } from '../contract/snapshot';

/** Everything the page can ask of the background thread. */
export type Request =
  | { op: 'newGame'; seed?: number }
  /** `gameId` is the game the player was looking at, so a late command cannot reach another game. */
  | { op: 'send'; command: Command; gameId: string | null }
  | { op: 'ask'; query: Query }
  | { op: 'setSpeed'; speed: Speed }
  | { op: 'setLanguage'; language: Language }
  | { op: 'setVisible'; visible: boolean }
  | { op: 'leave' }
  | { op: 'listSaves' }
  | { op: 'save'; name: string }
  | { op: 'load'; id: string }
  | { op: 'deleteSave'; id: string }
  | { op: 'exportGame' }
  | { op: 'importGame'; text: string };

export interface Results {
  newGame: void;
  send: CommandResult;
  ask: Answers[Query['type']];
  setSpeed: void;
  setLanguage: void;
  setVisible: void;
  leave: void;
  listSaves: SaveInfo[];
  save: SaveResult;
  load: SaveResult;
  deleteSave: void;
  exportGame: { fileName: string; text: string };
  importGame: SaveResult;
}

export interface ToWorker { id: number; request: Request }
export type FromWorker =
  | { type: 'snapshot'; snapshot: Snapshot | null }
  | { type: 'reply'; id: number; ok: true; value: unknown }
  | { type: 'reply'; id: number; ok: false; message: string };

/** An error whose message is ready to show to the player. */
export class PlainError extends Error {}
const generalProblem = (): string => tr('Something went wrong inside the game. Please try again.', "Un problème est survenu dans le jeu. Veuillez réessayer.");
export function plainMessage(error: unknown): string { return error instanceof PlainError ? error.message : generalProblem(); }
