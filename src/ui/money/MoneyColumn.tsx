import type { MoneyLine, MoneyReport } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import { quarterStart } from '../../sim/calendar';
import { countDays, longDate, money, useAnswer } from '../common';
import { ledgerText } from './ledger';
import { Savings } from './Savings';
import { tr } from '../../contract/language';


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
      <h4>{tr('Next government funding', 'Prochain financement public')}</h4>
      <p className="money-big">{longDate(next.hour)}{tr(': about ', ' : environ ')}{money(next.amountUSD)}</p>
      <p>{tr(`${countDays(toGo)} to go`, `Dans ${countDays(toGo)}`)}</p>
      <div className="money-meter" aria-hidden="true"><span style={{ width: `${passed * 100}%` }} /></div>
      {next.reliabilityFactor < 1 && reduced > 0 && (
        <p><strong>{tr(`▲ Reduced by ${money(reduced)}.`, `▲ Réduit de ${money(reduced)}.`)}</strong> {tr(`The full amount is ${money(next.fullAmountUSD)}.`, `Le montant complet est de ${money(next.fullAmountUSD)}.`)}</p>
      )}
      <p>{next.text}</p>
    </div>
  );
}

export function MoneyColumn({ snapshot }: { snapshot: Snapshot }) {
  const { answer, error } = useAnswer({ type: 'money' }, 1);
  if (error) return <p className="note warning">{tr('The money figures cannot be shown right now.', "Les chiffres de l'argent ne peuvent pas être affichés pour l'instant.")}</p>;
  if (!answer) return <section className="money-column"><h3>{tr('Money', 'Argent')}</h3><p className="muted">{tr('Counting…', 'Calcul…')}</p></section>;

  const { period } = answer;
  const lines = ordered(period.lines);
  const text = ledgerText(period.openingUSD, period.closingUSD, lines.map((line) => line.amountUSD));
  const change = period.closingUSD - period.openingUSD;

  return (
    <section className="money-column" aria-label={tr('Money', 'Argent')}>
      <h3>{tr('Money', 'Argent')}</h3>
      <div>
        <p className="muted">{tr('Cash now', 'Argent disponible')}</p>
        <p className="money-huge">{money(answer.cashUSD)}</p>
      </div>
      {answer.negative && (
        <p className="note danger" role="alert">
          <strong>{tr('▲ Your cash is below zero.', '▲ Votre argent est sous zéro.')}</strong> {tr(`You have ${countDays(Math.ceil(answer.negative.daysLeft))} left to get it back above zero, or the game ends.`, `Il vous reste ${countDays(Math.ceil(answer.negative.daysLeft))} pour repasser au-dessus de zéro, sinon la partie se termine.`)}
        </p>
      )}
      <Funding next={answer.nextFunding} hour={snapshot.hour} />

      <table className="money-ledger">
        <caption>{tr(`Last three months, ${longDate(period.fromHour)} to ${longDate(period.toHour)}`, `Trois derniers mois, du ${longDate(period.fromHour)} au ${longDate(period.toHour)}`)}</caption>
        <tbody>
          <tr><th scope="row">{tr('Cash at the start', 'Argent au début')}</th><td>{text.opening}</td></tr>
          {lines.map((line, index) => (
            <tr key={line.key} data-line={line.key}><th scope="row">{line.label}</th><td>{text.lines[index]}</td></tr>
          ))}
          <tr className="money-total"><th scope="row">{change < 0 ? tr('Change in cash (you spent more than you got)', 'Différence (vous avez dépensé plus que reçu)') : tr('Change in cash (saved)', 'Différence (économisé)')}</th><td>{text.change}</td></tr>
          <tr className="money-total"><th scope="row">{tr('Cash at the end', 'Argent à la fin')}</th><td>{text.closing}</td></tr>
        </tbody>
      </table>

      <Savings report={answer.savings} snapshot={snapshot} />
    </section>
  );
}
