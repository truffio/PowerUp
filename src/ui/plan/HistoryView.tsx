import type { HistoryRange, HistoryReport } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import type { HistoryRecord } from '../../contract/state';
import { ChartCard, SOURCE_ORDER, SOURCE_PATTERNS, TimeChart, type ChartPoint, type LegendItem } from '../charts';
import { clock, longDate, monthName, mw, mwh, shortDate, shortMonth, SOURCE_NAMES, tonnes, useAnswer } from '../common';

/** Smaller amounts are rounding noise from adding up many hours. */
const SHORT_MWH = 0.001;
const energy = (value: number) => (value > 0 && value < 1 ? 'less than 1 MWh' : mwh(value));

function pointOf(record: HistoryRecord, unit: HistoryReport['unit']): ChartPoint {
  const at = record.startHour;
  if (unit === 'hour') return { at, tick: clock(at), label: `${longDate(at)}, ${clock(at)}` };
  if (unit === 'day') return { at, tick: shortDate(at), label: longDate(at) };
  return { at, tick: shortMonth(at), label: monthName(at) };
}

export function HistoryView({ range, snapshot }: { range: HistoryRange; snapshot: Snapshot }) {
  const { answer, error } = useAnswer({ type: 'history', range }, range === 'day' ? 1 : 24);
  if (error) return <p className="note warning">The history cannot be shown right now.</p>;
  if (!answer) return <p className="muted">Looking back…</p>;
  const { records, unit } = answer;
  if (records.length === 0) return <p className="note">Nothing to show yet. Start the clock, then look here again.</p>;

  const points = records.map((record) => pointOf(record, unit));
  const average = (total: number, record: HistoryRecord) => (record.hours > 0 ? total / record.hours : 0);
  const powerUnit = unit === 'hour' ? 'MW' : 'average MW';
  const each = unit === 'hour' ? 'hour' : unit === 'day' ? 'day' : 'month';
  const sources = SOURCE_ORDER.filter((id) => records.some((record) => (record.bySource[id] ?? 0) > 0));
  const demand = records.map((record) => average(record.demandMWh, record));
  const bySource = sources.map((id) => records.map((record) => average(record.bySource[id] ?? 0, record)));
  const shortages = records.flatMap((record, index) => (record.shortMWh > SHORT_MWH ? [{ index, record }] : []));
  const shortInPeriod = shortages.reduce((sum, item) => sum + item.record.shortMWh, 0);
  const above = records.some((_, i) => bySource.reduce((sum, values) => sum + values[i], 0) > demand[i] + 0.5);
  const battery = records.map((record) => record.batteryMWh);
  const reservoir = records.map((record) => record.reservoirMWh);
  const carbon = records.map((record) => record.carbonUsedTonnes);
  const reservoirSize = snapshot.stations.find((station) => station.reservoir)?.reservoir?.capacityMWh;
  const hasBattery = battery.some((value) => value > 0) || snapshot.stations.some((station) => station.battery);

  const legend: LegendItem[] = [
    { key: 'demand', label: 'Demand', color: 'var(--pine)', dash: '6 4', shape: 'line' },
    ...sources.map((id): LegendItem => ({ key: id, label: SOURCE_NAMES[id], color: `var(--${id})`, pattern: SOURCE_PATTERNS[id], shape: 'box' })),
    ...(shortages.length ? [{ key: 'short', label: 'Shortage', color: 'var(--danger)', shape: 'triangle' } as const] : []),
  ];

  const stored = (title: string, label: string, values: number[], color: string, yMax?: number) => (
    <ChartCard title={title} table={{ columns: [each === 'hour' ? 'Hour' : each === 'day' ? 'Day' : 'Month', `${label} (MWh)`], rows: points.map((point, i) => [point.label, mwh(values[i])]) }}>
      <TimeChart name={title} unit="MWh" points={points} format={mwh} height={11} yMax={yMax} series={[{ key: 'stored', label, kind: 'line', color, values }]} />
    </ChartCard>
  );

  return (
    <>
      <ChartCard
        title={unit === 'hour' ? 'Power made and needed each hour (MW)' : `Power made and needed, average for each ${each} (MW)`}
        legend={legend}
        table={{
          columns: [each === 'hour' ? 'Hour' : each === 'day' ? 'Day' : 'Month', `Demand (${powerUnit})`, ...sources.map((id) => `${SOURCE_NAMES[id]} (${powerUnit})`), 'Not delivered (MWh)'],
          rows: points.map((point, i) => [
            point.label, mw(demand[i]), ...bySource.map((values) => mw(values[i])),
            records[i].shortMWh > SHORT_MWH ? `▲ ${energy(records[i].shortMWh)}` : mwh(0),
          ]),
        }}
        note={above ? <p className="muted">Power above the demand line was used to charge batteries.</p> : undefined}
      >
        <TimeChart
          name={`Power made and needed each ${each}`} unit={powerUnit} points={points} format={mw} height={17}
          flags={shortages.map(({ index, record }) => ({ index, text: `shortage, ${energy(record.shortMWh)} not delivered` }))}
          series={[
            ...sources.map((id, i) => ({ key: id, label: SOURCE_NAMES[id], kind: 'column' as const, color: `var(--${id})`, pattern: SOURCE_PATTERNS[id], values: bySource[i] })),
            { key: 'demand', label: 'Demand', kind: 'line' as const, color: 'var(--pine)', dash: '6 4', values: demand },
          ]}
        />
      </ChartCard>

      <section className="plan-shortages" aria-label="Shortages">
        {shortages.length === 0 ? (
          <p className="note good">✓ No shortages in this time.</p>
        ) : (
          <div className="note danger">
            <p><strong>▲ Shortages in this time: {energy(shortInPeriod)} not delivered.</strong></p>
            <ul className="plan-list plan-scroll" tabIndex={0}>
              {shortages.map(({ index, record }) => <li key={index}>▲ {points[index].label}: {energy(record.shortMWh)} not delivered</li>)}
            </ul>
          </div>
        )}
        <p>Not delivered since the start of the game: <strong>{energy(answer.totalUnservedMWh)}</strong></p>
      </section>

      <div className="plan-pair">
        {stored('Water stored in the reservoir', 'Stored in the reservoir', reservoir, 'var(--hydro)', reservoirSize)}
        {hasBattery ? stored('Energy stored in batteries', 'Stored in batteries', battery, 'var(--battery)') : (
          <section className="charts-card">
            <h3>Energy stored in batteries</h3>
            <p className="muted">You have no battery, so nothing was stored.</p>
          </section>
        )}
      </div>

      <ChartCard
        title="Carbon used since the start"
        table={{ columns: [each === 'hour' ? 'Hour' : each === 'day' ? 'Day' : 'Month', 'Carbon used so far (tonnes)'], rows: points.map((point, i) => [point.label, tonnes(carbon[i])]) }}
        note={<p className="muted">Your whole budget is {tonnes(answer.carbonBudgetTonnes)}. It never refills.</p>}
      >
        <TimeChart name="Carbon used since the start" unit="tonnes" points={points} format={tonnes} height={11} series={[{ key: 'carbon', label: 'Carbon used so far', kind: 'line', color: 'var(--pine)', values: carbon }]} />
      </ChartCard>
    </>
  );
}
