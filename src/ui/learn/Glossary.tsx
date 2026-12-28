import { useState } from 'react';
import { useSnapshot } from '../../contract/client';
import type { Snapshot } from '../../contract/snapshot';
import { useUi } from '../../contract/uiState';
import { Panel } from '../common';
import { ENTRIES, type Entry } from './entries';
import { Sources } from './Sources';
import { replayTutorial, useLearn } from './store';
import { tr } from '../../contract/language';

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

/** So that `energie` finds `Énergie`, and either kind of apostrophe will do. */
const plain = (text: string): string => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'");

export function GlossaryPanel() {
  const snapshot = useSnapshot();
  const entryId = useLearn((learn) => learn.entryId);
  const setEntry = useLearn((learn) => learn.setEntry);
  const [search, setSearch] = useState('');

  if (entryId === SOURCES_ENTRY) {
    return (
      <Panel title={tr('Where our numbers come from', "D'où viennent nos chiffres")}>
        <button type="button" className="button" onClick={() => setEntry('power-energy')}>{tr('‹ Back to the glossary', '‹ Retour au lexique')}</button>
        <Sources />
      </Panel>
    );
  }

  const words = plain(search.trim());
  const titled = ENTRIES.filter((entry) => plain(entry.title).includes(words));
  const found = [...titled, ...ENTRIES.filter((entry) => !titled.includes(entry) && plain(entry.text.join(' ')).includes(words))];

  return (
    <Panel title={tr('Glossary', 'Lexique')}>
      <input type="search" className="learn-search" placeholder={tr('Search a word', 'Chercher un mot')} aria-label={tr('Search a word', 'Chercher un mot')} value={search} onChange={(event) => setSearch(event.target.value)} />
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
              {place && <button type="button" className="button" onClick={() => showOnMap(place)}>{tr('Show on the map', 'Montrer sur la carte')}</button>}
            </li>
          );
        })}
      </ul>
      {found.length === 0 && <p role="status">{tr(`No word matches “${search}”. Try a shorter word.`, `Aucun mot ne correspond à « ${search} ». Essayez un mot plus court.`)}</p>}
      <button type="button" className="button learn-title" onClick={() => setEntry(SOURCES_ENTRY)}><span>{tr('Where our numbers come from', "D'où viennent nos chiffres")}</span><span aria-hidden="true">›</span></button>
      {snapshot && !snapshot.outcome && <button type="button" className="button" onClick={() => replayTutorial(snapshot.gameId, snapshot.hour)}>{tr('Play the tutorial again', 'Refaire le tutoriel')}</button>}
    </Panel>
  );
}
