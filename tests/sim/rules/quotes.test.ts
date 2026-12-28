import { describe, expect, it } from 'vitest';
import { BUILDABLE, type BuildableId } from '../../../src/contract/config';
import { ask, cfg, configWith, newGame, play, rich, send, YEAR } from './helpers';

const quote = (technologyId: BuildableId, plotId = 'south-meadow', units = 1, state = newGame(), config = cfg) => ask(state, config, { type: 'quote', plotId, technologyId, units });
const kinds = (technologyId: BuildableId, plotId: string, config = cfg) => quote(technologyId, plotId, 1, rich(newGame()), config).consequences.map((item) => item.kind);

describe('prices and times on South Meadow', () => {
  it.each([
    ['solar', 19.3, 12], ['onshore_wind', 34.6, 18.7], ['battery', 49.4, 6], ['hydro', 119.9, 27],
    ['gas_cc', 73.2, 18.7], ['coal', 276.7, 24.9], ['nuclear_smr', 2156.7, 40.5],
  ] as const)('%s costs about $%sM and takes about %s months', (id, millions, months) => {
    const { priceUSD, buildHours } = quote(id);
    expect(priceUSD / 1e6).toBeCloseTo(millions, 1);
    expect(buildHours / (YEAR / 12)).toBeCloseTo(months, 1);
  });

  it('shows the subsidy and the site extra apart, and they add up', () => {
    const solar = quote('solar');
    expect(solar.fullPriceUSD).toBe(29_680_000);
    expect(solar.siteExtraUSD).toBe(0);
    expect(solar.priceUSD + solar.subsidyUSD).toBe(solar.fullPriceUSD);
    const wind = quote('onshore_wind');
    expect(wind.siteExtraUSD).toBeCloseTo(51_360_000 * 0.15 * 0.25, 0);
    expect(wind.priceUSD + wind.subsidyUSD).toBe(wind.fullPriceUSD);
  });

  it('grows with the number of units and tells what to expect', () => {
    const two = quote('solar', 'south-meadow', 2);
    expect(two.priceUSD).toBe(2 * quote('solar').priceUSD);
    expect(two.ratedMW).toBe(40);
    expect(two.expectedMWhPerYear).toBeCloseTo(40 * 0.2 * YEAR);
    expect(quote('battery').energyMWh).toBe(200);
    expect(quote('gas_cc').expectedMWhPerYear).toBeNull();
    expect(quote('hydro', 'river-gorge').expectedMWhPerYear).toBe(210_000);
    expect(quote('hydro').expectedMWhPerYear).toBe(0);
  });
});

describe('what fits', () => {
  it('respects both the number of units and the MW of the plot', () => {
    expect(quote('solar').maxUnits).toBe(4);
    expect(quote('onshore_wind').maxUnits).toBe(2);
    expect(quote('solar', 'old-quarry').maxUnits).toBe(3);
    expect(quote('gas_cc').maxUnits).toBe(0);
  });
  it('lists all eight choices, with the reason for those that cannot be bought', () => {
    const { plot, options } = ask(newGame(), cfg, { type: 'plotOptions', plotId: 'south-meadow' });
    expect(plot.name).toBe('South Meadow');
    expect(options.map((option) => option.technologyId)).toEqual([...BUILDABLE]);
    expect(options.find((option) => option.technologyId === 'gas_cc')?.blocked).toMatchObject({ code: 'too_big', message: 'Needs room for 100 MW. South Meadow has room for 80 MW.' });
    const dam = options.find((option) => option.technologyId === 'hydro');
    expect(dam?.blocked?.code).toBe('too_expensive');
    expect(dam?.blocked?.message).toMatch(/^You need \$\d+M more\.$/);
    expect(options.find((option) => option.technologyId === 'solar')?.blocked).toBeNull();
  });
  it('never understates the money still needed', () => {
    const state = newGame();
    const { priceUSD } = quote('solar');
    state.money.cashUSD = priceUSD - 1_010_000;
    expect(quote('solar', 'south-meadow', 1, state).blocked).toMatchObject({ message: 'You need $1.1M more.', shortfallUSD: 1_010_000 });
    state.money.cashUSD = priceUSD;
    expect(quote('solar', 'south-meadow', 1, state).blocked).toBeNull();
  });
  it('says when a plot is in use, also during building', () => {
    const state = rich(newGame());
    send(state, { type: 'build', plotId: 'south-meadow', technologyId: 'solar', units: 1 });
    expect(quote('battery', 'south-meadow', 1, state).blocked?.code).toBe('occupied');
  });
});

describe('poor sites', () => {
  it('lists nothing for a good site', () => { expect(kinds('gas_cc', 'riverside-flats')).toEqual([]); });
  it('explains a gas plant beside homes and points to a better place', () => {
    const state = rich(newGame());
    const gas = quote('gas_cc', 'town-edge', 1, state);
    expect(gas.consequences.map((item) => item.kind)).toEqual(['price', 'time', 'water', 'neighbours']);
    expect(gas.consequences[0].text).toBe('$79M instead of $71M');
    expect(gas.consequences[1].text).toBe('1 year 8 months instead of 1 year 6 months');
    expect(gas.consequences[2].text).toContain('10%');
    expect(gas.betterPlot).toEqual({ plotId: 'riverside-flats', name: 'Riverside Flats', reason: 'It has cooling water and is away from homes, but it can flood.' });
    expect(gas.blocked).toBeNull();
  });
  it('says that a dam without a river makes nothing', () => {
    const dam = quote('hydro');
    expect(dam.siteText).toContain('No river');
    expect(dam.consequences.find((item) => item.kind === 'output')?.text).toContain('make nothing');
    expect(dam.betterPlot?.plotId).toBe('river-gorge');
  });
  it('warns about floods without a penalty', () => { expect(kinds('battery', 'riverside-flats')).toContain('flood'); });
  it('suggests only free plots with enough room', () => {
    const state = rich(newGame());
    expect(quote('hydro', 'south-meadow', 2, state).betterPlot).toBeNull();
    send(state, { type: 'build', plotId: 'river-gorge', technologyId: 'hydro', units: 1 });
    expect(quote('hydro', 'south-meadow', 1, state).betterPlot).toBeNull();
    expect(quote('nuclear_smr', 'forest-slope', 1, state).betterPlot).toBeNull();
  });
  it('shows only effects that are active at this level', () => {
    const none = configWith((copy) => { copy.difficulty.sitingSeverity = 0; });
    expect(kinds('gas_cc', 'town-edge', none)).toEqual([]);
    const college = configWith((copy) => { copy.difficulty.sitingSeverity = 1; });
    expect(quote('gas_cc', 'town-edge', 1, rich(newGame()), college).consequences.find((item) => item.kind === 'water')?.text).toContain('40%');
    expect(quote('gas_cc', 'town-edge', 1, rich(newGame()), college).siteExtraUSD).toBeCloseTo(108_600_000 * 0.5, 0);
  });
});

it('answering never changes the game', () => {
  const state = play(newGame(), 40 * 24, { byAsset: { 'coal-plant': 30 } });
  const before = structuredClone(state);
  for (const plot of cfg.plots) ask(state, cfg, { type: 'plotOptions', plotId: plot.id });
  for (const type of ['forecast', 'money', 'carbon', 'goals'] as const) ask(state, cfg, { type });
  for (const range of ['day', 'month', 'year', 'all'] as const) ask(state, cfg, { type: 'history', range });
  ask(state, cfg, { type: 'station', assetId: 'coal-plant' });
  expect(state).toEqual(before);
});
