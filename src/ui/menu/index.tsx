import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useClient, useSnapshot } from '../../contract/client';
import { useUi, type Settings } from '../../contract/uiState';
import { Confirm, Panel, yearDate } from '../common';
import { OpenFile } from './OpenFile';
import { SaveList, useSaves } from './SaveList';
import './menu.css';

const SETTINGS: [keyof Settings, string][] = [
  ['biggerText', 'Bigger text'],
  ['lessMovement', 'Less movement'],
  ['sound', 'Sound'],
  ['detailedFigures', 'Show detailed figures'],
  ['showTips', 'Show tips'],
];
const KEYS: [string, string][] = [
  ['Space', 'pause or go on'], ['1 2 3', 'speed'], ['P', 'plan'], ['M', 'money'], ['G', 'goals'], ['Esc', 'close'],
];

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
    if (!label) { setMessage({ ok: false, text: 'Type a name for this save first.' }); return; }
    try {
      const result = await client.save(label);
      if (result.ok) { setName(null); setMessage({ ok: true, text: `Saved as “${label}”.` }); onSaved(); }
      else setMessage({ ok: false, text: result.message });
    } catch {
      setMessage({ ok: false, text: 'The game could not be saved. Try saving it to a file instead.' });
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
      setMessage({ ok: true, text: `Saved to your downloads as ${fileName}.` });
    } catch {
      setMessage({ ok: false, text: 'The file could not be made. Please try again.' });
    }
  };

  return (
    <div className="menu-saving">
      <button
        type="button" className="button primary" aria-expanded={name !== null}
        onClick={() => { setMessage(null); setName(name === null && snapshot ? yearDate(snapshot.hour) : null); }}
      >
        Save with a name
      </button>
      <button type="button" className="button" onClick={() => void saveToFile()}>Save to a file</button>
      <OpenFile onLoaded={onLoaded} />
      {name !== null && (
        <form
          className="card menu-wide menu-name" onSubmit={(event) => void save(event)}
          onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); setName(null); } }}
        >
          <label>
            Name for this save
            <input value={name} maxLength={60} autoFocus onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />
          </label>
          <button type="submit" className="button primary">Save</button>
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
      {SETTINGS.map(([key, label]) => (
        <li key={key}>
          <span id={`menu-setting-${key}`}>{label}</span>
          <button
            type="button" role="switch" className="button menu-switch" aria-checked={settings[key]} aria-labelledby={`menu-setting-${key}`}
            onClick={() => setSetting(key, !settings[key])}
          >
            <span className="menu-knob" aria-hidden="true" />
            {settings[key] ? 'On' : 'Off'}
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
    <Panel title="Menu" subtitle="Time is paused" layout="wide" className="menu-panel">
      <div className="menu-columns">
        <section aria-labelledby="menu-saves-title" className="menu-section">
          <h3 id="menu-saves-title">Saved games</h3>
          <SaveList saves={saves} onChanged={refresh} onLoaded={done} />
          <Saving onSaved={refresh} onLoaded={done} />
          <p className="muted">Saves stay in this browser on this device. Clearing browser data removes them.</p>
        </section>

        <section aria-labelledby="menu-settings-title" className="menu-section">
          <h3 id="menu-settings-title">Settings</h3>
          <SettingsList />
          <div className="menu-leaving">
            <button type="button" className="button" aria-expanded={restarting} onClick={() => setRestarting(true)}>Restart this map</button>
            {restarting && (
              <Confirm
                question="Start this map again from the beginning?"
                detail="The weather will be the same. Anything you have not saved with a name will be lost."
                confirmLabel="Yes, restart" cancelLabel="Keep playing"
                onConfirm={() => { void client.newGame({ seed: snapshot.seed }).then(done); }}
                onCancel={() => setRestarting(false)}
              />
            )}
            <button type="button" className="button" onClick={() => { done(); void client.leave(); }}>Leave to start screen</button>
          </div>
        </section>
      </div>
      <div className="menu-footnotes">
        <p>Keys: {KEYS.map(([key, action]) => <span key={key} className="menu-key"><kbd>{key}</kbd> {action}</span>)}</p>
        <p>Level: {snapshot.difficultyLabel}. It cannot be changed during a game.</p>
      </div>
    </Panel>
  );
}
