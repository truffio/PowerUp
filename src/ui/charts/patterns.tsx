import type { TechnologyId } from '../../contract/config';

export type PatternKind = 'solid' | 'diagonal' | 'backslash' | 'level' | 'upright' | 'grid' | 'cross' | 'dots' | 'rings' | 'checks';

/** Bottom to top in every stacked chart, so a source keeps its place. */
export const SOURCE_ORDER: TechnologyId[] = [
  'legacy_coal', 'coal', 'gas_cc', 'gas_peaker', 'nuclear_smr', 'hydro', 'onshore_wind', 'offshore_wind', 'solar', 'battery',
];

/** Each source has its own pattern, so it can be told apart without colour. */
export const SOURCE_PATTERNS: Record<TechnologyId, PatternKind> = {
  legacy_coal: 'solid', coal: 'cross', gas_cc: 'upright', gas_peaker: 'grid', nuclear_smr: 'rings',
  hydro: 'level', onshore_wind: 'diagonal', offshore_wind: 'backslash', solar: 'dots', battery: 'checks',
};

const MARKS: Record<Exclude<PatternKind, 'solid' | 'dots' | 'rings' | 'checks'>, string> = {
  diagonal: 'M-2,2 L2,-2 M0,8 L8,0 M6,10 L10,6',
  backslash: 'M-2,6 L2,10 M0,0 L8,8 M6,-2 L10,2',
  level: 'M0,4 H8',
  upright: 'M4,0 V8',
  grid: 'M0,4 H8 M4,0 V8',
  cross: 'M0,0 L8,8 M8,0 L0,8',
};

export function Pattern({ id, kind, color }: { id: string; kind: PatternKind; color: string }) {
  return (
    <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
      <rect width="8" height="8" style={{ fill: color }} />
      {kind === 'dots' && <circle cx="4" cy="4" r="1.8" fill="white" />}
      {kind === 'rings' && <circle cx="4" cy="4" r="2.4" fill="none" stroke="white" strokeWidth="1.2" />}
      {kind === 'checks' && <path d="M0,0 H4 V4 H0 Z M4,4 H8 V8 H4 Z" fill="white" fillOpacity="0.55" />}
      {kind !== 'solid' && kind !== 'dots' && kind !== 'rings' && kind !== 'checks' && (
        <path d={MARKS[kind]} fill="none" stroke="white" strokeWidth="1.5" />
      )}
    </pattern>
  );
}
