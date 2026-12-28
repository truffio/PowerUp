/** Win, lose and learn: TO-33 and TO-35 to TO-37. */
import { nearlyWon, newState } from './helpers/saves';
import {
  closePanel, dateLine, dismissAlerts, expect, guide, openFile, openFileFromMenu, panel, pause, place, runUntil, saveToFile, setSpeed, skyLine, startSeedOne, test, waitForGame,
} from './helpers/support';
import type { Page } from '@playwright/test';

const openGoals = async (page: Page) => {
  await guide(page, 'nav-goals').click();
  await expect(panel(page, 'Goals')).toBeVisible();
};
const goalMonths = (page: Page, done: number) => panel(page, 'Goals').getByText(`Months in a row with all goals met: ${done} of 12`);
const results = (page: Page) => page.locator('.results-root');

test('TO-33.1 goal months count up, and twelve in a row wins', async ({ page }) => {
  await openFile(page, (await nearlyWon(10)).file());
  await openGoals(page);
  await expect(goalMonths(page, 10)).toBeVisible();
  for (const title of ['Keep the lights on', 'Run clean', 'Stay within the carbon budget', 'Live within your means', 'Be ready for next year']) {
    await expect(panel(page, 'Goals').getByRole('listitem').filter({ hasText: title })).toContainText('Met:');
  }
  await runUntil(page, 2, () => expect(goalMonths(page, 11)).toBeVisible());
  await guide(page, 'speed-3').click();
  await expect(page.getByText('✓ You won')).toBeVisible({ timeout: 20_000 });
});

test('TO-33.1 missing a goal starts the count again and names the goal', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('powerup.settings', JSON.stringify({ showTips: false, language: 'en' })));
  await openFile(page, (await nearlyWon(10)).file());
  await dismissAlerts(page);
  // Stop the clean stations and let the coal plant burn again.
  for (const [id, name] of [['north-ridge', 'North Ridge wind farm'], ['east-ridge', 'East Ridge wind farm'], ['forest-slope', 'Forest Slope wind farm'], ['dam', 'Dam']] as const) {
    await place(page, id).click();
    await panel(page, name).getByRole('button', { name: 'Pause this station' }).click();
    await expect(panel(page, name)).toContainText('Paused');
    await closePanel(page);
  }
  await place(page, 'coal-plant').click();
  const coal = panel(page, 'Coal plant');
  await coal.getByRole('slider').fill('100');
  await coal.getByRole('button', { name: 'Set limit' }).click();
  await expect(coal).not.toContainText('Limited to');
  await closePanel(page);
  await openGoals(page);
  await expect(goalMonths(page, 10)).toBeVisible();
  // The month that is nearly over may still count; a whole month without the clean stations cannot.
  await runUntil(page, 3, () => expect(goalMonths(page, 0)).toBeVisible({ timeout: 20_000 }));
  const goals = panel(page, 'Goals');
  await expect(goals).toContainText(/"Run clean".* (was|were) missed in \w+, Year \d, after 1[01] months in a row\./);
  await expect(goals.getByRole('listitem').filter({ hasText: 'Run clean' })).toContainText('Not met:');
  await expect(guide(page, 'alert-goals-lost')).toContainText('Your goal months start again from zero');
  await expect(guide(page, 'alert-goals-lost')).toContainText('"Run clean"');
});

async function win(page: Page): Promise<void> {
  await guide(page, 'speed-3').click();
  await expect(page.getByText('✓ You won')).toBeVisible({ timeout: 20_000 });
}
/** The weather of this game, a little way in. */
async function weatherAfterTwoDays(page: Page) {
  await waitForGame(page);
  await expect(dateLine(page)).toHaveText('1 January, Year 1');
  const first = await skyLine(page).innerText();
  await runUntil(page, 2, () => expect(dateLine(page)).toHaveText(/^([3-9]|[12]\d) January, Year 1$/));
  return { first, state: (await saveToFile(page)).record.state };
}

test('TO-35.1 results explain the game and allow another try', async ({ page }) => {
  const nearly = (await nearlyWon(11)).file();
  await openFile(page, nearly);
  await win(page);
  const end = results(page);
  await expect(end.getByRole('heading', { level: 1 })).not.toBeEmpty();
  for (const figure of ['Carbon budget left', 'Demand met', 'Spent on building', 'Time taken']) {
    await expect(end.locator('.results-numbers > div').filter({ hasText: figure }).locator('dd').first()).toHaveText(/\d/);
  }
  await expect(end.getByRole('region', { name: 'How your power mix changed' })).toBeVisible();
  await end.getByRole('button', { name: 'Show as a table: How your power mix changed' }).click();
  await expect(end.getByRole('table').locator('tbody th')).toHaveText(['Year 1', 'Year 2', 'Year 3']);
  await expect(end.getByRole('table').locator('tbody tr').first()).toContainText(/[\d,]+ MWh \(\d+%\)/);
  await expect(end.getByRole('heading', { name: 'Why it worked' })).toBeVisible();
  await expect(end.locator('.results-why h3').first()).toBeVisible();
  await expect(end.locator('.results-why p').first()).not.toBeEmpty();

  const game = await newState(1);
  await end.getByRole('button', { name: 'Play again, same weather' }).click();
  const same = await weatherAfterTwoDays(page);
  expect(same.state.seed).toBe(1);
  game.to(same.state.hour);
  expect(same.state.weather).toEqual(game.state.weather);
  expect(same.state.rng).toEqual(game.state.rng);

  await openFileFromMenu(page, nearly);
  await win(page);
  await end.getByRole('button', { name: 'Play again, new weather' }).click();
  const other = await weatherAfterTwoDays(page);
  expect(other.state.seed).not.toBe(1);
  expect(other.state.weather).not.toEqual((await newState(1)).to(other.state.hour).state.weather);
});

