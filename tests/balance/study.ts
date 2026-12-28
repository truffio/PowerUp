/** The measurements reported in docs/balance-report.md. Run with `node tools/balance-study.mjs [part ...]`. */
import type { GameConfig } from '../../src/contract/config';
import { advance, createGame } from '../../src/sim/engine';
import { changed, median, play, playAll, playFrom, wins, type Run, type Strategy, YEAR } from './player';
import * as s from './strategies';

const M = 1e6;
const f = (value: number, digits = 1): string => (Number.isFinite(value) ? value.toFixed(digits) : '-');
const range = (values: number[], digits = 1): string => (values.length === 0 ? '-' : `${f(median(values), digits)} (${f(Math.min(...values), digits)}-${f(Math.max(...values), digits)})`);
function tallyOf(values: string[]): [string, number][] {
  const totals = new Map<string, number>();
  for (const value of values) totals.set(value, (totals.get(value) ?? 0) + 1);
  return [...totals];
}
const count = (values: string[]): string => tallyOf(values).map(([key, times]) => `${key} ${times}`).join(', ');
const won = (run: Run): boolean => run.outcome?.kind === 'won';

export function line(runs: Run[]): string {
  const rest = runs.filter((run) => !won(run));
  return [
    runs[0].strategy, `won ${wins(runs).length}/${runs.length} in ${range(wins(runs).map((run) => run.years))} y`,
    `else ${count(rest.map((run) => (run.outcome?.kind === 'lost' ? run.outcome.reason : 'timeout')))} at ${range(rest.map((run) => run.years))}`,
    `hoursShort ${range(runs.map((run) => run.hoursShort), 0)}`, `lowest ${range(runs.map((run) => run.lowestShare * 100), 0)}%`,
    `carbonLeft ${range(runs.map((run) => run.carbonLeftShare * 100), 0)}%`, `resets ${range(runs.map((run) => run.resets), 0)}`,
    `cashEnd ${range(runs.map((run) => run.finalState.money.cashUSD / M), 0)}`, `builds ${range(runs.map((run) => run.commands.filter((c) => c.command.type === 'build').length), 0)}`,
  ].join(' | ');
}

