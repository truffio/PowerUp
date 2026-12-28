import { useSnapshot } from '../../contract/client';
import { Panel } from '../common';
import { CarbonColumn } from './CarbonColumn';
import { MoneyColumn } from './MoneyColumn';
import './money.css';
import { tr } from '../../contract/language';

export function MoneyPanel() {
  const snapshot = useSnapshot();
  if (!snapshot) return null;
  return (
    <Panel title={tr('Money and carbon', 'Argent et carbone')} layout="wide">
      <div className="money-root">
        <MoneyColumn snapshot={snapshot} />
        <CarbonColumn snapshot={snapshot} />
      </div>
    </Panel>
  );
}
