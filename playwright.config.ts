import { defineConfig } from '@playwright/test';

const PORT = 5211;

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: 4,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    actionTimeout: 10_000,
    // A trace records the animated map all the time and slows everything down. Ask with `--trace on`.
    trace: 'off',
    screenshot: 'only-on-failure',
    // The map needs WebGL. On Windows the graphics card is used; drawing in software is several times
    // slower. Elsewhere the browser falls back to software drawing.
    launchOptions: { args: process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'desktop', grepInvert: /@touch/, use: { viewport: { width: 1440, height: 900 } } },
    { name: 'tablet-landscape', grep: /@touch|@layout/, use: { viewport: { width: 1180, height: 820 }, hasTouch: true } },
    { name: 'tablet-portrait', grep: /@touch|@layout/, use: { viewport: { width: 820, height: 1180 }, hasTouch: true } },
  ],
  // The production build, started and stopped by Playwright.
  webServer: {
    command: `node node_modules/vite/bin/vite.js build && node node_modules/vite/bin/vite.js preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
