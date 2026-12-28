// Prints the figures behind docs/balance-report.md. Usage: node tools/balance-study.mjs [part ...]
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const { module } = await runnerImport(fileURLToPath(new globalThis.URL('../tests/balance/study.ts', import.meta.url)), { configFile: false, logLevel: 'error' });
module.study(process.argv.slice(2));
