import { useState } from 'react';
import difficultyJson from '../../../config/difficulty-levels.json';
import { useClient } from '../../contract/client';
import { loadGameConfig } from '../../contract/config';
import { useUi } from '../../contract/uiState';
import { money, mw, SOURCE_NAMES, tonnes, yearDate } from '../common';
import { OpenFile } from '../menu/OpenFile';
import { SaveList, useSaves } from '../menu/SaveList';
import valley from './valley.webp';
import './start.css';

/** What each level is like, in a few words. Only levels in this list can be played. */
const PLAYABLE: Record<string, string> = { elementary: 'Build, observe, learn' };

/** A power line with one lamp on it, lit: the whole game in one drawing. */
function PowerLine() {
  return (
    <svg className="start-line" viewBox="0 0 320 56" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 54 16 8l10 46M9 40h14M11 30h10M8 14h16" />
        <path d="M294 54 304 8l10 46M297 40h14M299 30h10M296 14h16" />
        <path d="M24 14Q160 46 296 14" />
        <path d="M160 30v7" />
      </g>
      <circle className="start-glow" cx="160" cy="44" r="12" />
      <circle className="start-lamp" cx="160" cy="44" r="6.5" />
    </svg>
  );
}

function Facts() {
  const cfg = loadGameConfig();
  const plants = cfg.initialAssets
    .map((asset, index) => `${index === 0 ? SOURCE_NAMES[asset.technology] : SOURCE_NAMES[asset.technology].toLowerCase()} ${mw(asset.ratedMW)}`)
    .join(', ');
  const months = cfg.rules.victory.monthsInARow;
  const facts: [string, string][] = [
    ['You start with', plants],
    ['Cash', `${money(cfg.initialCashUSD)}, plus funding every ${cfg.funding.intervalMonths} months`],
    ['Carbon budget', tonnes(cfg.carbonBudgetTonnes)],
    ['Goal', months === 12 ? 'One clean, reliable year' : `${months} clean, reliable months in a row`],
  ];
  return (
    <dl className="start-facts">
      {facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function StartScreen() {
  const client = useClient();
  const { saves, refresh } = useSaves();
  const [opening, setOpening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const latest = saves?.find((save) => save.kind === 'auto' && !save.damaged);

  /** Clears whatever was left over from an earlier game. */
  const enter = (tutorial: 'off' | 'running') => {
    const ui = useUi.getState();
    ui.go(null);
    ui.setHighlight(null);
    ui.setTutorial(tutorial);
  };
  const run = async (action: () => Promise<void>, failure: string) => {
    setBusy(true);
    setProblem(null);
    try { await action(); } catch { setProblem(failure); }
    setBusy(false);
  };
  const start = (tutorial: 'off' | 'running') => run(async () => {
    await client.newGame();
    enter(tutorial);
  }, 'The game could not be started. Reload the page and try again.');
  const resume = (id: string) => run(async () => {
    const result = await client.load(id);
    if (result.ok) enter('off');
    else { setProblem(result.message); refresh(); }
  }, 'This saved game could not be opened. Your other games are not affected.');

  return (
    <main className="start">
      <header className="start-title">
        <h1>Power Balance</h1>
        <PowerLine />
        <p>Keep the lights on. Clean up the grid.</p>
      </header>

      <div className="start-columns">
        <article className="start-valley">
          <img src={valley} width={1536} height={705} alt="The valley: a dam and its lake, a river, an old power plant with two chimneys, and a town among mountains." />
          <div className="start-story">
            <h2>{loadGameConfig().scenarioName}</h2>
            <p>A mountain town with a dam and an old coal plant. Replace the coal before the carbon budget runs out.</p>
            <Facts />
          </div>
        </article>

        <section className="start-choose" aria-label="Start a game">
          <fieldset className="start-levels">
            <legend>Choose a level</legend>
            {difficultyJson.modes.map((mode) => {
              const playable = mode.id in PLAYABLE;
              return (
                <label key={mode.id} className="start-level">
                  <input type="radio" name="start-level" value={mode.id} checked={playable} disabled={!playable} readOnly />
                  <span><strong>{mode.label}</strong><span>{PLAYABLE[mode.id] ?? 'Coming later'}</span></span>
                </label>
              );
            })}
          </fieldset>

          <div className="start-actions">
            <button type="button" className="button primary" disabled={busy} onClick={() => void start('running')}>Start with tutorial</button>
            <button type="button" className="button" disabled={busy} onClick={() => void start('off')}>Start without tutorial</button>
            {latest && (
              <button type="button" className="button start-continue" disabled={busy} onClick={() => void resume(latest.id)}>
                Continue: {yearDate(latest.hour)}
              </button>
            )}
            <button type="button" className="button" aria-expanded={opening} onClick={() => setOpening(!opening)}>Open a saved game</button>
          </div>
          {problem && <p className="note danger" role="alert">{problem}</p>}

          {opening && (
            <div className="start-saved" ref={(element) => element?.scrollIntoView?.({ block: 'nearest' })}>
              <SaveList saves={saves} onChanged={refresh} onLoaded={() => enter('off')} />
              <OpenFile onLoaded={() => enter('off')} />
              <p className="muted">Saves stay in this browser on this device. Clearing browser data removes them.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
