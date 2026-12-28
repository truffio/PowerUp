import { useEffect, useId, useRef, useState } from 'react';
import { useSnapshot } from '../../contract/client';
import { loadGameConfig } from '../../contract/config';
import type { StationReport } from '../../contract/queries';
import type { ProjectView, StationView } from '../../contract/snapshot';
import { useUi } from '../../contract/uiState';
import { monthStart } from '../../sim/calendar';
import { useCommand, useGuide } from '../build/shared';
import { longDate, money, monthName, mw, mwh, Panel, percent, SOURCE_NAMES, tonnes, useAnswer } from '../common';
import './station.css';

type Command = ReturnType<typeof useCommand>;

const STATUS: Record<StationView['status'], { mark: string; word: string }> = {
  operating: { mark: '●', word: 'Running' },
  mothballed: { mark: '‖', word: 'Paused' },
  reactivating: { mark: '↻', word: 'Restarting' },
  retired: { mark: '■', word: 'Closed for good' },
};

/** The same day and time, a number of calendar months later. */
function monthsLater(hour: number, months: number): number {
  const start = monthStart(hour, months);
  const lastDay = monthStart(hour, months + 1) - start - 24;
  return start + Math.min(hour - monthStart(hour), lastDay + (hour % 24));
}

function Facts({ station, report }: { station: StationView; report: StationReport | null }) {
  return (
    <dl className="station-facts">
      <div>
        <dt>Making now</dt>
        <dd>
          {station.outputMW > 0 ? `${mw(station.outputMW)} of ${mw(station.ratedMW)} at most` : `Nothing (0 of ${mw(station.ratedMW)} at most)`}
        </dd>
        {station.limitMW < station.ratedMW && <dd className="station-sub">Limited to {mw(station.limitMW)}</dd>}
      </div>
      {report && (
        <>
          <div><dt>Running cost</dt><dd>{report.lastMonthCostUSD > 0 ? `about ${money(report.lastMonthCostUSD)} last month` : `about ${money(report.fixedCostUSDPerYear)} a year, plus fuel if it burns any`}</dd></div>
          <div>
            <dt>Carbon</dt>
            <dd>
              {report.co2TonnesPerHour > 0
                ? `${tonnes(report.co2TonnesPerHour)} an hour${report.highestEmitter ? ' (most in the valley)' : ''}`
                : 'None right now'}
            </dd>
          </div>
          <div><dt>Last 12 months</dt><dd>{report.yearShare === null ? 'Too new to say' : `ran at ${percent(report.yearShare)} of maximum`}</dd></div>
        </>
      )}
    </dl>
  );
}

function Battery({ station }: { station: StationView }) {
  const battery = station.battery!;
  const state = battery.mode === 'charging' ? `Charging at ${mw(battery.chargingMW)}` : battery.mode === 'supplying' ? `Supplying ${mw(station.outputMW)}` : 'Idle: not charging or supplying';
  const lost = 1 - loadGameConfig().technologies.battery.roundTripEfficiency;
  return (
    <section className="card station-store" aria-label="Stored electricity">
      <h3>Stored: {mwh(battery.storedMWh)} of {mwh(battery.capacityMWh)}</h3>
      <progress aria-label="How full the battery is" max={battery.capacityMWh} value={battery.storedMWh} />
      <p><strong>{state}</strong></p>
      <p className="muted">A battery makes no electricity. About {percent(lost)} is lost on the way in and out.</p>
    </section>
  );
}

const TRENDS = { rising: '▲ The water level is rising', falling: '▼ The water level is falling', steady: '● The water level is steady' };

function Reservoir({ station }: { station: StationView }) {
  const water = station.reservoir!;
  return (
    <section className="card station-store" aria-label="Water behind the dam">
      <h3>Water left: {mwh(water.levelMWh)} ({percent(water.share)} full)</h3>
      <progress aria-label="How full the reservoir is" max={water.capacityMWh} value={water.levelMWh} />
      <p><strong>{TRENDS[water.trend]}</strong></p>
      <p className="muted">It can hold {mwh(water.capacityMWh)}. When the water runs out, the dam can only use what the river brings.</p>
    </section>
  );
}

