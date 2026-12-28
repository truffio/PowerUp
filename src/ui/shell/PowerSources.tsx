import { useState } from 'react';
import type { TechnologyId } from '../../contract/config';
import type { Snapshot } from '../../contract/snapshot';
import { useUi } from '../../contract/uiState';
import { mw, SOURCE_NAMES, useGuide } from '../common';
import { tr } from '../../contract/language';

const smallScreen = (): boolean => typeof matchMedia === 'function' && matchMedia('(max-width: 82rem), (max-height: 36rem)').matches;

export function PowerSources({ snapshot }: { snapshot: Snapshot }) {
  const guide = useGuide();
  const biggerText = useUi((ui) => ui.settings.biggerText);
  const [chosen, setChosen] = useState<boolean | null>(null);
  // Open from the start only where it leaves the places on the map free.
  const [small] = useState(smallScreen);
  const shown = chosen ?? !(small || biggerText);
  const totals = new Map<TechnologyId, number>();
  for (const { technologyId, outputMW } of snapshot.sources) totals.set(technologyId, (totals.get(technologyId) ?? 0) + outputMW);
  // A full bar is everything the valley needs right now.
  const full = Math.max(snapshot.balance.demandMW, snapshot.balance.suppliedMW, 1);
  return (
    <section className="shell-power" aria-label={tr('Where power comes from', "D'où vient l'électricité")} {...guide('sources')}>
      <h2>
        <button type="button" aria-expanded={shown} onClick={() => setChosen(!shown)}>
          {tr('Where power comes from', "D'où vient l'électricité")} <span aria-hidden="true">{shown ? '▾' : '▸'}</span>
        </button>
      </h2>
      {shown && (totals.size === 0 ? <p>{tr('Nothing is producing power.', "Rien ne produit d'électricité.")}</p> : (
        <ul>
          {[...totals].map(([id, output]) => (
            <li key={id}>
              <span>{SOURCE_NAMES[id]}</span>
              <span className="shell-meter" aria-hidden="true"><span style={{ width: `${Math.min(100, (output / full) * 100)}%`, background: `var(--${id})` }} /></span>
              <span className="shell-strong">{mw(output)}</span>
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
