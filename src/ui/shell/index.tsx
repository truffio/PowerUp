import { useSnapshot } from '../../contract/client';
import { useUi } from '../../contract/uiState';
import { useGuide } from '../common';
import { Alerts } from './Alerts';
import { PowerSources } from './PowerSources';
import { TopBar } from './TopBar';
import { useShortcuts } from './useShortcuts';
import { useSounds } from './useSounds';
import './shell.css';
import { tr, wordTable } from '../../contract/language';

const SCREENS = ['plan', 'money', 'goals', 'glossary'] as const;
const LABELS: Record<(typeof SCREENS)[number], string> = wordTable(
  { plan: 'Plan and history', money: 'Money and carbon', goals: 'Goals', glossary: 'Glossary' },
  { plan: 'Plan et historique', money: 'Argent et carbone', goals: 'Objectifs', glossary: 'Lexique' },
);

function Screens() {
  const open = useUi((ui) => ui.open);
  const go = useUi((ui) => ui.go);
  const guide = useGuide();
  return (
    <nav className="shell-nav" aria-label={tr('Screens', 'Écrans')}>
      {SCREENS.map((panel) => (
        <button
          key={panel} type="button" className="button" {...guide(`nav-${panel}`)}
          aria-pressed={open?.panel === panel} onClick={() => go(open?.panel === panel ? null : { panel })}
        >
          {LABELS[panel]}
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
      <h1 className="visually-hidden">{tr(`Power Balance: ${snapshot.scenarioName}, ${snapshot.difficultyLabel} level`, `Power Balance : ${snapshot.scenarioName}, niveau ${snapshot.difficultyLabel}`)}</h1>
      <TopBar snapshot={snapshot} />
      <div className="shell-body">
        <Alerts snapshot={snapshot} />
        <PowerSources snapshot={snapshot} />
        <Screens />
      </div>
    </div>
  );
}
