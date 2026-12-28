import '@fontsource-variable/atkinson-hyperlegible-next/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { GameClientContext, type GameClient } from './contract/client';
import { createClient } from './runtime';
import './ui/common/theme.css';

/** During development, `?fake=main` shows example data instead of a real game. See `fixtures.ts`. */
async function chooseClient(): Promise<GameClient> {
  const example = new URLSearchParams(location.search).get('fake');
  if (import.meta.env.DEV && example !== null) {
    const { createFakeClient, isExampleName } = await import('./contract/fixtures');
    return createFakeClient(isExampleName(example) ? example : 'main');
  }
  return createClient();
}

const client = await chooseClient();
createRoot(document.getElementById('root')!).render(
  <StrictMode><GameClientContext value={client}><App /></GameClientContext></StrictMode>,
);
