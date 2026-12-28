// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameClientContext } from '../../../src/contract/client';
import { TECHNOLOGY_IDS } from '../../../src/contract/config';
import { createFakeClient, EXAMPLES, type FakeClient } from '../../../src/contract/fixtures';
import type { Snapshot } from '../../../src/contract/snapshot';
import { useUi } from '../../../src/contract/uiState';
import { ENTRIES } from '../../../src/ui/learn/entries';
import { GlossaryPanel, openGlossary, TipLayer, TutorialOverlay } from '../../../src/ui/learn';
import { SOURCES, technologyFigures } from '../../../src/ui/learn/figures';
import { seenTips, storedProgress, useLearn } from '../../../src/ui/learn/store';
import { TIPS } from '../../../src/ui/learn/tipList';

/** A new game: paused at midnight, only the dam and the coal plant. */
const start: Snapshot = {
  ...EXAMPLES.main, gameId: 'g1', hour: 0, speed: 0, date: { year: 1, month: 1, day: 1, hour: 0, season: 'winter' },
  weather: { ...EXAMPLES.main.weather, daylight: 0 }, alerts: [], cashUSD: 74_000_000,
  stations: EXAMPLES.main.stations.filter((item) => item.plotId === null).map((item) => ({ ...item, reservoir: item.reservoir && { ...item.reservoir, trend: 'steady' as const } })),
  plots: EXAMPLES.main.plots.map((plot) => ({ ...plot, occupant: null })),
};
const project = (technologyId: 'solar' | 'battery' | 'onshore_wind', plotId: string) => ({
  id: `p-${technologyId}`, technologyId, name: technologyId, plotId, units: 1, ratedMW: 20, startedAtHour: 0, opensAtHour: 8760, progress: 0,
});

let client: FakeClient;
beforeEach(() => {
  localStorage.clear();
  useUi.setState({ open: null, highlight: null, tutorial: 'off', settings: { ...useUi.getState().settings, showTips: true, detailedFigures: false } });
  useLearn.setState({ progress: null, seen: [], entryId: 'power-energy' });
  client = createFakeClient('main');
  client.setSnapshot(start);
});
afterEach(cleanup);

const mount = async (node = <TutorialOverlay />) => {
  const view = render(<GameClientContext.Provider value={client}>{node}</GameClientContext.Provider>);
  await act(async () => {});
  return view;
};
const change = (patch: Partial<Snapshot>) => act(async () => { client.setSnapshot({ ...client.getSnapshot()!, ...patch }); });
const ui = (run: () => void) => act(async () => { run(); });
const card = () => screen.getByRole('region', { name: 'Tutorial' });
const step = () => within(card()).getByText(/^Step \d of 8$/).textContent;
const begin = async () => { await mount(); await ui(() => useUi.getState().setTutorial('running')); };

