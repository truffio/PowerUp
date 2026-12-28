import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useClient, useSnapshot } from '../../contract/client';
import { useUi, type Settings } from '../../contract/uiState';
import { Confirm, LanguageSwitch, Panel, yearDate } from '../common';
import { OpenFile } from './OpenFile';
import { SaveList, useSaves } from './SaveList';
import './menu.css';
import { tr, wordTable } from '../../contract/language';

type Switches = Omit<Settings, 'language'>;
const SETTINGS: Switches = { biggerText: false, lessMovement: false, sound: false, detailedFigures: false, showTips: false };
const SETTING_NAMES: Record<keyof Switches, string> = wordTable({
  biggerText: 'Bigger text', lessMovement: 'Less movement', sound: 'Sound', detailedFigures: 'Show detailed figures', showTips: 'Show tips',
}, {
  biggerText: 'Texte plus grand', lessMovement: 'Moins de mouvement', sound: 'Son', detailedFigures: 'Afficher les chiffres détaillés', showTips: 'Afficher les conseils',
});
/** The keys are the same in both languages. */
const KEYS: [string, string][] = wordTable([
  ['Space', 'pause or go on'], ['1 2 3', 'speed'], ['P', 'plan'], ['M', 'money'], ['G', 'goals'], ['Esc', 'close'],
], [
  ['Espace', 'pause ou reprise'], ['1 2 3', 'vitesse'], ['P', 'plan'], ['M', 'argent'], ['G', 'objectifs'], ['Échap', 'fermer'],
]);

/** Stops time while the menu is open and starts it again on closing, unless another game took this one's place. */
function usePauseWhileOpen(): RefObject<boolean> {
  const client = useClient();
  const resume = useRef(true);
  useEffect(() => {
    resume.current = true;
    const before = client.getSnapshot();
    client.setSpeed(0);
    return () => {
      const now = client.getSnapshot();
      if (!resume.current || !before || before.speed === 0 || now?.gameId !== before.gameId) return;
      // A danger that appeared just as the menu opened keeps time stopped.
      const isNew = now.alerts.some((alert) => alert.severity === 'danger' && !before.alerts.some((old) => old.id === alert.id));
      if (!isNew) client.setSpeed(before.speed);
    };
  }, [client]);
  return resume;
}

function Saving({ onSaved, onLoaded }: { onSaved: () => void; onLoaded: () => void }) {
  const client = useClient();
  const snapshot = useSnapshot();
  const [name, setName] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const label = (name ?? '').trim();
    if (!label) { setMessage({ ok: false, text: tr('Type a name for this save first.', "Donnez d'abord un nom à cette sauvegarde.") }); return; }
    try {
      const result = await client.save(label);
      if (result.ok) { setName(null); setMessage({ ok: true, text: tr(`Saved as “${label}”.`, `Partie enregistrée : « ${label} ».`) }); onSaved(); }
      else setMessage({ ok: false, text: result.message });
    } catch {
      setMessage({ ok: false, text: tr('The game could not be saved. Try saving it to a file instead.', "La partie n'a pas pu être enregistrée. Essayez plutôt de l'enregistrer dans un fichier.") });
    }
  };

  const saveToFile = async () => {
    try {
      const { fileName, text } = await client.exportGame();
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage({ ok: true, text: tr(`Saved to your downloads as ${fileName}.`, `Enregistrée dans vos téléchargements : ${fileName}.`) });
    } catch {
      setMessage({ ok: false, text: tr('The file could not be made. Please try again.', "Le fichier n'a pas pu être créé. Veuillez réessayer.") });
    }
  };

  return (
    <div className="menu-saving">
      <button
        type="button" className="button primary" aria-expanded={name !== null}
        onClick={() => { setMessage(null); setName(name === null && snapshot ? yearDate(snapshot.hour) : null); }}
      >
        {tr('Save with a name', 'Enregistrer sous un nom')}
      </button>
      <button type="button" className="button" onClick={() => void saveToFile()}>{tr('Save to a file', 'Enregistrer dans un fichier')}</button>
      <OpenFile onLoaded={onLoaded} />
      {name !== null && (
        <form
          className="card menu-wide menu-name" onSubmit={(event) => void save(event)}
          onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); setName(null); } }}
        >
          <label>
            {tr('Name for this save', 'Nom de la sauvegarde')}
            <input value={name} maxLength={60} autoFocus onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />
          </label>
          <button type="submit" className="button primary">{tr('Save', 'Enregistrer')}</button>
        </form>
      )}
      {message && <p className={`note menu-wide ${message.ok ? 'good' : 'danger'}`} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
    </div>
  );
}

