/** Play comfortably: TO-38, TO-39, TO-41, TO-46 and TO-47. */
import { fromRecord, newState, type Prepared } from './helpers/saves';
import {
  asFile, closePanel, dateLine, expect, guide, openFile, panel, pause, place, runUntil, saveToFile, startSeedOne, test, waitForGame,
} from './helpers/support';
import type { Locator, Page } from '@playwright/test';

/** The hour in the autosave slot, or null. */
const autosavedHour = (page: Page) => page.evaluate(() => new Promise<number | null>((resolve, reject) => {
  const open = indexedDB.open('power-balance');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const get = open.result.transaction('saves').objectStore('saves').get('auto');
    get.onsuccess = () => { resolve((get.result as { state: { hour: number } } | undefined)?.state.hour ?? null); open.result.close(); };
    get.onerror = () => reject(get.error);
  };
}));
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

async function saveNamed(page: Page, name: string): Promise<void> {
  await guide(page, 'menu').click();
  const menu = panel(page, 'Menu');
  await menu.getByRole('button', { name: 'Save with a name' }).click();
  await menu.getByRole('textbox', { name: 'Name for this save' }).fill(name);
  await menu.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(menu.getByRole('status')).toContainText(`Saved as “${name}”.`);
  await menu.getByRole('button', { name: 'Close Menu' }).click();
}

test('TO-38.1 after a reload the game continues with the same future', async ({ page }) => {
  await startSeedOne(page);
  await place(page, 'south-meadow').click();
  await guide(page, 'build-confirm').click();
  await closePanel(page);
  await runUntil(page, 3, () => expect(dateLine(page)).toHaveText(/February, Year 1/));
  const before = (await saveToFile(page)).record.state;
  await expect.poll(() => autosavedHour(page), { message: 'the game is saved by itself' }).toBe(before.hour);
  await saveNamed(page, 'Before the winter');

  await page.reload();
  await page.getByRole('button', { name: /^Continue: Year 1/ }).click();
  await waitForGame(page);
  await expect(guide(page, 'pause')).toHaveAttribute('aria-pressed', 'true');
  expect((await saveToFile(page)).record.state).toEqual(before);

  // Playing on gives exactly what an uninterrupted run gives, weather included.
  await runUntil(page, 3, () => expect(dateLine(page)).toHaveText(/March, Year 1$/));
  const after = (await saveToFile(page)).record.state;
  const uninterrupted: Prepared = (await fromRecord({ ...(await saveToFile(page)).record, state: before })).to(after.hour);
  expect(after).toEqual(plain(uninterrupted.state));

  await page.reload();
  await page.getByRole('button', { name: 'Open a saved game' }).click();
  await page.getByRole('button', { name: 'Load Before the winter' }).click();
  await waitForGame(page);
  expect((await saveToFile(page)).record.state).toEqual(before);
});

