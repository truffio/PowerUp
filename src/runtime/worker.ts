import { loadGameConfig } from '../contract/config';
import * as engine from '../sim/engine';
import { PlainError, plainMessage, type FromWorker, type ToWorker } from './messages';
import { Session } from './session';
import { createIndexedDbStore } from './storage';

const TICK_MS = 25;
const post = (message: FromWorker) => { self.postMessage(message); };

const session = new Session({
  cfg: loadGameConfig(),
  engine,
  store: createIndexedDbStore(),
  now: () => performance.now(),
  wallClock: () => Date.now(),
  random32: () => crypto.getRandomValues(new Uint32Array(1))[0],
  publish: (snapshot) => post({ type: 'snapshot', snapshot }),
  report: (problem) => { console.warn(problem); },
});

self.onmessage = ({ data: { id, request } }: MessageEvent<ToWorker>) => {
  session.handle(request).then(
    (value) => post({ type: 'reply', id, ok: true, value }),
    (error: unknown) => {
      // A PlainError is an expected refusal, not a fault.
      if (!(error instanceof PlainError)) console.error(error);
      post({ type: 'reply', id, ok: false, message: plainMessage(error) });
    },
  );
};
setInterval(() => session.tick(), TICK_MS);
