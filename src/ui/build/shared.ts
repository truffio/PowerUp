/** Small helpers shared by the build, station and project panels. */
import { useState } from 'react';
import { useClient } from '../../contract/client';
import type { Command } from '../../contract/commands';
import { useUi } from '../../contract/uiState';
import { tr } from '../../contract/language';

/** Attributes that let the tutorial point at a control. */
export function useGuide() {
  const highlight = useUi((ui) => ui.highlight);
  return (id: string) => ({ 'data-guide': id, 'data-highlight': highlight === id ? ('true' as const) : undefined });
}

/** Sends commands and keeps the message of the last refusal. */
export function useCommand() {
  const client = useClient();
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const run = async (command: Command): Promise<boolean> => {
    setBusy(true);
    setRefusal(null);
    try {
      const result = await client.send(command);
      if (!result.ok) setRefusal(result.message);
      return result.ok;
    } catch {
      setRefusal(tr('Something went wrong. Please try again.', 'Un problème est survenu. Veuillez réessayer.'));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, refusal, clearRefusal: () => setRefusal(null) };
}
