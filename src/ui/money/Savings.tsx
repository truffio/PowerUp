import { useState } from 'react';
import { useClient } from '../../contract/client';
import type { SavingsTarget } from '../../contract/commands';
import type { BuildableId } from '../../contract/config';
import type { MoneyReport } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import { duration, money, monthName, mw, percent, SITE_WORDS, useAnswer } from '../common';

export function Savings({ report, snapshot }: { report: MoneyReport['savings']; snapshot: Snapshot }) {
  const client = useClient();
  const [choosing, setChoosing] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  const send = async (target: SavingsTarget | null) => {
    const result = await client.send({ type: 'setSavingsTarget', target });
    setRefused(result.ok ? null : result.message);
    if (result.ok) setChoosing(false);
  };
  const plotName = snapshot.plots.find((plot) => plot.id === report?.plotId)?.name;
  const share = report ? Math.max(0, Math.min(1, report.progress)) : 0;

  return (
    <section className="money-savings" aria-label="Saving up for">
      <h4>Saving up for</h4>
      {refused && <p className="note warning" role="alert">{refused}</p>}
      {choosing ? (
        <Chooser snapshot={snapshot} current={report} onSave={send} onCancel={() => { setChoosing(false); setRefused(null); }} />
      ) : report ? (
        <div className="card">
          <p><strong>{report.name}, {money(report.priceUSD)}</strong></p>
          <div className="money-meter" role="progressbar" aria-label="Savings so far" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(share * 100)}>
            <span style={{ width: `${share * 100}%` }} />
          </div>
          {report.reached ? (
            <p className="note good">✓ Target reached: you have enough money.{plotName && ` To build it, tap ${plotName} on the map.`}</p>
          ) : (
            <>
              <p>{percent(Math.floor(share * 100) / 100)} saved, {money(report.toGoUSD)} to go</p>
              <p>
                {report.estimatedHour === null
                  ? 'No date can be estimated: at this rate your cash is not growing.'
                  : `At this rate: about ${duration(Math.max(24, report.estimatedHour - snapshot.hour))}, around ${monthName(report.estimatedHour)} (estimate).`}
              </p>
            </>
          )}
          <div className="money-actions">
            <button type="button" className="button" onClick={() => setChoosing(true)}>Change</button>
            <button type="button" className="button" onClick={() => void send(null)}>Clear</button>
          </div>
        </div>
      ) : (
        <div className="card">
          <p>You have no savings target.</p>
          <div className="money-actions">
            <button type="button" className="button" onClick={() => setChoosing(true)}>Choose a target</button>
          </div>
        </div>
      )}
      <p className="muted">Nothing is bought automatically. You always press Build yourself.</p>
    </section>
  );
}

function Chooser({ snapshot, current, onSave, onCancel }: {
  snapshot: Snapshot; current: MoneyReport['savings']; onSave: (target: SavingsTarget) => Promise<void>; onCancel: () => void;
}) {
  const free = snapshot.plots.filter((plot) => plot.occupant === null);
  const [plot, setPlot] = useState(() => (free.some((item) => item.id === current?.plotId) ? current?.plotId ?? '' : ''));
  const [technology, setTechnology] = useState<BuildableId | ''>(() => (plot ? current?.technologyId ?? '' : ''));
  const [units, setUnits] = useState(() => (plot ? current?.units ?? 1 : 1));
  const plotId = free.some((item) => item.id === plot) ? plot : '';

  if (free.length === 0) {
    return (
      <div className="card">
        <p>Every plot is in use, so there is nothing to save for.</p>
        <div className="money-actions"><button type="button" className="button" onClick={onCancel}>Back</button></div>
      </div>
    );
  }
  return (
    <div className="card money-chooser">
      <label>
        Plot
        <select value={plotId} onChange={(event) => { setPlot(event.target.value); setTechnology(''); setUnits(1); }}>
          <option value="">Choose a free plot</option>
          {free.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {plotId && <Technology key={plotId} plotId={plotId} technology={technology} onTechnology={(id) => { setTechnology(id); setUnits(1); }} />}
      {plotId && technology && (
        <Amount plotId={plotId} technology={technology} units={units} onUnits={setUnits} onSave={onSave} onCancel={onCancel} />
      )}
      {!(plotId && technology) && (
        <div className="money-actions"><button type="button" className="button" onClick={onCancel}>Cancel</button></div>
      )}
    </div>
  );
}

function Technology({ plotId, technology, onTechnology }: { plotId: string; technology: BuildableId | ''; onTechnology: (id: BuildableId | '') => void }) {
  const { answer, error } = useAnswer({ type: 'plotOptions', plotId });
  if (error) return <p className="note warning">The choices cannot be shown right now.</p>;
  if (!answer) return <p className="muted">Looking at the plot…</p>;
  // Too expensive is fine: that is what saving is for.
  const fits = answer.options.filter((option) => option.maxUnits >= 1 && option.blocked?.code !== 'occupied' && option.blocked?.code !== 'too_big');
  return (
    <label>
      What to build
      <select value={technology} onChange={(event) => onTechnology(event.target.value as BuildableId | '')}>
        <option value="">Choose what to build</option>
        {fits.map((option) => <option key={option.technologyId} value={option.technologyId}>{option.label}</option>)}
      </select>
    </label>
  );
}

function Amount({ plotId, technology, units, onUnits, onSave, onCancel }: {
  plotId: string; technology: BuildableId; units: number; onUnits: (units: number) => void;
  onSave: (target: SavingsTarget) => Promise<void>; onCancel: () => void;
}) {
  const { answer } = useAnswer({ type: 'quote', plotId, technologyId: technology, units });
  const max = answer?.maxUnits ?? units;
  const tooBig = answer?.blocked?.code === 'too_big' || answer?.blocked?.code === 'occupied';
  return (
    <>
      <div className="money-units" role="group" aria-label="How many">
        <span>How many</span>
        <button type="button" className="button" aria-label="One fewer" disabled={units <= 1} onClick={() => onUnits(units - 1)}>−</button>
        <output>{units}</output>
        <button type="button" className="button" aria-label="One more" disabled={units >= max} onClick={() => onUnits(units + 1)}>+</button>
      </div>
      {answer && (
        <p>
          {mw(answer.ratedMW)} for <strong>{money(answer.priceUSD)}</strong>. Site: {SITE_WORDS[answer.site].stars} {SITE_WORDS[answer.site].word}. {answer.siteText}
        </p>
      )}
      {tooBig && <p className="note warning">{answer?.blocked?.message}</p>}
      <div className="money-actions">
        <button type="button" className="button primary" disabled={!answer || tooBig} onClick={() => void onSave({ plotId, technologyId: technology, units })}>Save for this</button>
        <button type="button" className="button" onClick={onCancel}>Cancel</button>
      </div>
    </>
  );
}
