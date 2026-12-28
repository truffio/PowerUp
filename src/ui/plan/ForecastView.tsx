import type { Forecast, ForecastMonth, UpcomingEvent } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import { useUi } from '../../contract/uiState';
import { ChartCard, TimeChart, type ChartBand } from '../charts';
import { longDate, monthName, mw, shortMonth, useAnswer } from '../common';
import { tr } from '../../contract/language';

/** Stretches of months in a row that may be short. */
function riskRuns(months: ForecastMonth[]): { from: number; to: number; worstMW: number }[] {
  const runs: { from: number; to: number; worstMW: number }[] = [];
  months.forEach((month, index) => {
    if (month.shortMW <= 0) return;
    const last = runs[runs.length - 1];
    if (last && last.to === index - 1) {
      last.to = index;
      last.worstMW = Math.max(last.worstMW, month.shortMW);
    } else runs.push({ from: index, to: index, worstMW: month.shortMW });
  });
  return runs;
}

/** A shortage under half a megawatt must not read as `0 MW`. */
const shortfall = (value: number) => (value > 0 && value < 0.5 ? tr('less than 1 MW', 'moins de 1 MW') : mw(value));
const monthOnly = (hour: number) => shortMonth(hour).split(' ')[0];

/** The simulation's events, plus any project or closure further off than the forecast lists. */
function comingUp(forecast: Forecast, snapshot: Snapshot): UpcomingEvent[] {
  const listed = (kind: UpcomingEvent['kind'], hour: number) => forecast.events.some((event) => event.kind === kind && event.hour === hour);
  const projects = snapshot.projects
    .filter((project) => !listed('opens', project.opensAtHour))
    .map((project): UpcomingEvent => ({ hour: project.opensAtHour, kind: 'opens', title: tr(`${project.name} opens`, `Mise en service : ${project.name}`), text: tr(`Adds up to ${mw(project.ratedMW)}.`, `Ajoute jusqu'à ${mw(project.ratedMW)}.`) }));
  const closures = snapshot.stations
    .filter((station) => station.retiresAtHour !== null && station.status !== 'retired' && !listed('closes', station.retiresAtHour))
    .map((station): UpcomingEvent => ({ hour: station.retiresAtHour ?? 0, kind: 'closes', title: tr(`${station.name} closes`, `Fermeture : ${station.name}`), text: tr(`Takes away up to ${mw(station.ratedMW)}.`, `Retire jusqu'à ${mw(station.ratedMW)}.`) }));
  return [...forecast.events, ...projects, ...closures].sort((a, b) => a.hour - b.hour);
}

