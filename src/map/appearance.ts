import type { TechnologyId } from '../contract/config';
import type { ProjectView, Season, Snapshot, StationView } from '../contract/snapshot';
import type { Destination } from '../contract/state';
import type { Settings } from '../contract/uiState';
import { longDate, monthName, mw, mwh, percent, shortDate, SOURCE_NAMES } from '../ui/common/format';
import { BLACKOUT_ORDER, COAL, DAM, PLOTS, TOWN, type Place } from './layout';

/** Turns the facts in a snapshot into what the map shows. No drawing here, so it can be tested. */
export interface Label {
  /** Plot ID, or the station's own ID when it stands on no plot, or `town`. */
  id: string;
  kind: 'free' | 'station' | 'project' | 'town';
  place: Place;
  destination: Destination;
  title: string;
  line: string;
  detail: string | null;
  symbol: string | null;
  /** Bar from 0 to 1, always next to the same figure in words. */
  fill: number | null;
  urgent: boolean;
  /** Full name for screen readers; starts with the words on the label. */
  name: string;
}

export type Plume = 'smoke' | 'exhaust' | 'vapour';
export interface StationLook {
  id: string; place: Place; technologyId: TechnologyId; units: number;
  /** Share of full power, 0 to 1. */
  share: number;
  working: boolean;
  /** Paused, starting again or closed for good. */
  asleep: boolean;
  closed: boolean;
  /** Turns per second; 0 is standing still. */
  turns: number;
  plume: { kind: Plume; amount: number } | null;
  /** 0 to 1, or null when it is not a battery or a dam. */
  charge: number | null;
  water: number | null;
}
export interface ProjectLook { id: string; place: Place; stage: 0 | 1 | 2 | 3 }
export interface SkyLook { season: Season; night: number; cloud: number; windSpeed: number; tint: number; lamps: number }
export interface MapLook {
  labels: Label[]; stations: StationLook[]; projects: ProjectLook[]; sky: SkyLook;
  /** Numbers of the buildings without electricity. */
  dark: number[];
  /** Water in the valley's reservoir from 0 to 1, and its words. */
  reservoir: { share: number; text: string } | null;
  /** The weather in words, for screen readers. */
  weather: string;
}

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
/** Smaller amounts are left-overs of the arithmetic, not a shortage. */
const SMALLEST_SHORTAGE = 0.01;

export function placeOfStation(station: Pick<StationView, 'plotId' | 'technologyId'>): Place | null {
  if (station.plotId !== null) return PLOTS[station.plotId] ?? null;
  return station.technologyId === 'hydro' ? DAM : station.technologyId === 'legacy_coal' ? COAL : null;
}

const isAsleep = (station: StationView): boolean => station.status !== 'operating';
const isWind = (id: TechnologyId): boolean => id === 'onshore_wind' || id === 'offshore_wind';
const reservoirWords = (reservoir: NonNullable<StationView['reservoir']>): string => `${percent(reservoir.share)} full, ${reservoir.trend}`;

function plumeOf(station: StationView, share: number): StationLook['plume'] {
  if (share <= 0) return null;
  switch (station.technologyId) {
    case 'legacy_coal': case 'coal': return { kind: 'smoke', amount: share };
    case 'gas_cc': case 'gas_peaker': return { kind: 'exhaust', amount: share * 0.5 };
    case 'nuclear_smr': return { kind: 'vapour', amount: share };
    default: return null;
  }
}

export function lookOfStation(station: StationView): StationLook | null {
  const place = placeOfStation(station);
  if (!place) return null;
  const asleep = isAsleep(station);
  const share = asleep || station.ratedMW <= 0 ? 0 : clamp(station.outputMW / station.ratedMW);
  return {
    id: station.id, place, technologyId: station.technologyId, units: station.units, share, asleep, closed: station.status === 'retired',
    working: share > 0 || (!asleep && station.battery?.mode === 'charging'),
    turns: isWind(station.technologyId) && share > 0 ? 0.08 + share * 0.32 : 0,
    plume: plumeOf(station, share),
    charge: station.battery ? clamp(station.battery.storedMWh / Math.max(1, station.battery.capacityMWh)) : null,
    water: station.reservoir ? clamp(station.reservoir.share) : null,
  };
}

