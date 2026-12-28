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
import { tr, wordTable } from '../../contract/language';

type Command = ReturnType<typeof useCommand>;

const STATUS: Record<StationView['status'], { mark: string; word: string }> = wordTable({
  operating: { mark: '●', word: 'Running' },
  mothballed: { mark: '‖', word: 'Paused' },
  reactivating: { mark: '↻', word: 'Restarting' },
  retired: { mark: '■', word: 'Closed for good' },
}, {
  operating: { mark: '●', word: 'En marche' },
  mothballed: { mark: '‖', word: 'En pause' },
  reactivating: { mark: '↻', word: 'Redémarrage en cours' },
  retired: { mark: '■', word: 'Fermeture définitive' },
});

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
        <dt>{tr('Making now', 'Production actuelle')}</dt>
        <dd>
          {station.outputMW > 0 ? tr(`${mw(station.outputMW)} of ${mw(station.ratedMW)} at most`, `${mw(station.outputMW)} sur ${mw(station.ratedMW)} au plus`) : tr(`Nothing (0 of ${mw(station.ratedMW)} at most)`, `Rien (0 sur ${mw(station.ratedMW)} au plus)`)}
        </dd>
        {station.limitMW < station.ratedMW && <dd className="station-sub">{tr('Limited to ', 'Limite : ')}{mw(station.limitMW)}</dd>}
      </div>
      {report && (
        <>
          <div><dt>{tr('Running cost', 'Coût de fonctionnement')}</dt><dd>{report.lastMonthCostUSD > 0 ? tr(`about ${money(report.lastMonthCostUSD)} last month`, `environ ${money(report.lastMonthCostUSD)} le mois dernier`) : tr(`about ${money(report.fixedCostUSDPerYear)} a year, plus fuel if it burns any`, `environ ${money(report.fixedCostUSDPerYear)} par an, plus le combustible éventuel`)}</dd></div>
          <div>
            <dt>{tr('Carbon', 'Carbone')}</dt>
            <dd>
              {report.co2TonnesPerHour > 0
                ? tr(`${tonnes(report.co2TonnesPerHour)} an hour${report.highestEmitter ? ' (most in the valley)' : ''}`, `${tonnes(report.co2TonnesPerHour)} par heure${report.highestEmitter ? ' (le plus de la vallée)' : ''}`)
                : tr('None right now', 'Aucun en ce moment')}
            </dd>
          </div>
          <div><dt>{tr('Last 12 months', '12 derniers mois')}</dt><dd>{report.yearShare === null ? tr('Too new to say', 'Trop récent pour le dire') : tr(`ran at ${percent(report.yearShare)} of maximum`, `${percent(report.yearShare)} du maximum`)}</dd></div>
        </>
      )}
    </dl>
  );
}

function Battery({ station }: { station: StationView }) {
  const battery = station.battery!;
  const state = battery.mode === 'charging' ? tr(`Charging at ${mw(battery.chargingMW)}`, `En charge : ${mw(battery.chargingMW)}`) : battery.mode === 'supplying' ? tr(`Supplying ${mw(station.outputMW)}`, `Fournit ${mw(station.outputMW)}`) : tr('Idle: not charging or supplying', 'Au repos : ni charge, ni production');
  const lost = 1 - loadGameConfig().technologies.battery.roundTripEfficiency;
  return (
    <section className="card station-store" aria-label={tr('Stored electricity', 'Électricité stockée')}>
      <h3>{tr(`Stored: ${mwh(battery.storedMWh)} of ${mwh(battery.capacityMWh)}`, `Stocké : ${mwh(battery.storedMWh)} sur ${mwh(battery.capacityMWh)}`)}</h3>
      <progress aria-label={tr('How full the battery is', 'Niveau de la batterie')} max={battery.capacityMWh} value={battery.storedMWh} />
      <p><strong>{state}</strong></p>
      <p className="muted">{tr(`A battery makes no electricity. About ${percent(lost)} is lost on the way in and out.`, `Une batterie ne produit pas d'électricité. Environ ${percent(lost)} se perd à l'entrée et à la sortie.`)}</p>
    </section>
  );
}

const TRENDS = wordTable(
  { rising: '▲ The water level is rising', falling: '▼ The water level is falling', steady: '● The water level is steady' },
  { rising: '▲ Le niveau de l’eau monte', falling: '▼ Le niveau de l’eau baisse', steady: '● Le niveau de l’eau est stable' },
);

function Reservoir({ station }: { station: StationView }) {
  const water = station.reservoir!;
  return (
    <section className="card station-store" aria-label={tr('Water behind the dam', 'Eau derrière le barrage')}>
      <h3>{tr(`Water left: ${mwh(water.levelMWh)} (${percent(water.share)} full)`, `Eau restante : ${mwh(water.levelMWh)} (rempli à ${percent(water.share)})`)}</h3>
      <progress aria-label={tr('How full the reservoir is', 'Niveau du réservoir')} max={water.capacityMWh} value={water.levelMWh} />
      <p><strong>{TRENDS[water.trend]}</strong></p>
      <p className="muted">{tr(`It can hold ${mwh(water.capacityMWh)}. When the water runs out, the dam can only use what the river brings.`, `Il peut contenir ${mwh(water.capacityMWh)}. Quand il n'y a plus d'eau, le barrage ne peut utiliser que ce que la rivière apporte.`)}</p>
    </section>
  );
}

