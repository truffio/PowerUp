import { useState } from 'react';
import { useSnapshot } from '../../contract/client';
import type { HistoryRange } from '../../contract/queries';
import { Panel } from '../common';
import { ForecastView } from './ForecastView';
import { HistoryView } from './HistoryView';
import './plan.css';

const TABS: { id: 'next' | HistoryRange; label: string }[] = [
  { id: 'next', label: 'Next 2 years' },
  { id: 'day', label: 'Last day' },
  { id: 'month', label: 'Last month' },
  { id: 'year', label: 'Last year' },
  { id: 'all', label: 'Since the start' },
];

export function PlanPanel() {
  const snapshot = useSnapshot();
  const [tab, setTab] = useState<'next' | HistoryRange>('next');
  if (!snapshot) return null;
  return (
    <Panel title="Plan and history" layout="wide">
      <div className="plan-root">
        <div className="plan-tabs" role="group" aria-label="Which time to show">
          {TABS.map((item) => (
            <button key={item.id} type="button" className="button" aria-pressed={tab === item.id} onClick={() => setTab(item.id)}>{item.label}</button>
          ))}
        </div>
        {tab === 'next' ? <ForecastView snapshot={snapshot} /> : <HistoryView key={tab} range={tab} snapshot={snapshot} />}
      </div>
    </Panel>
  );
}
