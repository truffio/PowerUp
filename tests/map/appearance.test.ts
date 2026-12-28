import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../../src/contract/fixtures';
import type { Snapshot, StationView } from '../../src/contract/snapshot';
import { darkBuildings, labelFor, lookOf, movementOf, skyOf } from '../../src/map/appearance';
import { BUILDINGS } from '../../src/map/layout';

const change = (base: Snapshot, id: string, part: Partial<StationView>): Snapshot => ({ ...base, stations: base.stations.map((station) => (station.id === id ? { ...station, ...part } : station)) });
const label = (snapshot: Snapshot, id: string) => labelFor(lookOf(snapshot).labels, id)!;
const station = (snapshot: Snapshot, id: string) => lookOf(snapshot).stations.find((item) => item.id === id)!;

describe('labels', () => {
  it('covers every plot, both first stations and the town, with words that name them', () => {
    for (const snapshot of Object.values(EXAMPLES)) {
      const { labels } = lookOf(snapshot);
      expect(labels.map((item) => item.id).sort()).toEqual([...snapshot.plots.map((plot) => plot.id), 'dam', 'coal-plant', 'town'].sort());
      for (const item of labels) { expect(item.title).not.toBe(''); expect(item.name.startsWith(item.title)).toBe(true); }
    }
  });
  it('says what each place is and leads to its panel', () => {
    expect(label(EXAMPLES.main, 'coal-plant')).toMatchObject({ title: 'Coal plant', line: '30 MW', destination: { panel: 'station', assetId: 'coal-plant' } });
    expect(label(EXAMPLES.main, 'north-ridge')).toMatchObject({ title: 'North Ridge', line: 'Wind 12 of 30 MW', destination: { panel: 'station', assetId: 'a1' } });
    expect(label(EXAMPLES.main, 'river-gorge')).toMatchObject({ line: 'Free plot', destination: { panel: 'build', plotId: 'river-gorge' } });
    expect(label(EXAMPLES.main, 'town')).toMatchObject({ title: 'Town: 82 MW used', destination: { panel: 'plan' } });
    expect(lookOf(EXAMPLES.main).reservoir).toEqual({ share: 0.68, text: '68% full, falling' });
  });
  it('is found by plot, station or project ID', () => {
    const { labels } = lookOf(EXAMPLES.busy);
    expect(labelFor(labels, 'a1')?.id).toBe('north-ridge');
    expect(labelFor(labels, 'p1')?.id).toBe('south-meadow');
    expect(labelFor(labels, 'menu')).toBeNull();
  });
});

describe('stations', () => {
  it('turns turbines only while there is output, and says so', () => {
    expect(station(EXAMPLES.main, 'a1').turns).toBeGreaterThan(0);
    const still = change(EXAMPLES.main, 'a1', { outputMW: 0 });
    expect(station(still, 'a1').turns).toBe(0);
    expect(label(still, 'a1').name).toContain('standing still');
  });
  it('shows battery charge as a number and a level', () => {
    expect(label(EXAMPLES.busy, 'a2')).toMatchObject({ line: 'Battery 60% full', fill: 0.6, detail: '120 MWh, charging 8 MW' });
    const empty = change(EXAMPLES.busy, 'a2', { battery: { storedMWh: 0, capacityMWh: 200, mode: 'idle', chargingMW: 0 } });
    expect(label(empty, 'a2')).toMatchObject({ line: 'Battery 0% full', fill: 0, detail: '0 MWh, empty' });
    expect(station(empty, 'a2').charge).toBe(0);
  });
  it('makes coal smoke in proportion to output and none when paused', () => {
    expect(station(EXAMPLES.main, 'coal-plant').plume).toEqual({ kind: 'smoke', amount: 0.3 });
    expect(station(change(EXAMPLES.main, 'coal-plant', { outputMW: 100 }), 'coal-plant').plume?.amount).toBe(1);
    expect(station(EXAMPLES.shortage, 'coal-plant')).toMatchObject({ plume: null, asleep: true });
  });
  it('gives nuclear stations vapour, not smoke', () => {
    const nuclear = change(EXAMPLES.main, 'a1', { technologyId: 'nuclear_smr' });
    expect(station(nuclear, 'a1').plume?.kind).toBe('vapour');
    expect(label(nuclear, 'a1').name).toContain('not smoke');
  });
  it('labels paused, restarting and closed stations with a word and a symbol', () => {
    expect(label(EXAMPLES.shortage, 'coal-plant')).toMatchObject({ line: 'Paused, 0 MW', symbol: '❚❚' });
    expect(label(change(EXAMPLES.main, 'coal-plant', { status: 'reactivating', reactivatesAtHour: 24 }), 'coal-plant')).toMatchObject({ line: 'Starting again', detail: 'Ready 2 Jan' });
    expect(label(change(EXAMPLES.main, 'coal-plant', { status: 'retired' }), 'coal-plant').line).toBe('Closed for good');
  });
  it('frees the plot of a station that is closed for good', () => {
    const closed = change(EXAMPLES.main, 'a1', { status: 'retired' });
    const look = lookOf({ ...closed, plots: closed.plots.map((plot) => ({ ...plot, occupant: null })) });
    expect(look.stations.map((item) => item.id)).toEqual(['dam', 'coal-plant']);
    expect(labelFor(look.labels, 'north-ridge')?.line).toBe('Free plot');
  });
});

