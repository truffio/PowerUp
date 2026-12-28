import { describe, expect, it, vi } from 'vitest';
import { plainMessage, type FromWorker, type ToWorker } from '../../src/runtime/messages';
import { createWorkerClient, type WorkerPort } from '../../src/runtime/workerClient';
import type { Session } from '../../src/runtime/session';
import { setUp } from './helpers';

/** A session behind a stand-in for the worker, with messages copied and delivered later, as in a browser. */
function connect() {
  let session: Session | null = null;
  const port: WorkerPort = {
    onmessage: null, onerror: null, terminate: vi.fn(),
    postMessage(message: ToWorker) {
      const { id, request } = structuredClone(message);
      queueMicrotask(() => session!.handle(request).then(
        (value) => deliver({ type: 'reply', id, ok: true, value }),
        (error: unknown) => deliver({ type: 'reply', id, ok: false, message: plainMessage(error) }),
      ));
    },
  };
  const deliver = (message: FromWorker) => { const data = structuredClone(message); queueMicrotask(() => port.onmessage?.({ data } as MessageEvent<FromWorker>)); };
  const game = setUp();
  const push = game.snapshots.push.bind(game.snapshots);
  game.snapshots.push = (snapshot) => { deliver({ type: 'snapshot', snapshot }); return push(snapshot); };
  ({ session } = game);
  const start = vi.fn(() => port);
  return { client: createWorkerClient(start), start, port, game };
}

describe('client', () => {
  it('shows a change as soon as the command is answered', async () => {
    const { client, start } = connect();
    const heard = vi.fn();
    const stop = client.subscribe(heard);
    expect(client.getSnapshot()).toBeNull();
    await client.newGame({ seed: 4 });
    const first = client.getSnapshot();
    expect(first).toMatchObject({ seed: 4, speed: 0, hour: 0 });
    expect(await client.send({ type: 'setLimit', assetId: 'dam', limitMW: 25 })).toEqual({ ok: true });
    expect(client.getSnapshot()!.stations[0].limitMW).toBe(25);
    expect(client.getSnapshot()).not.toBe(first);
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    await client.leave();
    expect(client.getSnapshot()).toBeNull();
    expect(heard).toHaveBeenCalledTimes(2);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('matches answers to questions, and gives errors as plain messages', async () => {
    const { client } = connect();
    await expect(client.ask({ type: 'money' })).rejects.toThrow('Start or open a game first.');
    await client.newGame();
    const [money, saves] = await Promise.all([client.ask({ type: 'money' }), client.listSaves()]);
    expect(money).toEqual({ hour: 0 });
    expect(saves).toEqual([]);
    expect(await client.load('nothing')).toMatchObject({ ok: false });
    expect(await client.importGame('x')).toMatchObject({ ok: false });
    expect(await client.importGame(' '.repeat(20_000_001))).toMatchObject({ ok: false });
  });

  it('explains when the worker cannot start', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const blocked = createWorkerClient(() => { throw new Error('blocked'); });
    await expect(blocked.newGame()).rejects.toThrow('could not start');
    const { client, port } = connect();
    port.postMessage = () => {};
    const waiting = client.save('x');
    port.onerror!({ message: 'not found' } as ErrorEvent);
    expect(await waiting).toMatchObject({ ok: false, message: expect.stringContaining('could not start') });
    expect(await client.send({ type: 'keepOpen', assetId: 'dam' })).toMatchObject({ ok: false });
    quiet.mockRestore();
  });
});
