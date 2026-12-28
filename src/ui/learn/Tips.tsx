import { useEffect, useRef, useState } from 'react';
import { useSnapshot } from '../../contract/client';
import { useUi } from '../../contract/uiState';
import { openGlossary, useLearn } from './store';
import { TIPS } from './tipList';
import { tr } from '../../contract/language';

export function TipLayer() {
  const snapshot = useSnapshot();
  const show = useUi((ui) => ui.settings.showTips);
  const tutorial = useUi((ui) => ui.tutorial);
  const panelOpen = useUi((ui) => ui.open !== null);
  const seen = useLearn((learn) => learn.seen);
  const markSeen = useLearn((learn) => learn.markSeen);
  /** A tip stays until it is dismissed, even if the moment has passed. */
  const [current, setCurrent] = useState<{ gameId: string; id: string } | null>(null);
  const funding = useRef<{ gameId: string; hour: number; arrived: boolean } | null>(null);

  const quiet = !snapshot || !show || tutorial === 'running' || panelOpen || snapshot.alerts.some((alert) => alert.severity === 'danger');
  const tip = current && current.gameId === snapshot?.gameId && !seen.includes(current.id) ? TIPS.find((item) => item.id === current.id) : undefined;

  useEffect(() => {
    if (!snapshot) return;
    const last = funding.current;
    const { gameId } = snapshot;
    const hour = snapshot.nextFunding.hour;
    funding.current = { gameId, hour, arrived: last?.gameId === gameId && (last.arrived || hour > last.hour) };
    if (quiet || tip) return;
    const next = TIPS.find((item) => !seen.includes(item.id) && item.applies(snapshot, funding.current!.arrived));
    if (next) setCurrent({ gameId, id: next.id });
  }, [snapshot, quiet, tip, seen]);

  if (quiet || !tip) return null;
  return (
    <aside className="learn-card learn-tip" aria-label={tr('Tip', 'Conseil')} aria-live="polite">
      <p><strong>{tr('Tip', 'Conseil')}</strong> {tip.text}</p>
      <div className="learn-actions">
        <button type="button" className="button primary" onClick={() => markSeen(tip.id)}>{tr('Got it', 'Compris')}</button>
        <button type="button" className="button" onClick={() => { markSeen(tip.id); openGlossary(tip.entryId); }}>{tr('Tell me more', 'En savoir plus')}</button>
      </div>
    </aside>
  );
}
