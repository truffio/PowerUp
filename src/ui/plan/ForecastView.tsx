import type { Forecast, ForecastMonth, UpcomingEvent } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import { useUi } from '../../contract/uiState';
import { ChartCard, TimeChart, type ChartBand } from '../charts';
import { longDate, monthName, mw, shortMonth, useAnswer } from '../common';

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
const shortfall = (value: number) => (value > 0 && value < 0.5 ? 'less than 1 MW' : mw(value));
const monthOnly = (hour: number) => shortMonth(hour).split(' ')[0];

/** The simulation's events, plus any project or closure further off than the forecast lists. */
function comingUp(forecast: Forecast, snapshot: Snapshot): UpcomingEvent[] {
  const listed = (kind: UpcomingEvent['kind'], hour: number) => forecast.events.some((event) => event.kind === kind && event.hour === hour);
  const projects = snapshot.projects
    .filter((project) => !listed('opens', project.opensAtHour))
    .map((project): UpcomingEvent => ({ hour: project.opensAtHour, kind: 'opens', title: `${project.name} opens`, text: `Adds up to ${mw(project.ratedMW)}.` }));
  const closures = snapshot.stations
    .filter((station) => station.retiresAtHour !== null && station.status !== 'retired' && !listed('closes', station.retiresAtHour))
    .map((station): UpcomingEvent => ({ hour: station.retiresAtHour ?? 0, kind: 'closes', title: `${station.name} closes`, text: `Takes away up to ${mw(station.ratedMW)}.` }));
  return [...forecast.events, ...projects, ...closures].sort((a, b) => a.hour - b.hour);
}

export function ForecastView({ snapshot }: { snapshot: Snapshot }) {
  const { answer, error } = useAnswer({ type: 'forecast' }, 24 * 7);
  const go = useUi((ui) => ui.go);
  if (error) return <p className="note warning">The forecast cannot be shown right now.</p>;
  if (!answer) return <p className="muted">Working out the forecast…</p>;

  const { months, reserve } = answer;
  const runs = riskRuns(months);
  const bands: ChartBand[] = runs.map((run) => ({
    from: run.from, to: run.to,
    label: run.from === run.to ? `At risk: ${monthOnly(months[run.from].startHour)}` : `At risk: ${monthOnly(months[run.from].startHour)}–${monthOnly(months[run.to].startHour)}`,
  }));
  const events = comingUp(answer, snapshot);

  return (
    <div className="plan-forecast">
      <div className="plan-main">
        <ChartCard
          title="Can we meet each month's highest demand? (estimate)"
          legend={[
            { key: 'supply', label: 'Supply we can count on', color: 'var(--lake)', shape: 'line' },
            { key: 'demand', label: 'Highest demand', color: 'var(--pine)', dash: '6 4', shape: 'line' },
            { key: 'risk', label: 'Month at risk', color: 'var(--danger)', shape: 'stripes' },
          ]}
          table={{
            columns: ['Month', 'Supply we can count on (MW)', 'Highest demand (MW)', 'Short by (MW)', 'Outlook (estimate)'],
            rows: months.map((month) => [
              monthName(month.startHour), mw(month.dependableMW), mw(month.peakDemandMW), shortfall(month.shortMW),
              month.shortMW > 0 ? '▲ At risk' : '✓ Enough',
            ]),
          }}
        >
          <TimeChart
            name="Supply and highest demand for each coming month" unit="MW" format={mw} height={17} startAt={0} bands={bands}
            points={months.map((month) => ({ at: month.startHour, tick: shortMonth(month.startHour), label: `${monthName(month.startHour)} (estimate)` }))}
            flags={months.flatMap((month, index) => (month.shortMW > 0 ? [{ index, text: `at risk, about ${shortfall(month.shortMW)} short` }] : []))}
            series={[
              { key: 'supply', label: 'Supply we can count on', kind: 'line', color: 'var(--lake)', named: true, values: months.map((month) => month.dependableMW) },
              { key: 'demand', label: 'Highest demand', kind: 'line', color: 'var(--pine)', dash: '6 4', named: true, values: months.map((month) => month.peakDemandMW) },
            ]}
          />
        </ChartCard>
        {runs.length === 0 ? (
          <p className="note good">✓ No month looks at risk (estimate).</p>
        ) : (
          <ul className="note warning plan-list" aria-label="Months at risk">
            {runs.map((run) => (
              <li key={run.from}>
                ▲ At risk: {monthName(months[run.from].startHour)}{run.to > run.from && ` to ${monthName(months[run.to].startHour)}`}.
                {' '}About {shortfall(run.worstMW)} short at worst.
              </li>
            ))}
          </ul>
        )}
        <p>
          {reserve.passed
            ? '✓ Hard days in the next 12 months: there looks to be enough (estimate).'
            : `✗ Hard days in the next 12 months: up to about ${shortfall(reserve.worstShortMW)} short${reserve.worstHour === null ? '' : ` around ${monthName(reserve.worstHour)}`} (estimate).`}
        </p>
        <p className="muted">These are estimates. Wind and solar are counted low on purpose, because the weather may let you down.</p>
      </div>
      <aside className="card plan-coming">
        <h3>Coming up</h3>
        {events.length === 0 && <p>Nothing special is expected.</p>}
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
            <p><strong>No projects under way.</strong> Building takes time, so start early.</p>
            <button type="button" className="button primary" onClick={() => go(null)}>Find a plot</button>
          </>
        )}
      </aside>
    </div>
  );
}
