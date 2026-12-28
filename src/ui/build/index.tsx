import { useEffect, useId, useRef, useState } from 'react';
import { useSnapshot } from '../../contract/client';
import { BUILDABLE, type BuildableId } from '../../contract/config';
import type { BuildQuote } from '../../contract/queries';
import type { PlotView, Snapshot } from '../../contract/snapshot';
import { useUi } from '../../contract/uiState';
import { duration, longDate, money, mw, Panel, SITE_WORDS, useAnswer } from '../common';
import './build.css';
import { PoorSiteDialog } from './PoorSiteDialog';
import { useCommand, useGuide } from './shared';
import { CO2_WORDS, energyLine, PLAIN_NAMES, plotFacts, priceLine, runningLine, typeName } from './words';
import { tr } from '../../contract/language';

/** What stands on a plot that is not free. */
function Occupied({ plot, snapshot }: { plot: PlotView; snapshot: Snapshot }) {
  const go = useUi((ui) => ui.go);
  const { kind, id } = plot.occupant!;
  const name = (kind === 'station' ? snapshot.stations : snapshot.projects).find((item) => item.id === id)?.name ?? tr('what is here', "ce qui s'y trouve");
  return (
    <Panel title={plot.name} subtitle={plotFacts(plot)}>
      <p>{kind === 'station' ? tr('This plot is taken: a station stands here.', "Ce terrain est occupé : une centrale s'y trouve.") : tr('This plot is taken: something is being built here.', 'Ce terrain est occupé : des travaux y sont en cours.')}</p>
      <button type="button" className="button primary" onClick={() => go(kind === 'station' ? { panel: 'station', assetId: id } : { panel: 'project', projectId: id })}>
        {tr('Look at ', 'Voir : ')}{name}
      </button>
    </Panel>
  );
}

function OptionButton({ option, selected, onSelect }: { option: BuildQuote; selected: boolean; onSelect: () => void }) {
  const guide = useGuide();
  const site = SITE_WORDS[option.site];
  return (
    <button
      type="button" className={`button build-option${option.blocked ? ' build-blocked' : ''}`} aria-pressed={selected}
      {...guide(`option-${option.technologyId}`)} onClick={onSelect}
    >
      <span className="build-name">{typeName(option.technologyId)}</span>
      <span>{mw(option.ratedMW)}</span>
      <span><span aria-hidden="true">{site.stars} </span><span className="build-card-only">{tr('', 'Site ')}</span><span>{site.word}</span><span className="build-card-only">{tr(' site', '')}</span></span>
      <span><span className="visually-hidden">{tr('You pay ', 'Vous payez ')}</span>{money(option.priceUSD)}</span>
      <span><span className="build-label">{tr('Ready in ', 'Prêt en ')}</span>{duration(option.buildHours)}</span>
      <span><span className="build-label">{tr('CO₂: ', 'CO₂ : ')}</span>{CO2_WORDS[option.co2Level]}</span>
      {option.blocked && <span className="build-why"><span aria-hidden="true">▲ </span>{option.blocked.message}</span>}
    </button>
  );
}

function Stepper({ units, max, onChange }: { units: number; max: number; onChange: (units: number) => void }) {
  const labelId = useId();
  return (
    <div className="build-stepper" role="group" aria-labelledby={labelId}>
      <strong id={labelId}>{tr('How many?', 'Combien ?')}</strong>
      <button type="button" className="button" aria-label={tr('One fewer', 'Un de moins')} disabled={units <= 1} onClick={() => onChange(units - 1)}>−</button>
      <output aria-live="polite">{units}</output>
      <button type="button" className="button" aria-label={tr('One more', 'Un de plus')} disabled={units >= max} onClick={() => onChange(units + 1)}>+</button>
      <span className="muted">{tr(`up to ${max} here`, `jusqu'à ${max} ici`)}</span>
    </div>
  );
}

