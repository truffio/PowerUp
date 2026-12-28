import { memo } from 'react';
import type { Label } from './appearance';

interface Props { label: Label; selected: boolean; highlighted: boolean; onChoose: (label: Label) => void; register: (id: string, element: HTMLElement | null) => void }

/** The label of a place is also its button, so the map can be read and used without seeing the picture. */
export const PlaceLabel = memo(function PlaceLabel({ label, selected, highlighted, onChoose, register }: Props) {
  const { id, kind, title, line, detail, symbol, fill, urgent, name, destination } = label;
  return (
    <button
      type="button" ref={(element) => { register(id, element); return () => register(id, null); }} className={`map-label ${kind}${urgent ? ' urgent' : ''}`}
      data-place={id} data-station={destination.panel === 'station' ? destination.assetId : undefined} data-project={destination.panel === 'project' ? destination.projectId : undefined}
      data-selected={selected || undefined} data-highlight={highlighted || undefined} aria-label={name} onClick={() => onChoose(label)}
    >
      <span className="map-label-title">{urgent && symbol && <span aria-hidden="true">{symbol} </span>}{title}</span>
      {line && <span className="map-label-line">{!urgent && symbol && <span className="map-label-symbol" aria-hidden="true">{symbol}</span>}{line}</span>}
      {fill !== null && <span className={`map-label-bar ${kind}`} aria-hidden="true"><span style={{ width: `${Math.round(fill * 100)}%` }} /></span>}
      {detail && <span className="map-label-detail">{detail}</span>}
    </button>
  );
}, (before, after) => before.selected === after.selected && before.highlighted === after.highlighted && before.onChoose === after.onChoose && before.register === after.register
  && (['id', 'kind', 'title', 'line', 'detail', 'symbol', 'fill', 'urgent', 'name'] as const).every((key) => before.label[key] === after.label[key]));
