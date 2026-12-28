import { openDB, type IDBPDatabase } from 'idb';
import { PlainError } from './messages';

/** Where saves are kept. Values come back unchecked. Failures are `PlainError`s. */
export interface SaveStore {
  ids(): Promise<string[]>;
  get(id: string): Promise<unknown>;
  put(id: string, value: unknown): Promise<void>;
  delete(id: string): Promise<void>;
}

const STORE = 'saves';
const UNAVAILABLE = 'This browser does not let the game keep saves. You can keep playing, and save your game to a file instead.';
const FULL = 'There is no room left on this device for another save. Delete an old save, or save your game to a file instead.';

function toPlain(error: unknown): PlainError {
  const full = error instanceof Error && error.name === 'QuotaExceededError';
  return new PlainError(full ? FULL : UNAVAILABLE, { cause: error });
}

export function createIndexedDbStore(databaseName = 'power-balance'): SaveStore {
  let database: Promise<IDBPDatabase> | null = null;
  let tail: Promise<unknown> = Promise.resolve();

  function open(): Promise<IDBPDatabase> {
    if (!database) {
      const forget = () => { database = null; };
      database = openDB(databaseName, 1, { upgrade: (db) => { db.createObjectStore(STORE); }, terminated: forget });
      database.catch(forget);
    }
    return database;
  }
  /** One at a time and in order, so a list always includes a save that was asked for before it. */
  function run<T>(work: (db: IDBPDatabase) => Promise<T>): Promise<T> {
    const result = tail.then(async () => {
      try { return await work(await open()); } catch (error) { throw toPlain(error); }
    });
    tail = result.catch(() => undefined);
    return result;
  }

  return {
    ids: () => run(async (db) => (await db.getAllKeys(STORE)).map(String)),
    get: (id) => run((db) => db.get(STORE, id)),
    put: (id, value) => run(async (db) => { await db.put(STORE, value, id); }),
    delete: (id) => run((db) => db.delete(STORE, id)),
  };
}