function Details({ quote, units, cashUSD, hour, dams, onUnits }: { quote: BuildQuote; units: number; cashUSD: number; hour: number; dams: number; onUnits: (units: number) => void }) {
  const site = SITE_WORDS[quote.site];
  const after = cashUSD - quote.priceUSD;
  return (
    <div className="card build-details">
      <div>
        <h3>{typeName(quote.technologyId)}, {mw(quote.ratedMW)}</h3>
        <p>{priceLine(quote)}</p>
        <p>{runningLine(quote)}</p>
        <p>{energyLine(quote, dams)}</p>
      </div>
      <div>
        {quote.maxUnits > 0 && <Stepper units={units} max={quote.maxUnits} onChange={onUnits} />}
        <p><strong>{after >= 0 ? tr(`Cash after building: ${money(after)}`, `Argent après achat : ${money(after)}`) : tr(`Cash now: ${money(cashUSD)}`, `Argent actuel : ${money(cashUSD)}`)}</strong></p>
        <p><strong>{tr('Opens: ', 'Mise en service : ')}{longDate(quote.opensAtHour)}</strong> {tr(`(in ${duration(quote.opensAtHour - hour)})`, `(dans ${duration(quote.opensAtHour - hour)})`)}</p>
      </div>
      <div className={`note build-site${quote.site === 'good' ? ' good' : ' warning'}`}>
        <p><span aria-hidden="true">{site.stars} </span><strong>{tr(`${site.word} site.`, `${site.word} site.`)}</strong> {quote.siteText}</p>
        {quote.site === 'fair' && quote.consequences.map((item) => <p key={item.kind}>{item.title}{tr(': ', ' : ')}{item.text}</p>)}
        {quote.site === 'poor' && <p>{tr('Press Build to see what to expect. You can still build here.', 'Appuyez sur Construire pour voir à quoi vous attendre. Vous pouvez quand même construire ici.')}</p>}
      </div>
    </div>
  );
}

