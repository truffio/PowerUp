import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/balance/**/*.test.ts'], testTimeout: 600_000, setupFiles: ['tests/english.ts'] },
});
