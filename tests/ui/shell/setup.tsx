import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, vi } from 'vitest';
import { GameClientContext, useSnapshot, type GameClient } from '../../../src/contract/client';
import { createFakeClient, type ExampleName, type FakeClient } from '../../../src/contract/fixtures';
import type { Snapshot } from '../../../src/contract/snapshot';
import { useUi } from '../../../src/contract/uiState';
import { MenuPanel } from '../../../src/ui/menu';
import { Shell } from '../../../src/ui/shell';
import { StartScreen } from '../../../src/ui/start';

const DEFAULTS = { biggerText: false, lessMovement: false, sound: false, detailedFigures: false, showTips: true, language: 'en' as const };

export function freshUi(): void {
  beforeEach(() => {
    localStorage.clear();
    useUi.setState({ open: null, highlight: null, tutorial: 'off', settings: { ...DEFAULTS } });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });
}

/** The parts of the app this task owns, shown as App.tsx shows them. */
function Screens() {
  const playing = useSnapshot() !== null;
  const open = useUi((ui) => ui.open);
  if (!playing) return <StartScreen />;
  return <><Shell />{open?.panel === 'menu' && <MenuPanel />}</>;
}

export function show(start: ExampleName | FakeClient = 'main', node: ReactNode = <Screens />) {
  const client = typeof start === 'string' ? createFakeClient(start) : start;
  const view = render(<GameClientContext value={client as GameClient}>{node}</GameClientContext>);
  return { client, ...view };
}

export const snapshotNow = (client: FakeClient): Snapshot => client.getSnapshot()!;
export function change(client: FakeClient, part: Partial<Snapshot>): void {
  act(() => client.setSnapshot({ ...snapshotNow(client), ...part }));
}
