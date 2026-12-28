import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import type { SaveRecord } from '../../../src/runtime/saveFormat';
import { newState } from './saves';

export { expect };

/**
 * Every test fails on any error in the page or in the simulation's background thread. The game starts in
 * French; these tests read the English text unless they say `test.use({ english: false })`.
 */
export const test = base.extend<{ english: boolean; consoleErrors: string[] }>({
  english: [true, { option: true }],
  page: async ({ page, english }, provide) => {
    if (english) await page.addInitScript(() => { if (localStorage.getItem('powerup.settings') === null) localStorage.setItem('powerup.settings', '{"language":"en"}'); });
    await provide(page);
  },
  consoleErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', (error) => errors.push(`Uncaught: ${error.message}`));
    page.on('worker', (worker) => worker.on('console', (message) => { if (message.type() === 'error') errors.push(`Worker: ${message.text()}`); }));
    await use(errors);
    expect(errors, 'errors in the console').toEqual([]);
  }, { auto: true }],
});

export const map = (page: Page): Locator => page.getByRole('region', { name: 'Map of the valley' });
/** A screen or side panel, by its heading. */
export const panel = (page: Page, name: string | RegExp): Locator => page.getByRole('region', { name, exact: typeof name === 'string' });
/** A plot, station or the town on the map. */
export const place = (page: Page, id: string): Locator => page.locator(`[data-place="${id}"]`);
export const guide = (page: Page, id: string): Locator => page.locator(`[data-guide="${id}"]`);
export const balance = (page: Page): Locator => guide(page, 'balance');
export const dateLine = (page: Page): Locator => page.locator('.shell-when > p').nth(0);
export const skyLine = (page: Page): Locator => page.locator('.shell-when > p').nth(1);

export async function waitForGame(page: Page): Promise<void> {
  await expect(map(page)).toBeVisible();
  await expect(page.locator('.map-picture canvas')).toBeVisible();
}

export async function startNewGame(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start without tutorial' }).click();
  await waitForGame(page);
}

export const asFile = (text: string, name = 'game.json') => ({ name, mimeType: 'application/json', buffer: Buffer.from(text) });

/** Opens a game from the start screen through "Open a file". The game opens paused. */
export async function openFile(page: Page, text: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open a saved game' }).click();
  await page.getByLabel('Saved game file').setInputFiles(asFile(text));
  await waitForGame(page);
}

/** The procedures' usual start: Alpine River Valley, Elementary, seed 1, no tutorial. */
export async function startSeedOne(page: Page): Promise<void> {
  await openFile(page, (await newState()).file());
}

export async function setSpeed(page: Page, speed: 1 | 2 | 3): Promise<void> {
  await guide(page, `speed-${speed}`).click();
  await expect(guide(page, `speed-${speed}`)).toHaveAttribute('aria-pressed', 'true');
}
export async function pause(page: Page): Promise<void> {
  await guide(page, 'pause').click();
  await expect(guide(page, 'pause')).toHaveAttribute('aria-pressed', 'true');
}
/** Starts time again whenever a danger alert stops it, until something holds. */
export async function goingOn(page: Page, speed: 1 | 2 | 3, holds: () => Promise<void>): Promise<void> {
  let done = false;
  const keepGoing = (async () => {
    while (!done) {
      const stopped = guide(page, 'pause').and(page.locator('[aria-pressed="true"]'));
      if (await stopped.count() > 0 && !done) await guide(page, `speed-${speed}`).click({ timeout: 1000 }).catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  })();
  try { await holds(); } finally { done = true; await keepGoing; }
}
/** Lets time run until something holds, then pauses. */
export async function runUntil(page: Page, speed: 1 | 2 | 3, holds: () => Promise<void>): Promise<void> {
  await setSpeed(page, speed);
  await goingOn(page, speed, holds);
  await pause(page);
}
/** Hours since the start of the game, as far as the top bar shows them. */
export async function shownHour(page: Page): Promise<number> {
  const date = await dateLine(page).innerText();
  const time = (await skyLine(page).innerText()).trim();
  const [, day, month, year] = /(\d+) (\w+), Year (\d+)/.exec(date)!;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const days = (Number(year) - 1) * 365 + lengths.slice(0, months.indexOf(month)).reduce((a, b) => a + b, 0) + Number(day) - 1;
  return days * 24 + Number(time.slice(0, 2));
}

/** Saves to a real file through the menu and reads it back. Time stands still while the menu is open. */
export async function saveToFile(page: Page): Promise<{ record: SaveRecord; text: string; path: string; name: string }> {
  await guide(page, 'menu').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save to a file' }).click()]);
  // On Windows the fresh download can be locked for a moment, probably by the virus scanner.
  let text = '';
  const temporary = await download.path();
  await expect(() => { text = readFileSync(temporary, 'utf8'); }).toPass();
  const path = test.info().outputPath(`saved-${Date.now()}.json`);
  writeFileSync(path, text);
  await page.getByRole('button', { name: 'Close Menu' }).click();
  return { record: JSON.parse(text) as SaveRecord, text, path, name: download.suggestedFilename() };
}

/** Opens a file from inside a running game. */
export async function openFileFromMenu(page: Page, text: string): Promise<void> {
  await guide(page, 'menu').click();
  await panel(page, 'Menu').getByLabel('Saved game file').setInputFiles(asFile(text));
}

export async function closePanel(page: Page): Promise<void> {
  await page.locator('.app-panel .panel-head button').click();
  await expect(page.locator('.app-panel')).toHaveCount(0);
}

/** `$19M`, `$1.4M`, `$250,000` as a number. */
export function dollars(text: string): number {
  const found = /([−-])?\$([\d,.]+)(M)?/.exec(text);
  if (!found) throw new Error(`No amount of money in "${text}"`);
  return (found[1] ? -1 : 1) * Number(found[2].replace(/,/g, '')) * (found[3] ? 1e6 : 1);
}

export async function closeStationForGood(page: Page, id: string, name: string): Promise<void> {
  await place(page, id).click();
  const station = panel(page, name);
  await station.getByRole('button', { name: 'Close for good' }).click();
  await station.getByRole('button', { name: 'Close now' }).click();
  await expect(station).toContainText('This station is closed for good.');
  await closePanel(page);
}

/** The alerts lie over plots on the left of the map until they are dismissed. */
export async function dismissAlerts(page: Page): Promise<void> {
  const alerts = page.getByRole('region', { name: 'Alerts' });
  const dismiss = alerts.getByRole('button', { name: /^Dismiss/ });
  await expect(async () => {
    while (await dismiss.count() > 0) await dismiss.first().click();
    await expect(alerts.getByRole('listitem')).toHaveCount(0);
  }).toPass();
}
