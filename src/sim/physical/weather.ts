import type { GameConfig, PlotConfig } from '../../contract/config';
import type { GameState, WeatherState } from '../../contract/state';
import { dateOf, HOURS_PER_DAY, HOURS_PER_YEAR, MONTH_DAYS } from '../calendar';
import { nextNormal, nextRandom, streamSeed } from '../random';
import { inDrySeason } from './demand';

/** Mild day-to-day changes, as agreed for Elementary. These are game assumptions. */
const WIND_SPREAD = 0.36;
const LEAST_WIND = 0.05;
/** Each site's own daily change on top of the regional wind, at most this much either way. */
const LOCAL_WIND = 0.15;
const CLOUD_SPREAD = 0.25;
const DEMAND_SPREAD = 0.02;
const DEMAND_LIMIT = 0.05;
const DEMAND_PERSISTENCE = 0.6;
/** Share of sunlight lost under a fully overcast sky. */
const CLOUD_LOSS = 0.6;
const MEAN_CLOUDINESS = 0.5;
/** Same limit as "clear" sky on screen. */
const CLEAR_SKY = 0.35;
/** Hours a change in the wind needs to pass over one site. Sites start up to 6 hours apart. */
const WIND_CHANGE_HOURS = 18;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const smooth = (value: number): number => { const x = clamp(value, 0, 1); return x * x * (3 - 2 * x); };

const windFrom = (memory: number): number => Math.max(LEAST_WIND, 1 + WIND_SPREAD * memory);
const cloudFrom = (memory: number): number => clamp(MEAN_CLOUDINESS + CLOUD_SPREAD * memory, 0, 1);
const demandFrom = (memory: number): number => clamp(1 + DEMAND_SPREAD * memory, 1 - DEMAND_LIMIT, 1 + DEMAND_LIMIT);

/** Moves one daily random process on. Its long-run spread stays 1 whatever the persistence. */
function nextMemory(state: GameState, stream: 'wind' | 'cloud' | 'demand', persistence: number): number {
  const draw = nextNormal(state.rng[stream]);
  state.rng[stream] = draw.state;
  const next = persistence * state.weather.memory[stream] + Math.sqrt(1 - persistence * persistence) * draw.value;
  state.weather.memory[stream] = next;
  return next;
}

/** The weather of the first day. */
export function createWeather(cfg: GameConfig, seed: number): { weather: WeatherState; rng: GameState['rng'] } {
  const windNow = nextNormal(streamSeed(seed, 1));
  const cloud = nextNormal(streamSeed(seed, 2));
  const demand = nextNormal(streamSeed(seed, 3));
  const windNext = nextNormal(windNow.state);
  const keep = cfg.weather.windDailyPersistence;
  const windMemory = keep * windNow.value + Math.sqrt(1 - keep * keep) * windNext.value;
  return {
    weather: {
      windToday: windFrom(windNow.value), windTomorrow: windFrom(windMemory),
      cloudiness: cloudFrom(cloud.value), demandFactor: demandFrom(demand.value),
      memory: { wind: windMemory, cloud: cloud.value, demand: demand.value },
    },
    rng: { wind: windNext.state, cloud: cloud.state, demand: demand.state },
  };
}

/** Draws the new day at midnight. Changes `state.weather` and `state.rng`. */
export function updateWeather(state: GameState, cfg: GameConfig): void {
  // The first day is drawn when the game is created.
  if (state.hour === 0 || state.hour % HOURS_PER_DAY !== 0) return;
  const { weather } = state;
  weather.windToday = weather.windTomorrow;
  weather.windTomorrow = windFrom(nextMemory(state, 'wind', cfg.weather.windDailyPersistence));
  weather.cloudiness = cloudFrom(nextMemory(state, 'cloud', cfg.weather.cloudDailyPersistence));
  weather.demandFactor = demandFrom(nextMemory(state, 'demand', DEMAND_PERSISTENCE));
}

/** Monthly factors scaled so that a whole year averages exactly 1. */
const yearlyMeans = new WeakMap<readonly number[], number>();
function monthly(factors: readonly number[], month: number): number {
  let mean = yearlyMeans.get(factors);
  if (mean === undefined) {
    mean = MONTH_DAYS.reduce((sum, days, index) => sum + days * factors[index], 0) / 365;
    yearlyMeans.set(factors, mean);
  }
  return factors[month - 1] / mean;
}

