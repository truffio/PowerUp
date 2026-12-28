/** Money and carbon: TO-30 to TO-32 and TO-45. */
import { fromRecord, hourOfMonth, newState, type Prepared } from './helpers/saves';
import {
  closePanel, dateLine, dollars, expect, goingOn, guide, openFile, panel, place, runUntil, saveToFile, startSeedOne, test,
} from './helpers/support';
import type { Page } from '@playwright/test';

const openMoney = async (page: Page) => {
  await guide(page, 'nav-money').click();
  await expect(panel(page, 'Money and carbon')).toBeVisible();
};
const moneyColumn = (page: Page) => panel(page, 'Money');
const carbonColumn = (page: Page) => panel(page, 'Carbon');
const fundingBox = (page: Page) => moneyColumn(page).locator('.note', { hasText: 'Next government funding' });
const nextFundingAmounts = async (page: Page) => {
  const text = await fundingBox(page).innerText();
  const amount = dollars(/about (\$[\d.,]+M?)/.exec(text)![1]);
  const full = /The full amount is (\$[\d.,]+M?)/.exec(text);
  return { text, amount, full: full ? dollars(full[1]) : amount };
};

/** The coal plant is paused from February: a small shortage, one day before the April payment. */
async function shortQuarter(): Promise<Prepared> {
  return (await newState()).to(hourOfMonth(1, 2)).command({ type: 'mothball', assetId: 'coal-plant' }).to(hourOfMonth(1, 4) - 24);
}

test('TO-30.1 funding arrives at the start and every three months, and a reduction is explained', async ({ page }) => {
  await startSeedOne(page);
  await openMoney(page);
  // The first payment is made at the start.
  await expect(moneyColumn(page).locator('[data-line="funding"]')).toContainText(/\+\$\d+(\.\d)?M/);
  await expect(fundingBox(page)).toContainText('1 April, Year 1');
  await expect(fundingBox(page)).toContainText('Full amount: no shortages so far this quarter.');

  // A day before the next payment, without any shortage.
  const calm = (await newState()).to(hourOfMonth(1, 4) - 24);
  await openFile(page, calm.file());
  const cash = calm.state.money.cashUSD;
  await runUntil(page, 2, () => expect(dateLine(page)).toHaveText(/April, Year 1/));
  const paid = (await saveToFile(page)).record.state.money;
  expect(paid.lastFunding!.amountUSD).toBe(paid.lastFunding!.fullAmountUSD);
  expect(paid.lastFunding!.hour).toBe(hourOfMonth(1, 4));
  expect(paid.cashUSD - cash).toBeGreaterThan(paid.lastFunding!.amountUSD * 0.9);
  await openMoney(page);
  await expect(fundingBox(page)).toContainText('1 July, Year 1');

  // The same quarter with the coal plant paused from February, so with shortages.
  await openFile(page, (await shortQuarter()).file());
  await openMoney(page);
  await expect(fundingBox(page)).toContainText(/▲ Reduced by \$[\d.,]+M?\./);
  await expect(fundingBox(page)).toContainText(/It is [\d.]+% lower, because that share of demand was not met this quarter/);
  await expect(guide(page, 'cash')).toContainText('(reduced)');
  await closePanel(page);
  await runUntil(page, 2, () => expect(guide(page, 'alert-funding-reduced')).toBeVisible());
  await expect(guide(page, 'alert-funding-reduced')).toContainText(/You received \$[\d.,]+M instead of \$[\d.,]+M\..*demand was not met last quarter/s);
  const reduced = (await saveToFile(page)).record.state.money.lastFunding!;
  expect(reduced.amountUSD).toBeLessThan(reduced.fullAmountUSD);
  expect(reduced.amountUSD).toBeGreaterThanOrEqual(reduced.fullAmountUSD * 0.75);

  // However bad the quarter was, three quarters are still paid.
  const dark = (await newState()).to(hourOfMonth(1, 4) - 1);
  dark.state.reliability.quarter = { demandMWh: 100_000, servedMWh: 0 };
  await openFile(page, dark.file());
  await openMoney(page);
  await expect(fundingBox(page)).toContainText('A payment is never cut by more than 25%.');
  const worst = await nextFundingAmounts(page);
  expect(worst.amount / worst.full).toBeCloseTo(0.75, 1);
});

test('TO-30.1 the message about reduced funding gives two amounts that differ', async ({ page }) => {
  await openFile(page, (await shortQuarter()).file());
  const alert = guide(page, 'alert-funding-reduced');
  await runUntil(page, 2, () => expect(alert).toBeVisible());
  const [, received, full] = /You received (\$[\d.,]+M?) instead of (\$[\d.,]+M?)\./.exec(await alert.innerText())!;
  expect(received, `"You received ${received} instead of ${full}" does not explain the reduction`).not.toBe(full);
});

test('TO-31.2 negative cash gives a warning with the days left, and defeat after 30 days', async ({ page }) => {
  // Almost no cash: the first hour of running costs takes it below zero.
  const game = await newState();
  game.state.money.cashUSD = 100;
  await openFile(page, game.file());
  const alert = guide(page, 'alert-negative-cash');
  await runUntil(page, 1, () => expect(alert).toBeVisible());
  await expect(alert).toContainText(/Cash is below zero: (30|29) days left/);
  await expect(alert).toContainText('the game ends');
  await expect(guide(page, 'cash')).toContainText('below zero');
  await openMoney(page);
  await expect(moneyColumn(page).getByRole('alert')).toContainText(/Your cash is below zero\. You have (30|29) days left to get it back above zero, or the game ends\./);
  await closePanel(page);

  await runUntil(page, 2, () => expect(alert).toContainText(/Cash is below zero: 2[5-8] days left/));
  await guide(page, 'speed-3').click();
  await goingOn(page, 3, () => expect(page.getByText('✗ Game over: the money ran out')).toBeVisible({ timeout: 20_000 }));
  const numbers = page.locator('.results-numbers > div').filter({ hasText: 'Time taken' });
  await expect(numbers.locator('dd')).toHaveText(/^(30|31) days$/);
});

