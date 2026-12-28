import { useEffect, useRef, useState } from 'react';
import { useClient, useSnapshot } from '../../contract/client';
import type { ResultsReport } from '../../contract/queries';
import type { DefeatReason } from '../../contract/state';
import { useUi } from '../../contract/uiState';
import { ChartCard, SOURCE_ORDER, SOURCE_PATTERNS, TimeChart } from '../charts';
import { duration, money, monthName, mwh, percent, SOURCE_NAMES, useAnswer } from '../common';
import './results.css';

const DEFEATS: Record<DefeatReason, string> = {
  carbon: 'the carbon budget ran out',
  shortage: 'too much of the town went without power',
  cash: 'the money ran out',
};

/** Rounds down, so that almost all is never written as all. */
const share = (value: number) => percent(Math.floor(Math.max(0, value) * 1000 + 1e-6) / 1000, 1);

function Mix({ mix }: { mix: ResultsReport['mixByYear'] }) {
  if (mix.length === 0) return <p className="muted">The game ended before there was a year to show.</p>;
  const sources = SOURCE_ORDER.filter((id) => mix.some((year) => (year.bySource[id] ?? 0) > 0));
  const totals = mix.map((year) => sources.reduce((sum, id) => sum + (year.bySource[id] ?? 0), 0));
  const shares = sources.map((id) => mix.map((year, i) => (totals[i] > 0 ? ((year.bySource[id] ?? 0) / totals[i]) * 100 : 0)));
  return (
    <ChartCard
      title="How your power mix changed"
      legend={sources.map((id) => ({ key: id, label: SOURCE_NAMES[id], color: `var(--${id})`, pattern: SOURCE_PATTERNS[id], shape: 'box' }))}
      table={{
        columns: ['Year', ...sources.map((id) => `${SOURCE_NAMES[id]} (MWh)`), 'Total (MWh)'],
        rows: mix.map((year, i) => [
          `Year ${year.year}`,
          ...sources.map((id, s) => `${mwh(year.bySource[id] ?? 0)} (${percent(shares[s][i] / 100)})`),
          mwh(totals[i]),
        ]),
      }}
      note={<p className="muted">Each column is one year, split by where the power came from.</p>}
    >
      <TimeChart
        name="Share of each year's power by source" unit="% of the year" yMax={100} height={17} format={(value) => percent(value / 100)}
        points={mix.map((year, i) => ({ at: i, tick: `Y${year.year}`, label: `Year ${year.year}` }))}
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
            {won ? '✓ You won' : `✗ Game over${outcome?.kind === 'lost' ? `: ${DEFEATS[outcome.reason]}` : ''}`}
          </p>
          <h1 ref={heading} tabIndex={-1}>{answer?.headline ?? 'The game has ended'}</h1>
          {answer && outcome && <p>{monthName(outcome.hour)}. {answer.reason}</p>}
        </header>

        {error && <p className="note warning">The results cannot be shown right now.</p>}
        {!answer && !error && <p className="muted">Adding it all up…</p>}
        {answer && (
          <>
            <dl className="results-numbers">
              <div className="card"><dt>Carbon budget left</dt><dd>{share(answer.carbonLeftShare)}</dd></div>
              <div className="card">
                <dt>Demand met</dt>
                <dd>{share(answer.servedShare)}</dd>
                {answer.unservedMWh >= 1 && <dd className="results-extra">{mwh(answer.unservedMWh)} not delivered</dd>}
              </div>
              <div className="card"><dt>Spent on building</dt><dd>{money(answer.buildingUSD)}</dd></div>
              <div className="card"><dt>Time taken</dt><dd>{duration(answer.hours)}</dd></div>
            </dl>
            <div className="results-columns">
              <div className="card"><Mix mix={answer.mixByYear} /></div>
              <div className="card results-why">
                <h2>{won ? 'Why it worked' : 'Why it ended'}</h2>
                {answer.why.map((item) => (
                  <div key={item.title}><h3>{item.title}</h3><p>{item.text}</p></div>
                ))}
                {answer.tryNext.length > 0 && (
                  <>
                    <h2>Try next time</h2>
                    <ul>{answer.tryNext.map((item) => <li key={item}>{item}</li>)}</ul>
                  </>
                )}
              </div>
            </div>
          </>
        )}

        <div className="results-actions">
          <button type="button" className="button primary" disabled={busy} onClick={() => run(() => client.newGame({ seed }))}>Play again, same weather</button>
          <button type="button" className="button" disabled={busy} onClick={() => run(() => client.newGame())}>Play again, new weather</button>
          <button type="button" className="button" disabled={busy} onClick={() => run(() => client.leave())}>Back to start</button>
        </div>
      </div>
    </main>
  );
}
