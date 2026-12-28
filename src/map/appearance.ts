import type { TechnologyId } from '../contract/config';
import type { ProjectView, Season, Snapshot, StationView } from '../contract/snapshot';
import type { Destination } from '../contract/state';
import type { Settings } from '../contract/uiState';
import { longDate, monthName, mw, mwh, percent, shortDate, SOURCE_NAMES } from '../ui/common/format';
import { BLACKOUT_ORDER, COAL, DAM, PLOTS, TOWN, type Place } from './layout';
import { tr, wordTable } from '../contract/language';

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
const TRENDS = wordTable({ rising: 'rising', falling: 'falling', steady: 'steady' }, { rising: 'en hausse', falling: 'en baisse', steady: 'stable' });
const reservoirWords = (reservoir: NonNullable<StationView['reservoir']>): string => tr(`${percent(reservoir.share)} full, ${TRENDS[reservoir.trend]}`, `rempli à ${percent(reservoir.share)}, ${TRENDS[reservoir.trend]}`);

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
  let line = plotName === null ? mw(station.outputMW) : tr(`${source} ${Math.round(station.outputMW)} of ${mw(station.ratedMW)}`, `${source} ${Math.round(station.outputMW)} sur ${mw(station.ratedMW)}`);
  let [detail, symbol, fill]: [string | null, string | null, number | null] = [null, null, null];
  const extra: string[] = [];
  if (station.battery) {
    const { storedMWh, capacityMWh, mode, chargingMW } = station.battery;
    fill = clamp(storedMWh / Math.max(1, capacityMWh));
    line = tr(`Battery ${percent(fill)} full`, `Batterie à ${percent(fill)}`);
    const doing = mode === 'charging' ? tr(`charging ${mw(chargingMW)}`, `en charge ${mw(chargingMW)}`) : mode === 'supplying' ? tr(`giving ${mw(station.outputMW)}`, `fournit ${mw(station.outputMW)}`)
      : fill < 0.005 ? tr('empty', 'vide') : tr('waiting', 'en attente');
    detail = `${mwh(storedMWh)}, ${doing}`;
  } else if (station.reservoir && plotName !== null) detail = tr(`Water ${reservoirWords(station.reservoir)}`, `Réservoir ${reservoirWords(station.reservoir)}`);
  if (station.status === 'mothballed') { [line, symbol] = [named(plotName === null ? tr('Paused, 0 MW', 'En pause, 0 MW') : tr('paused, 0 MW', 'en pause, 0 MW')), '❚❚']; }
  else if (station.status === 'reactivating') {
    [line, symbol] = [named(plotName === null ? tr('Starting again', 'Redémarrage') : tr('starting again', 'redémarre')), '↻'];
    if (station.reactivatesAtHour !== null) detail = tr(`Ready ${shortDate(station.reactivatesAtHour)}`, `Prêt le ${shortDate(station.reactivatesAtHour)}`);
  } else if (station.status === 'retired') { [line, symbol, detail, fill] = [named(plotName === null ? tr('Closed for good', 'Fermeture définitive') : tr('closed for good', 'hors service')), '✕', null, null]; }
  else if (station.retiresAtHour !== null) detail = tr(`Closes ${monthName(station.retiresAtHour)}`, `Ferme en ${monthName(station.retiresAtHour)}`);
  else if (isWind(station.technologyId)) extra.push(station.outputMW > 0 ? tr('The turbines are turning.', 'Les éoliennes tournent.') : tr('The turbines are standing still.', "Les éoliennes sont à l'arrêt."));
  else if (station.technologyId === 'nuclear_smr' && station.outputMW > 0) extra.push(tr('The white cloud is water vapour, not smoke.', "Le nuage blanc est de la vapeur d'eau, pas de la fumée."));
  else if (station.reservoir && plotName === null) extra.push(tr(`Reservoir ${reservoirWords(station.reservoir)}.`, `Réservoir ${reservoirWords(station.reservoir)}.`));
  const title = plotName ?? station.name;
  return {
    id: station.plotId ?? station.id, kind: 'station', place, destination: { panel: 'station', assetId: station.id }, title, line, detail, symbol, fill, urgent: false,
    name: [`${title}, ${line}${detail ? `, ${detail}` : ''}.`, ...extra, tr('See this station.', 'Voir cette centrale.')].join(' '),
  };
}

