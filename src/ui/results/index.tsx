import { useEffect, useRef, useState } from 'react';
import { useClient, useSnapshot } from '../../contract/client';
import type { ResultsReport } from '../../contract/queries';
import type { DefeatReason } from '../../contract/state';
import { capital } from '../../contract/names';
import { useUi } from '../../contract/uiState';
import { ChartCard, SOURCE_ORDER, SOURCE_PATTERNS, TimeChart } from '../charts';
import { duration, money, monthName, mwh, percent, SOURCE_NAMES, useAnswer } from '../common';
import './results.css';
import { tr, wordTable } from '../../contract/language';

const DEFEATS: Record<DefeatReason, string> = wordTable({
  carbon: 'the carbon budget ran out',
  shortage: 'too much of the town went without power',
  cash: 'the money ran out',
}, {
  carbon: 'le budget carbone est épuisé',
  shortage: 'une trop grande partie de la ville a manqué d’électricité',
  cash: 'il n’y a plus d’argent',
});

/** Rounds down, so that almost all is never written as all. */
const share = (value: number) => percent(Math.floor(Math.max(0, value) * 1000 + 1e-6) / 1000, 1);

function Mix({ mix }: { mix: ResultsReport['mixByYear'] }) {
  if (mix.length === 0) return <p className="muted">{tr('The game ended before there was a year to show.', "La partie s'est terminée avant qu'il y ait une année à montrer.")}</p>;
  const sources = SOURCE_ORDER.filter((id) => mix.some((year) => (year.bySource[id] ?? 0) > 0));
  const totals = mix.map((year) => sources.reduce((sum, id) => sum + (year.bySource[id] ?? 0), 0));
  const shares = sources.map((id) => mix.map((year, i) => (totals[i] > 0 ? ((year.bySource[id] ?? 0) / totals[i]) * 100 : 0)));
  return (
    <ChartCard
      title={tr('How your power mix changed', "L'évolution de votre production")}
      legend={sources.map((id) => ({ key: id, label: SOURCE_NAMES[id], color: `var(--${id})`, pattern: SOURCE_PATTERNS[id], shape: 'box' }))}
      table={{
        columns: [tr('Year', 'Année'), ...sources.map((id) => `${SOURCE_NAMES[id]} (MWh)`), tr('Total (MWh)', 'Total (MWh)')],
        rows: mix.map((year, i) => [
          `${tr('Year', 'An')} ${year.year}`,
          ...sources.map((id, s) => `${mwh(year.bySource[id] ?? 0)} (${percent(shares[s][i] / 100)})`),
          mwh(totals[i]),
        ]),
      }}
      note={<p className="muted">{tr('Each column is one year, split by where the power came from.', "Chaque colonne est une année, divisée selon l'origine de l'électricité.")}</p>}
    >
      <TimeChart
        name={tr("Share of each year's power by source", "Part de chaque source dans l'électricité de l'année")} unit={tr('% of the year', "% de l'année")} yMax={100} height={17} format={(value) => percent(value / 100)}
        points={mix.map((year, i) => ({ at: i, tick: `${tr('Y', 'A')}${year.year}`, label: `${tr('Year', 'An')} ${year.year}` }))}
        series={sources.map((id, i) => ({ key: id, label: SOURCE_NAMES[id], kind: 'column', color: `var(--${id})`, pattern: SOURCE_PATTERNS[id], values: shares[i] }))}
      />
    </ChartCard>
  );
}

export function ResultsScreen() {
  const client = useClient();
  const snapshot = useSnapshot();
  const { answer, error } = useAnswer({ type: 'results' });
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const loaded = answer !== null;
  useEffect(() => heading.current?.focus(), [loaded]);
  if (!snapshot) return null;

  const run = (action: () => Promise<void>) => {
    setBusy(true);
    useUi.getState().go(null);
    void action().finally(() => setBusy(false));
  };
  const seed = answer?.seed ?? snapshot.seed;
  const outcome = answer?.outcome ?? snapshot.outcome;
  const won = outcome?.kind === 'won';

  return (
    <main className="results-root">
      <div className="results-page">
        <header className="results-head">
          <p className={`results-verdict ${won ? 'results-won' : 'results-lost'}`}>
            {won ? tr('✓ You won', '✓ Vous avez gagné') : tr('✗ Game over', '✗ Partie terminée') + (outcome?.kind === 'lost' ? `${tr(': ', ' : ')}${DEFEATS[outcome.reason]}` : '')}
          </p>
          <h1 ref={heading} tabIndex={-1}>{answer?.headline ?? tr('The game has ended', 'La partie est terminée')}</h1>
          {answer && outcome && <p>{capital(monthName(outcome.hour))}. {answer.reason}</p>}
        </header>

        {error && <p className="note warning">{tr('The results cannot be shown right now.', "Les résultats ne peuvent pas être affichés pour l'instant.")}</p>}
        {!answer && !error && <p className="muted">{tr('Adding it all up…', 'Calcul en cours…')}</p>}
        {answer && (
          <>
            <dl className="results-numbers">
              <div className="card"><dt>{tr('Carbon budget left', 'Budget carbone restant')}</dt><dd>{share(answer.carbonLeftShare)}</dd></div>
              <div className="card">
                <dt>{tr('Demand met', 'Demande couverte')}</dt>
                <dd>{share(answer.servedShare)}</dd>
                {answer.unservedMWh >= 1 && <dd className="results-extra">{tr(`${mwh(answer.unservedMWh)} not delivered`, `${mwh(answer.unservedMWh)} manquants`)}</dd>}
              </div>
              <div className="card"><dt>{tr('Spent on building', 'Dépensé en construction')}</dt><dd>{money(answer.buildingUSD)}</dd></div>
              <div className="card"><dt>{tr('Time taken', 'Durée de la partie')}</dt><dd>{duration(answer.hours)}</dd></div>
            </dl>
            <div className="results-columns">
              <div className="card"><Mix mix={answer.mixByYear} /></div>
              <div className="card results-why">
                <h2>{won ? tr('Why it worked', 'Pourquoi ça a marché') : tr('Why it ended', "Pourquoi c'est fini")}</h2>
                {answer.why.map((item) => (
                  <div key={item.title}><h3>{item.title}</h3><p>{item.text}</p></div>
                ))}
                {answer.tryNext.length > 0 && (
                  <>
                    <h2>{tr('Try next time', 'À essayer la prochaine fois')}</h2>
                    <ul>{answer.tryNext.map((item) => <li key={item}>{item}</li>)}</ul>
                  </>
                )}
              </div>
            </div>
          </>
        )}

        <div className="results-actions">
          <button type="button" className="button primary" disabled={busy} onClick={() => run(() => client.newGame({ seed }))}>{tr('Play again, same weather', 'Rejouer, même météo')}</button>
          <button type="button" className="button" disabled={busy} onClick={() => run(() => client.newGame())}>{tr('Play again, new weather', 'Rejouer, nouvelle météo')}</button>
          <button type="button" className="button" disabled={busy} onClick={() => run(() => client.leave())}>{tr('Back to start', "Retour à l'accueil")}</button>
        </div>
      </div>
    </main>
  );
}
