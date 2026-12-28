import { useCallback, useEffect, useState } from 'react';
import { useClient, type SaveInfo } from '../../contract/client';
import { useUi } from '../../contract/uiState';
import { ago, Confirm, yearDate } from '../common';
import './saves.css';
import { tr } from '../../contract/language';

/** Saved games, newest first with the autosave on top. `null` while they are being fetched. */
export function useSaves(): { saves: SaveInfo[] | null; refresh: () => void } {
  const client = useClient();
  const [saves, setSaves] = useState<SaveInfo[] | null>(null);
  const [version, setVersion] = useState(0);
  // The autosave is named in the player's language.
  const language = useUi((ui) => ui.settings.language);
  useEffect(() => {
    let current = true;
    client.listSaves().then(
      (list) => {
        if (current) setSaves([...list].sort((a, b) => Number(b.kind === 'auto') - Number(a.kind === 'auto') || b.savedAt - a.savedAt));
      },
      () => { if (current) setSaves([]); },
    );
    return () => { current = false; };
  }, [client, version, language]);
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
      setProblem(tr('This saved game could not be opened. Your other games are not affected.', "Cette partie n'a pas pu être ouverte. Vos autres parties ne sont pas touchées."));
    }
  };
  const remove = async (id: string) => {
    setDeleting(null);
    setProblem(null);
    try { await client.deleteSave(id); } catch { setProblem(tr('This saved game could not be deleted. Please try again.', "Cette partie n'a pas pu être supprimée. Veuillez réessayer.")); }
    onChanged();
  };

  if (saves === null) return <p className="muted">{tr('Looking for saved games…', 'Recherche des parties enregistrées…')}</p>;
  return (
    <>
      {saves.length === 0 ? <p className="muted">{tr('No saved games yet.', 'Aucune partie enregistrée.')}</p> : (
        <ul className="menu-saves">
          {saves.map((save) => (
            <li key={save.id} className={`card menu-save${save.damaged ? ' damaged' : ''}`}>
              <div className="menu-save-what">
                <p><strong>{save.name}</strong>{save.kind === 'named' && <span className="muted">{tr(' (named save)', ' (nommée)')}</span>}</p>
                <p className="muted">{save.damaged ? ago(save.savedAt) : `${yearDate(save.hour)}, ${ago(save.savedAt)}`}</p>
                {save.damaged && <p className="menu-damaged"><strong>{tr('Damaged.', 'Abîmée.')}</strong> {tr('This save cannot be opened. Your other games are not affected.', 'Cette partie ne peut pas être ouverte. Vos autres parties ne sont pas touchées.')}</p>}
              </div>
              <div className="menu-save-buttons">
                {!save.damaged && <button type="button" className="button" aria-label={tr(`Load ${save.name}`, `Charger ${save.name}`)} onClick={() => void load(save.id)}>{tr('Load', 'Charger')}</button>}
                <button type="button" className="button" aria-label={tr(`Delete ${save.name}`, `Supprimer ${save.name}`)} onClick={() => setDeleting(save.id)}>{tr('Delete', 'Supprimer')}</button>
              </div>
              {deleting === save.id && (
                <div className="menu-save-confirm">
                  <Confirm
                    question={tr(`Delete “${save.name}”?`, `Supprimer « ${save.name} » ?`)} detail={tr('This cannot be undone.', "C'est définitif.")}
                    confirmLabel={tr('Yes, delete it', 'Oui, supprimer')} cancelLabel={tr('Keep it', 'Garder')}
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
