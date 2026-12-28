import { useEffect, useId, useRef, useState } from 'react';
import { useSnapshot } from '../../contract/client';
import type { ProjectReport } from '../../contract/queries';
import { useUi } from '../../contract/uiState';
import { useCommand } from '../build/shared';
import { duration, longDate, money, mw, Panel, percent, useAnswer } from '../common';
import './station.css';

function CancelConfirm({ report, busy, onCancel, onKeep }: { report: ProjectReport; busy: boolean; onCancel: () => void; onKeep: () => void }) {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="card station-confirm" aria-labelledby={headingId}>
      <h3 id={headingId} ref={heading} tabIndex={-1}>Cancel this project?</h3>
      <p><strong>You get back {money(report.refundUSD)}</strong> of the {money(report.paidUSD)} you paid. The rest is lost.</p>
      <p>{report.plotName} becomes free again.</p>
      <div className="station-actions">
        <button type="button" className="button danger" disabled={busy} onClick={onCancel}>Cancel the project</button>
        <button type="button" className="button" onClick={onKeep}>Keep building</button>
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
  const title = project?.name ?? report?.name ?? 'Project';

  if (refunded !== null) {
    return (
      <Panel title={title}>
        <p className="note good" role="status">The project is cancelled. {money(refunded)} is paid back to you.</p>
        {plotId && <button type="button" className="button" onClick={() => go({ panel: 'build', plotId })}>Build something else here</button>}
      </Panel>
    );
  }
  if (!project) {
    const built = plot?.occupant?.kind === 'station' ? snapshot.stations.find((item) => item.id === plot.occupant?.id) : undefined;
    return (
      <Panel title={title}>
        {built ? (
          <>
            <p className="note good" role="status">Building is finished.</p>
            <button type="button" className="button primary" onClick={() => go({ panel: 'station', assetId: built.id })}>Look at {built.name}</button>
          </>
        ) : <p>This project is no longer here.</p>}
      </Panel>
    );
  }

  const cancel = async () => {
    if (!report) return;
    const refund = report.refundUSD;
    if (await command.run({ type: 'cancelProject', projectId })) setRefunded(refund);
  };

  return (
    <Panel title={project.name} subtitle={`Being built${plot ? ` on ${plot.name}` : ''}`}>
      {error && <p className="note danger" role="alert">{error}</p>}
      {command.refusal && <p className="note danger" role="alert">{command.refusal}</p>}
      <section className="card station-store" aria-label="Progress">
        <h3>{percent(project.progress)} built</h3>
        <progress aria-label="Building progress" max={1} value={project.progress} />
        <p><strong>Opens {longDate(project.opensAtHour)}</strong> (in {duration(Math.max(0, project.opensAtHour - snapshot.hour))})</p>
      </section>
      <p>It makes nothing until it opens. Then it can make up to {mw(project.ratedMW)}.</p>
      {report && <p>You paid {money(report.paidUSD)}.</p>}
      {confirming && report ? (
        <CancelConfirm report={report} busy={command.busy} onCancel={() => void cancel()} onKeep={() => setConfirming(false)} />
      ) : (
        <button type="button" className="button danger" disabled={!report} onClick={() => setConfirming(true)}>Cancel project</button>
      )}
    </Panel>
  );
}