function stationLabel(station: StationView, plotName: string | null): Label | null {
  const place = placeOfStation(station);
  if (!place) return null;
  const source = SOURCE_NAMES[station.technologyId];
  const named = (text: string): string => (plotName === null ? text : `${source} ${text}`);
  let line = plotName === null ? mw(station.outputMW) : `${source} ${Math.round(station.outputMW)} of ${mw(station.ratedMW)}`;
  let [detail, symbol, fill]: [string | null, string | null, number | null] = [null, null, null];
  const extra: string[] = [];
  if (station.battery) {
    const { storedMWh, capacityMWh, mode, chargingMW } = station.battery;
    fill = clamp(storedMWh / Math.max(1, capacityMWh));
    line = `Battery ${percent(fill)} full`;
    detail = `${mwh(storedMWh)}, ${mode === 'charging' ? `charging ${mw(chargingMW)}` : mode === 'supplying' ? `giving ${mw(station.outputMW)}` : fill < 0.005 ? 'empty' : 'waiting'}`;
  } else if (station.reservoir && plotName !== null) detail = `Water ${reservoirWords(station.reservoir)}`;
  if (station.status === 'mothballed') { [line, symbol] = [named(plotName === null ? 'Paused, 0 MW' : 'paused, 0 MW'), '❚❚']; }
  else if (station.status === 'reactivating') {
    [line, symbol] = [named(plotName === null ? 'Starting again' : 'starting again'), '↻'];
    if (station.reactivatesAtHour !== null) detail = `Ready ${shortDate(station.reactivatesAtHour)}`;
  } else if (station.status === 'retired') { [line, symbol, detail, fill] = [named(plotName === null ? 'Closed for good' : 'closed for good'), '✕', null, null]; }
  else if (station.retiresAtHour !== null) detail = `Closes ${monthName(station.retiresAtHour)}`;
  else if (isWind(station.technologyId)) extra.push(station.outputMW > 0 ? 'The turbines are turning.' : 'The turbines are standing still.');
  else if (station.technologyId === 'nuclear_smr' && station.outputMW > 0) extra.push('The white cloud is water vapour, not smoke.');
  else if (station.reservoir && plotName === null) extra.push(`Reservoir ${reservoirWords(station.reservoir)}.`);
  const title = plotName ?? station.name;
  return {
    id: station.plotId ?? station.id, kind: 'station', place, destination: { panel: 'station', assetId: station.id }, title, line, detail, symbol, fill, urgent: false,
    name: [`${title}, ${line}${detail ? `, ${detail}` : ''}.`, ...extra, 'See this station.'].join(' '),
  };
}

function projectLabel(project: ProjectView, plotName: string): Label | null {
  const place = PLOTS[project.plotId];
  if (!place) return null;
  // Never says 100% before it opens.
  const done = Math.min(99, Math.floor(clamp(project.progress) * 100));
  const line = `${SOURCE_NAMES[project.technologyId]}: ${done}% built`;
  const detail = `Opens ${longDate(project.opensAtHour)}`;
  return {
    id: project.plotId, kind: 'project', place, destination: { panel: 'project', projectId: project.id }, title: plotName, line, detail, symbol: null, fill: clamp(project.progress), urgent: false,
    name: `${plotName}, ${line}, ${detail}. See this project.`,
  };
}

function townLabel({ balance }: Snapshot): Label {
  const short = balance.shortMW > SMALLEST_SHORTAGE;
  const dark = balance.suppliedMW > SMALLEST_SHORTAGE ? 'Some buildings are dark' : 'All buildings are dark';
  const line = short ? `${balance.shortMW < 0.5 ? 'Less than 1 MW' : mw(balance.shortMW)} short` : `${mw(balance.demandMW)} used`;
  return {
    id: 'town', kind: 'town', place: TOWN, destination: { panel: 'plan' }, title: `Town: ${line}`, line: short ? dark : '', detail: null, symbol: short ? '⚠' : null, fill: null, urgent: short,
    name: `Town: ${line}. ${short ? `${dark}. ` : ''}See the plan and history.`,
  };
}

/** Buildings without electricity, in proportion to the shortage. A real shortage always darkens at least one. */
export function darkBuildings(shortMW: number, demandMW: number): number[] {
  if (shortMW <= SMALLEST_SHORTAGE || demandMW <= 0) return [];
  const count = Math.max(1, Math.round(clamp(shortMW / demandMW) * BLACKOUT_ORDER.length));
  return BLACKOUT_ORDER.slice(0, count);
}

const blend = (from: number, to: number, share: number): number => [16, 8, 0].reduce((sum, shift) => {
  const [a, b] = [(from >> shift) & 255, (to >> shift) & 255];
  return sum | (Math.round(a + (b - a) * share) << shift);
}, 0);

