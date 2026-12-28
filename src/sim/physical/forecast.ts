// STUB owned by T1.
import type { GameConfig } from '../../contract/config';
import type { ForecastMonth } from '../../contract/queries';
import type { GameState } from '../../contract/state';
import { monthStart } from '../calendar';
import { expectedDemandMW } from './demand';

export interface ForecastOptions {
  /** Pretend this station is closed from now on. */
  withoutAssetId?: string;
  months?: number;
}

/**
 * Can dependable supply meet each month's highest demand? Runs representative difficult days, so it
 * respects battery energy, reservoir water, projects opening and planned closures. Never changes `state`.
 */
export function forecastMonths(state: GameState, cfg: GameConfig, options: ForecastOptions = {}): ForecastMonth[] {
  return Array.from({ length: options.months ?? 24 }, (_, index) => {
    const startHour = monthStart(state.hour, index);
    let peak = 0;
    for (let hour = 0; hour < 24; hour += 1) peak = Math.max(peak, expectedDemandMW(cfg, startHour + hour));
    const dependable = state.assets
      .filter((asset) => asset.status === 'operating' && asset.id !== options.withoutAssetId)
      .reduce((sum, asset) => sum + Math.min(asset.ratedMW, asset.limitMW), 0);
    return { startHour, peakDemandMW: peak, dependableMW: dependable, shortMW: Math.max(0, peak - dependable) };
  });
}
