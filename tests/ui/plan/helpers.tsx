import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { GameClientContext } from '../../../src/contract/client';
import { createFakeClient, type ExampleName, type FakeClient } from '../../../src/contract/fixtures';
import type { Answers, Query } from '../../../src/contract/queries';
import type { HistoryRecord } from '../../../src/contract/state';

/** The fake client, with some answers replaced. */
export function renderWith(node: ReactNode, answers: Partial<Answers> = {}, name: ExampleName = 'main') {
  const client: FakeClient = createFakeClient(name);
  const ask = client.ask;
  client.ask = (async (query: Query) => answers[query.type] ?? ask(query)) as FakeClient['ask'];
  const view = render(<GameClientContext value={client}>{node}</GameClientContext>);
  return { client, ...view };
}

/** What the unchanged fake client answers, to build awkward variations from. */
export const exampleAnswer = <Q extends Query>(query: Q, name: ExampleName = 'main') => createFakeClient(name).ask(query);

export const record = (startHour: number, hours: number, over: Partial<HistoryRecord> = {}): HistoryRecord => ({
  startHour, hours, demandMWh: 80 * hours, servedMWh: 80 * hours, shortMWh: 0, peakDemandMW: 90,
  bySource: { hydro: 50 * hours, legacy_coal: 30 * hours }, batteryMWh: 0, reservoirMWh: 82_000, carbonUsedTonnes: 1000, ...over,
});
