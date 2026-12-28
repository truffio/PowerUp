import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import type { SaveInfo, SaveResult } from '../../src/contract/client';
import type { GameState } from '../../src/contract/state';
import { MAX_FILE_LENGTH } from '../../src/runtime/saveFormat';
import { PlainError } from '../../src/runtime/messages';
import type { Engine } from '../../src/runtime/session';
import { createIndexedDbStore, type SaveStore } from '../../src/runtime/storage';
import * as real from '../../src/sim/engine';
import { cfg, memoryStore, setLimit, setUp, tinyEngine, type Setup } from './helpers';

let databases = 0;
const freshName = () => { databases += 1; return `test-${databases}`; };
const list = (game: Setup) => game.session.handle({ op: 'listSaves' }) as Promise<SaveInfo[]>;
const load = (game: Setup, id: string) => game.session.handle({ op: 'load', id }) as Promise<SaveResult>;
const importText = (game: Setup, text: string) => game.session.handle({ op: 'importGame', text }) as Promise<SaveResult>;
const exportText = async (game: Setup) => (await game.session.handle({ op: 'exportGame' }) as { text: string }).text;

async function started(store: SaveStore = createIndexedDbStore(freshName()), engine?: Engine) {
  const game = setUp({ store, engine });
  await game.session.handle({ op: 'newGame', seed: 3 });
  await run(game, 1000);
  return game;
}
async function run(game: Setup, ms: number) {
  await game.session.handle({ op: 'setSpeed', speed: 2 });
  game.wait(ms);
  await game.session.handle({ op: 'setSpeed', speed: 0 });
}

describe('saves', () => {
  it.each([['tiny', tinyEngine], ['real', real as Engine]])('continue exactly like an uninterrupted game (%s engine)', async (_name, engine) => {
    const name = freshName();
    const game = await started(createIndexedDbStore(name), engine);
    expect(await game.session.handle({ op: 'save', name: '  Before the dam ' })).toEqual({ ok: true });
    const start = (await game.state()).hour;
    const expected: GameState = await game.state();
    engine.advance(expected, cfg, 2000);

    const later = setUp({ store: createIndexedDbStore(name), engine });
    const saves = await list(later);
    expect(saves.map((save) => [save.name, save.kind, save.damaged]).sort()).toEqual([['Autosave', 'auto', false], ['Before the dam', 'named', false]]);
    for (const save of saves) {
      expect(await load(later, save.id)).toEqual({ ok: true });
      expect(later.latest()).toMatchObject({ hour: start, speed: 0, seed: 3 });
      const state: GameState = await later.state();
      engine.advance(state, cfg, 2000);
      expect(state).toEqual(expected);
    }
  });

  it('can be deleted, and a missing one is explained', async () => {
    const game = await started();
    await game.session.handle({ op: 'save', name: '' });
    const named = (await list(game)).find((save) => save.kind === 'named')!;
    expect(named.name).toBe('Saved game');
    await game.session.handle({ op: 'deleteSave', id: named.id });
    expect((await list(game)).map((save) => save.id)).toEqual(['auto']);
    expect(await load(game, named.id)).toMatchObject({ ok: false, message: expect.stringContaining('no longer exists') });
  });

  it('list damaged entries without blocking the others', async () => {
    const name = freshName();
    const game = await started(createIndexedDbStore(name));
    await game.session.handle({ op: 'save', name: 'Good' });
    const db = await openDB(name, 1);
    const good = await db.get('saves', 'auto');
    await db.put('saves', { ...good, name: 'Broken', state: { ...good.state, assets: 'none' } }, 'save-broken');
    await db.put('saves', 'rubbish', 'save-rubbish');
    await db.put('saves', { ...good, name: 'Newer', version: 99 }, 'save-newer');
    const saves = await list(game);
    expect(Object.fromEntries(saves.map((save) => [save.id, save.damaged]))).toMatchObject({ auto: false, 'save-broken': true, 'save-rubbish': true, 'save-newer': false });

    const before = await game.state();
    for (const id of ['save-broken', 'save-rubbish']) expect(await load(game, id)).toMatchObject({ ok: false, message: expect.stringContaining('damaged') });
    expect(await load(game, 'save-newer')).toMatchObject({ ok: false, message: expect.stringContaining('different version') });
    expect(await game.state()).toEqual(before);
    expect(await load(game, saves.find((save) => save.name === 'Good')!.id)).toEqual({ ok: true });
  });

  it('keep the running game when another is opened', async () => {
    const store = memoryStore();
    const game = await started(store);
    await game.session.handle({ op: 'save', name: 'Old' });
    const old = (await list(game)).find((save) => save.kind === 'named')!;
    await game.session.handle(setLimit(12));
    await load(game, old.id);
    expect((store.data.get('auto') as { state: GameState }).state.assets[0].limitMW).toBe(12);
  });

  it.each([['unavailable', 'does not let the game keep saves'], ['full', 'no room left']])('are not needed to play when storage is %s', async (kind, words) => {
    const fail = async (): Promise<never> => { throw new PlainError(words); };
    const game = await started({ ids: kind === 'full' ? async () => [] : fail, get: fail, put: fail, delete: fail });
    const { hour } = game.latest()!;
    expect(await game.session.handle({ op: 'save', name: 'x' })).toEqual({ ok: false, message: words });
    expect(await list(game)).toEqual([]);
    await run(game, 1000);
    expect(game.latest()!.hour).toBeGreaterThan(hour);
    await game.session.handle({ op: 'leave' });
    expect(game.latest()).toBeNull();
  });

  it('turn browser errors into plain messages', async () => {
    const { indexedDB } = globalThis;
    const open = (error: Error) => { globalThis.indexedDB = { open: () => { throw error; } } as unknown as IDBFactory; };
    try {
      open(new DOMException('no', 'SecurityError'));
      await expect(createIndexedDbStore('x').put('a', 1)).rejects.toThrow('does not let the game keep saves');
      open(new DOMException('no', 'QuotaExceededError'));
      await expect(createIndexedDbStore('x').put('a', 1)).rejects.toThrow('no room left');
    } finally { globalThis.indexedDB = indexedDB; }
  });
});

