import type { CarbonReport } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import { ChartCard, TimeChart } from '../charts';
import { monthName, percent, shortMonth, tonnes, useAnswer } from '../common';

function lastingText(years: number | null): string {
  if (years === null) return 'Almost nothing has been burnt in the last 12 months, so it is not running down (estimate).';
  const length = years < 1 ? 'less than a year' : years > 100 ? 'more than 100 years' : `about ${Math.round(years)} more ${Math.round(years) === 1 ? 'year' : 'years'}`;
  return `At the last 12 months’ rate it lasts ${length} (estimate).`;
}

function BudgetChart({ report }: { report: CarbonReport }) {
  const hours = [...new Set([...report.soFar, ...report.ifNothingChanges].map((point) => point.hour))].sort((a, b) => a - b);
  const valueAt = (list: CarbonReport['soFar'], hour: number) => list.find((point) => point.hour === hour)?.leftTonnes ?? null;
  const past = hours.map((hour) => valueAt(report.soFar, hour));
  const future = hours.map((hour) => valueAt(report.ifNothingChanges, hour));
  const now = report.soFar.length ? hours.indexOf(report.soFar[report.soFar.length - 1].hour) : 0;
  return (
    <ChartCard
      title="Budget left over time"
      legend={[
        { key: 'past', label: 'So far', color: 'var(--pine)', shape: 'line' },
        { key: 'future', label: 'If nothing changes (estimate)', color: 'var(--pine)', dash: '6 4', shape: 'line' },
      ]}
      table={{
        columns: ['When', 'So far (tonnes left)', 'If nothing changes (estimate, tonnes left)'],
        rows: hours.map((hour, i) => [monthName(hour), past[i] === null ? '–' : tonnes(past[i]), future[i] === null ? '–' : tonnes(future[i])]),
      }}
    >
      <TimeChart
        name="Carbon budget left over time" unit="tonnes" x="time" format={tonnes} height={12} yMax={report.budgetTonnes} startAt={now}
        points={hours.map((hour) => ({ at: hour, tick: shortMonth(hour), label: monthName(hour) }))}
        series={[
          { key: 'past', label: 'So far', kind: 'line', color: 'var(--pine)', values: past },
          { key: 'future', label: 'If nothing changes (estimate)', kind: 'line', color: 'var(--pine)', dash: '6 4', values: future },
        ]}
      />
    </ChartCard>
  );
}

export function CarbonColumn({ snapshot }: { snapshot: Snapshot }) {
  const { answer, error } = useAnswer({ type: 'carbon' });
  if (error) return <p className="note warning">The carbon figures cannot be shown right now.</p>;
  if (!answer) return <section className="money-column"><h3>Carbon</h3><p className="muted">Counting…</p></section>;

  const left = Math.max(0, answer.leftTonnes);
  const share = answer.budgetTonnes > 0 ? Math.min(1, left / answer.budgetTonnes) : 0;
  const emitters = [...answer.lastYear].sort((a, b) => b.tonnes - a.tonnes);
  const most = Math.max(0, ...emitters.map((item) => item.tonnes));
  const rate = snapshot.carbon.tonnesPerHour;

  return (
    <section className="money-column" aria-label="Carbon">
      <h3>Carbon</h3>
      <div>
        <p className="muted">Budget left</p>
        <p className="money-huge money-carbon-left">{tonnes(left)} of {tonnes(answer.budgetTonnes)}</p>
        <div className="money-meter money-meter-big" role="meter" aria-label="Carbon budget left" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
          <span style={{ width: `${share * 100}%` }} />
        </div>
        <p>{percent(share)} left. <strong>It never refills.</strong></p>
      </div>
      <div>
        <p>Right now: {rate > 0 ? `${tonnes(rate)} an hour` : 'no carbon is being made'}.</p>
        <p>{lastingText(answer.yearsLeft)}</p>
      </div>
      <div>
        <h4>Where it comes from, last 12 months</h4>
        {emitters.length === 0 ? <p className="muted">No stations yet.</p> : (
          <ul className="money-emitters">
            {emitters.map((item) => (
              <li key={item.assetId}>
                <span>{item.name}</span>
                <span className="money-meter" aria-hidden="true"><span style={{ width: `${most > 0 ? (item.tonnes / most) * 100 : 0}%` }} /></span>
                <strong>{tonnes(item.tonnes)}</strong>
              </li>
            ))}
          </ul>
        )}
      </div>
      <BudgetChart report={answer} />
      <p className="note">{answer.advice}</p>
    </section>
  );
}