function Limit({ station, report, command }: { station: StationView; report: StationReport | null; command: Command }) {
  const guide = useGuide();
  const headingId = useId();
  const [draft, setDraft] = useState<number | null>(null);
  const value = draft ?? station.limitMW;
  const set = (next: number) => setDraft(Math.max(0, Math.min(station.ratedMW, next)));
  const words = value >= station.ratedMW ? `Up to ${mw(station.ratedMW)} (no limit)` : `Up to ${mw(value)}`;
  const apply = async () => {
    if (!(await command.run({ type: 'setLimit', assetId: station.id, limitMW: value }))) setDraft(null);
  };
  const shortage = report?.closing.worstShortMW ?? 0;
  return (
    <section className="station-limit" aria-labelledby={headingId} {...guide('limit')}>
      <h3 id={headingId}>Limit how much it runs</h3>
      <div className="station-slider">
        <button type="button" className="button" aria-label="Lower the limit by 10 MW" disabled={value <= 0} onClick={() => set(value - 10)}>−</button>
        <input
          type="range" min={0} max={station.ratedMW} step={10} value={value} aria-labelledby={headingId} aria-valuetext={words}
          onChange={(event) => set(Number(event.target.value))}
        />
        <button type="button" className="button" aria-label="Raise the limit by 10 MW" disabled={value >= station.ratedMW} onClick={() => set(value + 10)}>+</button>
      </div>
      <div className="station-row">
        <p>{words}</p>
        <button type="button" className="button primary" disabled={command.busy || value === station.limitMW} onClick={() => void apply()}>Set limit</button>
      </div>
      {value < station.limitMW && shortage > 0 && (
        <p className="note warning" role="status">
          <span aria-hidden="true">▲ </span>Careful: without this station you could be up to {mw(shortage)} short, so a low limit may cause a shortage.
        </p>
      )}
    </section>
  );
}

