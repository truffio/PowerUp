import { useEffect } from 'react';
import './App.css';
import { useSnapshot } from './contract/client';
import type { Destination } from './contract/state';
import { useUi } from './contract/uiState';
import { MapView } from './map';
import { BuildPanel } from './ui/build';
import { GoalsPanel } from './ui/goals';
import { GlossaryPanel, TipLayer, TutorialOverlay } from './ui/learn';
import { MenuPanel } from './ui/menu';
import { MoneyPanel } from './ui/money';
import { PlanPanel } from './ui/plan';
import { ResultsScreen } from './ui/results';
import { Shell } from './ui/shell';
import { StartScreen } from './ui/start';
import { ProjectPanel, StationPanel } from './ui/station';

function OpenPanel({ open }: { open: Destination }) {
  switch (open.panel) {
    case 'plan': return <PlanPanel />;
    case 'money': return <MoneyPanel />;
    case 'goals': return <GoalsPanel />;
    case 'glossary': return <GlossaryPanel />;
    case 'menu': return <MenuPanel />;
    case 'build': return <BuildPanel key={open.plotId} plotId={open.plotId} />;
    case 'station': return <StationPanel key={open.assetId} assetId={open.assetId} />;
    case 'project': return <ProjectPanel key={open.projectId} projectId={open.projectId} />;
  }
}

export function App() {
  const playing = useSnapshot() !== null;
  const ended = useSnapshot()?.outcome != null;
  const open = useUi((ui) => ui.open);
  // Drawing again from here down is also what puts every screen in a newly chosen language.
  const { biggerText, lessMovement, language } = useUi((ui) => ui.settings);
  useEffect(() => {
    document.documentElement.dataset.text = biggerText ? 'bigger' : 'normal';
    document.documentElement.dataset.movement = lessMovement ? 'less' : 'normal';
    document.documentElement.lang = language;
  }, [biggerText, lessMovement, language]);

  if (!playing) return <StartScreen />;
  if (ended) return <ResultsScreen />;
  return (
    <main className="app">
      <div className="app-map"><MapView /></div>
      <Shell />
      {open && <OpenPanel open={open} />}
      <TipLayer />
      <TutorialOverlay />
    </main>
  );
}
