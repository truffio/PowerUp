// STUB owned by T1.
import type { GameConfig, PlotConfig } from '../../contract/config';
import type { GameState, WeatherState } from '../../contract/state';
import { dateOf } from '../calendar';
import { streamSeed } from '../random';

export function createWeather(_cfg: GameConfig, seed: number): { weather: WeatherState; rng: GameState['rng'] } {
  return {
    weather: { windToday: 1, windTomorrow: 1, cloudiness: 0.3, demandFactor: 1, memory: { wind: 0, cloud: 0, demand: 0 } },
    rng: { wind: streamSeed(seed, 1), cloud: streamSeed(seed, 2), demand: streamSeed(seed, 3) },
  };
}

/** Draws the new day at midnight. Changes `state.weather` and `state.rng`. */
export function updateWeather(_state: GameState, _cfg: GameConfig): void {}

/** Share of maximum output a site can give this hour, 0 to 1. */
export function windShare(state: GameState, cfg: GameConfig, plot: PlotConfig): number {
  return Math.min(1, plot.windPotentialCF * cfg.weather.windMonthlyFactor[dateOf(state.hour).month - 1]);
}
export function solarShare(state: GameState, cfg: GameConfig, plot: PlotConfig): number {
  const { hour, month } = dateOf(state.hour);
  return hour < 8 || hour > 16 ? 0 : Math.min(1, plot.solarPotentialCF * 24 / 9 * cfg.weather.solarMonthlyFactor[month - 1]);
}
/** 0 at night, 1 at midday in summer. For display. */
export function daylight(hour: number): number {
  const { hour: time } = dateOf(hour);
  return time < 7 || time > 18 ? 0 : 1;
}
/** Hot, dry conditions that reduce plants without cooling water. */
export function isHotDrySpell(state: GameState, cfg: GameConfig): boolean {
  return cfg.rules.hotDrySpell.months.includes(dateOf(state.hour).month) && state.weather.cloudiness <= cfg.rules.hotDrySpell.maximumCloudiness;
}