test('TO-38.2 a broken save harms nothing else', async ({ page }) => {
  await startSeedOne(page);
  await place(page, 'south-meadow').click();
  await guide(page, 'build-confirm').click();
  await closePanel(page);
  await saveNamed(page, 'Good one');
  await saveNamed(page, 'Unlucky one');
  const good = (await saveToFile(page)).record.state;

  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('power-balance');
    open.onsuccess = () => {
      const change = open.result.transaction('saves', 'readwrite');
      change.oncomplete = () => { open.result.close(); resolve(); };
      change.onerror = () => reject(change.error);
      change.objectStore('saves').openCursor().onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (!cursor) return;
        const value = cursor.value as { name: string; state: { money: unknown } };
        if (value.name === 'Unlucky one') cursor.update({ ...value, state: { ...value.state, money: 'gone' } });
        cursor.continue();
      };
    };
  }));
  await page.reload();
  await page.getByRole('button', { name: 'Open a saved game' }).click();
  const broken = page.locator('.menu-save', { hasText: 'Unlucky one' });
  await expect(broken).toContainText('Damaged.');
  await expect(broken).toContainText('This save cannot be opened. Your other games are not affected.');
  await expect(broken.getByRole('button', { name: /^Load/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Load Good one' }).click();
  await waitForGame(page);
  expect((await saveToFile(page)).record.state).toEqual(good);
});

/** Everything the player can press, and its smallest side. */
async function smallTargets(page: Page, screen: string): Promise<string[]> {
  return page.evaluate((where) => {
    const found: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, summary, [role="button"], [role="switch"], [role="tab"], [role="slider"], [tabindex="0"]')) {
      // A radio button or checkbox is pressed through its label.
      const target = element instanceof HTMLInputElement && (element.type === 'radio' || element.type === 'checkbox') ? element.closest('label') ?? element : element;
      if (!target.checkVisibility({ checkVisibilityCSS: true })) continue;
      const box = target.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1) continue;
      if (box.width >= 43.5 && box.height >= 43.5) continue;
      const name = (target.getAttribute('aria-label') ?? target.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
      found.push(`${where}: ${target.tagName.toLowerCase()} "${name}" is ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
    return found;
  }, screen);
}

test('TO-39.1 everything works by touch, with targets at least 44 pixels @touch', async ({ page }) => {
  const small: string[] = [];
  const measure = async (screen: string) => { small.push(...await smallTargets(page, screen)); };
  const close = async () => {
    await page.locator('.app-panel .panel-head button').tap();
    await expect(page.locator('.app-panel')).toHaveCount(0);
  };

  await page.goto('/');
  await page.getByRole('button', { name: 'Open a saved game' }).tap();
  await measure('start screen');
  await page.getByRole('button', { name: 'Start without tutorial' }).tap();
  await waitForGame(page);
  await measure('map');

  await place(page, 'south-meadow').tap();
  await expect(panel(page, 'Build on South Meadow')).toBeVisible();
  await measure('build');
  await guide(page, 'option-solar').tap();
  await guide(page, 'build-confirm').tap();
  await expect(panel(page, 'South Meadow solar farm')).toBeVisible();
  await measure('project');
  await close();

  await place(page, 'coal-plant').tap();
  const coal = panel(page, 'Coal plant');
  await measure('station');
  await coal.getByRole('button', { name: 'Lower the limit by 10 MW' }).tap();
  await coal.getByRole('button', { name: 'Set limit' }).tap();
  await expect(coal).toContainText('Limited to');
  await close();

  await guide(page, 'speed-2').tap();
  await expect(guide(page, 'speed-2')).toHaveAttribute('aria-pressed', 'true');
  await expect(dateLine(page)).not.toHaveText('1 January, Year 1');
  await guide(page, 'pause').tap();
  await expect(guide(page, 'pause')).toHaveAttribute('aria-pressed', 'true');

  for (const [nav, title] of [['nav-plan', 'Plan and history'], ['nav-money', 'Money and carbon'], ['nav-goals', 'Goals'], ['nav-glossary', 'Glossary'], ['menu', 'Menu']]) {
    await guide(page, nav).tap();
    await expect(panel(page, title)).toBeVisible();
    await measure(title);
    if (title === 'Plan and history') {
      await panel(page, title).getByRole('button', { name: 'Last day' }).tap();
      await expect(panel(page, title).getByRole('slider').first()).toBeVisible();
      await measure('history');
    }
    if (title === 'Glossary') {
      await panel(page, title).getByRole('button', { name: 'Where our numbers come from' }).tap();
      await expect(panel(page, 'Where our numbers come from')).toBeVisible();
      // The links in the list of sources are measured by the next test.
      small.push(...(await smallTargets(page, 'sources')).filter((line) => !line.startsWith('sources: a ')));
    }
    await close();
  }
  expect([...new Set(small)], 'targets smaller than 44 by 44 pixels').toEqual([]);
});

test('TO-39.1 the links to the sources are large enough to tap @touch', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start without tutorial' }).tap();
  await waitForGame(page);
  await guide(page, 'nav-glossary').tap();
  await panel(page, 'Glossary').getByRole('button', { name: 'Where our numbers come from' }).tap();
  await expect(panel(page, 'Where our numbers come from')).toBeVisible();
  const links = (await smallTargets(page, 'sources')).filter((line) => line.startsWith('sources: a '));
  expect(links, 'links smaller than 44 by 44 pixels').toEqual([]);
});

test('TO-39.2 the shortcuts do what the menu says', async ({ page }) => {
  await startSeedOne(page);
  const speeds = ['pause', 'speed-1', 'speed-2', 'speed-3'];
  const press = async (key: string, pressed: number) => {
    await page.keyboard.press(key);
    await expect(guide(page, speeds[pressed]), `after ${key}`).toHaveAttribute('aria-pressed', 'true');
  };
  await press('Space', 1);
  await press('Space', 0);
  await press('2', 2);
  await press('Space', 0);
  await press('Space', 2);
  await press('3', 3);
  await press('1', 1);
  await press('Space', 0);

  for (const [key, title] of [['p', 'Plan and history'], ['m', 'Money and carbon'], ['g', 'Goals']]) {
    await page.keyboard.press(key);
    await expect(panel(page, title)).toBeVisible();
    await page.keyboard.press(key);
    await expect(page.locator('.app-panel')).toHaveCount(0);
    await page.keyboard.press(key);
    await expect(panel(page, title)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.app-panel')).toHaveCount(0);
  }
  await guide(page, 'menu').click();
  await expect(page.locator('.menu-footnotes')).toContainText(/Keys: ?Space pause or go on ?1 2 3 speed ?P plan ?M money ?G goals ?Esc close/);
  await page.keyboard.press('Escape');
  await expect(page.locator('.app-panel')).toHaveCount(0);
});

test('TO-41.1 sources, assumptions and simplifications are labelled', async ({ page }) => {
  await startSeedOne(page);
  await guide(page, 'nav-glossary').click();
  await panel(page, 'Glossary').getByRole('button', { name: 'Where our numbers come from' }).click();
  const sources = panel(page, 'Where our numbers come from');
  const simple = sources.locator('.note', { hasText: 'Game simplifications' });
  await expect(simple).toContainText('A 35% subsidy lowers what you pay for new stations.');
  await expect(simple).toContainText('Building times are halved. Real projects take longer.');
  await sources.getByRole('button', { name: 'Show every figure' }).click();
  await expect(sources.getByText(/^Reference data: .+\[R\d\]/).first()).toBeVisible();
  await expect(sources.getByText('Game assumption', { exact: true }).first()).toBeVisible();
  // Every figure says which of the two it is.
  const figures = sources.locator('.learn-figures li');
  expect(await figures.count()).toBeGreaterThan(20);
  expect(await figures.filter({ hasNot: page.locator('.learn-label') }).count()).toBe(0);
  await expect(figures.filter({ hasText: 'subsidy' }).first()).toBeVisible();
  await expect(sources.getByRole('heading', { name: 'Rules the game made up' })).toBeVisible();
  const links = sources.locator('.learn-links a');
  expect(await links.count()).toBeGreaterThan(5);
  for (const link of await links.all()) await expect(link).toHaveAttribute('href', /^https:\/\//);
});

const DAMAGED_FILE = 'This file is damaged and cannot be opened. Your saved games are not affected.';

test('TO-46.1 a game can be kept as a file', async ({ page }) => {
  await startSeedOne(page);
  await place(page, 'south-meadow').click();
  await guide(page, 'build-confirm').click();
  await closePanel(page);
  await runUntil(page, 2, () => expect(dateLine(page)).toHaveText(/^([3-9]|[12]\d) January, Year 1$/));
  const kept = await saveToFile(page);
  expect(kept.name).toMatch(/^power-balance-year-1-january-\d+\.json$/);

  const choose = async (button: Locator, file: ReturnType<typeof asFile>) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button.click()]);
    await chooser.setFiles(file);
  };
  await openFile(page, (await newState(7)).file());
  expect((await saveToFile(page)).record.state.seed).toBe(7);
  await guide(page, 'menu').click();
  await choose(panel(page, 'Menu').getByRole('button', { name: 'Open a file' }), asFile(kept.text, kept.name));
  await expect(page.locator('.app-panel')).toHaveCount(0);
  expect((await saveToFile(page)).record.state).toEqual(kept.record.state);

  const wrongMoney = JSON.stringify({ ...kept.record, state: { ...kept.record.state, money: { ...kept.record.state.money, cashUSD: 'lots' } } });
  for (const [text, message] of [
    [kept.text.slice(0, kept.text.length / 2), DAMAGED_FILE],
    [wrongMoney, DAMAGED_FILE],
    ['{"shopping":["milk"]}', 'This file is not a Power Balance game.'],
  ]) {
    await guide(page, 'menu').click();
    const menu = panel(page, 'Menu');
    await choose(menu.getByRole('button', { name: 'Open a file' }), asFile(text, 'broken.json'));
    await expect(menu.getByRole('alert')).toHaveText(message);
    await menu.getByRole('button', { name: 'Close Menu' }).click();
    expect((await saveToFile(page)).record.state, 'nothing changed').toEqual(kept.record.state);
  }

  await page.goto('/');
  await page.getByRole('button', { name: 'Open a saved game' }).click();
  await choose(page.getByRole('button', { name: 'Open a file' }), asFile(kept.text.slice(0, -40), 'broken.json'));
  await expect(page.getByRole('alert')).toHaveText(DAMAGED_FILE);
  await choose(page.getByRole('button', { name: 'Open a file' }), asFile(kept.text, kept.name));
  await waitForGame(page);
  expect((await saveToFile(page)).record.state).toEqual(kept.record.state);
});

/** A stretch of river with no station next to it: only decoration moves there. */
async function river(page: Page): Promise<Buffer> {
  const box = (await page.locator('.map-picture canvas').boundingBox())!;
  return page.screenshot({ clip: { x: box.x + box.width * 0.52, y: box.y + box.height * 0.69, width: 200, height: 60 } });
}
const running = (page: Page) => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length);
/** Whether two pictures of the river, a moment apart, differ. A blank picture, before the art is drawn, is an error. */
async function riverMoves(page: Page): Promise<boolean> {
  const first = await river(page);
  expect(first.length, 'the river is drawn').toBeGreaterThan(2000);
  // Time passing is the point: decoration moves in real time.
  await page.waitForTimeout(700);
  return !first.equals(await river(page));
}
/** The map draws its first pictures over a moment, so stillness is waited for. */
const riverIsStill = (page: Page) => expect(async () => expect(await riverMoves(page), 'the river is still').toBe(false)).toPass({ timeout: 8000 });

test.describe('with the device set to reduce motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('TO-47.1 less movement starts on, is remembered and stops decoration', async ({ page }) => {
    await startSeedOne(page);
    const root = page.locator('html');
    const toggle = page.getByRole('switch', { name: 'Less movement' });
    await expect(root).toHaveAttribute('data-movement', 'less');
    await riverIsStill(page);
    expect(await running(page), 'nothing on the page is animated').toBe(0);

    await guide(page, 'menu').click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(root).toHaveAttribute('data-movement', 'normal');

    await page.reload();
    await page.getByRole('button', { name: 'Start without tutorial' }).click();
    await waitForGame(page);
    await expect(root).toHaveAttribute('data-movement', 'normal');
    await expect(async () => expect(await riverMoves(page), 'with movement on, the river flows').toBe(true)).toPass({ timeout: 8000 });
    await guide(page, 'menu').click();
    await expect(toggle, 'the choice is remembered, although the device prefers less').toHaveAttribute('aria-checked', 'false');
    await toggle.click();
    await expect(root).toHaveAttribute('data-movement', 'less');
    await panel(page, 'Menu').getByRole('button', { name: 'Close Menu' }).click();
    await riverIsStill(page);

    await page.reload();
    await page.getByRole('button', { name: 'Start without tutorial' }).click();
    await waitForGame(page);
    await expect(root).toHaveAttribute('data-movement', 'less');
    await pause(page);
    await riverIsStill(page);
  });
});