describe('tutorial', () => {
  it('walks through all eight steps, each waiting for the real action', async () => {
    await begin();
    expect(step()).toBe('Step 1 of 8');
    expect(useUi.getState().highlight).toBe('dam');
    expect(within(card()).queryByRole('button', { name: /next|continue/i })).toBeNull();

    await ui(() => useUi.getState().go({ panel: 'station', assetId: 'dam' }));
    expect(step()).toBe('Step 2 of 8');
    expect(useUi.getState().highlight).toBe('south-meadow');
    await ui(() => useUi.getState().go({ panel: 'build', plotId: 'south-meadow' }));
    expect(useUi.getState().highlight).toBe('option-solar');
    const option = document.body.appendChild(document.createElement('button'));
    option.dataset.guide = 'option-solar';
    await ui(() => { fireEvent.click(option); });
    option.remove();
    expect(useUi.getState().highlight).toBe('build-confirm');
    expect(step()).toBe('Step 2 of 8');

    await change({ projects: [project('solar', 'south-meadow')] });
    expect(step()).toBe('Step 3 of 8');
    expect(card().textContent).toContain('Your solar farm is being built');
    expect(useUi.getState().highlight).toBe('speed-1');

    // Midnight at the start is not the evening the player is asked to watch.
    await change({ speed: 1 });
    expect(step()).toBe('Step 3 of 8');
    expect(useUi.getState().highlight).toBeNull();
    await change({ hour: 12, date: { ...start.date, hour: 12 }, weather: { ...start.weather, daylight: 1 } });
    expect(step()).toBe('Step 3 of 8');
    await change({ hour: 18, date: { ...start.date, hour: 18 }, weather: { ...start.weather, daylight: 0 } });
    expect(step()).toBe('Step 4 of 8');

    expect(useUi.getState().highlight).toBe('coal-plant');
    expect(card().textContent).toContain('Coal 30 MW');
    await ui(() => useUi.getState().go({ panel: 'station', assetId: 'coal-plant' }));
    expect(step()).toBe('Step 5 of 8');
    expect(card().textContent).toContain('A shortage is when');
    await ui(() => useUi.getState().go(null));
    expect(useUi.getState().highlight).toBe('town-edge');

    await change({ projects: [project('solar', 'south-meadow'), project('battery', 'town-edge')] });
    expect(step()).toBe('Step 6 of 8');
    expect(card().textContent).toContain('a bit under 4 hours');

    await change({ savingsTarget: { plotId: 'river-gorge', technologyId: 'hydro', units: 1, name: 'Dam at River Gorge', priceUSD: 1, reached: false } });
    expect(step()).toBe('Step 7 of 8');
    expect(useUi.getState().highlight).toBe('nav-money');

    await ui(() => useUi.getState().go({ panel: 'money' }));
    expect(step()).toBe('Step 8 of 8');
    expect(useUi.getState().highlight).toBe('nav-goals');
    expect(screen.queryByRole('button', { name: 'Finish tutorial' })).toBeNull();

    await ui(() => useUi.getState().go({ panel: 'goals' }));
    await ui(() => useUi.getState().go(null));
    await ui(() => { fireEvent.click(screen.getByRole('button', { name: 'Finish tutorial' })); });
    expect(screen.queryByRole('region', { name: 'Tutorial' })).toBeNull();
    expect(useUi.getState()).toMatchObject({ tutorial: 'off', highlight: null });
    expect(storedProgress('g1')?.status).toBe('done');
  });

  it('offers a savings target when the player cannot pay, and accepts it', async () => {
    await begin();
    await change({ cashUSD: 1_000_000 });
    await ui(() => useUi.getState().go({ panel: 'station', assetId: 'dam' }));
    expect(card().textContent).toContain('savings target');
    await change({ savingsTarget: { plotId: 'south-meadow', technologyId: 'solar', units: 1, name: 'Solar', priceUSD: 19e6, reached: false } });
    expect(step()).toBe('Step 3 of 8');
  });

  it('moves on when something was already done', async () => {
    await begin();
    await change({ projects: [project('solar', 'south-meadow')] });
    await ui(() => useUi.getState().go({ panel: 'station', assetId: 'dam' }));
    expect(step()).toBe('Step 3 of 8');
  });

  it('can be skipped, stays skipped after a reload, and replayed from the glossary', async () => {
    await begin();
    await ui(() => { fireEvent.click(screen.getByRole('button', { name: 'Skip tutorial' })); });
    expect(screen.queryByRole('region', { name: 'Tutorial' })).toBeNull();
    expect(useUi.getState()).toMatchObject({ tutorial: 'off', highlight: null });
    cleanup();
    await mount();
    expect(screen.queryByRole('region', { name: 'Tutorial' })).toBeNull();
    cleanup();

    await change({ projects: [project('solar', 'south-meadow')] });
    await mount(<><GlossaryPanel /><TutorialOverlay /></>);
    await ui(() => { fireEvent.click(screen.getByRole('button', { name: 'Play the tutorial again' })); });
    expect(step()).toBe('Step 1 of 8');
  });

  it('carries on at the same step after a page reload', async () => {
    await begin();
    await ui(() => useUi.getState().go({ panel: 'station', assetId: 'dam' }));
    cleanup();
    useUi.setState({ tutorial: 'off', open: null, highlight: null });
    useLearn.setState({ progress: null });
    await mount();
    expect(useUi.getState().tutorial).toBe('running');
    expect(step()).toBe('Step 2 of 8');
  });

  it('does not follow the player into another game', async () => {
    await begin();
    await change({ gameId: 'other', hour: 500 });
    expect(useUi.getState().tutorial).toBe('off');
    expect(screen.queryByRole('region', { name: 'Tutorial' })).toBeNull();
    expect(storedProgress('g1')?.status).toBe('running');
  });
});

