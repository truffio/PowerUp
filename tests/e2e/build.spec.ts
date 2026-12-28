/** Build and run: TO-18 to TO-23. */
import { fromRecord, hourOfMonth, newState } from './helpers/saves';
import {
  dateLine, dollars, expect, guide, openFile, panel, pause, place, runUntil, saveToFile, setSpeed, startSeedOne, test,
} from './helpers/support';
import type { Page } from '@playwright/test';

const option = (page: Page, name: string) => page.locator('.build-option').filter({ has: page.locator('.build-name', { hasText: new RegExp(`^${name}$`) }) });

test('TO-18.1 every technology can be compared on a plot', async ({ page }) => {
  await startSeedOne(page);
  await place(page, 'south-meadow').click();
  const plot = panel(page, 'Build on South Meadow');
  const options = plot.locator('.build-option');
  await expect(options).toHaveCount(8);
  await expect(options.locator('.build-name')).toHaveText(['Solar', 'Wind', 'Battery', 'Gas', 'Quick gas', 'Dam', 'New coal', 'Nuclear']);
  for (const card of await options.all()) {
    await expect(card, 'size').toContainText(/\d+ MW/);
    await expect(card, 'site').toContainText(/★+ (Good|Fair|Poor)/);
    await expect(card, 'price').toContainText(/\$[\d.,]+M/);
    await expect(card, 'building time').toContainText(/Ready in \d+ (year|month|day)/);
    await expect(card, 'carbon').toContainText(/CO₂: (None|Medium|High)/);
  }
  for (const name of ['Gas', 'New coal', 'Nuclear']) await expect(option(page, name), `${name} is too big`).toContainText(/Needs room for \d+ MW\. South Meadow has room for 80 MW\./);
  await expect(option(page, 'Dam'), 'too expensive').toContainText(/You need \$[\d.]+M more\./);
  for (const name of ['Solar', 'Wind', 'Battery', 'Quick gas']) await expect(option(page, name).locator('.build-why'), `${name} can be bought`).toHaveCount(0);
  await option(page, 'New coal').click();
  await expect(plot.getByRole('button', { name: /^Build new coal for/ })).toBeDisabled();
});

async function buildSolarOnSouthMeadow(page: Page): Promise<number> {
  await place(page, 'south-meadow').click();
  await option(page, 'Solar').click();
  const button = guide(page, 'build-confirm');
  await expect(button).toBeEnabled();
  const price = dollars(await button.innerText());
  await button.click();
  await expect(panel(page, 'South Meadow solar farm')).toContainText('Opens');
  return price;
}

test('TO-19.1 a project is paid once, takes time, then produces', async ({ page }) => {
  await startSeedOne(page);
  const before = (await saveToFile(page)).record.state.money.cashUSD;
  const price = await buildSolarOnSouthMeadow(page);
  const project = panel(page, 'South Meadow solar farm');
  await expect(project).toContainText('Opens 1 January, Year 2');
  await expect(project).toContainText('It makes nothing until it opens.');
  const paid = (await saveToFile(page)).record;
  const cost = before - paid.state.money.cashUSD;
  expect(Math.abs(cost - price), `paid ${cost}, shown ${price}`).toBeLessThanOrEqual(500_000);
  expect(cost).toBe(paid.state.projects[0].paidUSD);
  expect(Math.abs(dollars(await guide(page, 'cash').innerText()) - (before - cost))).toBeLessThanOrEqual(500_000);
  await expect(guide(page, 'sources')).not.toContainText('Solar');

  // Some days later it has not been charged again and still makes nothing.
  await runUntil(page, 2, () => expect(dateLine(page)).toHaveText(/^([3-9]|[12]\d) January, Year 1$/));
  const later = (await saveToFile(page)).record.state;
  expect(Object.keys(later.money.ledger[0].lines).filter((key) => key === 'building')).toHaveLength(1);
  expect(later.money.ledger[0].lines.building).toBe(-cost);
  await expect(guide(page, 'sources')).not.toContainText('Solar');

  // Two days before the opening date, in the same game.
  const opens = paid.state.projects[0].opensAtHour;
  await openFile(page, (await fromRecord(paid)).to(opens - 48).file());
  await expect(place(page, 'south-meadow')).toContainText('Solar: 99% built');
  await expect(guide(page, 'sources')).not.toContainText('Solar');
  await setSpeed(page, 2);
  const alert = page.getByRole('region', { name: 'Alerts' }).getByRole('listitem').filter({ hasText: 'South Meadow solar farm is open' });
  await expect(alert).toBeVisible();
  await expect(dateLine(page), 'not before the opening date').toHaveText(/January, Year 2/);
  // It opens at midnight; the first power comes with daylight.
  await expect(guide(page, 'sources').locator('li').filter({ hasText: 'Solar' })).toContainText(/[1-9]\d* MW/, { timeout: 15_000 });
  await pause(page);
  await expect(place(page, 'south-meadow')).toContainText(/Solar \d+ of 20 MW/);
});

