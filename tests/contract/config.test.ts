/* eslint-disable @typescript-eslint/no-explicit-any -- damaging typed data on purpose */
import { describe, expect, it } from 'vitest';
import { buildGameConfig, loadGameConfig, RAW_CONFIG, type RawConfig } from '../../src/contract/config';

function changed(edit: (raw: Record<keyof RawConfig, never>) => void): RawConfig {
  const copy = structuredClone(RAW_CONFIG);
  edit(copy as Record<keyof RawConfig, never>);
  return copy;
}

describe('configuration', () => {
  it('loads the agreed Alpine values', () => {
    const cfg = loadGameConfig();
    expect(cfg.initialCashUSD).toBe(60_000_000);
    expect(cfg.carbonBudgetTonnes).toBe(2_100_000);
    expect(cfg.plots).toHaveLength(8);
    expect(cfg.technologies.hydro.unitMW).toBe(50);
    expect(cfg.technologies.legacy_coal.variableUSDPerMWh).toBeCloseTo(30.6, 2);
    expect(cfg.technologies.gas_cc.variableUSDPerMWh).toBeCloseTo(27.46, 2);
  });

  it.each([
    ['a negative price', (raw: any) => { raw.technologies.technologies[0].overnightUSDPerKW = -1; }],
    ['a missing hour in a profile', (raw: any) => { raw.scenarioData.demand.hourlyProfile.residential.pop(); }],
    ['an unknown technology', (raw: any) => { raw.scenarios.scenarios[0].initialAssets[0].technology = 'magic'; }],
    ['an unknown scenario', (raw: any) => { raw.scenarioData.scenarioId = 'moon'; }],
    ['a plot listed twice', (raw: any) => { raw.scenarioData.plots.push(raw.scenarioData.plots[0]); }],
    ['a technology listed twice', (raw: any) => { raw.technologies.technologies.push(raw.technologies.technologies[0]); }],
    ['a missing technology', (raw: any) => { raw.technologies.technologies.shift(); }],
    ['a missing site rating', (raw: any) => { delete raw.scenarioData.plots[0].siteRating.solar; }],
  ])('refuses %s', (_name, edit) => {
    expect(() => buildGameConfig(changed(edit))).toThrow();
  });

  it('refuses a level without starting values', () => {
    expect(() => buildGameConfig(RAW_CONFIG, 'college')).toThrow(/starting values/);
  });
});
