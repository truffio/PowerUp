/** The game in French, its default language: every screen, with nothing left in English. */
import { axeProblems, cutOff } from './helpers/a11y';
import { nearlyWon, newState } from './helpers/saves';
import { asFile, expect, guide, place, test } from './helpers/support';
import type { Page } from '@playwright/test';

test.use({ english: false });

/** Common English words that are not French words too. */
const ENGLISH = /(?<!\p{L})(the|of|and|is|are|was|your|you|with|to|for|from|at|in|this|that|it|not|no|now|power|water|coal|wind|battery|money|cash|carbon|build|building|built|close|back|show|month|months|year|years|day|days|hour|goal|goals|left|about|station|open|opens|save|saved|town|dam|free|plot|paused|shortage|demand|spring|summer|autumn|sky|january|february|april|june|july|august|december)(?!\p{L})/iu;
/** All that is read or heard on the page, except the names of sources and the button that says English. */
const englishOn = (page: Page) => page.evaluate((source) => {
  const english = new RegExp(source, 'iu');
  const found: string[] = [];
  const look = (text: string | null | undefined, element: Element) => { if (text && english.test(text.replace('Power Balance', '')) && !element.closest('[lang="en"]')) found.push(text.trim().replace(/\s+/g, ' ')); };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (!walker.currentNode.parentElement!.closest('script, style')) look(walker.currentNode.textContent, walker.currentNode.parentElement!);
  for (const element of document.querySelectorAll('[aria-label], [alt], [title], [placeholder], [aria-valuetext]')) {
    for (const name of ['aria-label', 'alt', 'title', 'placeholder', 'aria-valuetext']) look(element.getAttribute(name), element);
  }
  return [...new Set(found)];
}, ENGLISH.source);

const problems: string[] = [];
async function check(page: Page, screen: string): Promise<void> {
  const name = `${test.info().project.name}-${screen}`;
  if (process.env.SHOTS) await page.waitForTimeout(600);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  problems.push(...(await englishOn(page)).map((text) => `${screen}: English: ${text}`), ...await axeProblems(page, screen), ...await cutOff(page, screen));
}
const open = async (page: Page, text: string) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Ouvrir une partie enregistrée' }).click();
  await page.locator('input[type="file"]').setInputFiles(asFile(text));
  await expect(page.locator('.map-picture canvas')).toBeVisible();
};
const closeIt = (page: Page) => page.getByRole('button', { name: /^Fermer / }).first().click();
const shown = (page: Page, title: string) => expect(page.getByRole('heading', { name: title, exact: true }).first()).toBeVisible();

test.beforeEach(() => { problems.length = 0; });

test('French is the default, and the choice of language is kept', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.getByRole('button', { name: 'Commencer sans tutoriel' })).toBeVisible();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.reload();
  await page.getByRole('button', { name: 'Start without tutorial' }).click();
  await expect(place(page, 'south-meadow')).toContainText('South Meadow');
  await guide(page, 'menu').click();
  await page.getByRole('button', { name: 'Français' }).click();
  await expect(place(page, 'south-meadow')).toContainText('Pré du Sud');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
});

test('start, tutorial, menu and help are all in French @layout', async ({ page }) => {
  await page.goto('/');
  await check(page, 'start');
  await page.getByRole('button', { name: 'Commencer avec le tutoriel' }).click();
  await expect(page.locator('.map-picture canvas')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tutoriel' })).toBeVisible();
  await check(page, 'tutorial');
  await page.getByRole('button', { name: 'Passer le tutoriel' }).click();
  await guide(page, 'nav-glossary').click();
  await shown(page, 'Lexique');
  await check(page, 'glossary');
  await page.getByRole('button', { name: 'D’où viennent nos chiffres' }).click();
  await page.getByRole('button', { name: 'Montrer tous les chiffres' }).click();
  await check(page, 'sources');
  await closeIt(page);
  await guide(page, 'menu').click();
  await shown(page, 'Menu');
  await check(page, 'menu');
  expect(problems).toEqual([]);
});

test('building, stations and projects are all in French @layout', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('powerup.settings', JSON.stringify({ showTips: false })));
  const game = await newState();
  game.state.money.cashUSD = 500e6;
  game.build('old-quarry', 'battery').until((state) => state.projects.length === 0).build('town-edge', 'gas_peaker');
  await open(page, game.file());
  await check(page, 'map');
  for (const button of await page.locator('.shell-alerts').getByRole('button', { name: /^Fermer/ }).all()) await button.click({ timeout: 2000 }).catch(() => undefined);
  const visit = async (id: string, title: string) => {
    await place(page, id).focus();
    await page.keyboard.press('Enter');
    await shown(page, title);
    await check(page, `place-${id}`);
  };
  await visit('south-meadow', 'Construire : Pré du Sud');
  await closeIt(page);
  await visit('coal-plant', 'Centrale au charbon');
  await page.getByRole('button', { name: 'Fermer définitivement' }).click();
  await expect(page.getByRole('button', { name: 'Fermer maintenant' })).toBeVisible();
  await check(page, 'closing');
  await closeIt(page);
  for (const id of ['dam', 'old-quarry', 'town-edge']) {
    await place(page, id).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.app-panel h2')).toBeVisible();
    await check(page, `place-${id}`);
    await closeIt(page);
  }
  expect(problems).toEqual([]);
});

test('plan, money, goals and results are all in French @layout', async ({ page }) => {
  await open(page, (await newState()).hours(400 * 24).file());
  await guide(page, 'nav-plan').click();
  await shown(page, 'Plan et historique');
  await check(page, 'forecast');
  for (const tab of ['Dernier jour', 'Dernière année']) {
    await page.getByRole('button', { name: tab }).click();
    await expect(page.getByRole('slider').first()).toBeVisible();
    await check(page, tab);
  }
  await page.getByRole('button', { name: /^Voir le tableau/ }).first().click();
  await check(page, 'table');
  await closeIt(page);
  await guide(page, 'nav-money').click();
  await shown(page, 'Argent et carbone');
  await expect(page.getByText('Argent disponible')).toBeVisible();
  await check(page, 'money');
  await page.getByRole('button', { name: 'Choisir un objectif' }).click();
  await page.locator('.app-panel').getByLabel('Terrain').selectOption({ label: 'Crête Nord' });
  await expect(page.locator('.app-panel').getByLabel('Que construire')).toBeVisible();
  await check(page, 'savings');
  await closeIt(page);
  await guide(page, 'nav-goals').click();
  await shown(page, 'Objectifs');
  await check(page, 'goals');

  await open(page, (await nearlyWon(11)).file());
  await guide(page, 'speed-3').click();
  await expect(page.locator('.results-root')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Durée de la partie')).toBeVisible();
  await check(page, 'results');
  expect(problems).toEqual([]);
});
