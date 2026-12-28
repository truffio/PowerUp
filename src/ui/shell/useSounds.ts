import { useEffect } from 'react';
import { useClient } from '../../contract/client';
import type { Snapshot } from '../../contract/snapshot';
import { playTone, type ToneName } from '../common';

/** At fast speed shortages come and go; do not sound for every one. */
const QUIET_MS = 8000;

/** Which tones the change from one snapshot to the next calls for. */
export function tonesFor(before: Snapshot, after: Snapshot): ToneName[] {
  if (before.gameId !== after.gameId) return [];
  if (after.outcome?.kind === 'won' && !before.outcome) return ['victory'];
  const tones: ToneName[] = [];
  const opened = before.projects.some((project) => !after.projects.some((item) => item.id === project.id)
    && after.stations.some((station) => station.plotId === project.plotId && station.status !== 'retired'));
  if (opened) tones.push('opened');
  if (before.balance.shortMW <= 0.05 && after.balance.shortMW > 0.05) tones.push('shortage');
  return tones;
}

export function useSounds(): void {
  const client = useClient();
  useEffect(() => {
    let before = client.getSnapshot();
    let lastShortage = -QUIET_MS;
    // Listens to the client itself, so the winning tone plays even though winning replaces this screen.
    return client.subscribe(() => {
      const after = client.getSnapshot();
      for (const tone of before && after ? tonesFor(before, after) : []) {
        if (tone === 'shortage') {
          if (performance.now() - lastShortage < QUIET_MS) continue;
          lastShortage = performance.now();
        }
        playTone(tone);
      }
      before = after;
    });
  }, [client]);
}
