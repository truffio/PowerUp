import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Pattern, type PatternKind } from './patterns';
import { axisTicks, tickText } from './scale';
import { useChartSize } from './size';
import { tr } from '../../contract/language';

export interface ChartPoint {
  /** Position in time, used when `x` is `time`. */
  at: number;
  /** Short text under the axis. */
  tick: string;
  /** Full text for reading values. */
  label: string;
}
export interface ChartSeries {
  key: string;
  label: string;
  values: (number | null)[];
  /** Columns are stacked on each other in the order given. */
  kind: 'column' | 'line';
  color: string;
  pattern?: PatternKind;
  /** SVG dash pattern, so lines differ without colour. */
  dash?: string;
  /** Write the name next to the line. */
  named?: boolean;
}
export interface ChartFlag { index: number; text: string }
export interface ChartBand { from: number; to: number; label: string }

export interface TimeChartProps {
  name: string;
  /** Unit of the vertical axis. */
  unit: string;
  points: ChartPoint[];
  series: ChartSeries[];
  format: (value: number) => string;
  /** `slots` gives every point the same width; `time` places points by `at`. */
  x?: 'slots' | 'time';
  /** Points marked with a warning triangle. */
  flags?: ChartFlag[];
  /** Stretches marked with stripes, a dashed outline and words. */
  bands?: ChartBand[];
  yMax?: number;
  /** In rem. */
  height?: number;
  startAt?: number;
}