const CLOUD = { clear: 0.15, cloudy: 0.55, overcast: 1 } as const;
const WIND = { calm: 0.15, light: 0.5, strong: 1.3 } as const;

export function skyOf({ weather, date }: Pick<Snapshot, 'weather' | 'date'>): SkyLook {
  // Even a dull winter noon is day, so only a low sun counts as dusk.
  const night = 1 - clamp(weather.daylight / 0.4);
  // Daylight, then a warm dusk, then blue night. The colour is multiplied over the valley.
  const light = night < 0.5 ? blend(0xffffff, 0xffe9cf, night * 2) : night < 0.8 ? blend(0xffe9cf, 0xb99fb4, (night - 0.5) / 0.3) : blend(0xb99fb4, 0x43508c, (night - 0.8) / 0.2);
  const cloud = CLOUD[weather.sky];
  const grey = weather.sky === 'overcast' ? 0.5 : weather.sky === 'cloudy' ? 0.15 : 0;
  return { season: date.season, night, cloud, windSpeed: WIND[weather.wind], tint: blend(light, blend(0x000000, light, 0.78), grey), lamps: clamp((night - 0.35) / 0.4) };
}

export function lookOf(snapshot: Snapshot): MapLook {
  const { stations, projects, plots, balance, weather, date } = snapshot;
  const labels: (Label | null)[] = stations.filter((station) => station.plotId === null).map((station) => stationLabel(station, null));
  labels.push(townLabel(snapshot));
  for (const plot of plots) {
    const { occupant } = plot;
    const station = occupant?.kind === 'station' ? stations.find((item) => item.id === occupant.id) : undefined;
    const project = occupant?.kind === 'project' ? projects.find((item) => item.id === occupant.id) : undefined;
    const place = PLOTS[plot.id];
    labels.push(station ? stationLabel(station, plot.name) : project ? projectLabel(project, plot.name) : place ? {
      id: plot.id, kind: 'free', place, destination: { panel: 'build', plotId: plot.id }, title: plot.name, line: 'Free plot', detail: null, symbol: null, fill: null, urgent: false,
      name: `${plot.name}, Free plot. ${plot.note}. Choose what to build here.`,
    } : null);
  }
  // A closed station that has left its plot is gone; the old coal plant stays as an empty shell.
  const standing = stations.filter((station) => station.plotId === null || plots.some((plot) => plot.occupant?.id === station.id));
  const reservoir = stations.find((station) => station.plotId === null && station.reservoir)?.reservoir ?? null;
  const time = weather.daylight <= 0.02 ? 'Night' : weather.daylight < 0.35 ? 'Low sun' : 'Daytime';
  return {
    labels: labels.filter((label) => label !== null),
    stations: standing.map(lookOfStation).filter((look) => look !== null),
    projects: projects.flatMap((project) => PLOTS[project.plotId] ? [{ id: project.id, place: PLOTS[project.plotId], stage: Math.min(3, Math.floor(clamp(project.progress) * 4)) as 0 | 1 | 2 | 3 }] : []),
    sky: skyOf(snapshot),
    dark: darkBuildings(balance.shortMW, balance.demandMW),
    reservoir: reservoir && { share: clamp(reservoir.share), text: reservoirWords(reservoir) },
    weather: `${time}, ${date.season}, ${weather.sky} sky, ${weather.wind} wind${weather.dry ? ', dry season' : ''}${weather.cold ? ', very cold' : ''}.`,
  };
}

/** Finds the label for a plot, station or project ID, or `town`. */
export function labelFor(labels: readonly Label[], id: string | null): Label | null {
  if (id === null) return null;
  return labels.find(({ id: own, destination }) => own === id || (destination.panel === 'station' && destination.assetId === id) || (destination.panel === 'project' && destination.projectId === id)) ?? null;
}
/** The plot, station or project that the open panel is about. */
export function idOf(open: Destination | null): string | null {
  return open?.panel === 'build' ? open.plotId : open?.panel === 'station' ? open.assetId : open?.panel === 'project' ? open.projectId : null;
}

export interface Movement {
  /** Clouds, river, pulsing ring and gliding camera. */
  decoration: boolean;
  /** Turning blades and rising smoke say that a station is running, so they never stop; they only slow down. */
  working: number;
}
export const movementOf = ({ lessMovement }: Pick<Settings, 'lessMovement'>): Movement => ({ decoration: !lessMovement, working: lessMovement ? 0.4 : 1 });
