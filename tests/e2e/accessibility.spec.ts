/** TO-40.1: every screen passes an automated accessibility check, and with bigger text no control is cut off. */
import { axeProblems, cutOff, type Check } from './helpers/a11y';
import { nearlyWon, newState } from './helpers/saves';
import {
  closePanel, closeStationForGood, dismissAlerts, expect, goingOn, guide, openFile, panel, place, startSeedOne, test, waitForGame,
} from './helpers/support';
import type { Page } from '@playwright/test';

const close = closePanel;
const nav = async (page: Page, id: string, title: string) => {
  await guide(page, id).click();
  await expect(panel(page, title)).toBeVisible();
};

const groups: Record<string, (page: Page, check: Check) => Promise<void>> = {
  async 'start screen, map, tutorial and alerts'(page, check) {
    await startSeedOne(page);
    await nav(page, 'menu', 'Menu');
    await panel(page, 'Menu').getByRole('button', { name: 'Save with a name' }).click();
    await panel(page, 'Menu').getByRole('button', { name: 'Save', exact: true }).click();
    await expect(panel(page, 'Menu').getByRole('status')).toContainText('Saved as');
    await panel(page, 'Menu').getByRole('button', { name: 'Leave to start screen' }).click();
    await expect(page.getByRole('button', { name: 'Start with tutorial' })).toBeVisible();
    await check('start screen');
    await page.getByRole('button', { name: 'Open a saved game' }).click();
    await expect(page.getByRole('button', { name: /^Load / }).first()).toBeVisible();
    await check('start screen with saved games');
    await page.getByRole('button', { name: 'Start with tutorial' }).click();
    await waitForGame(page);
    await expect(page.getByRole('region', { name: 'Tutorial' })).toBeVisible();
    await check('tutorial');
    await openFile(page, (await nearlyWon(10)).file());
    await expect(page.getByRole('region', { name: 'Alerts' }).getByRole('listitem').first()).toBeVisible();
    await check('map with alerts');
  },

  async 'building and station screens'(page, check) {
    // Tips would lie over some plot labels; the tip itself is checked with the glossary and menu.
    await page.addInitScript(() => {
      const settings = JSON.parse(localStorage.getItem('powerup.settings') ?? '{}') as object;
      localStorage.setItem('powerup.settings', JSON.stringify({ ...settings, showTips: false }));
    });
    const game = await newState();
    game.state.money.cashUSD = 500e6;
    game.build('old-quarry', 'battery').until((state) => state.projects.length === 0);
    await openFile(page, game.file());
    await dismissAlerts(page);

    await place(page, 'south-meadow').click();
    await expect(panel(page, 'Build on South Meadow')).toBeVisible();
    await check('build');
    await close(page);
    // Folded, so that it cannot lie over the label of Town Edge.
    const power = page.getByRole('button', { name: 'Where power comes from' });
    if (await power.getAttribute('aria-expanded') === 'true') await power.click();
    await place(page, 'town-edge').click();
    await page.locator('.build-option', { hasText: 'Quick gas' }).click();
    await guide(page, 'build-confirm').click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await check('poor site warning');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Build here anyway' }).click();
    const project = panel(page, 'Town Edge quick gas plant');
    await expect(project).toBeVisible();
    await check('project');
    await project.getByRole('button', { name: 'Cancel project' }).click();
    await expect(project.getByRole('button', { name: 'Cancel the project' })).toBeVisible();
    await check('cancel project question');
    await project.getByRole('button', { name: 'Keep building' }).click();
    await close(page);

    for (const [id, title] of [['coal-plant', 'Coal plant'], ['dam', 'Dam'], ['old-quarry', 'Old Quarry battery']]) {
      // With the keyboard, as on a portrait tablet the place can be beyond the edge of the map.
      await place(page, id).focus();
      await page.keyboard.press('Enter');
      await expect(panel(page, title)).toBeVisible();
      await check(title);
      if (id === 'coal-plant') {
        await panel(page, title).getByRole('button', { name: 'Close for good' }).click();
        await expect(panel(page, title).getByRole('button', { name: 'Close now' })).toBeVisible();
        await check('closing question');
      }
      await close(page);
    }
  },

  async 'plan, history, money and goals'(page, check) {
    await openFile(page, (await newState()).hours(40 * 24).file());
    await nav(page, 'nav-plan', 'Plan and history');
    const plan = panel(page, 'Plan and history');
    await check('forecast');
    await plan.getByRole('button', { name: /^Show as a table/ }).first().click();
    await check('forecast table');
    for (const tab of ['Last day', 'Last month', 'Last year']) {
      await plan.getByRole('button', { name: tab }).click();
      await expect(plan.getByRole('slider').first()).toBeVisible();
      await check(tab);
    }
    await plan.getByRole('button', { name: /^Show as a table/ }).first().click();
    await check('history table');
    await close(page);
    await nav(page, 'nav-money', 'Money and carbon');
    await check('money and carbon');
    await panel(page, 'Saving up for').getByRole('button', { name: 'Choose a target' }).click();
    await panel(page, 'Saving up for').getByLabel('Plot').selectOption({ label: 'North Ridge' });
    await panel(page, 'Saving up for').getByLabel('What to build').selectOption({ label: 'Onshore wind' });
    await check('choosing a target');
    await panel(page, 'Saving up for').getByRole('button', { name: 'Save for this' }).click();
    await expect(panel(page, 'Saving up for').getByRole('progressbar')).toBeVisible();
    await check('savings target');
    await close(page);
    await nav(page, 'nav-goals', 'Goals');
    await check('goals');
  },

  async 'glossary, sources, menu and tip'(page, check) {
    await startSeedOne(page);
    await nav(page, 'nav-glossary', 'Glossary');
    await panel(page, 'Glossary').getByRole('button', { name: 'MW and MWh' }).click();
    await check('glossary');
    await panel(page, 'Glossary').getByRole('button', { name: 'Where our numbers come from' }).click();
    await panel(page, 'Where our numbers come from').getByRole('button', { name: 'Show every figure' }).click();
    await check('sources');
    await close(page);
    await nav(page, 'menu', 'Menu');
    const menu = panel(page, 'Menu');
    await menu.getByRole('button', { name: 'Save with a name' }).click();
    await check('menu, naming a save');
    await menu.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(menu.getByRole('status')).toContainText('Saved as');
    await menu.getByRole('button', { name: /^Delete / }).first().click();
    await check('menu, delete question');
    await menu.getByRole('button', { name: 'Keep it' }).click();
    await menu.getByRole('button', { name: 'Restart this map' }).click();
    await check('menu, restart question');
    await menu.getByRole('button', { name: 'Keep playing' }).click();
    await close(page);
    await place(page, 'south-meadow').click();
    await guide(page, 'build-confirm').click();
    await expect(panel(page, 'South Meadow solar farm')).toBeVisible();
    await close(page);
    await expect(page.getByRole('complementary', { name: 'Tip' })).toBeVisible();
    await check('tip');
  },

  async 'results, won and lost'(page, check) {
    await openFile(page, (await nearlyWon(11)).file());
    await guide(page, 'speed-3').click();
    await expect(page.getByText('✓ You won')).toBeVisible({ timeout: 20_000 });
    await check('results, won');
    await page.getByRole('button', { name: /^Show as a table/ }).click();
    await check('results, table');

    await startSeedOne(page);
    await closeStationForGood(page, 'dam', 'Dam');
    await closeStationForGood(page, 'coal-plant', 'Coal plant');
    await guide(page, 'speed-3').click();
    await goingOn(page, 3, () => expect(page.getByText(/✗ Game over/)).toBeVisible({ timeout: 20_000 }));
    await check('results, lost');
  },
};

for (const [name, visit] of Object.entries(groups)) {
  test(`TO-40.1 accessibility check: ${name} @layout`, async ({ page }) => {
    const problems: string[] = [];
    await visit(page, async (screen) => { problems.push(...await axeProblems(page, screen)); });
    expect(problems, 'serious or critical accessibility problems').toEqual([]);
  });

  test(`TO-40.1 bigger text cuts off no control: ${name} @layout`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('powerup.settings', JSON.stringify({ biggerText: true, language: 'en' }));
    });
    const problems: string[] = [];
    await visit(page, async (screen) => {
      await expect(page.locator('html')).toHaveAttribute('data-text', 'bigger');
      problems.push(...await cutOff(page, screen));
    });
    expect(problems, 'controls cut off, covered or wider than their place').toEqual([]);
  });
}
