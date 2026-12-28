import { useEffect, useId, useRef } from 'react';
import type { BuildQuote } from '../../contract/queries';
import { PLAIN_NAMES } from './words';
import { tr } from '../../contract/language';

interface Props {
  quote: BuildQuote;
  busy: boolean;
  onLook: (plotId: string) => void;
  onBuild: () => void;
  onCancel: () => void;
}

/** Shown before building on a poor site. It explains, suggests a better place and never blocks. */
export function PoorSiteDialog({ quote, busy, onLook, onBuild, onCancel }: Props) {
  const titleId = useId();
  const textId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    // A modal dialog keeps the keyboard inside it. Older test browsers only know the attribute.
    if (typeof element.showModal === 'function') element.showModal();
    else element.setAttribute('open', '');
    element.querySelector<HTMLButtonElement>('button')?.focus();
    return () => element.close?.();
  }, []);
  const better = quote.betterPlot;
  return (
    <dialog
      ref={dialog} className="build-warning" role="alertdialog" aria-labelledby={titleId} aria-describedby={textId}
      onCancel={(event) => { event.preventDefault(); onCancel(); }}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel(); } }}
    >
      <h2 id={titleId}><span aria-hidden="true">▲ </span>{tr('This is a poor place for ', 'Mauvais endroit pour ')}{PLAIN_NAMES[quote.technologyId].withArticle}</h2>
      <p id={textId}>{tr('You can still build it. Here is what to expect:', 'Vous pouvez quand même construire. Voici à quoi vous attendre :')}</p>
      <dl className="build-consequences">
        {quote.consequences.map((item) => (
          <div key={item.kind}><dt>{item.title}</dt><dd>{item.text}</dd></div>
        ))}
      </dl>
      {better && (
        <div className="card">
          <h3>{tr('Better place: ', 'Meilleur endroit : ')}{better.name}</h3>
          <p className="muted">{better.reason}</p>
        </div>
      )}
      <div className="build-warning-actions">
        {better && <button type="button" className="button primary build-wide" onClick={() => onLook(better.plotId)}>{tr('Look at ', 'Voir ')}{better.name}</button>}
        <button type="button" className="button" disabled={busy} onClick={onBuild}>{tr('Build here anyway', 'Construire ici quand même')}</button>
        <button type="button" className="button" onClick={onCancel}>{tr('Cancel', 'Annuler')}</button>
      </div>
    </dialog>
  );
}
