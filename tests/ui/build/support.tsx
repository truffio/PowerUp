import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach } from 'vitest';
import { GameClientContext } from '../../../src/contract/client';
import { createFakeClient, type ExampleName, type FakeClient } from '../../../src/contract/fixtures';
import type { Snapshot, StationView } from '../../../src/contract/snapshot';
import { useUi } from '../../../src/contract/uiState';

export function resetScreens() {
  beforeEach(() => useUi.setState({ open: null, highlight: null }));
  afterEach(cleanup);
}

export function show(ui: ReactNode, example: ExampleName = 'main', prepare?: (client: FakeClient) => void) {
  const client = createFakeClient(example);
  prepare?.(client);
  const view = render(<GameClientContext value={client}>{ui}</GameClientContext>);
  return { client, ...view };
}

export function change(client: FakeClient, update: (snapshot: Snapshot) => Partial<Snapshot>) {
  const snapshot = client.getSnapshot()!;
  act(() => client.setSnapshot({ ...snapshot, ...update(snapshot) }));
}

export function changeStation(client: FakeClient, id: string, update: Partial<StationView>) {
  change(client, (snapshot) => ({ stations: snapshot.stations.map((item) => (item.id === id ? { ...item, ...update } : item)) }));
}

/** The text of the whole screen with runs of space collapsed, for checking sentences built from several parts. */
export const screenText = (): string => (document.body.textContent ?? '').replace(/\s+/g, ' ');