const PARTS: Record<string, () => void> = {
  results: () => {
    const all: Strategy[] = [...[...s.WINNERS, s.noWind, s.windOnly].flatMap((make) => [make('keep'), make('limit'), make('close')]), s.solarOnly(), s.solarOnly('close'), s.gasForCoal, s.doNothing, s.closeOnDayOne, s.closeTooSoon, s.slowChild, s.randomChild];
    for (const strategy of all) { const t = Date.now(); console.log(line(playAll(strategy)), `| ${Date.now() - t}ms`); }
  },
  single: () => {
    for (const strategy of [s.noWind(), s.noWind('close'), s.windOnly(), s.windOnly('close')]) console.log(line(playAll(strategy)));
  },
  trace: () => {
    for (const strategy of [s.noWind(), s.damThenWind()]) {
      const run = play(strategy, 1);
      console.log(run.strategy, run.years, run.commands.map((c) => `${f(c.hour / 730, 0)}:${'technologyId' in c.command ? c.command.technologyId : c.command.type}`).join(' '));
      for (const [i, m] of run.months.entries()) console.log(`y${Math.floor(i / 12) + 1}m${i % 12 + 1} cash ${f(m.cashUSD / M, 0)} dam ${f(m.damShare * 100, 0)}% coal ${f(m.coalMWh, 0)} bat ${f(m.batteryMWh, 0)} unused ${f(m.curtailedMWh, 0)} short ${f(m.shortMWh, 0)} missed ${m.goals ? Object.entries(m.goals).filter(([, ok]) => !ok).map(([id]) => id).join(',') : ''}`);
      console.log(run.alerts.map((a) => `y${f(a.hour / 8760, 1)} ${a.kind}`).join('; '));
    }
  },
  cash: () => {
    for (const strategy of [...s.WINNERS.map((make) => make('close')), s.slowChild, s.randomChild, s.doNothing, s.spendthrift]) {
      const runs = playAll(strategy);
      console.log(line(runs));
      const at = (y: number) => range(runs.filter((run) => run.months.length >= y * 12).map((run) => run.months[y * 12 - 1].cashUSD / M), 0);
      console.log('   cash after y1..8', [1, 2, 3, 4, 5, 6, 8, 12].map(at).join(' | '));
      const share = (limit: number) => f(median(runs.map((run) => run.months.filter((m) => m.cashUSD >= limit).length / run.months.length * 100)), 0);
      console.log(`   months with cash for one wind unit (38M) ${share(38 * M)}%, a dam (112M) ${share(112 * M)}%; lowest cash ${range(runs.map((run) => Math.min(...run.months.map((m) => m.cashUSD)) / M))}; never again below 112M from y ${range(runs.map((run) => (run.months.findLastIndex((m) => m.cashUSD < 112 * M) + 1) / 12))}`);
    }
  },
  alerts: () => {
    for (const dismiss of [false, true]) for (const strategy of [...s.WINNERS.map((make) => make()), s.slowChild, s.randomChild, s.doNothing]) {
      const runs = playAll(strategy, { dismiss });
      const years = runs.reduce((sum, run) => sum + run.years, 0);
      const kinds = tallyOf(runs.flatMap((run) => run.alerts.map((alert) => alert.kind))).map(([kind, times]) => [kind, times / years] as const).sort((a, b) => b[1] - a[1]);
      const all = kinds.reduce((sum, [, n]) => sum + n, 0);
      console.log(`${dismiss ? 'dismissing' : 'leaving'} | danger alerts a game ${range(runs.map((run) => run.alerts.filter((alert) => alert.severity === 'danger').length), 0)} | ${strategy.name} | ${f(all, 2)} a year; every ${[6, 24, 168].map((speed) => f(8760 / speed / 60 / all, 1)).join(' / ')} min | ${kinds.map(([kind, n]) => `${kind} ${f(n, 2)}`).join(', ')}`);
    }
  },
  dry: () => {
    const calm = changed((c) => { c.stressEvent.inflowFactor = 1; c.stressEvent.demandFactor = 1; });
    const show = (run: Run[]) => `coal ${range(run.map((r) => r.challenge.coalMWh / 1000), 0)} GWh, lowest ${range(run.map((r) => r.challenge.lowestShare * 100), 0)}%, short ${range(run.map((r) => r.challenge.hoursShort), 0)} h, worst 30 days ${range(run.map((r) => r.challenge.worst30DayShare * 100))}%`;
    for (const strategy of [...s.WINNERS.flatMap((make) => [make(), make('close')]), s.slowChild, s.doNothing, s.closeTooSoon]) {
      const a = playAll(strategy, { years: 5 }); const b = playAll(strategy, { years: 5, config: calm });
      console.log(strategy.name, '\n  with   ', show(a), count(a.map((r) => r.outcome?.kind ?? 'on')), '\n  without', show(b), count(b.map((r) => r.outcome?.kind ?? 'on')));
    }
  },
  battery: () => {
    for (const strategy of [...s.withoutBatteries, s.damThenWind('close'), s.mixed('close'), s.noNewDam('close')]) {
      const runs = playAll(strategy);
      console.log(line(runs), `battery GWh per run ${range(runs.map((run) => run.months.reduce((sum, m) => sum + m.batteryMWh, 0) / 1000), 2)}`);
    }
  },
  notice: () => {
    for (const strategy of [s.doNothing, s.closeOnDayOne, s.closeTooSoon, s.gasForCoal, s.solarOnly(), s.randomChild, s.spendthrift]) {
      const lost = playAll(strategy).filter((run) => run.outcome?.kind === 'lost');
      for (const kind of ['carbon', 'shortage', 'defeat-shortage', 'low-cash', 'negative-cash']) {
        const notice = lost.flatMap((run) => { const first = run.alerts.find((a) => a.kind === kind); return first ? [(run.outcome!.hour - first.hour) / 24] : []; });
        if (notice.length > 0) console.log(strategy.name, kind, `${notice.length}/${lost.length}`, 'days of notice', range(notice, 0), 'first short hour', range(lost.map((run) => (run.firstShortHour ?? NaN) / 24)));
      }
    }
  },
  blocked: () => {
    // Every mix of clean stations, opened in January of year 5 after four years on coal. Then: does coal kept as a backup delay the win?
    const quick = changed((c) => { c.initialCashUSD = 5e9; c.carbonBudgetTonnes = 1e7; c.difficulty.leadTimeMultiplier = 0.001; });
    for (const seed of [1, 2, 3]) {
      const start = createGame(quick, seed);
      advance(start, quick, 4 * YEAR);
      const tally = { fleets: 0, coalOffWins: 0, sameTime: 0, later: 0, never: 0, blockedAndToldSafe: 0, coalOffShort: 0 };
      const delays: number[] = [];
      const texts: string[] = [];
      for (const north of [0, 1, 2, 3]) for (const east of [0, 1, 2, 3]) for (const dam of [0, 1]) for (const sun of [0, 2, 4]) for (const battery of [0, 1]) {
        const steps = [['north-ridge', 'onshore_wind', north], ['east-ridge', 'onshore_wind', east], ['river-gorge', 'hydro', dam], ['south-meadow', 'solar', sun], ['old-quarry', 'battery', battery]] as const;
        let isSafe = false;
        const go = (off: boolean): Run => playFrom(structuredClone(start), '', (player, month) => {
          if (month === 0) for (const [plotId, technologyId, units] of steps) if (units > 0) player.do({ type: 'build', plotId, technologyId, units });
          if (month === 1 && !off) isSafe = player.ask({ type: 'station', assetId: 'coal-plant' }).closing.worstShortMW === 0;
          if (month === 1 && off) player.do({ type: 'setLimit', assetId: 'coal-plant', limitMW: 0 });
          if (month > 1 && !off && isSafe) {
            const report = player.ask({ type: 'goals' });
            if (!report.goals.find((g) => g.id === 'clean')!.met) texts.push(report.nextStep.replace(/\d+/g, 'N'));
          }
        }, { config: quick, years: 9 });
        const off = go(true);
        tally.fleets += 1;
        if (!won(off)) continue;
        tally.coalOffWins += 1;
        if (off.hoursShort > 0) tally.coalOffShort += 1;
        const keep = go(false);
        const delay = keep.years - off.years;
        if (won(keep) && delay < 0.01) { tally.sameTime += 1; continue; }
        if (won(keep)) { tally.later += 1; delays.push(delay); } else tally.never += 1;
        if (isSafe) tally.blockedAndToldSafe += 1;
      }
      console.log('seed', seed, tally, 'delay years', range(delays), count(texts));
    }
  },
  lost: () => {
    const calm = changed((c) => { c.stressEvent.inflowFactor = 1; c.stressEvent.demandFactor = 1; });
    for (const config of [undefined, calm]) for (const make of s.WINNERS) for (const policy of ['limit', 'close'] as const) {
      const runs = playAll(make(policy), { config, years: 12 }, Array.from({ length: 60 }, (_, i) => i + 1));
      const bad = runs.filter((run) => !won(run) || run.hoursShort > 0);
      console.log(config ? 'no dry season' : 'normal', line(runs));
      for (const run of bad.slice(0, 8)) console.log('   seed', run.seed, run.outcome, 'short h', run.hoursShort, 'first y', f((run.firstShortHour ?? NaN) / 8760, 2), 'lowest', f(run.lowestShare * 100, 0), run.commands.filter((c) => c.command.type === 'retire' || c.command.type === 'setLimit').map((c) => `y${f(c.hour / 8760, 2)} ${c.command.type}`).slice(-2).join(', '));
    }
  },
  variants: () => {
    const all = process.env.ONLY === 'noWind' ? [s.noWind(), s.noWind('close')] : [...s.WINNERS.map((make) => make('keep')), s.slowChild, s.randomChild, s.doNothing, s.closeTooSoon];
    const list: Record<string, (c: GameConfig) => void> = {
      base: () => {},
      reserve20: (c) => { c.rules.warnings.lowReservoirShare = 0.15; },
      clean03: (c) => { c.rules.victory.maximumTonnesPerMWh = 0.03; },
      clean05: (c) => { c.rules.victory.maximumTonnesPerMWh = 0.05; },
      carbon15: (c) => { c.carbonBudgetTonnes = 1.5e6; },
      carbon12: (c) => { c.carbonBudgetTonnes = 1.2e6; },
      funding80: (c) => { c.funding.usdPerReferenceDemandMWh = 80; },
      funding65: (c) => { c.funding.usdPerReferenceDemandMWh = 65; },
      dry40: (c) => { c.stressEvent.inflowFactor = 0.4; },
      cash80: (c) => { c.initialCashUSD = 80e6; },
      clean03funding80: (c) => { c.rules.victory.maximumTonnesPerMWh = 0.03; c.funding.usdPerReferenceDemandMWh = 80; },
      clean03funding80carbon15: (c) => { c.rules.victory.maximumTonnesPerMWh = 0.03; c.funding.usdPerReferenceDemandMWh = 80; c.carbonBudgetTonnes = 1.5e6; },
    };
    const only = process.env.VARIANT;
    for (const [name, change] of Object.entries(list)) {
      if (only && only !== name) continue;
      for (const strategy of all) {
        const runs = playAll(strategy, { config: changed(change) });
        const low = runs.reduce((sum, run) => sum + run.alerts.filter((a) => a.kind === 'low-reservoir').length, 0) / runs.reduce((sum, run) => sum + run.years, 0);
        console.log(name, '|', line(runs), `| lowAlert/y ${f(low, 2)}`);
      }
    }
  },
};
export function study(names: string[]): void {
  for (const name of names.length > 0 ? names : Object.keys(PARTS)) { console.log(`\n== ${name}`); PARTS[name](); }
}
