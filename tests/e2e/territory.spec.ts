/** Understand the territory: TO-14 to TO-17. */
import { newState, hourOfMonth, type Prepared } from './helpers/saves';
import {
  balance, closePanel, closeStationForGood, dateLine, expect, guide, map, openFile, panel, place, runUntil, skyLine, startSeedOne, test,
} from './helpers/support';
import type { Page } from '@playwright/test';

test('TO-14.1 the start screen says what the player is taking on', async ({ page }) => {
  await page.goto('/');
  const facts = page.locator('.start-facts');
  await expect(facts).toContainText(/You start with\s*Dam 100 MW, coal 100 MW/);
  await expect(facts).toContainText('$60M');
  await expect(facts).toContainText('2.1 million tonnes');
  await expect(facts).toContainText('One clean, reliable year');
  await expect(page.getByRole('radio', { name: /Elementary/ })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Start without tutorial' })).toBeVisible();
  await expect(map(page)).toHaveCount(0);
});

test('TO-14.2 the level cannot change during a game', async ({ page }) => {
  await page.goto('/');
  for (const level of ['Secondary', 'College', 'University']) {
    await expect(page.getByRole('radio', { name: new RegExp(`${level}.*Coming later`, 's') })).toBeDisabled();
  }
  await page.getByRole('button', { name: 'Start without tutorial' }).click();
  await guide(page, 'menu').click();
  const menu = panel(page, 'Menu');
  await expect(menu).toContainText('Level: Elementary. It cannot be changed during a game.');
  await expect(menu.getByRole('radio')).toHaveCount(0);
  await expect(menu.getByRole('combobox')).toHaveCount(0);
  await expect(menu.getByRole('button', { name: /Elementary|Secondary|College|University|level/i })).toHaveCount(0);
});

const centre = async (page: Page, id: string) => {
  const box = (await place(page, id).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const apart = async (page: Page) => {
  const [a, b] = [await centre(page, 'north-ridge'), await centre(page, 'south-meadow')];
  return Math.hypot(a.x - b.x, a.y - b.y);
};

test('TO-15.1 the valley can be explored while paused', async ({ page }) => {
  await startSeedOne(page);
  await expect(guide(page, 'pause')).toHaveAttribute('aria-pressed', 'true');
  const date = await dateLine(page).innerText();

  const widest = await apart(page);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(() => apart(page)).toBeGreaterThan(widest * 1.5);

  const before = await centre(page, 'coal-plant');
  await page.mouse.move(700, 300);
  await page.mouse.down();
  await page.mouse.move(850, 390, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await centre(page, 'coal-plant')).x - before.x).toBeGreaterThan(50);

  const zoomed = await apart(page);
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => apart(page)).toBeLessThan(zoomed);
  await expect(async () => {
    const out = page.getByRole('button', { name: 'Zoom out' });
    if (await out.isEnabled()) await out.click();
    await expect(out).toBeDisabled({ timeout: 500 });
  }).toPass();
  await expect.poll(() => apart(page)).toBeCloseTo(widest, -1);

  await place(page, 'town').click();
  await expect(panel(page, 'Plan and history')).toContainText('highest demand');
  await expect(panel(page, 'Plan and history').getByRole('button', { name: 'Last day' })).toBeVisible();
  await closePanel(page);

  await place(page, 'dam').click();
  const dam = panel(page, 'Dam');
  await expect(dam).toContainText('Making now');
  await expect(dam).toContainText('full)');
  await expect(dam.getByRole('button', { name: 'Pause this station' })).toBeVisible();
  await expect(dam.getByRole('button', { name: 'Close for good' })).toBeEnabled();
  await closePanel(page);

  await place(page, 'coal-plant').click();
  const coal = panel(page, 'Coal plant');
  await expect(coal).toContainText('Carbon');
  await expect(coal).toContainText('tonnes an hour');
  await expect(coal.getByRole('button', { name: 'Set limit' })).toBeVisible();
  await closePanel(page);

  await place(page, 'north-ridge').click();
  const plot = panel(page, 'Build on North Ridge');
  await expect(plot).toContainText('room for 90 MW');
  await expect(plot).toContainText('Best wind in the valley');
  await expect(plot.locator('.build-option')).toHaveCount(8);
  await expect(plot.getByRole('button', { name: /^Build .* for \$/ })).toBeVisible();
  await expect(dateLine(page)).toHaveText(date);
});

/** The figures of the top bar and of "Where power comes from". */
async function powerNow(page: Page) {
  const bar = await balance(page).innerText();
  const [, needs, supplied] = /Needs (\d+) · supplied (\d+) MW/.exec(bar)!.map(Number);
  const short = Number(/Short by (\d+) MW/.exec(bar)?.[1] ?? 0);
  const sources: Record<string, number> = {};
  for (const row of await guide(page, 'sources').locator('li').all()) {
    const text = await row.innerText();
    const [, name, value] = /^(.*?)\s+([\d,]+) MW$/s.exec(text.trim())!;
    sources[name.trim()] = Number(value.replace(/,/g, ''));
  }
  return { needs, supplied, short, sources };
}

async function expectToAddUp(page: Page) {
  await expect(balance(page)).toBeVisible();
  await expect(guide(page, 'sources')).toBeVisible();
  const now = await powerNow(page);
  const values = Object.values(now.sources);
  expect(values.length, 'sources are listed').toBeGreaterThan(0);
  // Each figure is rounded on its own, so up to half a megawatt each.
  const slack = 0.5 * (values.length + 1);
  expect(Math.abs(values.reduce((a, b) => a + b, 0) - now.supplied), `sources ${JSON.stringify(now)}`).toBeLessThanOrEqual(slack);
  expect(Math.abs(now.needs - now.supplied - now.short), `balance ${JSON.stringify(now)}`).toBeLessThanOrEqual(1);
}

test('TO-16.1 needs, supplied and each source are shown and add up', async ({ page }) => {
  await startSeedOne(page);
  await expectToAddUp(page);
  expect(Object.keys((await powerNow(page)).sources).sort()).toEqual(['Coal', 'Dam']);
  for (let round = 0; round < 3; round += 1) {
    const from = await balance(page).innerText();
    await runUntil(page, 1, () => expect.poll(() => balance(page).innerText(), { intervals: [100] }).not.toBe(from));
    await expectToAddUp(page);
  }
  // The balance stays on screen with every screen open.
  for (const id of ['nav-plan', 'nav-money', 'nav-goals', 'nav-glossary']) {
    await guide(page, id).click();
    await expect(balance(page)).toBeInViewport();
    await closePanel(page);
  }
});

test('TO-16.1 the balance agrees with the stations straight after a command, while paused', async ({ page }) => {
  await startSeedOne(page);
  await place(page, 'coal-plant').click();
  await panel(page, 'Coal plant').getByRole('button', { name: 'Pause this station' }).click();
  await expect(panel(page, 'Coal plant')).toContainText('Paused');
  await closePanel(page);
  await expect(place(page, 'coal-plant')).toContainText('Paused, 0 MW');
  // The map says the coal plant gives 0 MW, so the list of sources must not say otherwise.
  await expect.poll(async () => (await powerNow(page)).sources.Coal ?? 0, { message: 'coal in "Where power comes from" while the coal plant is paused', timeout: 3000 }).toBe(0);
});

test('TO-16.2 a shortage is told by words and a symbol, not only colour', async ({ page }) => {
  await startSeedOne(page);
  await expect(balance(page)).toContainText('Demand met');
  await expect(balance(page).locator('svg[data-icon="met"]')).toBeVisible();
  await closeStationForGood(page, 'dam', 'Dam');
  await closeStationForGood(page, 'coal-plant', 'Coal plant');
  await runUntil(page, 1, () => expect(balance(page)).toContainText('Short by'));
  await expect(balance(page)).toContainText(/Short by \d+ MW/);
  await expect(balance(page).locator('svg[data-icon="short"]')).toBeVisible();
  await expect(balance(page)).not.toContainText('Demand met');
});

test('TO-17.2 date, hour, season and weather are visible and change', async ({ page }) => {
  // Four hours before spring begins, in a game whose next days have other weather than this evening.
  const start = hourOfMonth(1, 3) - 4;
  const sky = (game: Prepared) => {
    const { weather } = game.g.snapshotOf(game.state, game.cfg, 0, 'look');
    return `${weather.sky}, ${weather.wind}`;
  };
  let chosen: string | null = null;
  for (let seed = 1; seed <= 60 && chosen === null; seed += 1) {
    const game = (await newState(seed)).to(start);
    const [first, evening] = [sky(game), game.file()];
    const later = Array.from({ length: 5 }, (_, day) => sky(game.to(start + 4 + day * 24 + 1)));
    if (later.every((words) => words !== first)) chosen = evening;
  }
  await openFile(page, chosen!);
  await expect(dateLine(page)).toHaveText('28 February, Year 1');
  const words = async () => (await skyLine(page).innerText()).replace(/\s+/g, ' ');
  const before = await words();
  expect(before).toMatch(/^20:00 · Winter, (sunny|cloudy|grey sky|clear night), (no wind|light wind|strong wind)/);
  await runUntil(page, 2, () => expect(dateLine(page)).toHaveText(/^([2-9]) March, Year 1$/));
  const after = await words();
  expect(after).toMatch(/^\d\d:00 · Spring, (sunny|cloudy|grey sky|clear night), (no wind|light wind|strong wind)/);
  const weather = (line: string) => line.split(' · ')[1].split(', ').slice(1).join(', ');
  expect(after.slice(0, 5), 'the hour changed').not.toBe(before.slice(0, 5));
  expect(weather(after), 'the weather words changed').not.toBe(weather(before));
});
