/** Works out why there is not enough electricity right now, in words. */
import type { GameConfig } from '../../contract/config';
import type { Asset, Destination, GameState } from '../../contract/state';
import { HOURS_PER_YEAR } from '../calendar';
import { daylight, isHotDrySpell } from '../physical/weather';
import { inColdSpell } from '../physical/demand';
import { NOTICEABLE_MW } from './goals';
import { inSentence, list } from './words';
import { tr } from '../../contract/language';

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
const are = (assets: Asset[]): string => (assets.length === 1 ? tr('is', 'est') : tr('are', 'sont'));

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
  if (paused.length > 0) causes.push(tr(`${names(paused)} ${are(paused)} paused`, `${names(paused)} ${are(paused)} en pause`));
  if (restarting.length > 0) causes.push(tr(`${names(restarting)} ${are(restarting)} still restarting`, `${names(restarting)} ${are(restarting)} encore en train de redémarrer`));
  if (closed.length > 0) causes.push(tr(`${names(closed)} ${are(closed)} closed`, `${names(closed)} ${closed.length === 1 ? 'a' : 'ont'} fermé`));
  if (limited.length > 0) causes.push(tr(`you limited ${names(limited)}`, `vous avez limité ${names(limited)}`));
  const dry = below('hydro');
  if (dry.length > 0) causes.push(tr(`there is too little water for ${names(dry)}`, `il y a trop peu d'eau pour ${names(dry)}`));
  const empty = below('battery');
  if (empty.length > 0) causes.push(tr(`${names(empty)} ${are(empty)} empty`, `${names(empty)} ${are(empty)} vide${empty.length === 1 ? '' : 's'}`));
  if (weak('onshore_wind', 'offshore_wind')) causes.push(tr('the wind is weak', 'le vent est faible'));
  if (weak('solar')) causes.push(daylight(state.last.hour) === 0 ? tr('solar makes nothing at night', 'le solaire ne produit rien la nuit') : tr('there is little sun', 'il y a peu de soleil'));
  const hot = below('gas_cc', 'gas_peaker', 'coal', 'legacy_coal', 'nuclear_smr');
  if (hot.length > 0 && isHotDrySpell(state, cfg)) causes.push(tr(`hot, dry weather holds back ${names(hot)}`, `la chaleur et la sécheresse freinent ${names(hot)}`));
  if (inColdSpell(cfg, state.last.hour)) causes.push(tr('the cold winter raises demand', "l'hiver froid augmente la demande"));
  if (causes.length === 0) causes.push(tr('the valley needs more than all your stations can make together', 'la vallée a besoin de plus que ce que toutes vos centrales peuvent produire ensemble'));

  const why = list(causes.slice(0, MOST_CAUSES));
  const [first] = [...paused, ...limited];
  if (paused.length > 0) return { why, suggestion: tr(`Restart ${inSentence(first)}, or build more supply`, `Redémarrez ${inSentence(first)}, ou construisez d'autres centrales`), destination: { panel: 'station', assetId: first.id } };
  if (first) return { why, suggestion: tr(`Raise the limit on ${inSentence(first)}, or build more supply`, `Relevez la limite pour ${inSentence(first)}, ou construisez d'autres centrales`), destination: { panel: 'station', assetId: first.id } };
  return { why, suggestion: tr('Build more supply for times like this, and keep some in reserve', "Construisez d'autres centrales pour ces moments-là, et gardez une réserve"), destination: { panel: 'plan' } };
}
