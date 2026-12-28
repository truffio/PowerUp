// node tools/screenshot.mjs <url> <file.png> [width] [height] [text of a button to press, ...]
import { chromium } from '@playwright/test';

const [url, file, width = '1440', height = '900', ...presses] = process.argv.slice(2);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  page.on('console', (message) => { if (message.type() === 'error') console.log('console error:', message.text()); });
  page.on('pageerror', (error) => console.log('page error:', error.message));
  await page.goto(url);
  await page.waitForTimeout(1200);
  for (const name of presses) {
    await page.getByRole('button', { name }).first().click();
    await page.waitForTimeout(400);
  }
  await page.screenshot({ path: file });
} finally {
  await browser.close();
}