describe('tips', () => {
  const night = { weather: { ...start.weather, daylight: 0 }, projects: [project('battery', 'town-edge')] };

  it('shows one at a time, each only once, even after a reload', async () => {
    await mount(<TipLayer />);
    expect(screen.queryByRole('complementary')).toBeNull();
    await change({ ...night, balance: { ...start.balance, surplusMW: 5 } });
    expect(screen.getAllByRole('complementary')).toHaveLength(1);
    expect(screen.getByRole('complementary').textContent).toContain('more power than the town');
    await ui(() => { fireEvent.click(screen.getByRole('button', { name: 'Got it' })); });
    expect(screen.getByRole('complementary').textContent).toContain('Building takes time');
    await ui(() => { fireEvent.click(screen.getByRole('button', { name: 'Got it' })); });
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(seenTips()).toEqual(['surplus', 'building']);
    cleanup();
    useLearn.setState({ seen: seenTips() });
    await mount(<TipLayer />);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('notices funding arriving', async () => {
    await mount(<TipLayer />);
    await change({ nextFunding: { ...start.nextFunding, hour: start.nextFunding.hour + 2000 } });
    expect(screen.getByRole('complementary').textContent).toContain('money has arrived');
  });

  it('stays away during the tutorial, a danger alert, or when switched off', async () => {
    useUi.setState({ tutorial: 'running' });
    await mount(<TipLayer />);
    await change({ balance: { ...start.balance, surplusMW: 5 } });
    expect(screen.queryByRole('complementary')).toBeNull();
    await ui(() => useUi.getState().setTutorial('off'));
    expect(screen.getByRole('complementary')).toBeTruthy();
    await change({ alerts: EXAMPLES.shortage.alerts });
    expect(screen.queryByRole('complementary')).toBeNull();
    await change({ alerts: [] });
    await ui(() => useUi.getState().setSetting('showTips', false));
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('opens the matching glossary entry, where it can be found again', async () => {
    await mount(<TipLayer />);
    await change({ balance: { ...start.balance, surplusMW: 5 } });
    await ui(() => { fireEvent.click(screen.getByRole('button', { name: 'Tell me more' })); });
    expect(useUi.getState().open).toEqual({ panel: 'glossary' });
    cleanup();
    await mount(<GlossaryPanel />);
    expect(screen.getByRole('button', { name: /^Surplus/ }).getAttribute('aria-expanded')).toBe('true');
  });
});

describe('glossary', () => {
  it('has an entry for every tip, every listed idea and every technology in the game', () => {
    const ids = ENTRIES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const tip of TIPS) expect(ids).toContain(tip.entryId);
    for (const id of ['power-energy', 'demand', 'dependable', 'output', 'carbon-budget', 'co2', 'funding', 'subsidy', 'battery', 'reservoir', 'dry-season', 'mothball', 'closing', 'shortage', 'forecast', 'surplus', 'site-rating']) expect(ids).toContain(id);
    for (const id of TECHNOLOGY_IDS.filter((item) => item !== 'offshore_wind')) expect(ids).toContain(id);
  });

  it('searches titles and text, and says when nothing matches', async () => {
    await mount(<GlossaryPanel />);
    const box = screen.getByRole('searchbox');
    await ui(() => { fireEvent.change(box, { target: { value: 'mwh' } }); });
    expect(screen.getByRole('button', { name: /^MW and MWh/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Mothball/ })).toBeNull();
    await ui(() => { fireEvent.change(box, { target: { value: 'zzzz' } }); });
    expect(screen.getByRole('status').textContent).toContain('No word matches');
  });

  it('shows a place on the map and closes', async () => {
    await mount(<GlossaryPanel />);
    await ui(() => openGlossary('reservoir'));
    await ui(() => { fireEvent.click(screen.getByRole('button', { name: 'Show on the map' })); });
    expect(useUi.getState()).toMatchObject({ open: null, highlight: 'dam' });
  });
});

describe('where our numbers come from', () => {
  it('covers every technology, with each figure labelled and sourced or assumed', async () => {
    await mount(<GlossaryPanel />);
    await ui(() => { fireEvent.click(screen.getByRole('button', { name: /^Where our numbers/ })); });
    expect(screen.queryByRole('region', { name: 'Solar' })).toBeNull();
    await ui(() => { fireEvent.click(screen.getByRole('button', { name: 'Show every figure' })); });
    const sections = screen.getAllByRole('region').filter((item) => item.classList.contains('card'));
    expect(sections).toHaveLength(TECHNOLOGY_IDS.length);
    for (const section of sections) {
      for (const row of within(section).getAllByRole('listitem')) expect(row.textContent).toMatch(/Reference data: .+\[R\d+\]|Game assumption/);
    }
    expect(document.body.textContent).toContain('35% subsidy');
    expect(document.body.textContent).toContain('Building times are halved');
    for (const source of Object.values(SOURCES)) expect(screen.getByRole('link', { name: source.name }).getAttribute('href')).toBe(source.url);
  });

  it('gives the reference value and the Elementary value', () => {
    const solar = technologyFigures().find((item) => item.id === 'solar')!;
    expect(solar.figures.find((item) => item.name.startsWith('Building cost'))).toMatchObject({ reference: '$30M', game: '$19M', sources: ['R1'] });
    expect(solar.figures.find((item) => item.name === 'Building time')).toMatchObject({ reference: '2 years', game: '1 year' });
  });

  it('shows the full table at once with detailed figures on', async () => {
    useUi.setState({ settings: { ...useUi.getState().settings, detailedFigures: true } });
    useLearn.setState({ entryId: 'sources' });
    await mount(<GlossaryPanel />);
    expect(screen.getByRole('region', { name: 'Solar' })).toBeTruthy();
  });
});