test('TO-19.3 a poor site warns but never blocks', async ({ page }) => {
  const game = await newState();
  game.state.money.cashUSD = 200e6;
  await openFile(page, game.file());
  await place(page, 'town-edge').click();
  await option(page, 'Quick gas').click();
  const build = guide(page, 'build-confirm');
  await expect(build).toHaveText(/Build quick gas for \$\d+M/);
  await build.click();
  const warning = page.getByRole('alertdialog');
  await expect(warning).toContainText('This is a poor place for a quick gas plant');
  await expect(warning).toContainText('You can still build it. Here is what to expect:');
  await expect(warning).toContainText('Price');
  await expect(warning).toContainText('Building time');
  await expect(warning).toContainText('No cooling water');
  await expect(warning).toContainText('Residents will complain');
  await expect(warning.getByRole('heading', { name: /^Better place: / })).toBeVisible();
  await expect(warning.getByRole('button', { name: /^Look at / })).toBeVisible();
  await warning.getByRole('button', { name: 'Build here anyway' }).click();
  await expect(panel(page, 'Town Edge quick gas plant')).toContainText('Being built on Town Edge');
  await expect(place(page, 'town-edge')).toContainText('built');
});

test('TO-20.1 cancelling refunds what was shown, and a finished plant cannot be cancelled', async ({ page }) => {
  await startSeedOne(page);
  await buildSolarOnSouthMeadow(page);
  await runUntil(page, 3, () => expect(dateLine(page)).toHaveText(/February, Year 1/));
  // The menu closes any open panel, so the cash is read first.
  const before = (await saveToFile(page)).record.state.money.cashUSD;
  await place(page, 'south-meadow').click();
  const project = panel(page, 'South Meadow solar farm');
  await project.getByRole('button', { name: 'Cancel project' }).click();
  await expect(project).toContainText('Cancel this project?');
  await expect(project).toContainText('South Meadow becomes free again.');
  const offer = await project.locator('p', { hasText: 'You get back' }).innerText();
  const [refund, paid] = [...offer.matchAll(/\$[\d.,]+M?/g)].map((found) => dollars(found[0]));
  expect(refund).toBeGreaterThan(0);
  expect(refund).toBeLessThan(paid);
  await project.getByRole('button', { name: 'Cancel the project' }).click();
  await expect(project).toContainText('The project is cancelled.');
  expect(dollars(await project.getByRole('status').innerText()), 'the refund paid is the one shown').toBe(refund);
  const after = (await saveToFile(page)).record.state;
  expect(Math.abs(after.money.cashUSD - before - refund)).toBeLessThanOrEqual(500_000);
  expect(after.projects).toEqual([]);
  await expect(place(page, 'south-meadow')).toContainText('Free plot');

  const finished = (await newState()).build('south-meadow', 'solar').hours(8760 + 24);
  await openFile(page, finished.file());
  await place(page, 'south-meadow').click();
  const station = panel(page, 'South Meadow solar farm');
  await expect(station.getByRole('button', { name: 'Close for good' })).toBeVisible();
  await expect(station.getByRole('button', { name: /cancel/i })).toHaveCount(0);
});

test('TO-21.1 the coal plant can be limited, paused, restarted and closed', async ({ page }) => {
  await startSeedOne(page);
  await place(page, 'coal-plant').click();
  const coal = panel(page, 'Coal plant');
  const lower = coal.getByRole('button', { name: 'Lower the limit by 10 MW' });
  for (let i = 0; i < 9; i += 1) await lower.click();
  await expect(coal).toContainText('Up to 10 MW');
  await coal.getByRole('button', { name: 'Set limit' }).click();
  await expect(coal).toContainText('Limited to 10 MW');
  const hour = await dateLine(page).innerText();
  await runUntil(page, 1, () => expect(dateLine(page)).not.toHaveText(hour));
  await expect(coal.locator('.station-facts dd').first()).toHaveText(/^([1-9]|10) MW of 100 MW at most|Nothing/);

  // Cost, delay and effect are shown before pausing.
  const effect = coal.locator('.station-effect');
  await expect(effect).toContainText(/Saves about \$[\d.,]+M? a year/);
  await expect(effect).toContainText('starting again takes 30 days');
  await expect(effect).toContainText('It makes nothing while paused');
  await coal.getByRole('button', { name: 'Pause this station' }).click();
  await expect(coal.locator('.station-status')).toContainText('Paused');
  await expect(place(page, 'coal-plant')).toContainText('Paused, 0 MW');
  await expect(coal).toContainText(/If you start it today, it can run again from \d+ \w+, Year \d/);

  await coal.getByRole('button', { name: 'Start it again' }).click();
  await expect(coal.locator('.station-status')).toContainText('Restarting');
  await expect(coal).toContainText(/It can run again from \d+ \w+, Year 1/);
  await runUntil(page, 3, () => expect(coal.locator('.station-status')).toContainText('Running', { timeout: 20_000 }));
  await expect(page.getByRole('region', { name: 'Alerts' })).toContainText('Coal plant is running again');

  const before = (await saveToFile(page)).record.state.money.cashUSD;
  await place(page, 'coal-plant').click();
  await coal.getByRole('button', { name: 'Close for good' }).click();
  await expect(coal).toContainText('Close Coal plant for good?');
  await expect(coal).toContainText('Closing costs $5M.');
  await expect(coal).toContainText('It cannot be undone.');
  await expect(coal.locator('.station-confirm .note')).not.toBeEmpty();
  await coal.getByRole('button', { name: 'Close now' }).click();
  await expect(coal.locator('.station-status')).toContainText('Closed for good');
  await expect(coal).toContainText('cannot be opened again');
  await expect(coal.getByRole('button', { name: /Start it again|Keep it open|Pause|Set limit/ })).toHaveCount(0);
  await expect(place(page, 'coal-plant')).toContainText('Closed for good');
  expect(before - (await saveToFile(page)).record.state.money.cashUSD).toBe(5_000_000);
});