const siteNumbers = new Map<string, number>();
function siteNumber(plotId: string): number {
  let hash = siteNumbers.get(plotId);
  if (hash === undefined) {
    hash = 7;
    for (let i = 0; i < plotId.length; i += 1) hash = (Math.imul(hash, 31) + plotId.charCodeAt(i)) >>> 0;
    siteNumbers.set(plotId, hash);
  }
  return hash;
}

/** A site's own change to the wind on one day, averaging 1. Worked out from the seed, so nothing needs to be saved. */
const localWind = (seed: number, site: number, day: number): number =>
  1 + LOCAL_WIND * (2 * nextRandom(streamSeed((seed ^ site) >>> 0, 100 + day)).value - 1);

/** Share of maximum output when the regional wind is `strength` times normal. */
export function windShareAt(cfg: GameConfig, plot: PlotConfig, month: number, strength: number): number {
  return clamp(plot.windPotentialCF * monthly(cfg.weather.windMonthlyFactor, month) * strength, 0, 1);
}

/** Share of maximum output a site can give this hour, 0 to 1. */
export function windShare(state: GameState, cfg: GameConfig, plot: PlotConfig): number {
  const { hour, month } = dateOf(state.hour);
  const site = siteNumber(plot.id);
  const day = Math.floor(state.hour / HOURS_PER_DAY);
  const { windToday, windTomorrow } = state.weather;
  // One regional wind, which reaches some sites up to 6 hours later than others.
  const change = smooth((hour - site % 7) / WIND_CHANGE_HOURS);
  const regional = windToday + (windTomorrow - windToday) * change;
  const today = localWind(state.seed, site, day);
  return windShareAt(cfg, plot, month, regional * (today + (localWind(state.seed, site, day + 1) - today) * change));
}

/** -1 in midwinter, 1 in midsummer, changing smoothly through the year. */
function summerness(hour: number): number {
  const sinceSpring = ((hour % HOURS_PER_YEAR) / HOURS_PER_YEAR - 80 / 365 + 1) % 1;
  const half = sinceSpring < 0.5 ? sinceSpring * 2 : sinceSpring * 2 - 1;
  const arch = 4 * half * (1 - half);
  return sinceSpring < 0.5 ? arch : -arch;
}

const dayLength = (hour: number): number => 12 + 3.5 * summerness(hour);
/** Area under the sun's arch 1 - x² from noon to x. */
const archArea = (x: number): number => { const inside = clamp(x, -1, 1); return inside - inside * inside * inside / 3; };

/** Share of maximum output under the given sky. The day's total matches the month's normal, and the sun peaks at 12:00. */
export function solarShareAt(cfg: GameConfig, plot: PlotConfig, atHour: number, cloudiness: number): number {
  const { hour, month } = dateOf(atHour);
  const halfDay = dayLength(atHour - hour) / 2;
  const area = archArea((hour + 1 - 12) / halfDay) - archArea((hour - 12) / halfDay);
  if (area <= 0) return 0;
  const sky = (1 - CLOUD_LOSS * cloudiness) / (1 - CLOUD_LOSS * MEAN_CLOUDINESS);
  // The whole arch has an area of 4/3, and stands for the 24 hours of the daily average.
  return clamp(plot.solarPotentialCF * 24 * monthly(cfg.weather.solarMonthlyFactor, month) * sky * area / (4 / 3), 0, 1);
}

export function solarShare(state: GameState, cfg: GameConfig, plot: PlotConfig): number {
  return solarShareAt(cfg, plot, state.hour, state.weather.cloudiness);
}

/** 0 at night, 1 at midday in summer, with about an hour of dawn and dusk. For display. */
export function daylight(hour: number): number {
  const time = hour % HOURS_PER_DAY;
  const reach = dayLength(hour - time) / 2 + 1;
  const x = (time - 12) / reach;
  const height = 1 - x * x;
  return height <= 0 ? 0 : smooth(height * 1.4) * (0.92 + 0.08 * summerness(hour - time));
}

/** Hot, dry conditions that reduce plants without cooling water. In the dry season any clear summer day counts. */
export function isHotDrySpell(state: GameState, cfg: GameConfig): boolean {
  const { months, maximumCloudiness } = cfg.rules.hotDrySpell;
  if (!months.includes(dateOf(state.hour).month)) return false;
  const limit = inDrySeason(cfg, state.hour) ? Math.max(maximumCloudiness, CLEAR_SKY) : maximumCloudiness;
  return state.weather.cloudiness <= limit;
}
