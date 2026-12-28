import { describe, expect, it } from 'vitest';
import type { BuildableId } from '../../src/contract/config';
import { cfg, playAll, SEEDS, wins, type Run, type Strategy } from './player';

const event = cfg.stressEvent;
/** "All or nearly all" of the weather patterns. */
const NEARLY_ALL = SEEDS.length - 1;

export const builtTechnologies = (runs: Run[]): Set<BuildableId> =>
  new Set(runs.flatMap((run) => run.commands.flatMap(({ command }) => (command.type === 'build' ? [command.technologyId] : []))));

/** Plays all weather patterns once and checks what must hold for a sensible plan. `without` proves a technology is optional. */
export function describeWinner(strategy: Strategy, without: BuildableId[]): void {
  describe(strategy.name, () => {
    const runs = playAll(strategy);

    it('wins in all or nearly all weather patterns, in 3 to 12 years', () => {
      expect(wins(runs).length).toBeGreaterThanOrEqual(NEARLY_ALL);
      for (const run of wins(runs)) {
        expect(run.years).toBeGreaterThan(3);
        expect(run.years).toBeLessThan(12);
      }
    });

    it(`does not need ${without.join(', ')}`, () => {
      const built = builtTechnologies(wins(runs));
      for (const technology of without) expect(built).not.toContain(technology);
    });

    it('is warned a year ahead and passes the dry season and cold winter without a severe shortage', () => {
      for (const { alerts, challenge, seed } of runs) {
        expect(challenge.demandMWh, `seed ${seed} reached the challenge`).toBeGreaterThan(0);
        const first = alerts.find((alert) => alert.kind === 'dry-season');
        expect(first?.hour).toBeLessThanOrEqual(((event.dryStart.year - 2) * 365 + 151) * 24);
        expect(challenge.worst30DayShare).toBeGreaterThan(cfg.rules.warnings.servedShareBelow);
        expect(1 - challenge.unservedMWh / challenge.demandMWh).toBeGreaterThanOrEqual(cfg.difficulty.reliabilityTarget);
      }
    });
  });
}