export function TimeChart({ name, unit, points, series, format, x = 'slots', flags = [], bands = [], yMax, height = 16, startAt }: TimeChartProps) {
  const uid = useId().replace(/:/g, '');
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const { width, rem } = useChartSize(box, probe);
  const [picked, setPicked] = useState<number | null>(null);

  const count = points.length;
  const index = Math.max(0, Math.min(count - 1, picked ?? startAt ?? count - 1));
  const columns = series.filter((item) => item.kind === 'column');
  const lines = series.filter((item) => item.kind === 'line');
  const stackTops = points.map((_, i) => columns.reduce((sum, item) => sum + Math.max(0, item.values[i] ?? 0), 0));
  const highest = Math.max(0, ...stackTops, ...lines.flatMap((item) => item.values.map((value) => value ?? 0)));
  const ticks = yMax ? axisTicks(yMax, 5) : axisTicks(highest);
  const top = ticks[ticks.length - 1];

  const pixelHeight = Math.round(height * rem);
  const left = 3.4 * rem;
  const right = 0.75 * rem;
  // Stretches need a row for their words above the row of warning triangles.
  const head = (bands.length ? 3.1 : 1.9) * rem;
  const foot = 1.8 * rem;
  const plotW = Math.max(40, width - left - right);
  const plotH = Math.max(40, pixelHeight - head - foot);
  const slot = plotW / Math.max(1, count);
  const first = points[0]?.at ?? 0;
  const span = (points[count - 1]?.at ?? 0) - first;
  const xOf = (i: number) => (x === 'time' ? left + (span > 0 ? ((points[i].at - first) / span) * plotW : plotW / 2) : left + slot * (i + 0.5));
  const yOf = (value: number) => head + plotH - (Math.max(0, Math.min(top, value)) / top) * plotH;
  const columnWidth = Math.min(slot > 8 ? slot - 2 : slot, 3 * rem);
  // Axis labels that would run into the one before are left out.
  const labelled = points.reduce<number[]>((kept, _, i) => (kept.length === 0 || xOf(i) - xOf(kept[kept.length - 1]) >= 4.5 * rem ? [...kept, i] : kept), []);

  const linePath = (item: ChartSeries) => {
    const drawn = item.values.map((value, i) => (value === null ? null : { x: xOf(i), y: yOf(value) }));
    const known = drawn.filter((value) => value !== null);
    if (known.length === 1) return `M${known[0].x - slot / 3},${known[0].y} h${(slot / 3) * 2}`;
    return drawn.map((value, i) => (value === null ? '' : `${i > 0 && drawn[i - 1] !== null ? 'L' : 'M'}${value.x.toFixed(1)},${value.y.toFixed(1)}`)).join(' ');
  };

  /** Puts a line's name where it is furthest from the other lines. */
  const labelSpot = (item: ChartSeries) => {
    let best = { i: 0, gap: -1, above: true };
    for (let i = 0; i < count; i += 1) {
      const value = item.values[i];
      if (value === null) continue;
      const others = lines.filter((other) => other !== item).map((other) => other.values[i]).filter((other) => other !== null);
      const gap = others.length ? Math.min(...others.map((other) => Math.abs(other - value))) : top;
      if (gap > best.gap) best = { i, gap, above: others.every((other) => value >= other) };
    }
    const at = xOf(best.i);
    const anchor: 'start' | 'middle' | 'end' = at < left + plotW / 3 ? 'start' : at > left + (plotW * 2) / 3 ? 'end' : 'middle';
    return { x: at, y: yOf(item.values[best.i] ?? 0) + (best.above ? -0.45 * rem : 1.1 * rem), anchor };
  };

  const reading = count === 0 ? '' : [
    ...[...columns].reverse().filter((item) => (item.values[index] ?? 0) > 0),
    ...lines.filter((item) => item.values[index] !== null),
  ].map((item) => `${item.label} ${format(item.values[index] ?? 0)}`)
    .concat(flags.filter((flag) => flag.index === index).map((flag) => flag.text))
    .join(', ');
  const valueText = count === 0 ? tr('No data', 'Pas de données') : `${points[index].label}${tr(': ', ' : ')}${reading || format(0)}`;

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    if (event.type === 'pointermove' && event.pointerType !== 'mouse') return;
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left;
    let nearest = 0;
    for (let i = 1; i < count; i += 1) if (Math.abs(xOf(i) - at) < Math.abs(xOf(nearest) - at)) nearest = i;
    setPicked(nearest);
  };
  const keys = (event: KeyboardEvent) => {
    const next = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: count - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPicked(Math.max(0, Math.min(count - 1, next)));
  };

  return (
    <div className="charts-time">
      <span ref={probe} className="charts-probe" aria-hidden="true" />
      <div
        ref={box} className="charts-box" role="slider" tabIndex={0} onKeyDown={keys}
        aria-label={tr(`${name}. Use the arrow keys to read values.`, `${name}. Utilisez les flèches du clavier pour lire les valeurs.`)}
        aria-valuemin={1} aria-valuemax={Math.max(1, count)} aria-valuenow={index + 1} aria-valuetext={valueText}
      >
        <svg width="100%" height={pixelHeight} viewBox={`0 0 ${width} ${pixelHeight}`} preserveAspectRatio="none" aria-hidden="true" onPointerDown={pick} onPointerMove={pick}>
          <defs>
            {columns.map((item) => <Pattern key={item.key} id={`${uid}-${item.key}`} kind={item.pattern ?? 'solid'} color={item.color} />)}
            <pattern id={`${uid}-risk`} width="8" height="8" patternUnits="userSpaceOnUse">
              <path d="M-2,2 L2,-2 M0,8 L8,0 M6,10 L10,6" className="charts-stripe" />
            </pattern>
          </defs>
          {bands.map((band) => {
            const start = left + slot * band.from;
            const size = slot * (band.to - band.from + 1);
            return (
              <g key={band.from} data-mark="risk">
                <rect x={start} y={head} width={size} height={plotH} fill={`url(#${uid}-risk)`} />
                <rect x={start} y={head} width={size} height={plotH} className="charts-band" />
              </g>
            );
          })}
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={left} x2={left + plotW} y1={yOf(tick)} y2={yOf(tick)} className="charts-grid" />
              <text x={left - 0.4 * rem} y={yOf(tick) + 0.28 * rem} textAnchor="end">{tickText(tick)}</text>
            </g>
          ))}
          <text x={0} y={0.8 * rem}>{unit}</text>
          {labelled.map((i) => {
            const at = xOf(i);
            const anchor = at < left + 2 * rem ? 'start' : at > width - 2.4 * rem ? 'end' : 'middle';
            return <text key={i} x={at} y={pixelHeight - 0.45 * rem} textAnchor={anchor}>{points[i].tick}</text>;
          })}
          {points.map((_, i) => {
            let base = 0;
            return columns.map((item) => {
              const value = item.values[i] ?? 0;
              if (value <= 0) return null;
              const y = yOf(base + value);
              const size = yOf(base) - y;
              base += value;
              return <rect key={`${item.key}-${i}`} x={xOf(i) - columnWidth / 2} y={y} width={columnWidth} height={size} fill={`url(#${uid}-${item.key})`} className={slot > 8 ? 'charts-column' : undefined} />;
            });
          })}
          {count > 0 && <line x1={xOf(index)} x2={xOf(index)} y1={head} y2={head + plotH} className="charts-cursor" />}
          {lines.map((item) => (
            <path key={item.key} d={linePath(item)} fill="none" strokeDasharray={item.dash} style={{ stroke: item.color }} className="charts-line" />
          ))}
          {lines.map((item) => item.values[index] !== null && item.values[index] !== undefined && (
            <circle key={item.key} cx={xOf(index)} cy={yOf(item.values[index] ?? 0)} r={0.3 * rem} style={{ fill: item.color }} className="charts-dot" />
          ))}
          {lines.filter((item) => item.named && count > 1).map((item) => {
            const spot = labelSpot(item);
            return <text key={item.key} x={spot.x} y={spot.y} textAnchor={spot.anchor} className="charts-name">{item.label}</text>;
          })}
          {bands.map((band) => {
            const start = left + slot * band.from;
            const size = slot * (band.to - band.from + 1);
            const text = `▲ ${band.label}`;
            const wide = text.length * 0.45 * rem;
            const centre = Math.max(left + wide / 2, Math.min(left + plotW - wide / 2, start + size / 2));
            return <text key={band.from} x={centre} y={head - 1.55 * rem} textAnchor="middle" className="charts-name">{bands.length * wide < plotW ? text : '▲'}</text>;
          })}
          {flags.map((flag) => {
            const half = Math.max(3, Math.min(0.55 * rem, slot / 2));
            const at = xOf(flag.index);
            return (
              <g key={flag.index} data-mark="shortage">
                <path d={`M${at},${head - half * 1.9} L${at + half},${head - 1} L${at - half},${head - 1} Z`} className="charts-flag" />
                {half > 6 && <text x={at} y={head - 0.15 * rem - 1} textAnchor="middle" className="charts-flag-mark">!</text>}
              </g>
            );
          })}
        </svg>
      </div>
      {count > 0 && (
        <div className="charts-reading">
          <button type="button" className="button" aria-label={tr(`Earlier value, ${name}`, `Valeur précédente, ${name}`)} disabled={index === 0} onClick={() => setPicked(index - 1)}>‹</button>
          <p><strong>{points[index].label}</strong><br />{reading || format(0)}</p>
          <button type="button" className="button" aria-label={tr(`Later value, ${name}`, `Valeur suivante, ${name}`)} disabled={index === count - 1} onClick={() => setPicked(index + 1)}>›</button>
        </div>
      )}
    </div>
  );
}