export function BuildPanel({ plotId }: { plotId: string }) {
  const snapshot = useSnapshot();
  const go = useUi((ui) => ui.go);
  const guide = useGuide();
  const reasonId = useId();
  const details = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const picked = useRef(false);
  const saved = snapshot?.savingsTarget?.plotId === plotId ? snapshot.savingsTarget : null;
  const [selected, setSelected] = useState<BuildableId>(saved?.technologyId ?? BUILDABLE[0]);
  const [units, setUnits] = useState(saved?.units ?? 1);
  const [warning, setWarning] = useState(false);
  const [started, setStarted] = useState(false);
  const [lastQuote, setLastQuote] = useState<BuildQuote | null>(null);
  const { run, busy, refusal, clearRefusal } = useCommand();
  const offers = useAnswer({ type: 'plotOptions', plotId });
  const { answer: quote } = useAnswer({ type: 'quote', plotId, technologyId: selected, units });
  if (quote && quote !== lastQuote) setLastQuote(quote);

  // Once the new project shows up, move on to it.
  const project = snapshot?.projects.find((item) => item.plotId === plotId);
  const openProject = started ? project?.id : undefined;
  useEffect(() => { if (openProject) go({ panel: 'project', projectId: openProject }); }, [openProject, go]);

  // Under the table the chosen details can be out of sight. In the sheet, scrolling would hide the cards instead.
  useEffect(() => {
    if (!picked.current || !list.current || getComputedStyle(list.current).display === 'flex') return;
    details.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);

  const plot = snapshot?.plots.find((item) => item.id === plotId);
  if (!snapshot || !plot) return null;
  // Our own new project can show up before the command is answered.
  if (plot.occupant && !started && !busy) return <Occupied plot={plot} snapshot={snapshot} />;

  const options = offers.answer?.options ?? [];
  // While a new number of units is being priced, keep the last answer on screen.
  const shown = quote ?? (lastQuote?.technologyId === selected ? lastQuote : options.find((item) => item.technologyId === selected));
  const blocked = shown?.blocked ?? null;
  const target = snapshot.savingsTarget;
  const saving = target?.plotId === plotId && target.technologyId === selected && target.units === units;

  const select = (technologyId: BuildableId) => {
    setSelected(technologyId);
    setUnits(1);
    clearRefusal();
    picked.current = true;
  };
  const build = async () => {
    const accepted = await run({ type: 'build', plotId, technologyId: selected, units });
    setWarning(false);
    if (accepted) setStarted(true);
  };

  const footer = shown && (
    <div className="build-foot">
      {refusal && <p className="note danger" role="alert">{refusal}</p>}
      {blocked && <p id={reasonId} className="build-why"><span aria-hidden="true">▲ </span>{blocked.message}</p>}
      {blocked?.code === 'too_expensive' && (
        <button
          type="button" className="button" disabled={busy}
          onClick={() => void run({ type: 'setSavingsTarget', target: saving ? null : { plotId, technologyId: selected, units } })}
        >
          {saving ? tr('Stop saving for this', 'Ne plus économiser pour ceci') : tr('Save up for this', 'Économiser pour ceci')}
        </button>
      )}
      {saving && <p role="status">{tr('You are saving up for this. See Money for how far you are.', 'Vous économisez pour ceci. Voyez où vous en êtes dans Argent et carbone.')}</p>}
      {started && <p role="status">{tr('Building has started.', 'Les travaux ont commencé.')}</p>}
      <button
        type="button" className="button primary build-confirm" disabled={!quote || !!blocked || busy || started}
        aria-describedby={blocked ? reasonId : undefined} {...guide('build-confirm')}
        onClick={() => { if (shown.site === 'poor') { clearRefusal(); setWarning(true); } else void build(); }}
      >
        {tr(`Build ${PLAIN_NAMES[selected].short} for ${money(shown.priceUSD)}`, `Construire ${PLAIN_NAMES[selected].short} pour ${money(shown.priceUSD)}`)}
      </button>
    </div>
  );

  return (
    <Panel title={tr(`Build on ${plot.name}`, `Construire : ${plot.name}`)} subtitle={<>{plotFacts(plot)}. {plot.note}.</>} footer={footer}>
      <div className="build-body">
        {offers.error && <p className="note danger" role="alert">{offers.error}</p>}
        {!offers.answer && !offers.error && <p className="muted">{tr('Looking at the plot…', 'Examen du terrain…')}</p>}
        {options.length > 0 && (
          <div>
            <div className="build-columns" aria-hidden="true">
              <span>{tr('Type', 'Type')}</span><span>{tr('Size', 'Taille')}</span><span>{tr('Site', 'Site')}</span><span>{tr('Price', 'Prix')}</span><span>{tr('Ready in', 'Prêt en')}</span><span>CO₂</span>
            </div>
            <div ref={list} className="build-options" role="group" aria-label={tr('What to build', 'Que construire')}>
              {options.map((option) => (
                <OptionButton key={option.technologyId} option={option} selected={option.technologyId === selected} onSelect={() => select(option.technologyId)} />
              ))}
            </div>
            <p className="build-swipe muted">{tr('Swipe for more ›', 'Glissez pour en voir plus ›')}</p>
          </div>
        )}
        <div ref={details}>
          {shown && <Details dams={snapshot.stations.filter((item) => item.technologyId === 'hydro' && item.status === 'operating').length} quote={shown} units={units} cashUSD={snapshot.cashUSD} hour={snapshot.hour} onUnits={(next) => { setUnits(next); clearRefusal(); }} />}
        </div>
      </div>
      {warning && quote && (
        <PoorSiteDialog
          quote={quote} busy={busy}
          onLook={(better) => { setWarning(false); go({ panel: 'build', plotId: better }); }}
          onBuild={() => void build()}
          onCancel={() => setWarning(false)}
        />
      )}
    </Panel>
  );
}
