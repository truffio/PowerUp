import { useSnapshot } from '../../contract/client';
import { useUi } from '../../contract/uiState';
import { useGuide } from '../common';
import { Alerts } from './Alerts';
import { PowerSources } from './PowerSources';
import { TopBar } from './TopBar';
import { useShortcuts } from './useShortcuts';
import { useSounds } from './useSounds';
import './shell.css';

const SCREENS = [
  { panel: 'plan', label: 'Plan and history' },
  { panel: 'money', label: 'Money and carbon' },
  { panel: 'goals', label: 'Goals' },
  { panel: 'glossary', label: 'Glossary' },
] as const;

function Screens() {
  const open = useUi((ui) => ui.open);
  const go = useUi((ui) => ui.go);
  const guide = useGuide();
  return (
    <nav className="shell-nav" aria-label="Screens">
      {SCREENS.map(({ panel, label }) => (
        <button
          key={panel} type="button" className="button" {...guide(`nav-${panel}`)}
          aria-pressed={open?.panel === panel} onClick={() => go(open?.panel === panel ? null : { panel })}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}

/** The frame the player always sees. Only its own controls catch clicks; the rest goes through to the map. */
export function Shell() {
  const snapshot = useSnapshot();
  useShortcuts();
  useSounds();
  if (!snapshot) return null;
  return (
    <div className="shell">
      <h1 className="visually-hidden">Power Balance: {snapshot.scenarioName}, {snapshot.difficultyLabel} level</h1>
      <TopBar snapshot={snapshot} />
      <div className="shell-body">
        <Alerts snapshot={snapshot} />
        <PowerSources snapshot={snapshot} />
        <Screens />
      </div>
    </div>
  );
}
