import type { CarbonReport } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import { ChartCard, TimeChart } from '../charts';
import { monthName, percent, shortMonth, tonnes, useAnswer } from '../common';
import { tr } from '../../contract/language';

function lastingText(years: number | null): string {
  if (years === null) return tr('Almost nothing has been burnt in the last 12 months, so it is not running down (estimate).', "Presque rien n'a été brûlé ces 12 derniers mois, donc il ne diminue pas (estimation).");
  const whole = Math.round(years);
  const length = years < 1 ? tr('less than a year', "moins d'un an") : years > 100 ? tr('more than 100 years', 'plus de 100 ans')
    : tr(`about ${whole} more ${whole === 1 ? 'year' : 'years'}`, `encore environ ${whole} ${whole === 1 ? 'an' : 'ans'}`);
  return tr(`At the last 12 months’ rate it lasts ${length} (estimate).`, `Au rythme des 12 derniers mois, il dure ${length} (estimation).`);
}

function BudgetChart({ report }: { report: CarbonReport }) {
  const hours = [...new Set([...report.soFar, ...report.ifNothingChanges].map((point) => point.hour))].sort((a, b) => a - b);
  const valueAt = (list: CarbonReport['soFar'], hour: number) => list.find((point) => point.hour === hour)?.leftTonnes ?? null;
  const past = hours.map((hour) => valueAt(report.soFar, hour));
  const future = hours.map((hour) => valueAt(report.ifNothingChanges, hour));
  const now = report.soFar.length ? hours.indexOf(report.soFar[report.soFar.length - 1].hour) : 0;
  return (
    <ChartCard
      title={tr('Budget left over time', 'Budget restant au fil du temps')}
      legend={[
        { key: 'past', label: tr('So far', "Jusqu'ici"), color: 'var(--pine)', shape: 'line' },
        { key: 'future', label: tr('If nothing changes (estimate)', 'Si rien ne change (estimation)'), color: 'var(--pine)', dash: '6 4', shape: 'line' },
      ]}
      table={{
        columns: [tr('When', 'Quand'), tr('So far (tonnes left)', "Jusqu'ici (tonnes restantes)"), tr('If nothing changes (estimate, tonnes left)', 'Si rien ne change (estimation, tonnes restantes)')],
        rows: hours.map((hour, i) => [monthName(hour), past[i] === null ? '–' : tonnes(past[i]), future[i] === null ? '–' : tonnes(future[i])]),
      }}
    >
      <TimeChart
        name={tr('Carbon budget left over time', 'Budget carbone restant au fil du temps')} unit="tonnes" x="time" format={tonnes} height={12} yMax={report.budgetTonnes} startAt={now}
        points={hours.map((hour) => ({ at: hour, tick: shortMonth(hour), label: monthName(hour) }))}
        series={[
          { key: 'past', label: tr('So far', "Jusqu'ici"), kind: 'line', color: 'var(--pine)', values: past },
          { key: 'future', label: tr('If nothing changes (estimate)', 'Si rien ne change (estimation)'), kind: 'line', color: 'var(--pine)', dash: '6 4', values: future },
        ]}
      />
    </ChartCard>
  );
}

export function CarbonColumn({ snapshot }: { snapshot: Snapshot }) {
  const { answer, error } = useAnswer({ type: 'carbon' });
  if (error) return <p className="note warning">{tr('The carbon figures cannot be shown right now.', "Les chiffres du carbone ne peuvent pas être affichés pour l'instant.")}</p>;
  if (!answer) return <section className="money-column"><h3>{tr('Carbon', 'Carbone')}</h3><p className="muted">{tr('Counting…', 'Calcul…')}</p></section>;

  const left = Math.max(0, answer.leftTonnes);
  const share = answer.budgetTonnes > 0 ? Math.min(1, left / answer.budgetTonnes) : 0;
  const emitters = [...answer.lastYear].sort((a, b) => b.tonnes - a.tonnes);
  const most = Math.max(0, ...emitters.map((item) => item.tonnes));
  const rate = snapshot.carbon.tonnesPerHour;

  return (
    <section className="money-column" aria-label={tr('Carbon', 'Carbone')}>
      <h3>{tr('Carbon', 'Carbone')}</h3>
      <div>
        <p className="muted">{tr('Budget left', 'Budget restant')}</p>
        <p className="money-huge money-carbon-left">{tonnes(left)} {tr('of', 'sur')} {tonnes(answer.budgetTonnes)}</p>
        <div className="money-meter money-meter-big" role="meter" aria-label={tr('Carbon budget left', 'Budget carbone restant')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
          <span style={{ width: `${share * 100}%` }} />
        </div>
        <p>{tr(`${percent(share)} left.`, `Il en reste ${percent(share)}.`)} <strong>{tr('It never refills.', 'Il ne se remplit jamais.')}</strong></p>
      </div>
      <div>
        <p>{tr('Right now: ', 'En ce moment : ')}{rate > 0 ? tr(`${tonnes(rate)} an hour`, `${tonnes(rate)} par heure`) : tr('no carbon is being made', "aucun carbone n'est émis")}.</p>
        <p>{lastingText(answer.yearsLeft)}</p>
      </div>
      <div>
        <h4>{tr('Where it comes from, last 12 months', "D'où il vient, 12 derniers mois")}</h4>
        {emitters.length === 0 ? <p className="muted">{tr('No stations yet.', "Aucune centrale pour l'instant.")}</p> : (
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
