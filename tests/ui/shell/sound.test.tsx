// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { EXAMPLES } from '../../../src/contract/fixtures';
import { useUi } from '../../../src/contract/uiState';
import { tonesFor } from '../../../src/ui/shell/useSounds';
import { change, freshUi, show } from './setup';

freshUi();

const { busy, main, shortage, won } = EXAMPLES;

describe('sounds', () => {
  it('are for an opened project, a new shortage and a win', () => {
    const solar = { ...busy.stations[0], id: 'a3', plotId: 'south-meadow' };
    expect(tonesFor(busy, { ...busy, projects: [], stations: [...busy.stations, solar] })).toEqual(['opened']);
    expect(tonesFor(main, shortage)).toEqual(['shortage']);
    expect(tonesFor(main, won)).toEqual(['victory']);
  });

  it('are silent for a cancelled project, a lasting shortage or another game', () => {
    expect(tonesFor(busy, { ...busy, projects: [] })).toEqual([]);
    expect(tonesFor(shortage, shortage)).toEqual([]);
    expect(tonesFor(main, { ...shortage, gameId: 'other' })).toEqual([]);
  });

  it('play only when the setting is on', () => {
    const start = vi.fn();
    const node = () => ({ connect: (next: unknown) => next, start, stop: vi.fn(), frequency: { value: 0 }, gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() } });
    vi.stubGlobal('AudioContext', class { state = 'running'; currentTime = 0; destination = {}; createOscillator = node; createGain = node; });
    const { client } = show();
    change(client, { balance: shortage.balance });
    expect(start).not.toHaveBeenCalled();
    change(client, { balance: main.balance });
    useUi.setState({ settings: { ...useUi.getState().settings, sound: true } });
    change(client, { outcome: { kind: 'won', hour: 1 } });
    expect(start).toHaveBeenCalled();
  });
});
