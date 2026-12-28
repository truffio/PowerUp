/** Plan ahead: TO-24 to TO-28. */
import { newState } from './helpers/saves';
import {
  balance, closePanel, closeStationForGood, dateLine, expect, guide, openFile, panel, place, runUntil, skyLine, startSeedOne, test,
} from './helpers/support';
import type { Locator, Page } from '@playwright/test';

test('TO-24.2 pause stops time but not planning', async ({ page }) => {
  await startSeedOne(page);
  await expect(guide(page, 'pause')).toHaveAttribute('aria-pressed', 'true');
  const moment = [await dateLine(page).innerText(), await skyLine(page).innerText()];
  await place(page, 'south-meadow').click();
  await guide(page, 'build-confirm').click();
  await expect(panel(page, 'South Meadow solar farm')).toContainText('0% built');
  await expect(place(page, 'south-meadow')).toContainText('Solar: 0% built');
  // Time passing is the point here: two seconds are twelve game hours at the slowest speed.
  await page.waitForTimeout(2000);
  expect([await dateLine(page).innerText(), await skyLine(page).innerText()]).toEqual(moment);
  await expect(guide(page, 'pause')).toHaveAttribute('aria-pressed', 'true');
});

const FORECAST = "Can we meet each month's highest demand? (estimate)";
async function forecastTable(page: Page): Promise<string[][]> {
  const plan = panel(page, 'Plan and history');
  await plan.getByRole('button', { name: `Show as a table: ${FORECAST}` }).click();
  return rowsOf(plan.getByRole('table', { name: FORECAST }));
}
const rowsOf = (table: Locator): Promise<string[][]> =>
  table.locator('tbody tr').evaluateAll((rows) => rows.map((row) => [...row.children].map((cell) => cell.textContent!.trim())));
const number = (text: string): number => Number(/[\d,]+/.exec(text)![0].replace(/,/g, ''));

test('TO-25.1 the forecast covers what is coming', async ({ page }) => {
  await startSeedOne(page);
  // Without the coal plant some months are short, so there is something to warn about.
  await place(page, 'coal-plant').click();
  await panel(page, 'Coal plant').getByRole('button', { name: 'Pause this station' }).click();
  await closePanel(page);
  await guide(page, 'nav-plan').click();
  const plan = panel(page, 'Plan and history');
  await expect(plan.getByRole('heading', { name: FORECAST })).toBeVisible();
  const before = await forecastTable(page);
  expect(before).toHaveLength(24);
  expect(before[0][0]).toBe('January, Year 1');
  expect(before[23][0]).toBe('December, Year 2');
  await closePanel(page);

  await place(page, 'old-quarry').click();
  await page.locator('.build-option', { hasText: 'Quick gas' }).click();
  await expect(guide(page, 'build-confirm')).toHaveText(/Build quick gas for/);
  await guide(page, 'build-confirm').click();
  const project = panel(page, 'Old Quarry quick gas plant');
  const opening = /Opens (\d+) (\w+), (Year \d)/.exec(await project.getByRole('region', { name: 'Progress' }).innerText())!;
  await closePanel(page);

  await guide(page, 'nav-plan').click();
  await expect(plan).toContainText('These are estimates.');
  const coming = plan.locator('.plan-coming li').filter({ hasText: 'Old Quarry quick gas plant opens' });
  await expect(coming).toContainText(`${opening[1]} ${opening[2]}, ${opening[3]}`);
  const risk = plan.getByRole('list', { name: 'Months at risk' });
  await expect(risk).toContainText(/▲ At risk: \w+, Year \d/);
  await expect(risk).toContainText(/About \d+ MW short at worst\./);
  await expect(plan.locator('.charts-time svg')).toContainText(/At risk/);

  const after = await forecastTable(page);
  const month = after.findIndex((row) => row[0] === `${opening[2]}, ${opening[3]}`);
  expect(month).toBeGreaterThan(0);
  for (let i = 0; i < 24; i += 1) {
    if (i < month) expect(number(after[i][1]), `${after[i][0]} is unchanged`).toBe(number(before[i][1]));
    // The opening month itself depends on the day; from the next month on the new plant counts in full.
    if (i > month) expect(number(after[i][1]), `${after[i][0]} has the new plant`).toBeGreaterThan(number(before[i][1]));
  }
  expect(after.some((row) => row[4].includes('At risk'))).toBe(true);
  for (const row of after) expect(row[4].includes('At risk'), row.join(' ')).toBe(row[3] !== '0 MW');
});

