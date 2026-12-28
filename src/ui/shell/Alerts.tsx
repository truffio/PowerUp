import { useEffect, useRef, useState } from 'react';
import { useClient } from '../../contract/client';
import type { Snapshot } from '../../contract/snapshot';
import type { Alert, Destination } from '../../contract/state';
import { useUi } from '../../contract/uiState';
import { exactMoney, useGuide } from '../common';
import { Icon, type IconName } from './Icons';
import { tr, wordTable } from '../../contract/language';

const VISIBLE = 3;
const SEVERITY: Record<Alert['severity'], { rank: number; icon: IconName }> = {
  danger: { rank: 0, icon: 'short' },
  warning: { rank: 1, icon: 'short' },
  good: { rank: 2, icon: 'good' },
  info: { rank: 3, icon: 'info' },
};
const SEVERITY_WORDS: Record<Alert['severity'], string> = wordTable(
  { danger: 'Urgent', warning: 'Warning', good: 'Good news', info: 'Note' },
  { danger: 'Urgent', warning: 'Attention', good: 'Bonne nouvelle', info: 'À noter' },
);

function actionLabel(destination: Destination, snapshot: Snapshot): string {
  switch (destination.panel) {
    case 'plan': return tr('Open the plan', 'Ouvrir le plan');
    case 'money': return tr('Open money and carbon', 'Ouvrir Argent et carbone');
    case 'goals': return tr('Open goals', 'Ouvrir les objectifs');
    case 'glossary': return tr('Open the glossary', 'Ouvrir le lexique');
    case 'menu': return tr('Open the menu', 'Ouvrir le menu');
    case 'build': return tr('Show ', 'Voir : ') + `${snapshot.plots.find((plot) => plot.id === destination.plotId)?.name ?? tr('the plot', 'le terrain')}`;
    case 'station': return tr('Show ', 'Voir : ') + `${snapshot.stations.find((item) => item.id === destination.assetId)?.name ?? tr('the station', 'la centrale')}`;
    case 'project': return tr('Show ', 'Voir : ') + `${snapshot.projects.find((item) => item.id === destination.projectId)?.name ?? tr('the project', 'le projet')}`;
  }
}

function AlertCard({ alert, snapshot, saysPaused }: { alert: Alert; snapshot: Snapshot; saysPaused: boolean }) {
  const client = useClient();
  const go = useUi((ui) => ui.go);
  const guide = useGuide();
  const severity = SEVERITY[alert.severity];
  const shortage = alert.kind === 'shortage';
  const { nextFunding } = snapshot;
  const dismiss = () => { void client.send({ type: 'dismissAlert', alertId: alert.id }); };
  return (
    <li className={`shell-alert ${alert.severity}${shortage ? ' prominent' : ''}`} {...guide(`alert-${alert.kind}`)}>
      <div className="shell-alert-head">
        <h2><Icon name={severity.icon} /> <span className="visually-hidden">{SEVERITY_WORDS[alert.severity]}{tr(': ', ' : ')}</span>{alert.title}</h2>
        <button type="button" className="shell-dismiss" aria-label={tr(`Dismiss: ${alert.title}`, `Masquer : ${alert.title}`)} onClick={dismiss}><Icon name="close" /></button>
      </div>
      <p>{alert.text}</p>
      <p className="shell-suggestion">{alert.suggestion}</p>
      {saysPaused && <p className="shell-small">{tr('Time is paused. Choose a speed to go on.', 'Le temps est en pause. Choisissez une vitesse pour continuer.')}</p>}
      <div className="shell-alert-actions">
        {shortage ? (
          <>
            <button type="button" className="button primary" onClick={() => go(alert.destination)}>{tr('Show options', 'Que faire ?')}</button>
            <button type="button" className="button" disabled={snapshot.speed === 0} onClick={() => client.setSpeed(0)}>
              {snapshot.speed === 0 ? tr('Time is paused', 'Temps en pause') : tr('Pause time', 'Mettre en pause')}
            </button>
          </>
        ) : (
          <button type="button" className="button" onClick={() => go(alert.destination)}>{actionLabel(alert.destination, snapshot)}</button>
        )}
      </div>
      {shortage && nextFunding.amountUSD < nextFunding.fullAmountUSD && (
        <p className="shell-small">{tr(`Next funding is reduced by about ${exactMoney(nextFunding.fullAmountUSD - nextFunding.amountUSD)}, to ${exactMoney(nextFunding.amountUSD)}.`, `Le prochain financement baisse d'environ ${exactMoney(nextFunding.fullAmountUSD - nextFunding.amountUSD)}, à ${exactMoney(nextFunding.amountUSD)}.`)}</p>
      )}
    </li>
  );
}

/** Reads new urgent alerts aloud to screen readers, once each. */
function Announcer({ alerts }: { alerts: Alert[] }) {
  const [message, setMessage] = useState('');
  const heard = useRef(new Set<string>());
  useEffect(() => {
    const urgent = alerts.filter((alert) => alert.severity === 'danger');
    const fresh = urgent.filter((alert) => !heard.current.has(alert.id));
    heard.current = new Set(urgent.map((alert) => alert.id));
    if (fresh.length > 0) setMessage(fresh.map((alert) => `${alert.title}. ${alert.text}`).join(' '));
    else if (urgent.length === 0) setMessage('');
  }, [alerts]);
  return <div className="visually-hidden" aria-live="polite" data-testid="shell-announcer">{message}</div>;
}

export function Alerts({ snapshot }: { snapshot: Snapshot }) {
  const [all, setAll] = useState(false);
  const sorted = [...snapshot.alerts].sort((a, b) => SEVERITY[a.severity].rank - SEVERITY[b.severity].rank || b.sinceHour - a.sinceHour);
  const hidden = sorted.length - VISIBLE;
  const go = useUi((ui) => ui.go);
  return (
    <>
      <Announcer alerts={snapshot.alerts} />
      {(sorted.length > 0 || snapshot.problem !== null) && (
        <section className="shell-alerts" aria-label={tr('Alerts', 'Alertes')}>
          {snapshot.problem !== null && (
            <div className="shell-alert danger" role="alert">
              <p><Icon name="short" /> {snapshot.problem}</p>
              <div className="shell-alert-actions"><button type="button" className="button" onClick={() => go({ panel: 'menu' })}>{tr('Open the menu', 'Ouvrir le menu')}</button></div>
            </div>
          )}
          <ul>
            {(all ? sorted : sorted.slice(0, VISIBLE)).map((alert, index) => (
              <AlertCard key={alert.id} alert={alert} snapshot={snapshot} saysPaused={index === 0 && alert.severity === 'danger' && snapshot.speed === 0} />
            ))}
          </ul>
          {hidden > 0 && (
            <button type="button" className="button shell-more" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? tr('Show fewer', 'En montrer moins') : tr(`and ${hidden} more`, `et ${hidden} de plus`)}
            </button>
          )}
        </section>
      )}
    </>
  );
}
