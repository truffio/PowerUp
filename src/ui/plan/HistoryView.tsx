import type { HistoryRange, HistoryReport } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import type { HistoryRecord } from '../../contract/state';
import { ChartCard, SOURCE_ORDER, SOURCE_PATTERNS, TimeChart, type ChartPoint, type LegendItem } from '../charts';
import { clock, longDate, monthName, mw, mwh, shortDate, shortMonth, SOURCE_NAMES, tonnes, useAnswer } from '../common';
import { tr } from '../../contract/language';

/** Smaller amounts are rounding noise from adding up many hours. */
const SHORT_MWH = 0.001;
const energy = (value: number) => (value > 0 && value < 1 ? tr('less than 1 MWh', 'moins de 1 MWh') : mwh(value));

function pointOf(record: HistoryRecord, unit: HistoryReport['unit']): ChartPoint {
  const at = record.startHour;
  if (unit === 'hour') return { at, tick: clock(at), label: `${longDate(at)}, ${clock(at)}` };
  if (unit === 'day') return { at, tick: shortDate(at), label: longDate(at) };
  return { at, tick: shortMonth(at), label: monthName(at) };
}

export function HistoryView({ range, snapshot }: { range: HistoryRange; snapshot: Snapshot }) {
  const { answer, error } = useAnswer({ type: 'history', range }, range === 'day' ? 1 : 24);
  if (error) return <p className="note warning">{tr('The history cannot be shown right now.', "L'historique ne peut pas être affiché pour l'instant.")}</p>;
  if (!answer) return <p className="muted">{tr('Looking back…', 'Retour en arrière…')}</p>;
  const { records, unit } = answer;
  if (records.length === 0) return <p className="note">{tr('Nothing to show yet. Start the clock, then look here again.', "Rien à montrer pour l'instant. Lancez le temps, puis revenez voir.")}</p>;

  const points = records.map((record) => pointOf(record, unit));
  const average = (total: number, record: HistoryRecord) => (record.hours > 0 ? total / record.hours : 0);
  const powerUnit = unit === 'hour' ? 'MW' : tr('average MW', 'MW en moyenne');
  const each = { hour: tr('hour', 'heure'), day: tr('day', 'jour'), month: tr('month', 'mois') }[unit];
  const Each = { hour: tr('Hour', 'Heure'), day: tr('Day', 'Jour'), month: tr('Month', 'Mois') }[unit];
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
    { key: 'demand', label: tr('Demand', 'Demande'), color: 'var(--pine)', dash: '6 4', shape: 'line' },
    ...sources.map((id): LegendItem => ({ key: id, label: SOURCE_NAMES[id], color: `var(--${id})`, pattern: SOURCE_PATTERNS[id], shape: 'box' })),
    ...(shortages.length ? [{ key: 'short', label: tr('Shortage', 'Pénurie'), color: 'var(--danger)', shape: 'triangle' } as const] : []),
  ];

  const stored = (title: string, label: string, values: number[], color: string, yMax?: number) => (
    <ChartCard title={title} table={{ columns: [Each, `${label} (MWh)`], rows: points.map((point, i) => [point.label, mwh(values[i])]) }}>
      <TimeChart name={title} unit="MWh" points={points} format={mwh} height={11} yMax={yMax} series={[{ key: 'stored', label, kind: 'line', color, values }]} />
    </ChartCard>
  );

  return (
    <>
      <ChartCard
        title={unit === 'hour' ? tr('Power made and needed each hour (MW)', 'Électricité produite et demandée chaque heure (MW)') : tr(`Power made and needed, average for each ${each} (MW)`, `Électricité produite et demandée, moyenne pour chaque ${each} (MW)`)}
        legend={legend}
        table={{
          columns: [Each, tr(`Demand (${powerUnit})`, `Demande (${powerUnit})`), ...sources.map((id) => `${SOURCE_NAMES[id]} (${powerUnit})`), tr('Not delivered (MWh)', 'Manque (MWh)')],
          rows: points.map((point, i) => [
            point.label, mw(demand[i]), ...bySource.map((values) => mw(values[i])),
            records[i].shortMWh > SHORT_MWH ? `▲ ${energy(records[i].shortMWh)}` : mwh(0),
          ]),
        }}
        note={above ? <p className="muted">{tr('Power above the demand line was used to charge batteries.', "L'électricité au-dessus de la ligne de demande a chargé les batteries.")}</p> : undefined}
      >
        <TimeChart
          name={tr(`Power made and needed each ${each}`, `Électricité produite et demandée chaque ${each}`)} unit={powerUnit} points={points} format={mw} height={17}
          flags={shortages.map(({ index, record }) => ({ index, text: tr(`shortage, ${energy(record.shortMWh)} not delivered`, `pénurie, ${energy(record.shortMWh)} manquants`) }))}
          series={[
            ...sources.map((id, i) => ({ key: id, label: SOURCE_NAMES[id], kind: 'column' as const, color: `var(--${id})`, pattern: SOURCE_PATTERNS[id], values: bySource[i] })),
            { key: 'demand', label: tr('Demand', 'Demande'), kind: 'line' as const, color: 'var(--pine)', dash: '6 4', values: demand },
          ]}
        />
      </ChartCard>

      <section className="plan-shortages" aria-label={tr('Shortages', 'Pénuries')}>
        {shortages.length === 0 ? (
          <p className="note good">{tr('✓ No shortages in this time.', '✓ Aucune pénurie pendant cette période.')}</p>
        ) : (
          <div className="note danger">
            <p><strong>{tr(`▲ Shortages in this time: ${energy(shortInPeriod)} not delivered.`, `▲ Pénuries pendant cette période : ${energy(shortInPeriod)} manquants.`)}</strong></p>
            <ul className="plan-list plan-scroll" tabIndex={0}>
              {shortages.map(({ index, record }) => <li key={index}>{tr(`▲ ${points[index].label}: ${energy(record.shortMWh)} not delivered`, `▲ ${points[index].label} : ${energy(record.shortMWh)} manquants`)}</li>)}
            </ul>
          </div>
        )}
        <p>{tr('Not delivered since the start of the game: ', 'Manque depuis le début de la partie : ')}<strong>{energy(answer.totalUnservedMWh)}</strong></p>
      </section>

      <div className="plan-pair">
        {stored(tr('Water stored in the reservoir', 'Eau stockée dans le réservoir'), tr('Stored in the reservoir', 'Stocké dans le réservoir'), reservoir, 'var(--hydro)', reservoirSize)}
        {hasBattery ? stored(tr('Energy stored in batteries', 'Énergie stockée dans les batteries'), tr('Stored in batteries', 'Stocké dans les batteries'), battery, 'var(--battery)') : (
          <section className="charts-card">
            <h3>{tr('Energy stored in batteries', 'Énergie stockée dans les batteries')}</h3>
            <p className="muted">{tr('You have no battery, so nothing was stored.', "Vous n'avez pas de batterie, donc rien n'a été stocké.")}</p>
          </section>
        )}
      </div>

      <ChartCard
        title={tr('Carbon used since the start', 'Carbone utilisé depuis le début')}
        table={{ columns: [Each, tr('Carbon used so far (tonnes)', "Carbone utilisé jusqu'ici (tonnes)")], rows: points.map((point, i) => [point.label, tonnes(carbon[i])]) }}
        note={<p className="muted">{tr(`Your whole budget is ${tonnes(answer.carbonBudgetTonnes)}. It never refills.`, `Votre budget total est de ${tonnes(answer.carbonBudgetTonnes)}. Il ne se remplit jamais.`)}</p>}
      >
        <TimeChart name={tr('Carbon used since the start', 'Carbone utilisé depuis le début')} unit="tonnes" points={points} format={tonnes} height={11} series={[{ key: 'carbon', label: tr('Carbon used so far', "Carbone utilisé jusqu'ici"), kind: 'line', color: 'var(--pine)', values: carbon }]} />
      </ChartCard>
    </>
  );
}
