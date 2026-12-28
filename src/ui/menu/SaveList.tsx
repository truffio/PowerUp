import { useCallback, useEffect, useState } from 'react';
import { useClient, type SaveInfo } from '../../contract/client';
import { ago, Confirm, yearDate } from '../common';
import './saves.css';

/** Saved games, newest first with the autosave on top. `null` while they are being fetched. */
export function useSaves(): { saves: SaveInfo[] | null; refresh: () => void } {
  const client = useClient();
  const [saves, setSaves] = useState<SaveInfo[] | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    client.listSaves().then(
      (list) => {
        if (current) setSaves([...list].sort((a, b) => Number(b.kind === 'auto') - Number(a.kind === 'auto') || b.savedAt - a.savedAt));
      },
      () => { if (current) setSaves([]); },
    );
    return () => { current = false; };
  }, [client, version]);
  return { saves, refresh: useCallback(() => setVersion((value) => value + 1), []) };
}

interface SaveListProps { saves: SaveInfo[] | null; onChanged: () => void; onLoaded: () => void }

export function SaveList({ saves, onChanged, onLoaded }: SaveListProps) {
  const client = useClient();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = async (id: string) => {
    setProblem(null);
    try {
      const result = await client.load(id);
      if (result.ok) onLoaded();
      else { setProblem(result.message); onChanged(); }
    } catch {
      setProblem('This saved game could not be opened. Your other games are not affected.');
    }
  };
  const remove = async (id: string) => {
    setDeleting(null);
    setProblem(null);
    try { await client.deleteSave(id); } catch { setProblem('This saved game could not be deleted. Please try again.'); }
    onChanged();
  };

  if (saves === null) return <p className="muted">Looking for saved games…</p>;
  return (
    <>
      {saves.length === 0 ? <p className="muted">No saved games yet.</p> : (
        <ul className="menu-saves">
          {saves.map((save) => (
            <li key={save.id} className={`card menu-save${save.damaged ? ' damaged' : ''}`}>
              <div className="menu-save-what">
                <p><strong>{save.name}</strong>{save.kind === 'named' && <span className="muted"> (named save)</span>}</p>
                <p className="muted">{save.damaged ? ago(save.savedAt) : `${yearDate(save.hour)}, ${ago(save.savedAt)}`}</p>
                {save.damaged && <p className="menu-damaged"><strong>Damaged.</strong> This save cannot be opened. Your other games are not affected.</p>}
              </div>
              <div className="menu-save-buttons">
                {!save.damaged && <button type="button" className="button" aria-label={`Load ${save.name}`} onClick={() => void load(save.id)}>Load</button>}
                <button type="button" className="button" aria-label={`Delete ${save.name}`} onClick={() => setDeleting(save.id)}>Delete</button>
              </div>
              {deleting === save.id && (
                <div className="menu-save-confirm">
                  <Confirm
                    question={`Delete “${save.name}”?`} detail="This cannot be undone."
                    confirmLabel="Yes, delete it" cancelLabel="Keep it"
                    onConfirm={() => void remove(save.id)} onCancel={() => setDeleting(null)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {problem && <p className="note danger" role="alert">{problem}</p>}
    </>
  );
}