function Limit({ station, report, command }: { station: StationView; report: StationReport | null; command: Command }) {
  const guide = useGuide();
  const headingId = useId();
  const [draft, setDraft] = useState<number | null>(null);
  const value = draft ?? station.limitMW;
  const set = (next: number) => setDraft(Math.max(0, Math.min(station.ratedMW, next)));
  const words = value >= station.ratedMW ? tr(`Up to ${mw(station.ratedMW)} (no limit)`, `Jusqu'à ${mw(station.ratedMW)} (sans limite)`) : tr(`Up to ${mw(value)}`, `Jusqu'à ${mw(value)}`);
  const apply = async () => {
    if (!(await command.run({ type: 'setLimit', assetId: station.id, limitMW: value }))) setDraft(null);
  };
  const shortage = report?.closing.worstShortMW ?? 0;
  return (
    <section className="station-limit" aria-labelledby={headingId} {...guide('limit')}>
      <h3 id={headingId}>{tr('Limit how much it runs', 'Limiter la production')}</h3>
      <div className="station-slider">
        <button type="button" className="button" aria-label={tr('Lower the limit by 10 MW', 'Baisser la limite de 10 MW')} disabled={value <= 0} onClick={() => set(value - 10)}>−</button>
        <input
          type="range" min={0} max={station.ratedMW} step={10} value={value} aria-labelledby={headingId} aria-valuetext={words}
          onChange={(event) => set(Number(event.target.value))}
        />
        <button type="button" className="button" aria-label={tr('Raise the limit by 10 MW', 'Relever la limite de 10 MW')} disabled={value >= station.ratedMW} onClick={() => set(value + 10)}>+</button>
      </div>
      <div className="station-row">
        <p>{words}</p>
        <button type="button" className="button primary" disabled={command.busy || value === station.limitMW} onClick={() => void apply()}>{tr('Set limit', 'Appliquer')}</button>
      </div>
      {value < station.limitMW && shortage > 0 && (
        <p className="note warning" role="status">
          <span aria-hidden="true">▲ </span>{tr(`Careful: without this station you could be up to ${mw(shortage)} short, so a low limit may cause a shortage.`, `Attention : sans cette centrale, il pourrait manquer jusqu'à ${mw(shortage)}. Une limite basse peut donc causer une pénurie.`)}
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
      <h3 id={headingId} ref={heading} tabIndex={-1}>{tr(`Close ${station.name} for good?`, `Fermer définitivement : ${station.name} ?`)}</h3>
      <p>{tr(`Closing costs ${money(costUSD)}. `, `La fermeture coûte ${money(costUSD)}. `)}<strong>{tr('It cannot be undone.', "C'est définitif.")}</strong>{tr(' The station can never run again.', ' La centrale ne pourra plus jamais tourner.')}</p>
      {station.retiresAtHour !== null && <p>{tr(`It is planned to close on ${longDate(station.retiresAtHour)}.`, `Fermeture prévue le ${longDate(station.retiresAtHour)}.`)}</p>}
      <div className={`note${worstShortMW > 0 ? ' danger' : ''}`}>
        {worstShortMW > 0 && (
          <p><strong><span aria-hidden="true">▲ </span>{tr(`Closing it now would cause a shortage of up to about ${mw(worstShortMW)}${worstHour === null ? '' : `, in ${monthName(worstHour)}`}.`, `Fermer maintenant causerait une pénurie d'environ ${mw(worstShortMW)} au pire${worstHour === null ? '' : `, en ${monthName(worstHour)}`}.`)}</strong></p>
        )}
        <p>{text}</p>
      </div>
      <div className="station-actions">
        <button type="button" className="button danger" disabled={command.busy} onClick={() => void retire(null)}>{tr('Close now', 'Fermer maintenant')}</button>
        <button type="button" className="button" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>{tr('Close on a date', 'Fermer à une date')}</button>
        {choosing && (
          <div className="station-dates" role="group" aria-label={tr('When to close', 'Quand fermer')}>
            {[3, 6, 12].map((months) => {
              const at = monthsLater(hour, months);
              return (
                <button type="button" key={months} className="button" disabled={command.busy} onClick={() => void retire(at)}>
                  {tr(`In ${months} months: `, `Dans ${months} mois : `)}{longDate(at)}
                </button>
              );
            })}
            {projects.map((project) => (
              <button type="button" key={project.id} className="button" disabled={command.busy} onClick={() => void retire(project.opensAtHour)}>
                {tr(`When ${project.name} opens: `, `Mise en service de ${project.name} : `)}{longDate(project.opensAtHour)}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="button" disabled={command.busy} onClick={() => void keep()}>{tr('Keep it open', 'Ne pas fermer')}</button>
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
  if (!station) return <Panel title={tr('Station', 'Centrale')}><p>{tr('This station is no longer here.', "Cette centrale n'existe plus.")}</p></Panel>;

  const { status, retiresAtHour } = station;
  const plot = snapshot.plots.find((item) => item.id === station.plotId);
  const subtitle = `${SOURCE_NAMES[station.technologyId]} · ${plot ? tr(`on ${plot.name}`, plot.name) : tr('here since before you arrived', 'ici avant votre arrivée')}`;
  const closed = status === 'retired';
  const restartDays = report?.mothball.restartDays;

  return (
    <Panel title={station.name} subtitle={subtitle}>
      <p className={`station-status station-${status}`}><span aria-hidden="true">{STATUS[status].mark} </span><strong>{STATUS[status].word}</strong></p>
      {error && <p className="note danger" role="alert">{error}</p>}
      {command.refusal && <p className="note danger" role="alert">{command.refusal}</p>}

      {closed ? (
        <p className="note">{tr('This station is closed for good. It makes nothing and cannot be opened again.', 'Cette centrale est fermée définitivement. Elle ne produit rien et ne peut pas rouvrir.')}</p>
      ) : (
        <>
          {retiresAtHour !== null && (
            <div className="note warning station-planned">
              <p><span aria-hidden="true">▲ </span>{tr('This station will close for good on ', 'Fermeture définitive de cette centrale le ')}<strong>{longDate(retiresAtHour)}</strong>.</p>
              <button type="button" className="button" disabled={command.busy} onClick={() => void command.run({ type: 'keepOpen', assetId })}>{tr('Keep it open', 'Ne pas fermer')}</button>
            </div>
          )}
          {status === 'mothballed' && (
            <div className="note station-planned">
              <p>{tr('It is paused and makes nothing.', 'En pause, elle ne produit rien.')}{restartDays !== undefined && tr(` If you start it today, it can run again from ${longDate(snapshot.hour + restartDays * 24)}.`, ` Si vous la relancez aujourd'hui, elle pourra tourner dès le ${longDate(snapshot.hour + restartDays * 24)}.`)}</p>
              <button type="button" className="button primary" disabled={command.busy} onClick={() => void command.run({ type: 'reactivate', assetId })}>{tr('Start it again', 'Relancer')}</button>
            </div>
          )}
          {status === 'reactivating' && (
            <p className="note">
              {tr('It is starting up and makes nothing yet.', 'Elle redémarre et ne produit encore rien.')}{station.reactivatesAtHour !== null && tr(` It can run again from ${longDate(station.reactivatesAtHour)}.`, ` Elle pourra tourner dès le ${longDate(station.reactivatesAtHour)}.`)}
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
                      {tr('Pause this station', 'Mettre en pause')}
                    </button>
                    {report && (
                      <div className="station-effect">
                        <p className="muted">
                          {tr(`Saves about ${money(report.mothball.savesUSDPerYear)} a year. It makes nothing while paused, and starting again takes ${report.mothball.restartDays} days.`, `Économise environ ${money(report.mothball.savesUSDPerYear)} par an. Aucune production pendant la pause, et le redémarrage prend ${report.mothball.restartDays} jours.`)}
                        </p>
                        {report.mothball.worstShortMW > 0 && (
                          <p className="station-short"><span aria-hidden="true">▲ </span>{tr(`Pausing it now could cause a shortage of up to about ${mw(report.mothball.worstShortMW)} in winter.`, `La pause pourrait causer une pénurie d'environ ${mw(report.mothball.worstShortMW)} au pire, en hiver.`)}</p>
                        )}
                      </div>
                    )}
                  </>
                )}
                <button type="button" className="button danger" disabled={!report} {...guide('retire')} onClick={() => { command.clearRefusal(); setClosing(true); }}>
                  {tr('Close for good', 'Fermer définitivement')}
                </button>
              </div>
              {report && (
                <section className="card station-ifclosed">
                  <h3>{report.closing.worstShortMW > 0 && <span aria-hidden="true">▲ </span>}{tr('If you close it now', 'En cas de fermeture maintenant')}</h3>
                  {report.closing.worstShortMW > 0 && <p><strong>{tr(`There would be a shortage of up to about ${mw(report.closing.worstShortMW)}.`, `Il y aurait une pénurie d'environ ${mw(report.closing.worstShortMW)} au pire.`)}</strong></p>}
                  <p>{report.closing.text}</p>
                  {report.co2TonnesPerHour > 0 && <p>{tr('Closing saves carbon but never refills the budget.', 'Fermer économise du carbone mais ne remplit jamais le budget.')}</p>}
                  <button type="button" className="button" onClick={() => go({ panel: 'plan' })}>{tr('See the winter forecast', "Voir les prévisions pour l'hiver")}</button>
                </section>
              )}
            </>
          )}
        </>
      )}
    </Panel>
  );
}
