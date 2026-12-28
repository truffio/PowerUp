// STUB owned by T1.
import type { GameConfig } from '../../contract/config';
import type { GameState, HourResult } from '../../contract/state';

export function emptyHour(hour: number): HourResult {
  return { hour, demandMW: 0, servedMW: 0, shortMW: 0, curtailedMW: 0, chargingMW: 0, bySource: {}, byAsset: {}, co2Tonnes: 0, inflowMWh: 0, spilledMWh: 0, lossMWh: 0 };
}

/** Most a station could supply this hour, before storage and water run out. Respects status and the player's limit. */
export function availableMW(state: GameState, _cfg: GameConfig, assetId: string): number {
  const asset = state.assets.find((item) => item.id === assetId);
  return asset && asset.status === 'operating' ? Math.min(asset.ratedMW, asset.limitMW) : 0;
}

/**
 * Serves one hour of demand (spec §8.2). Changes battery and reservoir levels and each
 * asset's `outputMW` and `chargingMW`. Does not touch money, carbon totals or history.
 */
export function dispatchHour(state: GameState, cfg: GameConfig, demandMW: number): HourResult {
  const result = emptyHour(state.hour);
  result.demandMW = demandMW;
  let left = demandMW;
  for (const asset of state.assets) {
    const output = Math.min(left, availableMW(state, cfg, asset.id));
    asset.outputMW = output;
    left -= output;
    result.byAsset[asset.id] = output;
    result.bySource[asset.technologyId] = (result.bySource[asset.technologyId] ?? 0) + output;
    result.co2Tonnes += output * cfg.technologies[asset.technologyId].co2TonnesPerMWh;
  }
  result.servedMW = demandMW - left;
  result.shortMW = left;
  return result;
}
