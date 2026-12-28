import { fileURLToPath } from 'node:url';
import { build } from 'vite';

/** Where the bundled engine goes. Playwright empties `test-results` before this runs. */
const OUT = fileURLToPath(new URL('../../test-results/engine', import.meta.url));

export default async function globalSetup(): Promise<void> {
  await build({
    configFile: false,
    logLevel: 'error',
    build: {
      ssr: fileURLToPath(new URL('./helpers/game.ts', import.meta.url)),
      outDir: OUT,
      emptyOutDir: true,
      rollupOptions: { output: { entryFileNames: 'game.mjs' } },
    },
  });
}
