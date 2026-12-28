import { useSnapshot } from '../../contract/client';
import { Panel } from '../common';
import { CarbonColumn } from './CarbonColumn';
import { MoneyColumn } from './MoneyColumn';
import './money.css';

export function MoneyPanel() {
  const snapshot = useSnapshot();
  if (!snapshot) return null;
  return (
    <Panel title="Money and carbon" layout="wide">
      <div className="money-root">
        <MoneyColumn snapshot={snapshot} />
        <CarbonColumn snapshot={snapshot} />
      </div>
    </Panel>
  );
}
