import { describe, expect, it } from 'vitest';
import { memoryStore, setUp, tinyEngine } from './helpers';

describe('problems the player must know about', () => {
  it('says when the autosave fails and stops saying it once saving works', async () => {
    const store = memoryStore();
    const put = store.put.bind(store);
    let full = true;
    store.put = async (id, value) => { if (full) throw new Error('full'); await put(id, value); };
    const game = setUp({ store });
    await game.session.handle({ op: 'newGame' });
    const playAndPause = async () => {
      await game.session.handle({ op: 'setSpeed', speed: 2 });
      game.wait(500);
      await game.session.handle({ op: 'setSpeed', speed: 0 });
      await new Promise((resolve) => setTimeout(resolve, 0));
    };
    await playAndPause();
    expect(game.latest()!.problem).toMatch(/save it to a file/);
    full = false;
    await playAndPause();
    expect(game.latest()!.problem).toBeNull();
  });

  it('says when the simulation has stopped', async () => {
    const game = setUp({ engine: { ...tinyEngine, advance: () => { throw new Error('bug'); } } });
    await game.session.handle({ op: 'newGame' });
    await game.session.handle({ op: 'setSpeed', speed: 3 });
    game.wait(500);
    expect(game.latest()!.problem).toMatch(/load your last save/);
    expect(game.latest()!.speed).toBe(0);
  });
});