function CloseConfirm({ station, report, projects, hour, command, onDone }: {
  station: StationView; report: StationReport; projects: ProjectView[]; hour: number; command: Command; onDone: () => void;
}) {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [choosing, setChoosing] = useState(false);
  useEffect(() => heading.current?.focus(), []);
  const { costUSD, worstShortMW, worstHour, text } = report.closing;
  const retire = async (atHour: number | null) => {
    if (await command.run({ type: 'retire', assetId: station.id, atHour })) onDone();
  };
  const keep = async () => {
    if (station.retiresAtHour === null || (await command.run({ type: 'keepOpen', assetId: station.id }))) onDone();
  };
  return (
    <section className="card station-confirm" aria-labelledby={headingId}>
      <h3 id={headingId} ref={heading} tabIndex={-1}>Close {station.name} for good?</h3>
      <p>Closing costs {money(costUSD)}. <strong>It cannot be undone.</strong> The station can never run again.</p>
      {station.retiresAtHour !== null && <p>It is planned to close on {longDate(station.retiresAtHour)}.</p>}
      <div className={`note${worstShortMW > 0 ? ' danger' : ''}`}>
        {worstShortMW > 0 && (
          <p><strong><span aria-hidden="true">▲ </span>Closing it now would cause a shortage of up to about {mw(worstShortMW)}{worstHour !== null && `, in ${monthName(worstHour)}`}.</strong></p>
        )}
        <p>{text}</p>
      </div>
      <div className="station-actions">
        <button type="button" className="button danger" disabled={command.busy} onClick={() => void retire(null)}>Close now</button>
        <button type="button" className="button" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>Close on a date</button>
        {choosing && (
          <div className="station-dates" role="group" aria-label="When to close">
            {[3, 6, 12].map((months) => {
              const at = monthsLater(hour, months);
              return (
                <button type="button" key={months} className="button" disabled={command.busy} onClick={() => void retire(at)}>
                  In {months} months: {longDate(at)}
                </button>
              );
            })}
            {projects.map((project) => (
              <button type="button" key={project.id} className="button" disabled={command.busy} onClick={() => void retire(project.opensAtHour)}>
                When {project.name} opens: {longDate(project.opensAtHour)}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="button" disabled={command.busy} onClick={() => void keep()}>Keep it open</button>
      </div>
    </section>
  );
}

export function StationPanel({ assetId }: { assetId: string }) {
  const snapshot = useSnapshot();
  const go = useUi((ui) => ui.go);
  const guide = useGuide();
  const command = useCommand();
  const [closing, setClosing] = useState(false);
  const { answer: report, error } = useAnswer({ type: 'station', assetId }, 1);

  if (!snapshot) return null;
  const station = snapshot.stations.find((item) => item.id === assetId);
  if (!station) return <Panel title="Station"><p>This station is no longer here.</p></Panel>;

  const { status, retiresAtHour } = station;
  const plot = snapshot.plots.find((item) => item.id === station.plotId);
  const subtitle = `${SOURCE_NAMES[station.technologyId]} · ${plot ? `on ${plot.name}` : 'here since before you arrived'}`;
  const closed = status === 'retired';
  const restartDays = report?.mothball.restartDays;

  return (
    <Panel title={station.name} subtitle={subtitle}>
      <p className={`station-status station-${status}`}><span aria-hidden="true">{STATUS[status].mark} </span><strong>{STATUS[status].word}</strong></p>
      {error && <p className="note danger" role="alert">{error}</p>}
      {command.refusal && <p className="note danger" role="alert">{command.refusal}</p>}

      {closed ? (
        <p className="note">This station is closed for good. It makes nothing and cannot be opened again.</p>
      ) : (
        <>
          {retiresAtHour !== null && (
            <div className="note warning station-planned">
              <p><span aria-hidden="true">▲ </span>This station will close for good on <strong>{longDate(retiresAtHour)}</strong>.</p>
              <button type="button" className="button" disabled={command.busy} onClick={() => void command.run({ type: 'keepOpen', assetId })}>Keep it open</button>
            </div>
          )}
          {status === 'mothballed' && (
            <div className="note station-planned">
              <p>It is paused and makes nothing.{restartDays !== undefined && ` If you start it today, it can run again from ${longDate(snapshot.hour + restartDays * 24)}.`}</p>
              <button type="button" className="button primary" disabled={command.busy} onClick={() => void command.run({ type: 'reactivate', assetId })}>Start it again</button>
            </div>
          )}
          {status === 'reactivating' && (
            <p className="note">
              It is starting up and makes nothing yet.{station.reactivatesAtHour !== null && ` It can run again from ${longDate(station.reactivatesAtHour)}.`}
            </p>
          )}
          <Facts station={station} report={report} />
          {station.battery && <Battery station={station} />}
          {station.reservoir && <Reservoir station={station} />}

          {closing && report ? (
            <CloseConfirm
              station={station} report={report} projects={snapshot.projects} hour={snapshot.hour} command={command}
              onDone={() => setClosing(false)}
            />
          ) : (
            <>
              {(status === 'operating' || status === 'reactivating') && <Limit station={station} report={report} command={command} />}
              <div className="station-actions">
                {status === 'operating' && (
                  <>
                    <button type="button" className="button" disabled={command.busy} {...guide('mothball')} onClick={() => void command.run({ type: 'mothball', assetId })}>
                      Pause this station
                    </button>
                    {report && (
                      <div className="station-effect">
                        <p className="muted">
                          Saves about {money(report.mothball.savesUSDPerYear)} a year. It makes nothing while paused, and starting again takes {report.mothball.restartDays} days.
                        </p>
                        {report.mothball.worstShortMW > 0 && (
                          <p className="station-short"><span aria-hidden="true">▲ </span>Pausing it now could cause a shortage of up to about {mw(report.mothball.worstShortMW)} in winter.</p>
                        )}
                      </div>
                    )}
                  </>
                )}
                <button type="button" className="button danger" disabled={!report} {...guide('retire')} onClick={() => { command.clearRefusal(); setClosing(true); }}>
                  Close for good
                </button>
              </div>
              {report && (
                <section className="card station-ifclosed">
                  <h3>{report.closing.worstShortMW > 0 && <span aria-hidden="true">▲ </span>}If you close it now</h3>
                  {report.closing.worstShortMW > 0 && <p><strong>There would be a shortage of up to about {mw(report.closing.worstShortMW)}.</strong></p>}
                  <p>{report.closing.text}</p>
                  {report.co2TonnesPerHour > 0 && <p>Closing saves carbon but never refills the budget.</p>}
                  <button type="button" className="button" onClick={() => go({ panel: 'plan' })}>See the winter forecast</button>
                </section>
              )}
            </>
          )}
        </>
      )}
    </Panel>
  );
}