test('TO-21.2 closing too early is warned about', async ({ page }) => {
  await startSeedOne(page);
  await place(page, 'coal-plant').click();
  const coal = panel(page, 'Coal plant');
  await expect(coal.locator('.station-ifclosed')).toContainText(/There would be a shortage of up to about [1-9]\d* MW\./);
  await coal.getByRole('button', { name: 'Close for good' }).click();
  await expect(coal.locator('.station-confirm')).toContainText(/▲\s*Closing it now would cause a shortage of up to about [1-9]\d* MW, in \w+, Year \d\./);
  await coal.getByRole('button', { name: 'Keep it open' }).click();
  await expect(coal.locator('.station-status')).toContainText('Running');
});

test('TO-22.2 the state of a battery is readable', async ({ page }) => {
  // A valley with spare wind and sun, no coal and a held-back dam: the battery fills, waits and helps.
  const game = await newState();
  game.state.money.cashUSD = 1e9;
  game.build('north-ridge', 'onshore_wind', 3).build('south-meadow', 'solar', 4).build('old-quarry', 'battery')
    .until((state) => state.projects.length === 0)
    .command({ type: 'setLimit', assetId: 'coal-plant', limitMW: 0 })
    .command({ type: 'setLimit', assetId: 'dam', limitMW: 30 });
  const wanted = {
    charging: /Charging at [1-9]\d* MW/,
    supplying: /Supplying [1-9]\d* MW/,
    idle: /Idle: not charging or supplying/,
  };
  const saves: Record<string, string> = {};
  const battery = () => game.state.assets.find((asset) => asset.technologyId === 'battery')!;
  for (let hour = 0; hour < 2000 && Object.keys(saves).length < 3; hour += 1) {
    game.hours(1);
    const { chargingMW, outputMW, storedMWh } = battery();
    const mode = chargingMW >= 1 ? 'charging' : outputMW >= 1 ? 'supplying' : chargingMW === 0 && outputMW === 0 && storedMWh > 1 ? 'idle' : null;
    if (mode && !saves[mode]) saves[mode] = game.file();
  }
  expect(Object.keys(saves).sort()).toEqual(['charging', 'idle', 'supplying']);
  // Tips would cover the label of the plot in the bottom left corner.
  await page.addInitScript(() => localStorage.setItem('powerup.settings', JSON.stringify({ showTips: false, language: 'en' })));
  for (const [mode, words] of Object.entries(wanted)) {
    await openFile(page, saves[mode]);
    await expect(place(page, 'old-quarry')).toContainText(/Battery \d+% full/);
    await place(page, 'old-quarry').click();
    const store = panel(page, 'Old Quarry battery').getByRole('region', { name: 'Stored electricity' });
    await expect(store).toContainText(/Stored: [\d,]+ MWh of 200 MWh/);
    await expect(store, mode).toContainText(words);
  }
});

test('TO-23.2 the reservoir level and its direction are on the map', async ({ page }) => {
  await startSeedOne(page);
  const water = page.locator('.map-water');
  await expect(water).toContainText('Reservoir');
  await expect(water).toContainText(/\d+% full, (rising|falling|steady)/);
  await expect(water).toBeInViewport();
  await runUntil(page, 2, () => expect(water).toContainText(/\d+% full, falling/));
  // Spring of the first year, when the snow melts.
  await openFile(page, (await newState()).to(hourOfMonth(1, 4) + 10 * 24).file());
  await expect(water).toContainText(/\d+% full, rising/);
});