export function ForecastView({ snapshot }: { snapshot: Snapshot }) {
  const { answer, error } = useAnswer({ type: 'forecast' }, 24 * 7);
  const go = useUi((ui) => ui.go);
  if (error) return <p className="note warning">{tr('The forecast cannot be shown right now.', "Les prévisions ne peuvent pas être affichées pour l'instant.")}</p>;
  if (!answer) return <p className="muted">{tr('Working out the forecast…', 'Calcul des prévisions…')}</p>;

  const { months, reserve } = answer;
  const runs = riskRuns(months);
  const bands: ChartBand[] = runs.map((run) => ({
    from: run.from, to: run.to,
    label: run.from === run.to ? tr(`At risk: ${monthOnly(months[run.from].startHour)}`, `À risque : ${monthOnly(months[run.from].startHour)}`) : tr(`At risk: ${monthOnly(months[run.from].startHour)}–${monthOnly(months[run.to].startHour)}`, `À risque : ${monthOnly(months[run.from].startHour)}–${monthOnly(months[run.to].startHour)}`),
  }));
  const events = comingUp(answer, snapshot);

  return (
    <div className="plan-forecast">
      <div className="plan-main">
        <ChartCard
          title={tr("Can we meet each month's highest demand? (estimate)", 'Pouvons-nous couvrir la plus forte demande de chaque mois ? (estimation)')}
          legend={[
            { key: 'supply', label: tr('Supply we can count on', 'Production fiable'), color: 'var(--lake)', shape: 'line' },
            { key: 'demand', label: tr('Highest demand', 'Plus forte demande'), color: 'var(--pine)', dash: '6 4', shape: 'line' },
            { key: 'risk', label: tr('Month at risk', 'Mois à risque'), color: 'var(--danger)', shape: 'stripes' },
          ]}
          table={{
            columns: [tr('Month', 'Mois'), tr('Supply we can count on (MW)', 'Production fiable (MW)'), tr('Highest demand (MW)', 'Plus forte demande (MW)'), tr('Short by (MW)', 'Manque (MW)'), tr('Outlook (estimate)', 'Perspective (estimation)')],
            rows: months.map((month) => [
              monthName(month.startHour), mw(month.dependableMW), mw(month.peakDemandMW), shortfall(month.shortMW),
              month.shortMW > 0 ? tr('▲ At risk', '▲ À risque') : tr('✓ Enough', '✓ Suffisant'),
            ]),
          }}
        >
          <TimeChart
            name={tr('Supply and highest demand for each coming month', 'Production fiable et plus forte demande de chaque mois à venir')} unit="MW" format={mw} height={17} startAt={0} bands={bands}
            points={months.map((month) => ({ at: month.startHour, tick: shortMonth(month.startHour), label: tr(`${monthName(month.startHour)} (estimate)`, `${monthName(month.startHour)} (estimation)`) }))}
            flags={months.flatMap((month, index) => (month.shortMW > 0 ? [{ index, text: tr(`at risk, about ${shortfall(month.shortMW)} short`, `à risque, il manquerait environ ${shortfall(month.shortMW)}`) }] : []))}
            series={[
              { key: 'supply', label: tr('Supply we can count on', 'Production fiable'), kind: 'line', color: 'var(--lake)', named: true, values: months.map((month) => month.dependableMW) },
              { key: 'demand', label: tr('Highest demand', 'Plus forte demande'), kind: 'line', color: 'var(--pine)', dash: '6 4', named: true, values: months.map((month) => month.peakDemandMW) },
            ]}
          />
        </ChartCard>
        {runs.length === 0 ? (
          <p className="note good">{tr('✓ No month looks at risk (estimate).', '✓ Aucun mois ne semble à risque (estimation).')}</p>
        ) : (
          <ul className="note warning plan-list" aria-label={tr('Months at risk', 'Mois à risque')}>
            {runs.map((run) => (
              <li key={run.from}>
                {tr('▲ At risk: ', '▲ À risque : ')}{monthName(months[run.from].startHour)}{run.to > run.from && tr(` to ${monthName(months[run.to].startHour)}`, ` à ${monthName(months[run.to].startHour)}`)}.
                {tr(` About ${shortfall(run.worstMW)} short at worst.`, ` Au pire, il manquerait environ ${shortfall(run.worstMW)}.`)}
              </li>
            ))}
          </ul>
        )}
        <p>
          {reserve.passed
            ? tr('✓ Hard days in the next 12 months: there looks to be enough (estimate).', '✓ Jours difficiles des 12 prochains mois : la production semble suffire (estimation).')
            : tr(`✗ Hard days in the next 12 months: up to about ${shortfall(reserve.worstShortMW)} short${reserve.worstHour === null ? '' : ` around ${monthName(reserve.worstHour)}`} (estimate).`,
              `✗ Jours difficiles des 12 prochains mois : il pourrait manquer environ ${shortfall(reserve.worstShortMW)}${reserve.worstHour === null ? '' : ` vers ${monthName(reserve.worstHour)}`} (estimation).`)}
        </p>
        <p className="muted">{tr('These are estimates. Wind and solar are counted low on purpose, because the weather may let you down.', "Ce sont des estimations. L'éolien et le solaire sont comptés bas exprès, car la météo peut vous jouer des tours.")}</p>
      </div>
      <aside className="card plan-coming">
        <h3>{tr('Coming up', 'À venir')}</h3>
        {events.length === 0 && <p>{tr('Nothing special is expected.', "Rien de particulier n'est prévu.")}</p>}
        <ul className="plan-list">
          {events.map((event, index) => (
            <li key={`${event.kind}-${event.hour}-${index}`}>
              <span className="muted">{longDate(event.hour)}</span>
              <strong>{event.title}</strong>
              <span>{event.text}</span>
            </li>
          ))}
        </ul>
        {snapshot.projects.length === 0 && (
          <>
            <p><strong>{tr('No projects under way.', 'Aucun projet en cours.')}</strong> {tr('Building takes time, so start early.', 'Construire prend du temps, alors commencez tôt.')}</p>
            <button type="button" className="button primary" onClick={() => go(null)}>{tr('Find a plot', 'Trouver un terrain')}</button>
          </>
        )}
      </aside>
    </div>
  );
}
