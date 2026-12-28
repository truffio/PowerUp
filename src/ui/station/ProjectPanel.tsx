import { useEffect, useId, useRef, useState } from 'react';
import { useSnapshot } from '../../contract/client';
import type { ProjectReport } from '../../contract/queries';
import { useUi } from '../../contract/uiState';
import { useCommand } from '../build/shared';
import { duration, longDate, money, mw, Panel, percent, useAnswer } from '../common';
import './station.css';
import { tr } from '../../contract/language';

function CancelConfirm({ report, busy, onCancel, onKeep }: { report: ProjectReport; busy: boolean; onCancel: () => void; onKeep: () => void }) {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="card station-confirm" aria-labelledby={headingId}>
      <h3 id={headingId} ref={heading} tabIndex={-1}>{tr('Cancel this project?', 'Annuler ce projet ?')}</h3>
      <p><strong>{tr(`You get back ${money(report.refundUSD)}`, `Vous récupérez ${money(report.refundUSD)}`)}</strong>{tr(` of the ${money(report.paidUSD)} you paid. The rest is lost.`, ` sur les ${money(report.paidUSD)} payés. Le reste est perdu.`)}</p>
      <p>{tr(`${report.plotName} becomes free again.`, `Terrain libéré : ${report.plotName}.`)}</p>
      <div className="station-actions">
        <button type="button" className="button danger" disabled={busy} onClick={onCancel}>{tr('Cancel the project', 'Annuler le projet')}</button>
        <button type="button" className="button" onClick={onKeep}>{tr('Keep building', 'Continuer les travaux')}</button>
      </div>
    </section>
  );
}

export function ProjectPanel({ projectId }: { projectId: string }) {
  const snapshot = useSnapshot();
  const go = useUi((ui) => ui.go);
  const command = useCommand();
  const [confirming, setConfirming] = useState(false);
  const [refunded, setRefunded] = useState<number | null>(null);
  const [kept, setKept] = useState<ProjectReport | null>(null);
  const { answer, error } = useAnswer(snapshot?.projects.some((item) => item.id === projectId) ? { type: 'project', projectId } : null, 1);
  // Remembered so that the panel can still say what happened once the project is gone.
  if (answer && answer.id === projectId && answer !== kept) setKept(answer);

  if (!snapshot) return null;
  const project = snapshot.projects.find((item) => item.id === projectId);
  const report = kept;
  const plotId = project?.plotId ?? report?.plotId;
  const plot = snapshot.plots.find((item) => item.id === plotId);
  const title = project?.name ?? report?.name ?? tr('Project', 'Projet');

  if (refunded !== null) {
    return (
      <Panel title={title}>
        <p className="note good" role="status">{tr(`The project is cancelled. ${money(refunded)} is paid back to you.`, `Le projet est annulé. ${money(refunded)} vous sont remboursés.`)}</p>
        {plotId && <button type="button" className="button" onClick={() => go({ panel: 'build', plotId })}>{tr('Build something else here', 'Construire autre chose ici')}</button>}
      </Panel>
    );
  }
  if (!project) {
    const built = plot?.occupant?.kind === 'station' ? snapshot.stations.find((item) => item.id === plot.occupant?.id) : undefined;
    return (
      <Panel title={title}>
        {built ? (
          <>
            <p className="note good" role="status">{tr('Building is finished.', 'Les travaux sont terminés.')}</p>
            <button type="button" className="button primary" onClick={() => go({ panel: 'station', assetId: built.id })}>{tr('Look at ', 'Voir : ')}{built.name}</button>
          </>
        ) : <p>{tr('This project is no longer here.', "Ce projet n'existe plus.")}</p>}
      </Panel>
    );
  }

  const cancel = async () => {
    if (!report) return;
    const refund = report.refundUSD;
    if (await command.run({ type: 'cancelProject', projectId })) setRefunded(refund);
  };

  return (
    <Panel title={project.name} subtitle={tr('Being built', 'En construction') + (plot ? tr(` on ${plot.name}`, ` : ${plot.name}`) : '')}>
      {error && <p className="note danger" role="alert">{error}</p>}
      {command.refusal && <p className="note danger" role="alert">{command.refusal}</p>}
      <section className="card station-store" aria-label={tr('Progress', 'Avancement')}>
        <h3>{tr(`${percent(project.progress)} built`, `Construit à ${percent(project.progress)}`)}</h3>
        <progress aria-label={tr('Building progress', 'Avancement des travaux')} max={1} value={project.progress} />
        <p><strong>{tr('Opens ', 'Mise en service : ')}{longDate(project.opensAtHour)}</strong> ({tr('in ', 'dans ')}{duration(Math.max(0, project.opensAtHour - snapshot.hour))})</p>
      </section>
      <p>{tr(`It makes nothing until it opens. Then it can make up to ${mw(project.ratedMW)}.`, `Aucune production avant la mise en service. Ensuite, jusqu'à ${mw(project.ratedMW)}.`)}</p>
      {report && <p>{tr(`You paid ${money(report.paidUSD)}.`, `Vous avez payé ${money(report.paidUSD)}.`)}</p>}
      {confirming && report ? (
        <CancelConfirm report={report} busy={command.busy} onCancel={() => void cancel()} onKeep={() => setConfirming(false)} />
      ) : (
        <button type="button" className="button danger" disabled={!report} onClick={() => setConfirming(true)}>{tr('Cancel project', 'Annuler le projet')}</button>
      )}
    </Panel>
  );
}
