import type { GameClient } from '../contract/client';
import { createWorkerClient, type WorkerPort } from './workerClient';

let running: { client: GameClient; stop(): void } | null = null;

/** The page has one game, so asking again gives the same client and never a second background thread. */
export function createClient(): GameClient {
  if (running) return running.client;
  const client = createWorkerClient(() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'simulation' }) as WorkerPort);
  const onVisibility = () => client.setVisible(document.visibilityState === 'visible');
  document.addEventListener('visibilitychange', onVisibility);
  if (document.visibilityState !== 'visible') onVisibility();
  running = { client, stop: () => { document.removeEventListener('visibilitychange', onVisibility); client.dispose(); } };
  return client;
}

import.meta.hot?.dispose(() => { running?.stop(); running = null; });
