// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createFakeClient } from '../../../src/contract/fixtures';
import { useUi } from '../../../src/contract/uiState';
import { freshUi, show, snapshotNow } from './setup';

freshUi();

describe('start screen', () => {
  it('says what the player takes on', () => {
    show('start');
    const page = screen.getByRole('main').textContent!;
    for (const part of ['Power Balance', 'Alpine River Valley', 'Dam 100 MW, coal 100 MW', '$60M, plus funding every 3 months', '2.1 million tonnes', 'One clean, reliable year']) {
      expect(page).toContain(part);
    }
    expect(screen.getByRole('img').getAttribute('alt')).toContain('dam');
  });

  it('offers Elementary and marks the other levels as coming later', () => {
    show('start');
    const levels = screen.getAllByRole<HTMLInputElement>('radio');
    expect(levels.map((level) => [level.value, level.checked, level.disabled])).toEqual([
      ['elementary', true, false], ['secondary', false, true], ['college', false, true], ['university', false, true],
    ]);
    expect(screen.getAllByText('Coming later')).toHaveLength(3);
  });

  it.each([['Start with tutorial', 'running'], ['Start without tutorial', 'off']])('%s', async (name, tutorial) => {
    useUi.setState({ open: { panel: 'menu' }, tutorial: 'off' });
    const user = userEvent.setup();
    const { client } = show('start');
    await user.click(screen.getByRole('button', { name }));
    expect(snapshotNow(client).speed).toBe(0);
    expect(useUi.getState()).toMatchObject({ tutorial, open: null });
  });

  it('continues from the autosave', async () => {
    const user = userEvent.setup();
    const { client } = show('start');
    const load = vi.spyOn(client, 'load');
    await user.click(await screen.findByRole('button', { name: 'Continue: Year 2, 12 October' }));
    expect(load).toHaveBeenCalledWith('auto');
    expect(client.getSnapshot()).not.toBeNull();
  });

  it('does not offer to continue a damaged or missing autosave', async () => {
    const client = createFakeClient('start');
    client.listSaves = async () => [{ id: 'auto', name: 'Autosave', kind: 'auto', savedAt: Date.now(), hour: 0, damaged: true }];
    const user = userEvent.setup();
    show(client);
    await user.click(screen.getByRole('button', { name: 'Open a saved game' }));
    expect(await screen.findByText(/This save cannot be opened/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Continue/ })).toBeNull();
  });

  it('opens a named save', async () => {
    const user = userEvent.setup();
    const { client } = show('start');
    await user.click(screen.getByRole('button', { name: 'Open a saved game' }));
    await user.click(await screen.findByRole('button', { name: 'Load Before the dam' }));
    await waitFor(() => expect(client.getSnapshot()).not.toBeNull());
  });

  it('opens a file, or says why it cannot', async () => {
    const user = userEvent.setup();
    const client = createFakeClient('start');
    const imported = vi.spyOn(client, 'importGame');
    show(client);
    await user.click(screen.getByRole('button', { name: 'Open a saved game' }));
    const choose = (text: string) => fireEvent.change(screen.getByLabelText('Saved game file'), { target: { files: [new File([text], 'game.json')] } });
    choose('broken');
    expect((await screen.findByRole('alert')).textContent).toBe('This file is not a Power Balance game.');
    choose('{}');
    await waitFor(() => expect(imported).toHaveBeenLastCalledWith('{}'));
  });
});
