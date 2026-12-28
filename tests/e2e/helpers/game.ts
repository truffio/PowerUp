/**
 * The real engine and save format, gathered in one place. `global-setup.ts` bundles this file with
 * vite, because Node cannot load the game's own imports (JSON and folders) as they are written.
 */
export { loadGameConfig } from '../../../src/contract/config';
export { createSaveFormat } from '../../../src/runtime/saveFormat';
export { advance, answer, createGame, runCommand, snapshotOf } from '../../../src/sim/engine';
