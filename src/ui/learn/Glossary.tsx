import { useState } from 'react';
import { useSnapshot } from '../../contract/client';
import type { Snapshot } from '../../contract/snapshot';
import { useUi } from '../../contract/uiState';
import { Panel } from '../common';
import { ENTRIES, type Entry } from './entries';
import { Sources } from './Sources';
import { replayTutorial, useLearn } from './store';

export const SOURCES_ENTRY = 'sources';
const SHOW_MS = 6000;

function placeOf(entry: Entry, snapshot: Snapshot): string | undefined {
  const battery = entry.id === 'battery' || entry.id === 'power-energy' ? snapshot.stations.find((item) => item.technologyId === 'battery')?.id : undefined;
  return battery ?? entry.places?.find((place) => place === 'town' || snapshot.plots.some((plot) => plot.id === place) || snapshot.stations.some((item) => item.id === place && item.status !== 'retired'));
}

function showOnMap(place: string): void {
  const ui = useUi.getState();
  ui.go(null);
  ui.setHighlight(place);
  setTimeout(() => { if (useUi.getState().highlight === place) useUi.getState().setHighlight(null); }, SHOW_MS);
}

export function GlossaryPanel() {
  const snapshot = useSnapshot();
  const entryId = useLearn((learn) => learn.entryId);
  const setEntry = useLearn((learn) => learn.setEntry);
  const [search, setSearch] = useState('');

  if (entryId === SOURCES_ENTRY) {
    return (
      <Panel title="Where our numbers come from">
        <button type="button" className="button" onClick={() => setEntry('power-energy')}>‹ Back to the glossary</button>
        <Sources />
      </Panel>
    );
  }

  const words = search.trim().toLowerCase();
  const titled = ENTRIES.filter((entry) => entry.title.toLowerCase().includes(words));
  const found = [...titled, ...ENTRIES.filter((entry) => !titled.includes(entry) && entry.text.join(' ').toLowerCase().includes(words))];

  return (
    <Panel title="Glossary">
      <input type="search" className="learn-search" placeholder="Search a word" aria-label="Search a word" value={search} onChange={(event) => setSearch(event.target.value)} />
      <ul className="learn-entries">
        {found.map((entry) => {
          const open = entry.id === entryId;
          const place = open && snapshot ? placeOf(entry, snapshot) : undefined;
          return (
            <li key={entry.id} className={open ? 'card learn-open' : undefined}>
              <h3>
                <button type="button" className={open ? 'learn-title' : 'button learn-title'} aria-expanded={open} onClick={() => setEntry(open ? '' : entry.id)}
                  // Brings the entry asked for by a tip into view.
                  ref={open ? (element) => { element?.scrollIntoView?.({ block: 'nearest' }); } : undefined}>
                  <span>{entry.title}</span><span aria-hidden="true">{open ? '▾' : '›'}</span>
                </button>
              </h3>
              {open && entry.text.map((line) => <p key={line}>{line}</p>)}
              {place && <button type="button" className="button" onClick={() => showOnMap(place)}>Show on the map</button>}
            </li>
          );
        })}
      </ul>
      {found.length === 0 && <p role="status">No word matches “{search}”. Try a shorter word.</p>}
      <button type="button" className="button learn-title" onClick={() => setEntry(SOURCES_ENTRY)}><span>Where our numbers come from</span><span aria-hidden="true">›</span></button>
      {snapshot && !snapshot.outcome && <button type="button" className="button" onClick={() => replayTutorial(snapshot.gameId, snapshot.hour)}>Play the tutorial again</button>}
    </Panel>
  );
}