function projectLabel(project: ProjectView, plotName: string): Label | null {
  const place = PLOTS[project.plotId];
  if (!place) return null;
  // Never says 100% before it opens.
  const done = Math.min(99, Math.floor(clamp(project.progress) * 100));
  const line = tr(`${SOURCE_NAMES[project.technologyId]}: ${done}% built`, `${SOURCE_NAMES[project.technologyId]} : ${done} % construit`);
  const detail = tr(`Opens ${longDate(project.opensAtHour)}`, `Prêt le ${longDate(project.opensAtHour)}`);
  return {
    id: project.plotId, kind: 'project', place, destination: { panel: 'project', projectId: project.id }, title: plotName, line, detail, symbol: null, fill: clamp(project.progress), urgent: false,
    name: tr(`${plotName}, ${line}, ${detail}. See this project.`, `${plotName}, ${line}, ${detail}. Voir ce projet.`),
  };
}

function townLabel({ balance }: Snapshot): Label {
  const short = balance.shortMW > SMALLEST_SHORTAGE;
  const dark = balance.suppliedMW > SMALLEST_SHORTAGE ? tr('Some buildings are dark', 'Des bâtiments sont dans le noir') : tr('All buildings are dark', 'Tout est dans le noir');
  const line = short ? tr(`${balance.shortMW < 0.5 ? 'Less than 1 MW' : mw(balance.shortMW)} short`, `il manque ${balance.shortMW < 0.5 ? 'moins de 1 MW' : mw(balance.shortMW)}`) : tr(`${mw(balance.demandMW)} used`, `${mw(balance.demandMW)} utilisés`);
  return {
    id: 'town', kind: 'town', place: TOWN, destination: { panel: 'plan' }, title: tr(`Town: ${line}`, `Ville : ${line}`), line: short ? dark : '', detail: null, symbol: short ? '⚠' : null, fill: null, urgent: short,
    name: `${tr('Town: ', 'Ville : ')}${line}. ${short ? `${dark}. ` : ''}${tr('See the plan and history.', "Voir le plan et l'historique.")}`,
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

const FRENCH_WEATHER = {
  winter: 'hiver', spring: 'printemps', summer: 'été', autumn: 'automne', clear: 'ciel clair', cloudy: 'ciel nuageux', overcast: 'ciel couvert', calm: 'pas de vent', light: 'vent léger', strong: 'vent fort',
};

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
      id: plot.id, kind: 'free', place, destination: { panel: 'build', plotId: plot.id }, title: plot.name, line: tr('Free plot', 'Terrain libre'), detail: null, symbol: null, fill: null, urgent: false,
      name: tr(`${plot.name}, Free plot. ${plot.note}. Choose what to build here.`, `${plot.name}, Terrain libre. ${plot.note}. Choisir quoi construire ici.`),
    } : null);
  }
  // A closed station that has left its plot is gone; the old coal plant stays as an empty shell.
  const standing = stations.filter((station) => station.plotId === null || plots.some((plot) => plot.occupant?.id === station.id));
  const reservoir = stations.find((station) => station.plotId === null && station.reservoir)?.reservoir ?? null;
  const time = weather.daylight <= 0.02 ? tr('Night', 'Nuit') : weather.daylight < 0.35 ? tr('Low sun', 'Soleil bas') : tr('Daytime', 'Jour');
  return {
    labels: labels.filter((label) => label !== null),
    stations: standing.map(lookOfStation).filter((look) => look !== null),
    projects: projects.flatMap((project) => PLOTS[project.plotId] ? [{ id: project.id, place: PLOTS[project.plotId], stage: Math.min(3, Math.floor(clamp(project.progress) * 4)) as 0 | 1 | 2 | 3 }] : []),
    sky: skyOf(snapshot),
    dark: darkBuildings(balance.shortMW, balance.demandMW),
    reservoir: reservoir && { share: clamp(reservoir.share), text: reservoirWords(reservoir) },
    weather: tr(`${time}, ${date.season}, ${weather.sky} sky, ${weather.wind} wind${weather.dry ? ', dry season' : ''}${weather.cold ? ', very cold' : ''}.`,
      `${time}, ${FRENCH_WEATHER[date.season]}, ${FRENCH_WEATHER[weather.sky]}, ${FRENCH_WEATHER[weather.wind]}${weather.dry ? ', saison sèche' : ''}${weather.cold ? ', très froid' : ''}.`),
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
