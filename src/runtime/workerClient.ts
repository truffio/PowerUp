import type { GameClient, SaveResult } from '../contract/client';
import type { CommandResult } from '../contract/commands';
import type { AnswerTo, Query } from '../contract/queries';
import type { Snapshot } from '../contract/snapshot';
import { MAX_FILE_LENGTH } from './saveFormat';
import { PlainError, plainMessage, type FromWorker, type Request, type Results, type ToWorker } from './messages';
import { tr } from '../contract/language';

/** The part of `Worker` that is needed, so tests can stand in for it. */
export interface WorkerPort {
  postMessage(message: ToWorker): void;
  onmessage: ((event: MessageEvent<FromWorker>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  terminate(): void;
}
export interface WorkerClient extends GameClient { setVisible(visible: boolean): void; dispose(): void }

const notRunning = (): string => tr('The game could not start in this browser. Reload the page, or try a newer browser.', "Le jeu n'a pas pu démarrer dans ce navigateur. Rechargez la page ou essayez un navigateur plus récent.");

/** Passes every request to the background thread and keeps its latest snapshot. Starts exactly one worker. */
export function createWorkerClient(start: () => WorkerPort): WorkerClient {
  let snapshot: Snapshot | null = null;
  let nextId = 1;
  let heardFromWorker = false;
  let stopped = false;
  const listeners = new Set<() => void>();
  const waiting = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();

  function stop(): void {
    stopped = true;
    waiting.forEach(({ reject }) => reject(new PlainError(notRunning())));
    waiting.clear();
  }

  let port: WorkerPort | null = null;
  try { port = start(); } catch (error) { console.error(error); stop(); }
  if (port) {
    port.onmessage = ({ data }) => {
      heardFromWorker = true;
      if (data.type === 'snapshot') {
        ({ snapshot } = data);
        listeners.forEach((listener) => listener());
        return;
      }
      const request = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.ok) request?.resolve(data.value); else request?.reject(new PlainError(data.message));
    };
    // Before its first message, an error means the worker file did not load. Later errors are answered one by one.
    port.onerror = (event) => { console.error('Background thread:', event.message); if (!heardFromWorker) stop(); };
  }

  function ask<R extends Request>(request: R): Promise<Results[R['op']]> {
    if (stopped || !port) return Promise.reject(new PlainError(notRunning()));
    const id = nextId;
    nextId += 1;
    const reply = new Promise<unknown>((resolve, reject) => { waiting.set(id, { resolve, reject }); });
    port.postMessage({ id, request });
    return reply as Promise<Results[R['op']]>;
  }
  const tell = (request: Request) => { ask(request).catch((error: unknown) => { console.error(error); }); };
  const orMessage = (reply: Promise<SaveResult>) => reply.catch((error: unknown): SaveResult => ({ ok: false, message: plainMessage(error) }));

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    newGame: (options) => ask({ op: 'newGame', seed: options?.seed }),
    send: (command) => ask({ op: 'send', command, gameId: snapshot?.gameId ?? null })
      .catch((error: unknown): CommandResult => ({ ok: false, code: 'unknown', message: plainMessage(error) })),
    ask: <Q extends Query>(query: Q) => ask({ op: 'ask', query }) as Promise<AnswerTo<Q>>,
    setSpeed: (speed) => tell({ op: 'setSpeed', speed }),
    setLanguage: (language) => tell({ op: 'setLanguage', language }),
    leave: () => ask({ op: 'leave' }),
    listSaves: () => ask({ op: 'listSaves' }),
    save: (name) => orMessage(ask({ op: 'save', name })),
    load: (id) => orMessage(ask({ op: 'load', id })),
    deleteSave: (id) => ask({ op: 'deleteSave', id }),
    exportGame: () => ask({ op: 'exportGame' }),
    // Checked here as well, so that a huge file is not copied to the background thread first.
    importGame: async (text) => (text.length > MAX_FILE_LENGTH
      ? { ok: false, message: tr('This file is too big to be a Power Balance game.', 'Ce fichier est trop gros pour être une partie de Power Balance.') }
      : orMessage(ask({ op: 'importGame', text }))),
    setVisible: (visible) => tell({ op: 'setVisible', visible }),
    dispose: () => { stop(); port?.terminate(); },
  };
}
