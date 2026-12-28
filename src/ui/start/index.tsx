import { useState } from 'react';
import difficultyJson from '../../../config/difficulty-levels.json';
import { useClient } from '../../contract/client';
import { loadGameConfig } from '../../contract/config';
import { useUi } from '../../contract/uiState';
import { levelName, scenarioName } from '../../contract/names';
import { LanguageSwitch, money, mw, SOURCE_NAMES, tonnes, yearDate } from '../common';
import { OpenFile } from '../menu/OpenFile';
import { SaveList, useSaves } from '../menu/SaveList';
import valley from './valley.webp';
import './start.css';
import { tr, wordTable } from '../../contract/language';

/** What each level is like, in a few words. Only levels in this list can be played. */
const PLAYABLE: Record<string, string> = wordTable({ elementary: 'Build, observe, learn' }, { elementary: 'Construire, observer, apprendre' });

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
    [tr('You start with', 'Au départ'), plants],
    [tr('Cash', 'Argent'), tr(`${money(cfg.initialCashUSD)}, plus funding every ${cfg.funding.intervalMonths} months`, `${money(cfg.initialCashUSD)}, plus un financement tous les ${cfg.funding.intervalMonths} mois`)],
    [tr('Carbon budget', 'Budget carbone'), tonnes(cfg.carbonBudgetTonnes)],
    [tr('Goal', 'Objectif'), months === 12 ? tr('One clean, reliable year', 'Une année propre et sans pénurie') : tr(`${months} clean, reliable months in a row`, `${months} mois de suite propres et sans pénurie`)],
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
  }, tr('The game could not be started. Reload the page and try again.', "La partie n'a pas pu commencer. Rechargez la page et réessayez."));
  const resume = (id: string) => run(async () => {
    const result = await client.load(id);
    if (result.ok) enter('off');
    else { setProblem(result.message); refresh(); }
  }, tr('This saved game could not be opened. Your other games are not affected.', "Cette partie n'a pas pu être ouverte. Vos autres parties ne sont pas touchées."));

  return (
    <main className="start">
      <div className="start-language"><LanguageSwitch /></div>
      <header className="start-title">
        <h1>Power Balance</h1>
        <PowerLine />
        <p>{tr('Keep the lights on. Clean up the grid.', 'Gardez la lumière allumée. Produisez plus proprement.')}</p>
      </header>

      <div className="start-columns">
        <article className="start-valley">
          <img src={valley} width={1536} height={705} alt={tr('The valley: a dam and its lake, a river, an old power plant with two chimneys, and a town among mountains.', 'La vallée : un barrage et son lac, une rivière, une vieille centrale à deux cheminées et une ville entre les montagnes.')} />
          <div className="start-story">
            <h2>{scenarioName(loadGameConfig().scenarioId, loadGameConfig().scenarioName)}</h2>
            <p>{tr('A mountain town with a dam and an old coal plant. Replace the coal before the carbon budget runs out.', 'Une ville de montagne avec un barrage et une vieille centrale au charbon. Remplacez le charbon avant que le budget carbone soit épuisé.')}</p>
            <Facts />
          </div>
        </article>

        <section className="start-choose" aria-label={tr('Start a game', 'Commencer une partie')}>
          <fieldset className="start-levels">
            <legend>{tr('Choose a level', 'Choisissez un niveau')}</legend>
            {difficultyJson.modes.map((mode) => {
              const playable = mode.id in PLAYABLE;
              return (
                <label key={mode.id} className="start-level">
                  <input type="radio" name="start-level" value={mode.id} checked={playable} disabled={!playable} readOnly />
                  <span><strong>{levelName(mode)}</strong><span>{PLAYABLE[mode.id] ?? tr('Coming later', 'Plus tard')}</span></span>
                </label>
              );
            })}
          </fieldset>

          <div className="start-actions">
            <button type="button" className="button primary" disabled={busy} onClick={() => void start('running')}>{tr('Start with tutorial', 'Commencer avec le tutoriel')}</button>
            <button type="button" className="button" disabled={busy} onClick={() => void start('off')}>{tr('Start without tutorial', 'Commencer sans tutoriel')}</button>
            {latest && (
              <button type="button" className="button start-continue" disabled={busy} onClick={() => void resume(latest.id)}>
                {tr('Continue: ', 'Continuer : ')}{yearDate(latest.hour)}
              </button>
            )}
            <button type="button" className="button" aria-expanded={opening} onClick={() => setOpening(!opening)}>{tr('Open a saved game', 'Ouvrir une partie enregistrée')}</button>
          </div>
          {problem && <p className="note danger" role="alert">{problem}</p>}

          {opening && (
            <div className="start-saved" ref={(element) => element?.scrollIntoView?.({ block: 'nearest' })}>
              <SaveList saves={saves} onChanged={refresh} onLoaded={() => enter('off')} />
              <OpenFile onLoaded={() => enter('off')} />
              <p className="muted">{tr('Saves stay in this browser on this device. Clearing browser data removes them.', 'Les parties restent dans ce navigateur, sur cet appareil. Effacer les données du navigateur les supprime.')}</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
