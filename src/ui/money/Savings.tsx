import { useState } from 'react';
import { useClient } from '../../contract/client';
import type { SavingsTarget } from '../../contract/commands';
import type { BuildableId } from '../../contract/config';
import type { MoneyReport } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import { duration, money, monthName, mw, percent, SITE_WORDS, useAnswer } from '../common';
import { tr } from '../../contract/language';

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
    <section className="money-savings" aria-label={tr('Saving up for', 'Économiser pour')}>
      <h4>{tr('Saving up for', 'Économiser pour')}</h4>
      {refused && <p className="note warning" role="alert">{refused}</p>}
      {choosing ? (
        <Chooser snapshot={snapshot} current={report} onSave={send} onCancel={() => { setChoosing(false); setRefused(null); }} />
      ) : report ? (
        <div className="card">
          <p><strong>{report.name}, {money(report.priceUSD)}</strong></p>
          <div className="money-meter" role="progressbar" aria-label={tr('Savings so far', "Économies jusqu'ici")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(share * 100)}>
            <span style={{ width: `${share * 100}%` }} />
          </div>
          {report.reached ? (
            <p className="note good">{tr('✓ Target reached: you have enough money.', "✓ Objectif atteint : vous avez assez d'argent.")}{plotName && tr(` To build it, tap ${plotName} on the map.`, ` Pour construire, touchez ${plotName} sur la carte.`)}</p>
          ) : (
            <>
              <p>{tr(`${percent(Math.floor(share * 100) / 100)} saved, ${money(report.toGoUSD)} to go`, `${percent(Math.floor(share * 100) / 100)} économisés, encore ${money(report.toGoUSD)}`)}</p>
              <p>
                {report.estimatedHour === null
                  ? tr('No date can be estimated: at this rate your cash is not growing.', "Aucune date ne peut être estimée : à ce rythme, votre argent n'augmente pas.")
                  : tr(`At this rate: about ${duration(Math.max(24, report.estimatedHour - snapshot.hour))}, around ${monthName(report.estimatedHour)} (estimate).`, `À ce rythme : environ ${duration(Math.max(24, report.estimatedHour - snapshot.hour))}, vers ${monthName(report.estimatedHour)} (estimation).`)}
              </p>
            </>
          )}
          <div className="money-actions">
            <button type="button" className="button" onClick={() => setChoosing(true)}>{tr('Change', 'Changer')}</button>
            <button type="button" className="button" onClick={() => void send(null)}>{tr('Clear', 'Effacer')}</button>
          </div>
        </div>
      ) : (
        <div className="card">
          <p>{tr('You have no savings target.', "Vous n'avez pas d'objectif d'épargne.")}</p>
          <div className="money-actions">
            <button type="button" className="button" onClick={() => setChoosing(true)}>{tr('Choose a target', 'Choisir un objectif')}</button>
          </div>
        </div>
      )}
      <p className="muted">{tr('Nothing is bought automatically. You always press Build yourself.', "Rien n'est acheté automatiquement. C'est toujours vous qui appuyez sur Construire.")}</p>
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
        <p>{tr('Every plot is in use, so there is nothing to save for.', "Tous les terrains sont occupés : il n'y a rien pour quoi économiser.")}</p>
        <div className="money-actions"><button type="button" className="button" onClick={onCancel}>{tr('Back', 'Retour')}</button></div>
      </div>
    );
  }
  return (
    <div className="card money-chooser">
      <label>
        {tr('Plot', 'Terrain')}
        <select value={plotId} onChange={(event) => { setPlot(event.target.value); setTechnology(''); setUnits(1); }}>
          <option value="">{tr('Choose a free plot', 'Choisissez un terrain libre')}</option>
          {free.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {plotId && <Technology key={plotId} plotId={plotId} technology={technology} onTechnology={(id) => { setTechnology(id); setUnits(1); }} />}
      {plotId && technology && (
        <Amount plotId={plotId} technology={technology} units={units} onUnits={setUnits} onSave={onSave} onCancel={onCancel} />
      )}
      {!(plotId && technology) && (
        <div className="money-actions"><button type="button" className="button" onClick={onCancel}>{tr('Cancel', 'Annuler')}</button></div>
      )}
    </div>
  );
}

function Technology({ plotId, technology, onTechnology }: { plotId: string; technology: BuildableId | ''; onTechnology: (id: BuildableId | '') => void }) {
  const { answer, error } = useAnswer({ type: 'plotOptions', plotId });
  if (error) return <p className="note warning">{tr('The choices cannot be shown right now.', "Les choix ne peuvent pas être affichés pour l'instant.")}</p>;
  if (!answer) return <p className="muted">{tr('Looking at the plot…', 'Examen du terrain…')}</p>;
  // Too expensive is fine: that is what saving is for.
  const fits = answer.options.filter((option) => option.maxUnits >= 1 && option.blocked?.code !== 'occupied' && option.blocked?.code !== 'too_big');
  return (
    <label>
      {tr('What to build', 'Que construire')}
      <select value={technology} onChange={(event) => onTechnology(event.target.value as BuildableId | '')}>
        <option value="">{tr('Choose what to build', 'Choisissez quoi construire')}</option>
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
      <div className="money-units" role="group" aria-label={tr('How many', 'Combien')}>
        <span>{tr('How many', 'Combien')}</span>
        <button type="button" className="button" aria-label={tr('One fewer', 'Un de moins')} disabled={units <= 1} onClick={() => onUnits(units - 1)}>−</button>
        <output>{units}</output>
        <button type="button" className="button" aria-label={tr('One more', 'Un de plus')} disabled={units >= max} onClick={() => onUnits(units + 1)}>+</button>
      </div>
      {answer && (
        <p>
          {mw(answer.ratedMW)} {tr('for', 'pour')} <strong>{money(answer.priceUSD)}</strong>. {tr('Site: ', 'Site : ')}{SITE_WORDS[answer.site].stars} {SITE_WORDS[answer.site].word}. {answer.siteText}
        </p>
      )}
      {tooBig && <p className="note warning">{answer?.blocked?.message}</p>}
      <div className="money-actions">
        <button type="button" className="button primary" disabled={!answer || tooBig} onClick={() => void onSave({ plotId, technologyId: technology, units })}>{tr('Save for this', 'Économiser pour ceci')}</button>
        <button type="button" className="button" onClick={onCancel}>{tr('Cancel', 'Annuler')}</button>
      </div>
    </>
  );
}