async function burning(): Promise<Prepared> {
  const game = await newState();
  game.state.carbon.usedTonnes = game.cfg.carbonBudgetTonnes - 600_000;
  return game;
}
const budgetLeft = async (page: Page): Promise<number> => {
  const text = await carbonColumn(page).locator('.money-carbon-left').innerText();
  return Number(/^([\d,]+) tonnes of/.exec(text)![1].replace(/,/g, ''));
};

test('TO-32.1 carbon used never comes back', async ({ page }) => {
  await openFile(page, (await burning()).file());
  await openMoney(page);
  expect(await budgetLeft(page)).toBe(600_000);
  await expect(carbonColumn(page)).toContainText('It never refills.');
  await expect(carbonColumn(page)).toContainText(/Right now: [\d,]+ tonnes an hour\./);
  await closePanel(page);
  await runUntil(page, 2, () => expect(dateLine(page)).toHaveText(/^([3-9]|[12]\d) January, Year 1$/));
  await openMoney(page);
  const burnt = await budgetLeft(page);
  expect(burnt).toBeLessThan(600_000);
  await expect(carbonColumn(page)).toContainText(/it lasts .*\(estimate\)\./);
  await closePanel(page);

  await place(page, 'coal-plant').click();
  const coal = panel(page, 'Coal plant');
  await coal.getByRole('button', { name: 'Close for good' }).click();
  await coal.getByRole('button', { name: 'Close now' }).click();
  await expect(coal).toContainText('This station is closed for good.');
  await closePanel(page);
  await openMoney(page);
  expect(await budgetLeft(page), 'closing gives nothing back').toBe(burnt);
  await closePanel(page);

  const date = await dateLine(page).innerText();
  await runUntil(page, 2, () => expect(dateLine(page)).not.toHaveText(date));
  await openMoney(page);
  await expect(carbonColumn(page)).toContainText('Right now: no carbon is being made.');
  expect(await budgetLeft(page)).toBe(burnt);
  await expect(carbonColumn(page)).toContainText(/(it lasts .*|is not running down )\(estimate\)\./);
});

const savings = (page: Page) => panel(page, 'Saving up for');
async function chooseTarget(page: Page, open: 'Choose a target' | 'Change', plot: string, what: string) {
  await savings(page).getByRole('button', { name: open }).click();
  await savings(page).getByLabel('Plot').selectOption({ label: plot });
  await savings(page).getByLabel('What to build').selectOption({ label: what });
  await savings(page).getByRole('button', { name: 'Save for this' }).click();
}

test('TO-45.1 a savings target shows progress and buys nothing', async ({ page }) => {
  await startSeedOne(page);
  const cash = (await saveToFile(page)).record.state.money.cashUSD;
  await openMoney(page);
  await expect(savings(page)).toContainText('You have no savings target.');

  await chooseTarget(page, 'Choose a target', 'North Ridge', 'Reservoir hydro');
  await expect(savings(page)).toContainText(/Dam at North Ridge, \$[\d.,]+M/);
  await expect(savings(page).getByRole('progressbar')).toHaveAttribute('aria-valuenow', /^[1-9]\d$/);
  await expect(savings(page)).toContainText(/\d+% saved, \$[\d.,]+M? to go/);
  await expect(savings(page)).toContainText(/At this rate: about .+, around \w+, Year \d+ \(estimate\)\./);
  const first = await savings(page).getByRole('progressbar').getAttribute('aria-valuenow');

  await chooseTarget(page, 'Change', 'Riverside Flats', 'Nuclear SMR');
  await expect(savings(page)).toContainText(/Nuclear plant at Riverside Flats, \$[\d.,]+M/);
  await expect(savings(page).getByRole('progressbar')).not.toHaveAttribute('aria-valuenow', first!);
  await savings(page).getByRole('button', { name: 'Clear' }).click();
  await expect(savings(page)).toContainText('You have no savings target.');

  // Something the next payment will make affordable.
  await chooseTarget(page, 'Choose a target', 'Town Edge', 'Gas peaker');
  await expect(savings(page)).toContainText('saved');
  await closePanel(page);
  const set = (await saveToFile(page)).record;
  expect(set.state.money.cashUSD, 'setting, changing and clearing cost nothing').toBe(cash);

  await openFile(page, (await fromRecord(set)).to(hourOfMonth(1, 4) - 24).file());
  const alert = guide(page, 'alert-savings');
  await expect(alert).toHaveCount(0);
  await runUntil(page, 2, () => expect(alert).toBeVisible());
  await expect(alert).toContainText('You have saved enough!');
  await expect(alert).toContainText('Nothing is bought until you decide.');
  await openMoney(page);
  await expect(savings(page)).toContainText('✓ Target reached: you have enough money.');
  await closePanel(page);
  const end = (await saveToFile(page)).record.state;
  expect(end.projects).toEqual([]);
  expect(end.money.ledger.flatMap((month) => Object.keys(month.lines))).not.toContain('building');
});
