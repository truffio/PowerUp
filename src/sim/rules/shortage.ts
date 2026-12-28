/** Works out why there is not enough electricity right now, in words. */
import type { GameConfig } from '../../contract/config';
import type { Asset, Destination, GameState } from '../../contract/state';
import { HOURS_PER_YEAR } from '../calendar';
import { daylight, isHotDrySpell } from '../physical/weather';
import { inColdSpell } from '../physical/demand';
import { NOTICEABLE_MW } from './goals';
import { inSentence, list } from './words';

/** Below this share of its maximum, a wind or solar farm is not much help. */
const WEAK_SHARE = 0.15;
const MOST_CAUSES = 3;

export interface ShortageReasons {
  /** Goes after `Why: `, without a capital or full stop. */
  why: string;
  suggestion: string;
  destination: Destination;
}

const names = (assets: Asset[]): string => list(assets.map(inSentence));
const are = (assets: Asset[]): string => (assets.length === 1 ? 'is' : 'are');

/** The causes the player can act on come first. */
export function shortageReasons(state: GameState, cfg: GameConfig): ShortageReasons {
  const live = state.assets.filter((asset) => asset.status !== 'retired');
  const running = live.filter((asset) => asset.status === 'operating');
  const paused = live.filter((asset) => asset.status === 'mothballed');
  const restarting = live.filter((asset) => asset.status === 'reactivating');
  const closed = state.assets.filter((asset) => asset.retiredAtHour !== null && state.hour - asset.retiredAtHour < HOURS_PER_YEAR);
  const limited = running.filter((asset) => asset.limitMW < asset.ratedMW - NOTICEABLE_MW && asset.outputMW >= asset.limitMW - NOTICEABLE_MW);
  /** Stations of these kinds that give less than they are allowed to. */
  const below = (...kinds: Asset['technologyId'][]) => running.filter((asset) => kinds.includes(asset.technologyId) && asset.outputMW < Math.min(asset.ratedMW, asset.limitMW) - NOTICEABLE_MW);
  const weak = (...kinds: Asset['technologyId'][]) => {
    const found = running.filter((asset) => kinds.includes(asset.technologyId));
    const rated = found.reduce((sum, asset) => sum + Math.min(asset.ratedMW, asset.limitMW), 0);
    return rated > 0 && found.reduce((sum, asset) => sum + asset.outputMW, 0) < rated * WEAK_SHARE;
  };

  const causes: string[] = [];
  if (paused.length > 0) causes.push(`${names(paused)} ${are(paused)} paused`);
  if (restarting.length > 0) causes.push(`${names(restarting)} ${are(restarting)} still restarting`);
  if (closed.length > 0) causes.push(`${names(closed)} ${are(closed)} closed`);
  if (limited.length > 0) causes.push(`you limited ${names(limited)}`);
  const dry = below('hydro');
  if (dry.length > 0) causes.push(`there is too little water for ${names(dry)}`);
  const empty = below('battery');
  if (empty.length > 0) causes.push(`${names(empty)} ${are(empty)} empty`);
  if (weak('onshore_wind', 'offshore_wind')) causes.push('the wind is weak');
  if (weak('solar')) causes.push(daylight(state.last.hour) === 0 ? 'solar makes nothing at night' : 'there is little sun');
  const hot = below('gas_cc', 'gas_peaker', 'coal', 'legacy_coal', 'nuclear_smr');
  if (hot.length > 0 && isHotDrySpell(state, cfg)) causes.push(`hot, dry weather holds back ${names(hot)}`);
  if (inColdSpell(cfg, state.last.hour)) causes.push('the cold winter raises demand');
  if (causes.length === 0) causes.push('the valley needs more than all your stations can make together');

  const why = list(causes.slice(0, MOST_CAUSES));
  const [first] = [...paused, ...limited];
  if (paused.length > 0) return { why, suggestion: `Restart ${inSentence(first)}, or build more supply`, destination: { panel: 'station', assetId: first.id } };
  if (first) return { why, suggestion: `Raise the limit on ${inSentence(first)}, or build more supply`, destination: { panel: 'station', assetId: first.id } };
  return { why, suggestion: 'Build more supply for times like this, and keep some in reserve', destination: { panel: 'plan' } };
}