describe('construction', () => {
  it('shows progress as a percentage, an opening date and a stage', () => {
    expect(label(EXAMPLES.busy, 'south-meadow')).toMatchObject({ kind: 'project', line: 'Solar: 50% built', detail: 'Opens 13 April, Year 3', fill: 0.5 });
    const at = (progress: number) => lookOf({ ...EXAMPLES.busy, projects: [{ ...EXAMPLES.busy.projects[0], progress }] });
    expect([0, 0.3, 0.6, 0.9, 1].map((progress) => at(progress).projects[0].stage)).toEqual([0, 1, 2, 3, 3]);
    expect(labelFor(at(0.999).labels, 'p1')?.line).toBe('Solar: 99% built');
  });
});

describe('shortage', () => {
  it('names the shortage with a symbol and darkens part of the town', () => {
    const look = lookOf(EXAMPLES.shortage);
    expect(labelFor(look.labels, 'town')).toMatchObject({ title: 'Town: 14 MW short', symbol: '⚠', urgent: true });
    expect(look.dark).toHaveLength(Math.round(BUILDINGS.length * 14 / 96));
    expect(lookOf(EXAMPLES.main).dark).toEqual([]);
  });
  it('is in proportion: at least one building, at most all, and only ever more', () => {
    expect(darkBuildings(0.5, 100)).toHaveLength(1);
    expect(darkBuildings(1e-9, 100)).toHaveLength(0);
    expect(darkBuildings(100, 100)).toHaveLength(BUILDINGS.length);
    expect(darkBuildings(60, 100).slice(0, darkBuildings(30, 100).length)).toEqual(darkBuildings(30, 100));
  });
});

describe('sky and movement', () => {
  it('lights lamps at night, not by day, and adds clouds with the weather', () => {
    const { date, weather } = EXAMPLES.main;
    const [noon, night] = [1, 0].map((daylight) => skyOf({ date, weather: { ...weather, daylight, sky: 'clear' } }));
    expect(noon).toMatchObject({ night: 0, lamps: 0, tint: 0xffffff });
    expect(night).toMatchObject({ night: 1, lamps: 1 });
    expect(skyOf({ date, weather: { ...weather, sky: 'overcast' } }).cloud).toBeGreaterThan(noon.cloud);
  });
  it('less movement stops decoration, but working stations still move', () => {
    expect(movementOf({ lessMovement: false })).toEqual({ decoration: true, working: 1 });
    const less = movementOf({ lessMovement: true });
    expect(less.decoration).toBe(false);
    expect(less.working).toBeGreaterThan(0);
    expect(less.working).toBeLessThan(1);
  });
});