const tutorial = (page: Page) => page.getByRole('region', { name: 'Tutorial' });
const atStep = (page: Page, step: number) => expect(tutorial(page)).toContainText(`Step ${step} of 8`);
/** Doing something else must not move the tutorial on. */
async function stillAt(page: Page, step: number) {
  await guide(page, 'nav-glossary').click();
  await expect(panel(page, 'Glossary')).toBeVisible();
  await closePanel(page);
  await atStep(page, step);
}

test('TO-36.1 the tutorial teaches by doing, and can be replayed and skipped', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start with tutorial' }).click();
  await waitForGame(page);

  await atStep(page, 1);
  await expect(place(page, 'dam')).toHaveAttribute('data-highlight', 'true');
  await stillAt(page, 1);
  await place(page, 'dam').click();

  await atStep(page, 2);
  await closePanel(page);
  await stillAt(page, 2);
  await place(page, 'south-meadow').click();
  await atStep(page, 2);
  await guide(page, 'option-solar').click();
  await atStep(page, 2);
  await guide(page, 'build-confirm').click();

  await atStep(page, 3);
  await closePanel(page);
  await stillAt(page, 3);
  await setSpeed(page, 2);

  await atStep(page, 4);
  await pause(page);
  await stillAt(page, 4);
  await place(page, 'coal-plant').click();

  await atStep(page, 5);
  await closePanel(page);
  await stillAt(page, 5);
  await place(page, 'town-edge').click();
  await guide(page, 'option-battery').click();
  await atStep(page, 5);
  await guide(page, 'build-confirm').click();

  await atStep(page, 6);
  await closePanel(page);
  await stillAt(page, 6);
  await place(page, 'north-ridge').click();
  await page.locator('[data-guide="option-onshore_wind"]').click();
  await atStep(page, 6);
  // Wind costs more than is left, so it becomes the savings target.
  await panel(page, 'Build on North Ridge').getByRole('button', { name: 'Save up for this' }).click();

  await atStep(page, 7);
  await closePanel(page);
  await stillAt(page, 7);
  await guide(page, 'nav-money').click();

  await atStep(page, 8);
  await closePanel(page);
  await stillAt(page, 8);
  await guide(page, 'nav-goals').click();
  await expect(tutorial(page)).toContainText('You are ready');
  await tutorial(page).getByRole('button', { name: 'Finish tutorial' }).click();
  await expect(tutorial(page)).toHaveCount(0);

  await closePanel(page);
  await guide(page, 'nav-glossary').click();
  await panel(page, 'Glossary').getByRole('button', { name: 'Play the tutorial again' }).click();
  await atStep(page, 1);
  await tutorial(page).getByRole('button', { name: 'Skip tutorial' }).click();
  await expect(tutorial(page)).toHaveCount(0);
  // It stays away.
  await place(page, 'dam').click();
  await closePanel(page);
  await expect(tutorial(page)).toHaveCount(0);
});

test('TO-37.1 a dismissed tip can be found again in the glossary', async ({ page }) => {
  await startSeedOne(page);
  await place(page, 'south-meadow').click();
  await guide(page, 'build-confirm').click();
  await expect(panel(page, 'South Meadow solar farm')).toBeVisible();
  await closePanel(page);
  const tip = page.getByRole('complementary', { name: 'Tip' });
  await expect(tip).toContainText('Building takes time. Your project helps only once it has opened.');
  await tip.getByRole('button', { name: 'Got it' }).click();
  await expect(tip.filter({ hasText: 'Building takes time.' })).toHaveCount(0);

  await guide(page, 'nav-glossary').click();
  const glossary = panel(page, 'Glossary');
  await glossary.getByRole('button', { name: 'Building time' }).click();
  await expect(glossary).toContainText('New stations are not ready at once. They help only when they open');
  await glossary.getByRole('searchbox', { name: 'Search a word' }).fill('MWh');
  await expect(glossary.getByRole('button', { name: 'MW and MWh' })).toBeVisible();
  await expect(glossary.locator('.learn-entries > li').first()).toContainText('MW and MWh');
  await expect(glossary.getByRole('button', { name: 'Forecast' })).toHaveCount(0);
  const entry = glossary.getByRole('button', { name: 'MW and MWh' });
  if ((await entry.getAttribute('aria-expanded')) !== 'true') await entry.click();
  await expect(glossary).toContainText('MWh is how much you used, like water in a bucket.');
});
