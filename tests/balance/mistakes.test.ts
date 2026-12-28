import { describe, expect, it } from 'vitest';
import type { DefeatReason } from '../../src/contract/state';
import { playAll, SEEDS, type Run, type Strategy } from './player';
import { closeOnDayOne, closeTooSoon, gasForCoal, spendthrift } from './strategies';

const DAY = 24;

function losing(strategy: Strategy, reason: DefeatReason, seeds = SEEDS): Run[] {
  const runs = playAll(strategy, {}, seeds);
  for (const run of runs) expect(run.outcome, `${strategy.name}, seed ${run.seed}`).toMatchObject({ kind: 'lost', reason });
  return runs;
}
const daysOfNotice = (run: Run, kind: string): number => (run.outcome!.hour - (run.alerts.find((alert) => alert.kind === kind)?.hour ?? Infinity)) / DAY;

describe('mistakes that lose the game are warned about first', () => {
  it('closing coal on day one: a shortage is shown at least a week before the end, and then the danger of losing', () => {
    for (const run of losing(closeOnDayOne, 'shortage')) {
      expect(daysOfNotice(run, 'shortage')).toBeGreaterThanOrEqual(7);
      expect(daysOfNotice(run, 'defeat-shortage')).toBeGreaterThanOrEqual(1);
    }
  });

  it('closing coal without looking at the forecast: lost in the dry season or the cold winter, after the same warnings', () => {
    for (const run of losing(closeTooSoon, 'shortage')) {
      expect(run.challenge.hoursShort).toBeGreaterThan(0);
      expect(daysOfNotice(run, 'dry-season')).toBeGreaterThanOrEqual(365);
      expect(daysOfNotice(run, 'shortage')).toBeGreaterThanOrEqual(7);
      expect(daysOfNotice(run, 'defeat-shortage')).toBeGreaterThanOrEqual(1);
    }
  });

  it('spending every dollar: 30 days to get back above zero', () => {
    for (const run of losing(spendthrift, 'cash')) {
      // Cash was below zero more than once, so look at the warning of the last time.
      const notices = run.alerts.filter((alert) => alert.kind === 'negative-cash').map((alert) => (run.outcome!.hour - alert.hour) / DAY);
      expect(notices.some((days) => days >= 29 && days <= 31), `seed ${run.seed}: ${notices.join(', ')}`).toBe(true);
    }
  });

  it('gas instead of coal: more time than doing nothing, but still lost on carbon, with years of warning', () => {
    for (const run of losing(gasForCoal, 'carbon', SEEDS.slice(0, 5))) {
      expect(run.years).toBeGreaterThan(9);
      expect(daysOfNotice(run, 'carbon')).toBeGreaterThanOrEqual(365);
    }
  });
});
