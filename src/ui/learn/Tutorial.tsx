import { useEffect, useRef, useState } from 'react';
import { useSnapshot } from '../../contract/client';
import type { Snapshot } from '../../contract/snapshot';
import type { Destination } from '../../contract/state';
import { currentLanguage, tr } from '../../contract/language';
import { useUi } from '../../contract/uiState';
import { useAnswer } from '../common';
import { batteryPlot, solarPlot, STEP_COUNT, stepResult, viewStep, type StepContext } from './steps';
import { freshProgress, storedProgress, useLearn, type Progress } from './store';

/** The game the tutorial was last running in, to stop it following the player into an older game. */
let runningFor: string | null = null;

export function TutorialOverlay() {
  const snapshot = useSnapshot();
  return snapshot ? <Tutorial snapshot={snapshot} /> : null;
}

function Tutorial({ snapshot }: { snapshot: Snapshot }) {
  const { gameId, hour } = snapshot;
  const tutorial = useUi((ui) => ui.tutorial);
  const progress = useLearn((learn) => learn.progress);
  const setProgress = useLearn((learn) => learn.setProgress);
  const seen = useRef<{ gameId: string; tutorial: 'off' | 'running' } | null>(null);
  const latestHour = useRef(hour);
  useEffect(() => { latestHour.current = hour; });

  // Keeps the shared on/off switch and the stored progress of this game in step.
  useEffect(() => {
    const before = seen.current;
    seen.current = { gameId, tutorial };
    const { setTutorial } = useUi.getState();
    const stored = storedProgress(gameId);
    const switched = before !== null && before.gameId !== gameId;
    const leftOver = before === null && runningFor !== null && runningFor !== gameId && latestHour.current > 0;
    if (switched || leftOver) {
      setProgress(stored);
      setTutorial(stored?.status === 'running' ? 'running' : 'off');
      seen.current = { gameId, tutorial: 'off' };
      runningFor = stored?.status === 'running' ? gameId : null;
    } else if (tutorial === 'running') {
      setProgress(stored?.status === 'running' ? stored : freshProgress(gameId, latestHour.current));
      runningFor = gameId;
    } else if (before?.tutorial === 'running') {
      if (stored?.status === 'running') setProgress({ ...stored, status: 'skipped' });
      runningFor = null;
    } else if (stored?.status === 'running') {
      setProgress(stored);
      setTutorial('running');
    }
  }, [gameId, tutorial, setProgress]);

  if (tutorial !== 'running' || progress?.gameId !== gameId || progress.status !== 'running') return null;
  return <Card snapshot={snapshot} progress={progress} />;
}

function Card({ snapshot, progress }: { snapshot: Snapshot; progress: Progress }) {
  const open = useUi((ui) => ui.open);
  const setProgress = useLearn((learn) => learn.setProgress);
  const solar = useAnswer({ type: 'quote', plotId: solarPlot(snapshot).id, technologyId: 'solar', units: 1 }).answer;
  const battery = useAnswer({ type: 'quote', plotId: batteryPlot(snapshot).id, technologyId: 'battery', units: 1 }).answer;
  /** The build screen in which the player last chose the wanted technology. */
  const [pickedIn, setPickedIn] = useState<Destination | null>(null);
  const start = useRef<{ step: number; open: Destination | null } | null>(null);

  useEffect(() => {
    const wanted = progress.step === 1 ? 'option-solar' : progress.step === 4 ? 'option-battery' : null;
    if (!wanted) return;
    const listen = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(`[data-guide="${wanted}"]`)) setPickedIn(useUi.getState().open);
    };
    document.addEventListener('click', listen, true);
    return () => document.removeEventListener('click', listen, true);
  }, [progress.step]);

  const context: StepContext = { snapshot, progress, open, openAtStart: null, picked: open !== null && pickedIn === open, solar, battery };
  const view = viewStep(context);

  useEffect(() => {
    if (start.current?.step !== progress.step) start.current = { step: progress.step, open: progress.step === 0 || progress.step === 3 ? open : null };
    if (progress.finished) return;
    const ran = progress.ran || (progress.step === 2 && snapshot.speed > 0);
    const result = stepResult({ ...context, progress: { ...progress, ran }, openAtStart: start.current.open });
    if (result === null) {
      if (ran !== progress.ran) setProgress({ ...progress, ran });
    } else if (progress.step === STEP_COUNT - 1) {
      setProgress({ ...progress, finished: true, note: result, language: currentLanguage() });
    } else {
      setProgress({ ...progress, step: progress.step + 1, stepHour: snapshot.hour, ran: false, note: result, language: currentLanguage() });
    }
  });

  useEffect(() => {
    if (!view.highlight) return;
    const target = view.highlight;
    useUi.getState().setHighlight(target);
    return () => { if (useUi.getState().highlight === target) useUi.getState().setHighlight(null); };
  }, [view.highlight]);

  const end = (status: 'done' | 'skipped') => {
    setProgress({ ...progress, status });
    useUi.getState().setTutorial('off');
  };

  return (
    <section className="learn-card learn-tutorial" aria-label={tr('Tutorial', 'Tutoriel')} data-target={view.highlight ?? undefined}>
      <div aria-live="polite">
        <p className="muted">{tr(`Step ${progress.step + 1} of ${STEP_COUNT}`, `Étape ${progress.step + 1} sur ${STEP_COUNT}`)}</p>
        {progress.note && (progress.language ?? 'en') === currentLanguage() && <p className="note good learn-result">✓ {progress.note}</p>}
        <h3>{view.title}</h3>
        {view.body.map((line) => <p key={line}>{line}</p>)}
      </div>
      <div className="learn-actions">
        {progress.finished
          ? <button type="button" className="button primary" onClick={() => end('done')}>{tr('Finish tutorial', 'Terminer le tutoriel')}</button>
          : <button type="button" className="button" onClick={() => end('skipped')}>{tr('Skip tutorial', 'Passer le tutoriel')}</button>}
      </div>
    </section>
  );
}
