import { useState } from 'react';
import { useSnapshot } from '../../contract/client';
import type { HistoryRange } from '../../contract/queries';
import { Panel } from '../common';
import { ForecastView } from './ForecastView';
import { HistoryView } from './HistoryView';
import './plan.css';
import { tr, wordTable } from '../../contract/language';

const TABS = ['next', 'day', 'month', 'year', 'all'] as const;
const LABELS: Record<'next' | HistoryRange, string> = wordTable(
  { next: 'Next 2 years', day: 'Last day', month: 'Last month', year: 'Last year', all: 'Since the start' },
  { next: '2 prochaines années', day: 'Dernier jour', month: 'Dernier mois', year: 'Dernière année', all: 'Depuis le début' },
);

export function PlanPanel() {
  const snapshot = useSnapshot();
  const [tab, setTab] = useState<'next' | HistoryRange>('next');
  if (!snapshot) return null;
  return (
    <Panel title={tr('Plan and history', 'Plan et historique')} layout="wide">
      <div className="plan-root">
        <div className="plan-tabs" role="group" aria-label={tr('Which time to show', 'Période à afficher')}>
          {TABS.map((id) => (
            <button key={id} type="button" className="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{LABELS[id]}</button>
          ))}
        </div>
        {tab === 'next' ? <ForecastView snapshot={snapshot} /> : <HistoryView key={tab} range={tab} snapshot={snapshot} />}
      </div>
    </Panel>
  );
}