test('TO-26.1 the past can be reviewed exactly', async ({ page }) => {
  await openFile(page, (await newState()).hours(65 * 24).file());
  await guide(page, 'nav-plan').click();
  const plan = panel(page, 'Plan and history');
  const tabs = [
    { tab: 'Last day', title: 'Power made and needed each hour (MW)', unit: 'MW', first: 'Hour', least: 24, most: 25 },
    { tab: 'Last month', title: 'Power made and needed, average for each day (MW)', unit: 'average MW', first: 'Day', least: 28, most: 32 },
    { tab: 'Last year', title: 'Power made and needed, average for each month (MW)', unit: 'average MW', first: 'Month', least: 2, most: 12 },
  ];
  for (const { tab, title, unit, first, least, most } of tabs) {
    await plan.getByRole('button', { name: tab }).click();
    const chart = plan.getByRole('region', { name: title });
    const reading = chart.locator('.charts-reading p');
    await expect(reading, tab).toContainText(/Demand \d+ MW/);
    await expect(reading, tab).toContainText(/(Dam|Coal) \d+ MW/);
    // Every value can be stepped through.
    const latest = await reading.innerText();
    await chart.getByRole('slider').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(reading).not.toHaveText(latest);
    await expect(chart.getByRole('slider')).toHaveAttribute('aria-valuetext', /: .*\d+ MW/);

    await chart.getByRole('button', { name: `Show as a table: ${title}` }).click();
    const table = chart.getByRole('table');
    const headings = await table.locator('thead th').allInnerTexts();
    expect(headings.map((text) => text.trim()).sort(), tab).toEqual([first, `Demand (${unit})`, `Dam (${unit})`, `Coal (${unit})`, 'Not delivered (MWh)'].sort());
    const rows = await rowsOf(table);
    expect(rows.length, tab).toBeGreaterThanOrEqual(least);
    expect(rows.length, tab).toBeLessThanOrEqual(most);
    for (const row of rows) for (const cell of row.slice(1)) expect(cell).toMatch(/^[\d,]+ MWh?$/);
    await chart.getByRole('button', { name: `Show as a chart: ${title}` }).click();

    for (const [other, column] of [['Water stored in the reservoir', /Stored in the reservoir \(MWh\)/], ['Carbon used since the start', /Carbon used so far \(tonnes\)/]] as const) {
      await plan.getByRole('button', { name: `Show as a table: ${other}` }).click();
      const data = plan.getByRole('region', { name: other }).getByRole('table');
      await expect(data.locator('thead th').nth(1)).toHaveText(column);
      await expect(data.locator('tbody td').first()).toHaveText(/[\d,.]+ (MWh|(million )?tonnes)/);
      await plan.getByRole('button', { name: `Show as a chart: ${other}` }).click();
    }
  }
});

test('TO-27.1 a long shortage gives one alert that leads to the cause', async ({ page }) => {
  await startSeedOne(page);
  await place(page, 'coal-plant').click();
  await panel(page, 'Coal plant').getByRole('button', { name: 'Pause this station' }).click();
  await closePanel(page);
  const alerts = page.getByRole('region', { name: 'Alerts' });
  const shortage = guide(page, 'alert-shortage');
  await runUntil(page, 3, async () => {
    await expect(shortage).toBeVisible();
    await expect(dateLine(page)).toHaveText(/^(1[2-9]|2\d|3[01]) January|February, Year 1$/);
  });
  await expect(shortage).toHaveCount(1);
  const headings = await alerts.getByRole('listitem').getByRole('heading').allInnerTexts();
  expect(new Set(headings).size, `no alert twice: ${headings.join(' | ')}`).toBe(headings.length);
  await expect(shortage).toContainText(/Not enough electricity|The lights are back on/);
  await expect(shortage).toContainText('Restart the coal plant, or build more supply');
  await shortage.getByRole('button', { name: 'Show options' }).click();
  await expect(panel(page, 'Coal plant')).toBeVisible();
  await expect(panel(page, 'Coal plant').getByRole('button', { name: 'Start it again' })).toBeVisible();
});

test('TO-27.2 a danger stops time at top speed until the player goes on', async ({ page }) => {
  await startSeedOne(page);
  await place(page, 'coal-plant').click();
  await panel(page, 'Coal plant').getByRole('button', { name: 'Pause this station' }).click();
  await closePanel(page);
  await guide(page, 'speed-3').click();
  const alert = guide(page, 'alert-shortage');
  await expect(alert).toContainText('Not enough electricity');
  await expect(guide(page, 'pause')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'Alerts' })).toContainText('Time is paused. Choose a speed to go on.');
  const when = await dateLine(page).innerText();
  await guide(page, 'speed-1').click();
  await expect(guide(page, 'speed-1')).toHaveAttribute('aria-pressed', 'true');
  await expect(dateLine(page)).not.toHaveText(when);
});

test('TO-28.1 a shortage is seen on the map and recorded', async ({ page }) => {
  await startSeedOne(page);
  const town = place(page, 'town');
  await expect(town).toContainText(/Town: \d+ MW used/);
  await closeStationForGood(page, 'dam', 'Dam');
  await closeStationForGood(page, 'coal-plant', 'Coal plant');
  // Shown at once, while still paused. The history needs a few hours of play.
  await expect(town).toContainText(/Town: \d+ MW short/);
  const start = await skyLine(page).innerText();
  await runUntil(page, 1, () => expect(skyLine(page)).not.toHaveText(start));
  await expect(town).toContainText(/Town: \d+ MW short/);
  await expect(town).toContainText('All buildings are dark');
  await expect(town).toContainText('⚠');
  await expect(balance(page)).toContainText(/Short by \d+ MW/);
  await town.click();
  const plan = panel(page, 'Plan and history');
  await plan.getByRole('button', { name: 'Last day' }).click();
  const record = plan.getByRole('region', { name: 'Shortages' });
  await expect(record).toContainText(/Shortages in this time: [\d,]+ MWh not delivered\./);
  await expect(record).toContainText(/Not delivered since the start of the game: [1-9][\d,]* MWh/);
  await expect(record.getByRole('listitem').first()).toContainText(/\d\d:00: [\d,]+ MWh not delivered/);
});
