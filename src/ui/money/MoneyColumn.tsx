import type { MoneyLine, MoneyReport } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import { quarterStart } from '../../sim/calendar';
import { longDate, money, useAnswer } from '../common';
import { ledgerText } from './ledger';
import { Savings } from './Savings';

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

/** Funding first, then stations from the dearest to run, then the rest. */
function ordered(lines: MoneyLine[]): MoneyLine[] {
  const running = lines.filter((line) => line.key.startsWith('run:')).sort((a, b) => a.amountUSD - b.amountUSD);
  return [
    ...lines.filter((line) => line.key === 'funding'),
    ...running,
    ...lines.filter((line) => line.key !== 'funding' && !line.key.startsWith('run:')),
  ];
}

function Funding({ next, hour }: { next: MoneyReport['nextFunding']; hour: number }) {
  const toGo = Math.max(0, Math.ceil((next.hour - hour) / 24));
  const start = quarterStart(next.hour, -1);
  const passed = Math.max(0, Math.min(1, (hour - start) / Math.max(1, next.hour - start)));
  const reduced = next.fullAmountUSD - next.amountUSD;
  return (
    <div className={`note ${next.reliabilityFactor < 1 ? 'warning' : ''}`}>
      <h4>Next government funding</h4>
      <p className="money-big">{longDate(next.hour)}: about {money(next.amountUSD)}</p>
      <p>{days(toGo)} to go</p>
      <div className="money-meter" aria-hidden="true"><span style={{ width: `${passed * 100}%` }} /></div>
      {next.reliabilityFactor < 1 && reduced > 0 && (
        <p><strong>▲ Reduced by {money(reduced)}.</strong> The full amount is {money(next.fullAmountUSD)}.</p>
      )}
      <p>{next.text}</p>
    </div>
  );
}

export function MoneyColumn({ snapshot }: { snapshot: Snapshot }) {
  const { answer, error } = useAnswer({ type: 'money' }, 1);
  if (error) return <p className="note warning">The money figures cannot be shown right now.</p>;
  if (!answer) return <section className="money-column"><h3>Money</h3><p className="muted">Counting…</p></section>;

  const { period } = answer;
  const lines = ordered(period.lines);
  const text = ledgerText(period.openingUSD, period.closingUSD, lines.map((line) => line.amountUSD));
  const change = period.closingUSD - period.openingUSD;

  return (
    <section className="money-column" aria-label="Money">
      <h3>Money</h3>
      <div>
        <p className="muted">Cash now</p>
        <p className="money-huge">{money(answer.cashUSD)}</p>
      </div>
      {answer.negative && (
        <p className="note danger" role="alert">
          <strong>▲ Your cash is below zero.</strong> You have {days(Math.ceil(answer.negative.daysLeft))} left to get it back above zero, or the game ends.
        </p>
      )}
      <Funding next={answer.nextFunding} hour={snapshot.hour} />

      <table className="money-ledger">
        <caption>Last three months, {longDate(period.fromHour)} to {longDate(period.toHour)}</caption>
        <tbody>
          <tr><th scope="row">Cash at the start</th><td>{text.opening}</td></tr>
          {lines.map((line, index) => (
            <tr key={line.key} data-line={line.key}><th scope="row">{line.label}</th><td>{text.lines[index]}</td></tr>
          ))}
          <tr className="money-total"><th scope="row">{change < 0 ? 'Change in cash (you spent more than you got)' : 'Change in cash (saved)'}</th><td>{text.change}</td></tr>
          <tr className="money-total"><th scope="row">Cash at the end</th><td>{text.closing}</td></tr>
        </tbody>
      </table>

      <Savings report={answer.savings} snapshot={snapshot} />
    </section>
  );
}
