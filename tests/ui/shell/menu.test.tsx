// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createFakeClient } from '../../../src/contract/fixtures';
import { useUi } from '../../../src/contract/uiState';
import { freshUi, show, snapshotNow } from './setup';

freshUi();

async function openMenu(client = createFakeClient('main')) {
  useUi.setState({ open: { panel: 'menu' } });
  const user = userEvent.setup();
  show(client);
  await screen.findByText('Before the dam');
  return { user, client, menu: within(screen.getByRole('region', { name: 'Menu' })) };
}
const chooseFile = (text: string) => fireEvent.change(screen.getByLabelText('Saved game file'), { target: { files: [new File([text], 'game.json')] } });

describe('menu', () => {
  it('lists saves with kind, in-game date and age, and explains damaged ones', async () => {
    const { menu } = await openMenu();
    const [auto, named, damaged] = menu.getAllByRole('listitem');
    expect(auto.textContent).toContain('Autosave');
    expect(auto.textContent).toContain('Year 2, 12 October, a minute ago');
    expect(named.textContent).toContain('(named save)');
    expect(named.textContent).toContain('Year 2, 3 July, yesterday');
    expect(damaged.textContent).toContain('This save cannot be opened. Your other games are not affected.');
    expect(within(damaged).queryByRole('button', { name: /Load/ })).toBeNull();
    expect(menu.getByText(/Saves stay in this browser on this device/)).toBeTruthy();
  });

  it('saves with a name', async () => {
    const { user, menu } = await openMenu();
    await user.click(menu.getByRole('button', { name: 'Save with a name' }));
    const field = menu.getByLabelText('Name for this save');
    await user.clear(field);
    await user.click(menu.getByRole('button', { name: 'Save' }));
    expect(menu.getByRole('alert').textContent).toContain('Type a name');
    await user.type(field, 'Before winter{Enter}');
    expect(await menu.findByText('Before winter')).toBeTruthy();
    expect(menu.getByRole('status').textContent).toContain('Saved as “Before winter”');
  });

  it('shows why a save failed', async () => {
    const client = createFakeClient('main');
    client.save = async () => ({ ok: false, message: 'There is no room left to save.' });
    const { user, menu } = await openMenu(client);
    await user.click(menu.getByRole('button', { name: 'Save with a name' }));
    await user.click(menu.getByRole('button', { name: 'Save' }));
    expect((await menu.findByRole('alert')).textContent).toBe('There is no room left to save.');
  });

  it('loads a save and leaves it as it was opened', async () => {
    const client = createFakeClient('main');
    client.setSpeed(3);
    const load = vi.spyOn(client, 'load');
    const { user, menu } = await openMenu(client);
    expect(snapshotNow(client).speed).toBe(0);
    await user.click(menu.getByRole('button', { name: 'Load Before the dam' }));
    await waitFor(() => expect(useUi.getState().open).toBeNull());
    expect(load).toHaveBeenCalledWith('s1');
    // The loaded game's own speed, not the 3 of the game that was left.
    expect(snapshotNow(client).speed).toBe(1);
  });

  it('shows the reason when a load fails, and stays open', async () => {
    const client = createFakeClient('main');
    client.load = async () => ({ ok: false, message: 'This saved game is damaged.' });
    const { user, menu } = await openMenu(client);
    await user.click(menu.getByRole('button', { name: 'Load Autosave' }));
    expect((await menu.findByRole('alert')).textContent).toBe('This saved game is damaged.');
    expect(useUi.getState().open).toEqual({ panel: 'menu' });
  });

  it('deletes only after a question inside the page', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    const { user, menu } = await openMenu();
    await user.click(menu.getByRole('button', { name: 'Delete Before the dam' }));
    await user.click(menu.getByRole('button', { name: 'Keep it' }));
    expect(menu.getByText('Before the dam')).toBeTruthy();
    await user.click(menu.getByRole('button', { name: 'Delete Before the dam' }));
    await user.keyboard('{Escape}');
    expect(menu.queryByRole('alertdialog')).toBeNull();
    expect(useUi.getState().open).toEqual({ panel: 'menu' });
    await user.click(menu.getByRole('button', { name: 'Delete Before the dam' }));
    await user.click(menu.getByRole('button', { name: 'Yes, delete it' }));
    await waitFor(() => expect(menu.queryByText('Before the dam')).toBeNull());
    expect(menu.getByText('Autosave')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('saves to a file', async () => {
    const createObjectURL = vi.fn(() => 'blob:game');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    let fileName = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { fileName = this.download; });
    const { user, menu } = await openMenu();
    await user.click(menu.getByRole('button', { name: 'Save to a file' }));
    expect((await menu.findByRole('status')).textContent).toContain('power-balance.json');
    expect(fileName).toBe('power-balance.json');
    expect(createObjectURL).toHaveBeenCalledOnce();
  });

  it('opens a file, and says clearly when a file is no good', async () => {
    const client = createFakeClient('main');
    const imported = vi.spyOn(client, 'importGame');
    const { menu } = await openMenu(client);
    chooseFile('nonsense');
    expect((await menu.findByRole('alert')).textContent).toBe('This file is not a Power Balance game.');
    expect(menu.getAllByRole('button', { name: /^Delete / })).toHaveLength(3);
    chooseFile('{}');
    await waitFor(() => expect(useUi.getState().open).toBeNull());
    expect(imported).toHaveBeenLastCalledWith('{}');
  });

  it('restarts with the same weather only after confirming', async () => {
    const client = createFakeClient('main');
    const newGame = vi.spyOn(client, 'newGame');
    const { user, menu } = await openMenu(client);
    await user.click(menu.getByRole('button', { name: 'Restart this map' }));
    await user.click(menu.getByRole('button', { name: 'Keep playing' }));
    expect(newGame).not.toHaveBeenCalled();
    await user.click(menu.getByRole('button', { name: 'Restart this map' }));
    await user.click(menu.getByRole('button', { name: 'Yes, restart' }));
    expect(newGame).toHaveBeenCalledWith({ seed: 1 });
    await waitFor(() => expect(useUi.getState().open).toBeNull());
    expect(snapshotNow(client).speed).toBe(0);
  });

  it('leaves to the start screen', async () => {
    useUi.setState({ tutorial: 'running' });
    const { user, client, menu } = await openMenu();
    await user.click(menu.getByRole('button', { name: 'Leave to start screen' }));
    expect(client.getSnapshot()).toBeNull();
    expect(useUi.getState()).toMatchObject({ open: null, tutorial: 'off' });
    expect(await screen.findByRole('heading', { name: 'Power Balance' })).toBeTruthy();
  });

  it('lists the keys and says the level cannot change', async () => {
    const { menu } = await openMenu();
    expect(menu.getByText(/Keys:/).textContent).toMatch(/Space.*1 2 3.*P plan.*M money.*G goals.*Esc close/);
    expect(menu.getByText('Level: Elementary. It cannot be changed during a game.')).toBeTruthy();
    expect(menu.queryByRole('combobox')).toBeNull();
    expect(menu.queryByRole('radio')).toBeNull();
  });
});