describe('files', () => {
  it('restore the same game and leave the saves alone', async () => {
    const game = await started();
    await game.session.handle(setLimit(33));
    const { fileName, text } = await game.session.handle({ op: 'exportGame' }) as { fileName: string; text: string };
    expect(fileName).toMatch(/^power-balance-year-1-january-\d+\.json$/);
    expect(JSON.parse(text)).toMatchObject({ format: 'power-balance-save', version: 1, difficultyId: 'elementary' });
    const before = await game.state();
    const saves = await list(game);
    const other = await started();
    const otherSaves = await list(other);
    expect(await importText(other, text)).toEqual({ ok: true });
    expect(await other.state()).toEqual(before);
    expect(other.latest()!.speed).toBe(0);
    expect(await list(other)).toEqual(otherSaves);
    expect(await list(game)).toEqual(saves);
  });

  const edit = (change: (record: { [key: string]: unknown; state: GameState }) => void) => (text: string) => {
    const record = JSON.parse(text);
    change(record);
    return JSON.stringify(record);
  };
  it.each<[string, (text: string) => string, string]>([
    ['cut short', (text) => text.slice(0, -50), 'damaged'],
    ['another kind of file', () => 'hello', 'not a Power Balance game'],
    ['other JSON', () => '[1,2]', 'not a Power Balance game'],
    ['too big', () => ' '.repeat(MAX_FILE_LENGTH + 1), 'too big'],
    ['another version', edit((record) => { record.version = 2; }), 'different version'],
    ['other figures', edit((record) => { record.parameterSet = 'old'; }), 'different game figures'],
    ['another level', edit((record) => { record.difficultyId = 'university'; }), 'level'],
    ['another map', edit((record) => { record.state.scenarioId = 'moon'; }), 'map'],
    ['words for numbers', edit((record) => { record.state.money.cashUSD = 'lots' as never; }), 'damaged'],
    ['a missing number', edit((record) => { record.state.money.cashUSD = NaN; }), 'damaged'],
    ['an unknown technology', edit((record) => { record.state.assets[0].technologyId = 'magic' as never; }), 'damaged'],
    ['an unknown plot', edit((record) => { record.state.assets[0].plotId = 'atlantis'; }), 'damaged'],
    ['two stations on one plot', edit((record) => { record.state.assets.forEach((asset) => { asset.plotId = 'north-ridge'; }); }), 'damaged'],
    ['a limit above the rated size', edit((record) => { record.state.assets[0].limitMW = 1e5; }), 'damaged'],
    ['too much water', edit((record) => { record.state.reservoirs[0].levelMWh *= 100; }), 'damaged'],
    ['a dam without water', edit((record) => { record.state.reservoirs = []; }), 'damaged'],
    ['clouds out of range', edit((record) => { record.state.weather.cloudiness = 7; }), 'damaged'],
    ['a different hour', edit((record) => { record.hour = 1; }), 'damaged'],
    ['a missing part', edit((record) => { delete (record.state as Partial<GameState>).alerts; }), 'damaged'],
  ])('are refused when %s, and the running game goes on', async (_name, change, words) => {
    const game = await started();
    const before = await game.state();
    const { gameId } = game.latest()!;
    const result = await importText(game, change(await exportText(game)));
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining(words) });
    expect(await game.state()).toEqual(before);
    expect(game.latest()!.gameId).toBe(gameId);
  });

  it('are refused when they look right but stop the simulation', async () => {
    const engine: Engine = { ...tinyEngine, advance: (state, config, hours) => { if (state.money.cashUSD === 7) throw new Error('trap'); return tinyEngine.advance(state, config, hours); } };
    const game = await started(undefined, engine);
    const text = edit((record) => { record.state.money.cashUSD = 7; })(await exportText(game));
    expect(await importText(game, text)).toMatchObject({ ok: false, message: expect.stringContaining('damaged') });
  });
});
