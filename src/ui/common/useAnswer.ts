import { useEffect, useState } from 'react';
import { useClient, useSnapshot } from '../../contract/client';
import type { AnswerTo, Query } from '../../contract/queries';
import { useUi } from '../../contract/uiState';

/**
 * Asks the simulation and asks again as time passes (every `everyHours` simulated hours) and after
 * any change to stations, projects, the savings target or the language. Keeps the last answer while waiting.
 * With `null` nothing is asked, for example when the thing asked about is gone.
 */
export function useAnswer<Q extends Query>(query: Q | null, everyHours = 24): { answer: AnswerTo<Q> | null; error: string | null } {
  const client = useClient();
  const snapshot = useSnapshot();
  const [state, setState] = useState<{ key: string; answer: AnswerTo<Q> | null; error: string | null }>({ key: '', answer: null, error: null });
  const language = useUi((ui) => ui.settings.language);
  const key = JSON.stringify(query);
  const version = snapshot === null ? '' : [
    snapshot.gameId, Math.floor(snapshot.hour / everyHours), snapshot.savingsTarget?.name ?? '', snapshot.savingsTarget?.units ?? '',
    ...snapshot.stations.map((item) => `${item.id}${item.status}${item.limitMW}${item.retiresAtHour}`), ...snapshot.projects.map((item) => item.id),
  ].join('|');
  useEffect(() => {
    if (key === 'null') return;
    let current = true;
    client.ask(JSON.parse(key) as Q).then(
      (answer) => { if (current) setState({ key, answer, error: null }); },
      (error: unknown) => { if (current) setState({ key, answer: null, error: error instanceof Error ? error.message : String(error) }); },
    );
    return () => { current = false; };
  }, [client, key, version, language]);
  return state.key === key ? state : { answer: null, error: null };
}