function SettingsList() {
  const settings = useUi((ui) => ui.settings);
  const setSetting = useUi((ui) => ui.setSetting);
  return (
    <ul className="menu-settings">
      <li><span>{tr('Language', 'Langue')}</span><LanguageSwitch /></li>
      {(Object.keys(SETTINGS) as (keyof Switches)[]).map((key) => (
        <li key={key}>
          <span id={`menu-setting-${key}`}>{SETTING_NAMES[key]}</span>
          <button
            type="button" role="switch" className="button menu-switch" aria-checked={settings[key]} aria-labelledby={`menu-setting-${key}`}
            onClick={() => setSetting(key, !settings[key])}
          >
            <span className="menu-knob" aria-hidden="true" />
            {settings[key] ? tr('On', 'Oui') : tr('Off', 'Non')}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function MenuPanel() {
  const client = useClient();
  const snapshot = useSnapshot();
  const resume = usePauseWhileOpen();
  const { saves, refresh } = useSaves();
  const [restarting, setRestarting] = useState(false);

  /** Closes the menu onto a game that has just been opened, or leaves. That game stays paused. */
  const done = () => {
    resume.current = false;
    const ui = useUi.getState();
    ui.setTutorial('off');
    ui.setHighlight(null);
    ui.go(null);
  };
  if (!snapshot) return null;

  return (
    <Panel title="Menu" subtitle={tr('Time is paused', 'Le temps est en pause')} layout="wide" className="menu-panel">
      <div className="menu-columns">
        <section aria-labelledby="menu-saves-title" className="menu-section">
          <h3 id="menu-saves-title">{tr('Saved games', 'Parties enregistrées')}</h3>
          <SaveList saves={saves} onChanged={refresh} onLoaded={done} />
          <Saving onSaved={refresh} onLoaded={done} />
          <p className="muted">{tr('Saves stay in this browser on this device. Clearing browser data removes them.', 'Les parties restent dans ce navigateur, sur cet appareil. Effacer les données du navigateur les supprime.')}</p>
        </section>

        <section aria-labelledby="menu-settings-title" className="menu-section">
          <h3 id="menu-settings-title">{tr('Settings', 'Réglages')}</h3>
          <SettingsList />
          <div className="menu-leaving">
            <button type="button" className="button" aria-expanded={restarting} onClick={() => setRestarting(true)}>{tr('Restart this map', 'Recommencer cette carte')}</button>
            {restarting && (
              <Confirm
                question={tr('Start this map again from the beginning?', 'Recommencer cette carte depuis le début ?')}
                detail={tr('The weather will be the same. Anything you have not saved with a name will be lost.', "La météo sera la même. Tout ce que vous n'avez pas enregistré sous un nom sera perdu.")}
                confirmLabel={tr('Yes, restart', 'Oui, recommencer')} cancelLabel={tr('Keep playing', 'Continuer à jouer')}
                onConfirm={() => { void client.newGame({ seed: snapshot.seed }).then(done); }}
                onCancel={() => setRestarting(false)}
              />
            )}
            <button type="button" className="button" onClick={() => { done(); void client.leave(); }}>{tr('Leave to start screen', "Revenir à l'écran d'accueil")}</button>
          </div>
        </section>
      </div>
      <div className="menu-footnotes">
        <p>{tr('Keys: ', 'Touches : ')}{KEYS.map(([key, action]) => <span key={key} className="menu-key"><kbd>{key}</kbd> {action}</span>)}</p>
        <p>{tr(`Level: ${snapshot.difficultyLabel}. It cannot be changed during a game.`, `Niveau : ${snapshot.difficultyLabel}. Il ne peut pas changer pendant une partie.`)}</p>
      </div>
    </Panel>
  );
}
