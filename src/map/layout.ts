import type { TechnologyId } from '../contract/config';
import type { Point } from './art/kit';

/** Every position on the map, in world units. The valley is 1600 by 1000; its top edge sits just below the top bar. */
export const WORLD = { width: 1600, height: 1000 } as const;

export interface Place {
  /** Centre of the ground it stands on. */
  at: Point;
  /** Half the width and height of that ground. */
  reach: Point;
  /** How far buildings here stand up above the centre. */
  tall: number;
  /** Middle of the top edge of the label. */
  label: Point;
}

export const PLOTS: Record<string, Place> = {
  'north-ridge': { at: [720, 185], reach: [112, 52], tall: 120, label: [720, 218] },
  'east-ridge': { at: [1080, 172], reach: [110, 50], tall: 120, label: [1080, 206] },
  'river-gorge': { at: [438, 530], reach: [104, 56], tall: 90, label: [438, 566] },
  'south-meadow': { at: [910, 716], reach: [118, 54], tall: 90, label: [910, 746] },
  'old-quarry': { at: [194, 676], reach: [114, 58], tall: 90, label: [194, 712] },
  'riverside-flats': { at: [600, 712], reach: [118, 54], tall: 90, label: [600, 747] },
  'town-edge': { at: [1172, 572], reach: [104, 50], tall: 90, label: [1172, 602] },
  'forest-slope': { at: [164, 407], reach: [108, 52], tall: 90, label: [164, 441] },
};

/** The two stations the player inherits. */
export const DAM: Place = { at: [390, 326], reach: [205, 84], tall: 74, label: [542, 372] };
export const COAL: Place = { at: [850, 428], reach: [128, 66], tall: 150, label: [850, 486] };
export const TOWN: Place = { at: [1330, 352], reach: [235, 112], tall: 110, label: [1330, 446] };
export const DAM_WALL: Point = [382, 338];
export const POWERHOUSE: Point = [540, 338];

export const LAKE: readonly Point[] = [[26, 176], [70, 122], [150, 104], [236, 112], [320, 88], [414, 100], [480, 146], [494, 214], [488, 272], [276, 272], [226, 258], [150, 272], [70, 250]];
/** The deep end by the dam: water draws back towards this point as the level falls. */
export const LAKE_DEEP: Point = [420, 268];
export const LAKE_LABEL: Point = [200, 186];
export const RIVER: readonly Point[] = [[382, 344], [376, 392], [408, 440], [438, 500], [440, 556], [474, 606], [560, 634], [680, 622], [800, 622], [920, 640], [1040, 664], [1150, 724], [1250, 806], [1340, 908], [1410, 1020]];

/** Where power lines from a new station reach the main line. */
export const GRID: Record<string, Point> = {
  'north-ridge': [742, 352], 'east-ridge': [1048, 322], 'river-gorge': [628, 332], 'south-meadow': [1018, 540],
  'old-quarry': [330, 618], 'riverside-flats': [708, 548], 'town-edge': [1062, 446], 'forest-slope': [268, 372],
};
/** Pylons of the main line, in the order the wires run. */
export const MAIN_LINE: readonly Point[] = [[590, 322], [742, 352], [1000, 372], [1110, 372]];
export const PYLON_TOP = 66;

export interface Building { kind: string; at: Point; size: number }
/** Sorted from back to front. */
export const BUILDINGS: readonly Building[] = ([
  ['house-0', 1212, 268], ['house-1', 1262, 250], ['house-3', 1316, 262], ['house-2', 1374, 246], ['house-4', 1432, 258], ['house-0', 1486, 272], ['house-1', 1540, 296],
  ['church', 1226, 322], ['flats', 1300, 318], ['hall', 1382, 326], ['shop-0', 1462, 330], ['house-3', 1526, 350],
  ['house-2', 1158, 334], ['works', 1140, 402], ['shop-1', 1240, 384], ['house-4', 1192, 372], ['shop-0', 1310, 388], ['flats', 1438, 398], ['house-1', 1376, 396], ['house-0', 1500, 408], ['house-4', 1558, 396],
  ['house-3', 1548, 458], ['house-2', 1492, 466], ['house-1', 1178, 446],
] as const).map(([kind, x, y]) => ({ kind, at: [x, y] as const, size: 0.92 })).sort((a, b) => a.at[1] - b.at[1]);

/** Buildings lose their power in this order, one neighbourhood after another. */
export const BLACKOUT_ORDER: readonly number[] = BUILDINGS
  .map((building, index) => ({ index, key: (building.at[0] < 1290 ? 0 : building.at[0] < 1420 ? 2 : 1) * 1000 + building.at[1] }))
  .sort((a, b) => a.key - b.key).map((item) => item.index);

export interface Slot { dx: number; dy: number; size: number }
const slots = (size: number, ...points: Point[]): Slot[] => points.map(([dx, dy]) => ({ dx, dy, size }));

/** One or more pictures for each unit, so a bigger station looks bigger. Back to front. */
export function unitSlots(technologyId: TechnologyId, units: number): Slot[] {
  const count = Math.max(1, Math.round(units));
  switch (technologyId) {
    case 'onshore_wind': case 'offshore_wind':
      return slots(0.95, [-52, 2], [2, -16], [58, -2], [-84, 20], [30, 20], [90, 16]).slice(0, Math.min(6, count * 2));
    case 'solar':
      return (count === 1 ? slots(1, [0, -2]) : count === 2 ? slots(0.92, [-44, -4], [44, -4]) : count === 3 ? slots(0.8, [0, -26], [-48, 2], [48, 2]) : slots(0.78, [0, -30], [-50, -4], [50, -4], [0, 22])).slice(0, 4);
    case 'battery':
      return count === 1 ? slots(1.45, [0, 6]) : count === 2 ? slots(1.15, [-46, -8], [40, 10]) : slots(0.9, [0, -20], [-46, 6], [44, 8]);
    case 'gas_peaker':
      return count === 1 ? slots(1, [0, 2]) : count === 2 ? slots(0.72, [-46, -6], [44, 8]) : slots(0.62, [0, -22], [-54, 8], [52, 10]);
    case 'gas_cc': case 'coal': case 'nuclear_smr':
      return count === 1 ? slots(0.98, [0, 2]) : count === 2 ? slots(0.64, [-54, -4], [52, 6]) : slots(0.54, [2, -26], [-62, 6], [60, 8]);
    default:
      return slots(1, [0, 0]);
  }
}

export interface Rect { x: number; y: number; width: number; height: number }
/** World area that must stay in view when the player looks at a place; the label is added by the camera. */
export function areaOf(place: Place): Rect {
  const [x, y] = place.at;
  const [rx, ry] = place.reach;
  const top = y - Math.max(ry, place.tall);
  return { x: x - rx, y: top, width: rx * 2, height: y + ry - top };
}
export function isOnPlace(place: Place, [x, y]: Point): boolean {
  const [rx, ry] = place.reach;
  const inGround = ((x - place.at[0]) / rx) ** 2 + ((y - place.at[1]) / ry) ** 2 <= 1;
  return inGround || (Math.abs(x - place.at[0]) < rx * 0.75 && y <= place.at[1] && y >= place.at[1] - place.tall * 0.8);
}
