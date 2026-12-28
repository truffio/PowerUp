import { useId, useState, type ReactNode } from 'react';
import { Pattern, type PatternKind } from './patterns';
import { tr } from '../../contract/language';

export interface LegendItem { key: string; label: string; color: string; pattern?: PatternKind; dash?: string; shape: 'box' | 'line' | 'triangle' | 'stripes' }
export interface ChartTable { columns: string[]; rows: string[][] }

function Swatch({ item }: { item: LegendItem }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className="charts-swatch" viewBox="0 0 24 16" aria-hidden="true">
      {item.shape === 'box' && (
        <>
          <defs><Pattern id={id} kind={item.pattern ?? 'solid'} color={item.color} /></defs>
          <rect x="4" y="0" width="16" height="16" fill={`url(#${id})`} />
        </>
      )}
      {item.shape === 'line' && <line x1="0" x2="24" y1="8" y2="8" strokeWidth="3" strokeDasharray={item.dash} style={{ stroke: item.color }} />}
      {item.shape === 'triangle' && <path d="M12,2 L19,14 L5,14 Z" className="charts-flag" />}
      {item.shape === 'stripes' && (
        <>
          <rect x="2" y="1" width="20" height="14" className="charts-band" />
          <path d="M4,15 L18,1 M12,15 L22,5 M2,9 L10,1" className="charts-stripe" />
        </>
      )}
    </svg>
  );
}

/** A chart with its title, legend and the same figures as a table. */
export function ChartCard({ title, table, legend = [], children, note }: {
  title: string; table: ChartTable; legend?: LegendItem[]; children: ReactNode; note?: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const heading = useId();
  const action = asTable ? tr('Show as a chart', 'Voir le graphique') : tr('Show as a table', 'Voir le tableau');
  return (
    <section className="charts-card" aria-labelledby={heading}>
      <div className="charts-head">
        <h3 id={heading}>{title}</h3>
        <button type="button" className="button" aria-label={`${action}${tr(': ', ' : ')}${title}`} onClick={() => setAsTable(!asTable)}>{action}</button>
      </div>
      {legend.length > 0 && !asTable && (
        <ul className="charts-legend">
          {legend.map((item) => <li key={item.key}><Swatch item={item} />{item.label}</li>)}
        </ul>
      )}
      {asTable ? (
        <div className="charts-scroll" tabIndex={0}>
          <table className="charts-table">
            <caption className="visually-hidden">{title}</caption>
            <thead><tr>{table.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
            <tbody>
              {table.rows.map((row, index) => (
                <tr key={index}>
                  <th scope="row">{row[0]}</th>
                  {row.slice(1).map((cell, column) => <td key={column}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : children}
      {note}
    </section>
  );
}
