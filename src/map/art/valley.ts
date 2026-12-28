import type { Season } from '../../contract/snapshot';
import { BUILDINGS, COAL, DAM_WALL, LAKE, MAIN_LINE, PLOTS, POWERHOUSE, PYLON_TOP, RIVER, TOWN, WORLD } from '../layout';
import { INK, boulder, curve, darker, dice, leafy, lighter, line, list, mix, oval, path, poly, spruce, type Point } from './kit';

interface Palette {
  grass: string; sun: string; shade: string; rock: string; path: string; road: string; bank: string; meadow: string; field: [string, string];
  pines: string[]; leaves: string[][]; flowers: string[]; snow: string | null;
}
const PALETTES: Record<Season, Palette> = {
  spring: { grass: '#82a94a', sun: '#a9c862', shade: '#5b8a41', rock: '#8f938f', path: '#cbb083', road: '#73787a', bank: '#a49c86', meadow: '#a6ca5d', field: ['#94754c', '#7fae4d'], pines: ['#1c4a38', '#2d6847', '#569455'], leaves: [['#3c7233', '#66a03f', '#a5cd5c'], ['#a8647c', '#dc9db0', '#f8d5dc']], flowers: ['#ffffff', '#f7d84a', '#e58bb0'], snow: null },
  summer: { grass: '#7a9f3f', sun: '#a3bb52', shade: '#527d38', rock: '#8d8f8b', path: '#cdb083', road: '#74787a', bank: '#a89d84', meadow: '#afbf56', field: ['#d3b250', '#9fb24a'], pines: ['#1a4130', '#285c40', '#478450'], leaves: [['#2f6130', '#4d873a', '#8bb54e'], ['#3a6b2e', '#5f963c', '#9cc256']], flowers: ['#ffffff', '#f7d84a', '#9a78c9'], snow: null },
  autumn: { grass: '#98994a', sun: '#bfb25c', shade: '#6d7a3c', rock: '#8f8d86', path: '#c7a679', road: '#74767a', bank: '#a59880', meadow: '#c0ac55', field: ['#8e6c46', '#a98a50'], pines: ['#1d4233', '#2d5a41', '#527e4d'], leaves: [['#9c4a1f', '#d1762b', '#f2ab46'], ['#a2321f', '#c95332', '#ec8a4c'], ['#a57a1c', '#dcae35', '#f6d768']], flowers: ['#e9d9a4', '#d98e3d'], snow: null },
  winter: { grass: '#dfe8ea', sun: '#f7fafa', shade: '#b8cbd4', rock: '#848c92', path: '#cfc6b8', road: '#7c848a', bank: '#b4b8b6', meadow: '#eef3f3', field: ['#d5dde0', '#e9eff0'], pines: ['#1f4137', '#315c4a', '#567d68'], leaves: [['#5d5146', '#76675a', '#a39a8e']], flowers: [], snow: '#f6fafd' },
};

const ROAD: readonly Point[] = [[-20, 866], [120, 880], [280, 868], [430, 846], [600, 838], [720, 800], [752, 730], [738, 622], [780, 574], [880, 566], [990, 548], [1056, 482], [1130, 428], [1270, 418], [1420, 428], [1520, 432], [1620, 420]];
const STREET: readonly Point[] = [[1270, 418], [1266, 350], [1290, 288], [1400, 282], [1494, 300], [1504, 368], [1490, 430]];
const TRACKS: readonly (readonly Point[])[] = [
  [[960, 556], [966, 500], [942, 456]], [[1010, 532], [1000, 440], [960, 330], [880, 262], [800, 214]], [[1266, 350], [1200, 296], [1180, 238], [1150, 196]],
  [[286, 868], [330, 800], [310, 730], [276, 694]], [[752, 744], [800, 730]], [[728, 790], [700, 754], [684, 736]], [[1056, 482], [1070, 540], [1096, 560]],
  [[540, 360], [610, 420], [660, 500], [738, 590]], [[330, 800], [306, 640], [300, 540], [264, 456]], [[1420, 428], [1440, 520], [1430, 640], [1480, 720]],
];

const FIELDS = [[1390, 560, 90, 46, 0], [1480, 612, 80, 40, 1], [420, 800, 90, 24, 1]] as const;

const distanceTo = ([x, y]: Point, points: readonly Point[]): number => {
  let nearest = Infinity;
  for (let i = 1; i < points.length; i += 1) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    nearest = Math.min(nearest, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t));
  }
  return nearest;
};
const inside = ([x, y]: Point, shape: readonly Point[]): boolean => {
  let within = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i, i += 1) {
    const [[ax, ay], [bx, by]] = [shape[i], shape[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) within = !within;
  }
  return within;
};
/** True where nothing may grow: water, roads, plots, buildings, and just in front of them. */
function isTaken(point: Point, height: number): boolean {
  const [x, y] = point;
  const near = ([cx, cy]: Point, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1 || ((x - cx) / rx) ** 2 + ((y - height * 0.7 - cy) / ry) ** 2 < 1;
  if (Object.values(PLOTS).some((plot) => near(plot.at, plot.reach[0] + 8, plot.reach[1] + 6))) return true;
  if (near(COAL.at, 136, 74) || near(DAM_WALL, 135, 40) || near(POWERHOUSE, 66, 42) || inside(point, LAKE) || inside([x, y - 12], LAKE)) return true;
  if (FIELDS.some(([cx, cy, w, d]) => near([cx, cy], w * 0.72, d * 0.72))) return true;
  if (BUILDINGS.some((building) => near(building.at, 46, 25))) return true;
  if (distanceTo(point, RIVER) < 32 || distanceTo([x, y - height * 0.5], RIVER) < 20) return true;
  return [ROAD, STREET].some((road) => distanceTo(point, road) < 18 || distanceTo([x, y - height * 0.6], road) < 10) || TRACKS.some((track) => distanceTo(point, track) < 11);
}

/** A jagged mountain with a sunny left side, a shaded right side and snow on top. */
function mountain(x: number, base: number, width: number, height: number, rock: string, haze: number, random: () => number, snowLine: number): string {
  const tone = (colour: string) => mix(colour, '#bcd3df', haze);
  const peak: Point = [x + (random() - 0.5) * width * 0.1, base - height];
  const edge = (side: -1 | 1): Point[] => [0.18, 0.38, 0.6, 0.8, 1].map((t, i) => [peak[0] + side * width * 0.5 * t + (random() - 0.5) * width * 0.05, base - height * (1 - t) + (i % 2 ? -1 : 1) * height * 0.035]);
  const [left, right] = [edge(-1), edge(1)];
  const spine: Point[] = [0.2, 0.42, 0.66, 1].map((t, i) => [peak[0] + (i % 2 ? -1 : 1) * width * 0.05 + width * 0.05 * t, base - height * (1 - t)]);
  let art = poly([peak, ...left, [x, base], ...[...spine].reverse()], tone(lighter(rock, 0.16)), 'stroke="#33454c" stroke-opacity="0.35" stroke-width="1"') + poly([peak, ...right, [x, base], ...[...spine].reverse()], tone(darker(rock, 0.24)), 'stroke="#33454c" stroke-opacity="0.35" stroke-width="1"');
  for (let i = 0; i < 6; i += 1) {
    const t = 0.35 + random() * 0.45;
    const at = peak[0] - width * 0.42 * t * random();
    art += poly([[at, base - height * (1 - t)], [at + width * 0.07, base - height * (0.9 - t)], [at - width * 0.02, base - height * (0.72 - t)]], tone(darker(rock, 0.08)), 'opacity="0.7"');
  }
  const cut = (points: Point[], t: number): Point => { const i = Math.min(points.length - 1, Math.floor(t * points.length)); return points[i]; };
  const [a, b] = [cut(left, snowLine), cut(right, snowLine)];
  const low = Math.max(a[1], b[1]);
  const zig = (from: Point, to: Point, steps: number): Point[] => Array.from({ length: steps }, (_, i) => { const t = (i + 0.5) / steps; return [from[0] + (to[0] - from[0]) * t, low + (i % 2 ? -height * 0.13 : height * 0.07) * (0.6 + random() * 0.7)]; });
  const middle: Point = [peak[0] + width * 0.03, low];
  art += poly([peak, ...left.filter((point) => point[1] <= a[1]), ...zig(a, middle, 5), middle], tone('#fbfdff'), '') + poly([peak, ...right.filter((point) => point[1] <= b[1]), ...zig(b, middle, 5), middle], tone('#c7d9e6'), '');
  return art;
}

/** A band of broken rock hanging below a line of points. */
function cliff(top: readonly Point[], height: number, rock: string, random: () => number, snow: string | null): string {
  const rim: Point[] = [];
  for (let i = 1; i < top.length; i += 1) for (let j = 0; j < 3; j += 1) rim.push([top[i - 1][0] + (top[i][0] - top[i - 1][0]) * j / 3, top[i - 1][1] + (top[i][1] - top[i - 1][1]) * j / 3 + (random() - 0.5) * 5]);
  rim.push(top[top.length - 1]);
  const foot = rim.map(([x, y], i): Point => [x + (random() - 0.5) * 8, y + height * (0.35 + 0.75 * Math.sin(Math.PI * (i + 0.4) / rim.length)) * (0.8 + random() * 0.35)]);
  let art = path(`${curve(foot.map(([x, y]) => [x + 5, y + 4] as const))}L${list([...rim].reverse()).replace(/ /g, 'L')}Z`, 'fill="#14251d" opacity="0.25"');
  for (let i = 1; i < rim.length; i += 1) {
    const middle: Point = [(rim[i - 1][0] + rim[i][0]) / 2 + (random() - 0.5) * 8, (rim[i][1] + foot[i][1]) / 2];
    const face = mix(lighter(rock, 0.2), darker(rock, 0.2), random());
    art += poly([rim[i - 1], rim[i], foot[i], foot[i - 1]], face, 'stroke="#38423f" stroke-opacity="0.45" stroke-width="0.9" stroke-linejoin="round"') + poly([rim[i - 1], rim[i], middle], snow ?? lighter(face, 0.35), '') + poly([middle, rim[i], foot[i]], darker(face, 0.2), '');
  }
  return art + line(rim, snow ?? '#6d8a42', 3.4);
}

function hill(x: number, y: number, rx: number, ry: number, id: string, random: () => number): string {
  const rim: Point[] = Array.from({ length: 14 }, (_, i) => { const turn = (i / 14) * Math.PI * 2; const wobble = 0.9 + random() * 0.18; return [x + Math.cos(turn) * rx * wobble, y + Math.sin(turn) * ry * wobble]; });
  return path(curve(rim.map(([a, b]) => [a + 7, b + 11] as const), true), 'fill="#1d3a24" opacity="0.16"') + path(curve(rim, true), `fill="url(#${id})"`);
}

/** The ground of each plot looks like the terrain it stands for. */
function plotGround(id: string, p: Palette, random: () => number): string {
  const { at: [x, y], reach: [rx, ry] } = PLOTS[id];
  const rim = (scale: number, rough = 0.03): Point[] => Array.from({ length: 18 }, (_, i) => {
    const turn = (i / 18) * Math.PI * 2;
    // A rounded rectangle, like the plots in the concept art.
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const square = 1 / Math.max(Math.abs(c) ** 3 + Math.abs(s) ** 3, 0.6) ** (1 / 3);
    const wobble = scale * square * (1 + (random() - 0.5) * rough);
    return [x + c * rx * 0.94 * wobble, y + s * ry * 0.94 * wobble];
  });
  const border = (colour: string) => path(curve(rim(0.94), true), `fill="none" stroke="${darker(colour, 0.35)}" stroke-width="5.5" opacity="0.4"`) + path(curve(rim(0.94), true), `fill="none" stroke="${colour}" stroke-width="3.6" stroke-dasharray="15 5" stroke-linecap="round"`);
  const pad = (colour: string) => path(curve(rim(0.96), true), `fill="${colour}"`) + oval(x - rx * 0.15, y - ry * 0.22, rx * 0.66, ry * 0.5, lighter(colour, 0.25), 'opacity="0.55"');
  const spread = (count: number, draw: (px: number, py: number) => string): string => Array.from({ length: count }, () => { const [turn, far] = [random() * Math.PI * 2, Math.sqrt(random()) * 0.82]; return [x + Math.cos(turn) * rx * far, y + Math.sin(turn) * ry * far] as Point; }).sort((a, b) => a[1] - b[1]).map(([px, py]) => draw(px, py)).join('');
  const at = (px: number, py: number, art: string) => `<g transform="translate(${px} ${py})">${art}</g>`;
  switch (id) {
    case 'north-ridge': case 'east-ridge':
      return cliff([[x - rx - 14, y + 4], [x - rx * 0.7, y + ry * 0.72], [x - rx * 0.2, y + ry + 2], [x + rx * 0.35, y + ry], [x + rx * 0.8, y + ry * 0.66], [x + rx + 14, y - 4]], 48, p.rock, random, p.snow)
        + pad(p.sun) + spread(9, (px, py) => at(px, py, boulder(6 + random() * 9, p.rock, random, p.snow))) + spread(12, (px, py) => line([[px - 5, py], [px, py - 3], [px + 6, py - 1]], lighter(p.sun, 0.4), 1.4)) + border(p.path);
    case 'river-gorge': {
      const wall = (side: -1 | 1) => [0, 1, 2, 3, 4].map((i) => at(x + side * (52 + i * 13 - (i % 2) * 6), y - 38 + i * 19, boulder(58 - i * 3, p.rock, random, p.snow))).join('');
      return cliff([[x - rx - 6, y - ry * 0.9], [x - rx * 0.7, y - ry * 1.1], [x - rx * 0.34, y - ry * 0.8]], 70, p.rock, random, p.snow) + cliff([[x + rx * 0.3, y - ry * 0.8], [x + rx * 0.7, y - ry * 1.1], [x + rx + 6, y - ry * 0.85]], 70, p.rock, random, p.snow) + wall(-1) + wall(1) + border(p.path);
    }
    case 'south-meadow': {
      const bale = (dx: number, dy: number) => at(x + dx, y + dy, p.snow ? oval(0, -4, 9, 6, p.snow, INK) : oval(2, 2, 10, 4, '#14251d', 'opacity="0.3"') + `<rect x="-9" y="-10" width="14" height="11" rx="4" fill="#dcb552" ${INK}/>` + oval(5, -4.5, 4.6, 5.6, '#f0d27c', INK));
      return pad(p.meadow) + [-0.62, -0.32, 0, 0.32, 0.62].map((t) => line([[x - rx * 0.75 * Math.sqrt(1 - t * t), y + ry * t], [x + rx * 0.75 * Math.sqrt(1 - t * t), y + ry * t - 4]], darker(p.meadow, 0.14), 2, 'opacity="0.45"')).join('')
        + spread(p.flowers.length ? 46 : 0, (px, py) => oval(px, py, 1.7, 1.4, p.flowers[Math.floor(random() * p.flowers.length)])) + bale(-74, -20) + bale(80, -14) + bale(66, 26) + border(p.path);
    }
    case 'old-quarry': {
      const stone = p.snow ? '#c4ccd0' : '#c0ac8a';
      const step = (scale: number, lift: number, colour: string) => path(curve(rim(scale, 0.07).map(([a, b]) => [a, b - lift] as const), true), `fill="${colour}" stroke="#5c5444" stroke-opacity="0.6" stroke-width="1.2"`);
      return cliff([[x - rx - 8, y - ry * 0.55], [x - rx * 0.62, y - ry * 1.15], [x, y - ry * 1.42], [x + rx * 0.62, y - ry * 1.15], [x + rx + 8, y - ry * 0.5]], 46, p.snow ? '#9aa3a8' : '#a99a80', random, p.snow)
        + step(0.97, 0, darker(stone, 0.18)) + step(0.86, -2, darker(stone, 0.06)) + step(0.72, -4, lighter(stone, 0.12)) + spread(12, (px, py) => at(px, py, boulder(7 + random() * 10, '#a99a80', random, p.snow))) + border(p.path);
    }
    case 'riverside-flats': {
      const wet = p.snow ? '#dbe8ec' : mix(p.grass, '#4f8f6a', 0.35);
      const reed = (px: number, py: number) => [-4, 0, 4].map((dx) => line([[px + dx * 0.4, py], [px + dx, py - 11]], p.snow ? '#9a8c66' : '#6f7f37', 1.4) + oval(px + dx, py - 12, 1.3, 3, '#7a5230')).join('');
      return pad(wet) + [[-56, -16, 24, 7], [44, -24, 28, 7], [62, 16, 20, 6], [-14, 24, 26, 7]].map(([dx, dy, a, b]) => oval(x + dx, y + dy, a, b, p.snow ? '#c3dfeb' : '#5fa9c0', `stroke="${darker(wet, 0.25)}" stroke-width="1.5"`) + oval(x + dx - a * 0.2, y + dy - b * 0.2, a * 0.5, b * 0.35, '#c9ecf5', 'opacity="0.7"')).join('')
        + [[-86, -4], [-34, -28], [14, -34], [78, -4], [36, 30], [-62, 26]].map(([dx, dy]) => reed(x + dx, y + dy)).join('') + border(p.path);
    }
    case 'town-edge': {
      const rail = (from: Point, to: Point) => Array.from({ length: 8 }, (_, i) => { const t = i / 7; const [px, py] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]; return line([[px, py], [px, py - 9]], '#fdf6e6', 2.2); }).join('') + [3, 7].map((up) => line([[from[0], from[1] - up], [to[0], to[1] - up]], '#fdf6e6', 1.5)).join('');
      return pad(p.snow ? p.sun : mix(p.grass, '#b4c07a', 0.5)) + [-60, -20, 20, 60].map((dx) => path(`M${x + dx - 12} ${y - ry * 0.72}L${x + dx + 8} ${y - ry * 0.72}L${x + dx - 4} ${y + ry * 0.74}L${x + dx - 26} ${y + ry * 0.74}Z`, `fill="${lighter(p.grass, 0.25)}" opacity="0.4"`)).join('')
        + border(p.path) + rail([x - rx * 0.86, y - ry * 0.8], [x - rx * 0.1, y - ry * 1.02]) + rail([x + rx * 0.1, y - ry * 1.02], [x + rx * 0.86, y - ry * 0.8]);
    }
    default: {
      const stump = (px: number, py: number) => oval(px + 2, py + 1, 7, 3, '#14251d', 'opacity="0.3"') + `<path d="M${px - 4} ${py - 5}V${py}A4 2 0 0 0 ${px + 4} ${py}V${py - 5}Z" fill="#7d5a3a" ${INK}/>` + oval(px, py - 5, 4, 2, p.snow ?? '#d9b27a', INK);
      return cliff([[x - rx - 4, y + ry * 0.3], [x - rx * 0.5, y + ry * 0.9], [x + rx * 0.1, y + ry * 1.04], [x + rx * 0.7, y + ry * 0.8]], 26, p.rock, random, p.snow) + pad(p.snow ? p.shade : mix(p.grass, p.shade, 0.5))
        + [-0.5, -0.15, 0.2, 0.55].map((t) => path(`M${x - rx * 0.72} ${y + ry * t + 8}Q${x} ${y + ry * t - 14} ${x + rx * 0.72} ${y + ry * t + 2}`, `fill="none" stroke="${darker(p.shade, 0.25)}" stroke-width="2.2" opacity="0.5"`)).join('') + spread(9, stump) + border(p.path);
    }
  }
}

interface Item { y: number; art: string }
const WOODS: readonly (readonly [x: number, y: number, rx: number, ry: number, trees: number, leafyShare: number])[] = [
  [140, 330, 160, 40, 34, 0.1], [40, 420, 70, 110, 30, 0.1], [280, 420, 70, 70, 20, 0.15], [150, 552, 170, 24, 28, 0.12], [30, 640, 60, 110, 22, 0.1], [330, 640, 46, 80, 16, 0.3],
  [560, 190, 60, 90, 30, 0.1], [620, 90, 110, 40, 30, 0.05], [870, 110, 90, 60, 32, 0.08], [905, 230, 60, 60, 18, 0.2], [600, 480, 70, 60, 20, 0.35], [690, 440, 50, 60, 14, 0.4], [540, 560, 50, 26, 8, 0.6],
  [1250, 120, 90, 50, 30, 0.1], [1420, 160, 150, 50, 44, 0.12], [1560, 210, 60, 40, 14, 0.2], [1000, 420, 34, 60, 10, 0.5], [960, 280, 60, 50, 14, 0.2],
  [1330, 560, 80, 60, 24, 0.45], [1540, 560, 80, 60, 30, 0.25], [1500, 690, 110, 60, 34, 0.2], [1320, 700, 60, 50, 18, 0.35], [1080, 760, 70, 50, 20, 0.3], [1180, 870, 110, 60, 40, 0.2], [980, 880, 130, 60, 40, 0.25],
  [760, 900, 130, 60, 38, 0.25], [520, 920, 150, 50, 44, 0.2], [240, 940, 220, 50, 60, 0.15], [50, 800, 60, 40, 14, 0.2], [470, 760, 34, 60, 10, 0.5], [1440, 860, 90, 80, 26, 0.12], [1560, 900, 60, 110, 26, 0.08], [810, 690, 20, 40, 5, 0.7], [1010, 610, 40, 16, 5, 0.8], [660, 280, 60, 30, 10, 0.4], [880, 960, 500, 40, 70, 0.2],
];

/** The whole landscape without the reservoir's water, stations and town. `pylon` is the picture used for the main line. */
export function drawValley(season: Season, pylon: string): string {
  const p = PALETTES[season];
  const random = dice(20261228);
  const { width, height } = WORLD;
  const trees = Array.from({ length: 5 }, (_, i) => `<g id="s${i}">${spruce(50, p.pines.map((colour) => mix(colour, i % 2 ? '#6f9a58' : '#123a35', 0.06 * i)), random, p.snow)}</g>`)
    .concat(Array.from({ length: 4 }, (_, i) => `<g id="l${i}">${leafy(40, p.leaves[i % p.leaves.length], random, p.snow)}</g>`), Array.from({ length: 3 }, (_, i) => `<g id="b${i}">${leafy(24, p.leaves[season === 'spring' ? 0 : i % p.leaves.length], random, p.snow, false)}</g>`), Array.from({ length: 5 }, (_, i) => `<g id="r${i}">${boulder(40, p.rock, random, p.snow)}</g>`)).join('');
  const copy = (id: string, x: number, y: number, size: number, flip = false) => `<use href="#${id}" transform="translate(${Math.round(x)} ${Math.round(y)}) scale(${(flip ? -size : size).toFixed(2)} ${size.toFixed(2)})"/>`;

  let art = `<rect width="${width}" height="${height}" fill="${p.grass}"/>`;
  // Light and shade across the grass, in broad soft strokes.
  for (let i = 0; i < 150; i += 1) art += oval(random() * width, 90 + random() * (height - 90), 60 + random() * 130, 16 + random() * 40, `url(#${random() < 0.55 ? 'lit' : 'dim'})`);

  art += `<rect width="${width}" height="150" fill="url(#sky)"/>`;
  for (const [x, base, w, h] of [[60, 150, 330, 150], [330, 140, 300, 125], [600, 140, 340, 150], [860, 138, 300, 130], [1110, 142, 340, 152], [1370, 144, 320, 138], [1580, 156, 300, 160]]) art += mountain(x, base, w, h, '#8a97a0', 0.42, random, season === 'winter' ? 0.75 : 0.5);
  for (const [x, base, w, h] of [[-10, 190, 260, 150], [500, 158, 220, 96], [960, 150, 230, 104], [1250, 164, 260, 112], [1500, 190, 290, 142]]) art += mountain(x, base, w, h, p.rock, 0.12, random, season === 'winter' ? 0.72 : 0.34);

  for (const [x, y, rx, ry] of [[250, 200, 330, 100], [720, 200, 200, 92], [1080, 190, 200, 88], [1420, 230, 260, 84], [150, 440, 240, 110], [620, 400, 170, 110], [980, 330, 190, 90], [1360, 380, 290, 130], [200, 700, 250, 120], [860, 470, 240, 100], [1470, 640, 220, 110], [600, 740, 240, 90], [920, 760, 250, 100], [330, 930, 420, 90], [1010, 930, 420, 90], [1500, 890, 260, 130]]) art += hill(x, y, rx, ry, 'hill', random);

  // Fields, for scale and colour.
  for (const [x, y, w, d, kind] of FIELDS) {
    const colour = p.field[kind];
    const corner = (u: number, v: number): Point => [x + (u - 0.5) * w + (v - 0.5) * 34, y + (v - 0.5) * d - (u - 0.5) * 14];
    art += poly([corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)], colour, `stroke="${p.path}" stroke-width="3" stroke-linejoin="round"`) + Array.from({ length: 7 }, (_, i) => line([corner((i + 0.5) / 7, 0.05), corner((i + 0.5) / 7, 0.95)], darker(colour, 0.22), 2.6, 'opacity="0.6"')).join('');
  }

  // The empty reservoir bed; the water is a separate picture that rises and falls over it.
  const bed = p.snow ? '#b9b6ae' : '#b7a684';
  const shrink = (share: number): Point[] => LAKE.map(([x, y]) => [420 + (x - 420) * share, 268 + (y - 268) * share]);
  art += path(curve(LAKE, true), `fill="${darker(p.rock, 0.15)}" stroke="${darker(p.rock, 0.3)}" stroke-width="12" stroke-linejoin="round"`) + path(curve(LAKE, true), `fill="${bed}" stroke="${lighter(p.rock, 0.3)}" stroke-width="5"`);
  for (const share of [0.93, 0.86, 0.79, 0.72, 0.64]) art += path(curve(shrink(share), true), `fill="${darker(bed, (1 - share) * 0.6)}" stroke="${darker(bed, 0.28)}" stroke-width="1.4" stroke-opacity="0.6"`);

  // The river, with stony banks.
  const flow = curve(RIVER);
  const wide = (extra: number, colour: string, more = '') => path(flow, `fill="none" stroke="${colour}" stroke-width="${36 + extra}" stroke-linecap="round" stroke-linejoin="round" ${more}`);
  art += wide(22, '#1d3a24', 'opacity="0.18" transform="translate(4 6)"') + wide(16, darker(p.bank, 0.12)) + wide(9, lighter(p.bank, 0.2)) + wide(0, '#1f6f93') + wide(-7, '#2f8fb3') + wide(-19, '#4fb0cd');
  for (let i = 0; i < 90; i += 1) {
    const step = 1 + Math.floor(random() * (RIVER.length - 2));
    const t = random();
    const [[ax, ay], [bx, by]] = [RIVER[step], RIVER[step + 1]];
    const length = Math.hypot(bx - ax, by - ay);
    const off = (random() - 0.5) * 24;
    const [px, py] = [ax + (bx - ax) * t - (by - ay) / length * off, ay + (by - ay) * t + (bx - ax) / length * off];
    art += line([[px, py], [px + (bx - ax) / length * 13, py + (by - ay) / length * 13]], '#c8eef7', 1.5, 'opacity="0.65"');
  }

  const roadway = (points: readonly Point[], size: number) => path(curve(points), `fill="none" stroke="${darker(p.path, 0.3)}" stroke-width="${size + 7}" stroke-linecap="round" opacity="0.55"`) + path(curve(points), `fill="none" stroke="${p.path}" stroke-width="${size + 4.5}" stroke-linecap="round"`) + path(curve(points), `fill="none" stroke="${p.road}" stroke-width="${size}" stroke-linecap="round"`);
  art += TRACKS.map((track) => path(curve(track), `fill="none" stroke="${darker(p.path, 0.35)}" stroke-width="8" stroke-linecap="round" opacity="0.4"`) + path(curve(track), `fill="none" stroke="${p.path}" stroke-width="5.5" stroke-linecap="round"`)).join('');
  art += oval(TOWN.at[0] + 20, TOWN.at[1] + 10, 244, 118, p.snow ? '#eef3f4' : lighter(p.grass, 0.18), 'opacity="0.45"');
  art += roadway(STREET, 12) + roadway(ROAD, 17) + path(curve(ROAD), 'fill="none" stroke="#f6f1e0" stroke-width="1.6" stroke-dasharray="10 9" opacity="0.9"');
  // Bridge.
  art += oval(738, 640, 26, 10, '#0d3346', 'opacity="0.45"') + poly([[724, 594], [751, 594], [759, 652], [731, 652]], p.road) + poly([[718, 592], [725, 592], [732, 656], [724, 656]], '#d9d0bd') + poly([[749, 592], [756, 592], [766, 656], [758, 656]], '#d9d0bd') + line([[738, 596], [745, 650]], '#f6f1e0', 1.6, 'stroke-dasharray="9 8"');

  art += Object.keys(PLOTS).map((id) => plotGround(id, p, random)).join('');
  art += path(curve(RIVER.slice(2, 6)), 'fill="none" stroke="#1f6f93" stroke-width="34" stroke-linecap="butt"') + path(curve(RIVER.slice(2, 6)), 'fill="none" stroke="#3f9fc0" stroke-width="22"') + path(curve(RIVER.slice(2, 6)), 'fill="none" stroke="#e6f8fc" stroke-width="3" stroke-dasharray="12 9 5 14" opacity="0.85"');
  art += oval(POWERHOUSE[0], POWERHOUSE[1] + 10, 74, 34, p.path, 'opacity="0.8"');

  // Everything that stands up, drawn from back to front.
  const items: Item[] = [];
  const plant = (id: string, x: number, y: number, size: number) => items.push({ y, art: copy(id, x, y, size, random() < 0.5) });
  for (const [cx, cy, rx, ry, count, leafyShare] of WOODS) {
    for (let i = 0; i < count; i += 1) {
      const [turn, far] = [random() * Math.PI * 2, Math.sqrt(random())];
      const [x, y] = [cx + Math.cos(turn) * rx * far, cy + Math.sin(turn) * ry * far];
      const size = 0.62 + random() * 0.42 + (y / height) * 0.22;
      const kind = random();
      if (isTaken([x, y], 46 * size)) continue;
      if (kind < leafyShare) plant(`l${Math.floor(random() * 4)}`, x, y, size); else plant(`s${Math.floor(random() * 5)}`, x, y, size);
    }
  }
  for (let i = 0; i < 260; i += 1) {
    const [x, y, kind] = [random() * width, 170 + random() * (height - 170), random()];
    const size = 0.35 + random() * 0.5;
    if (isTaken([x, y], 16)) continue;
    plant(kind < 0.45 ? `b${Math.floor(random() * 3)}` : kind < 0.72 ? `r${Math.floor(random() * 5)}` : kind < 0.88 ? `s${Math.floor(random() * 5)}` : `l${Math.floor(random() * 4)}`, x, y, kind < 0.72 ? size : size + 0.25);
  }
  // Stones along the river and the lake.
  for (const [shore, off] of [[RIVER, 27], [[...LAKE.slice(0, 9)], 3], [[...LAKE.slice(9), LAKE[0]], 3]] as [readonly Point[], number][]) {
    for (let i = shore === RIVER ? 2 : 1; i < shore.length; i += 1) {
      const [[ax, ay], [bx, by]] = [shore[i - 1], shore[i]];
      const length = Math.hypot(bx - ax, by - ay);
      for (let along = random() * 10; along < length; along += 12 + random() * 20) {
        for (const side of shore === RIVER ? [-1, 1] : [1]) {
          const [x, y] = [ax + (bx - ax) * along / length - (by - ay) / length * off * side, ay + (by - ay) * along / length + (bx - ax) / length * off * side];
          if (Math.abs(x - 742) < 34 && Math.abs(y - 624) < 44) continue;
          items.push({ y, art: copy(`r${Math.floor(random() * 5)}`, x, y + 4, 0.22 + random() * 0.4) });
        }
      }
    }
  }
  for (const [x, y] of MAIN_LINE) items.push({ y, art: `<g transform="translate(${x} ${y})">${pylon}</g>` });
  // Crags in the corners frame the valley.
  for (const [x, y, size] of [[1590, 700, 3.4], [1540, 780, 2.6], [1600, 860, 4], [1490, 950, 3], [1570, 990, 4.2], [20, 930, 3], [10, 560, 2.6], [70, 985, 2.4], [574, 262, 1.8], [250, 316, 1.7], [1588, 330, 2]]) items.push({ y, art: copy(`r${Math.floor(random() * 5)}`, x, y, size) });
  art += items.sort((a, b) => a.y - b.y).map((item) => item.art).join('');
  for (let i = 0; i < (p.flowers.length ? 420 : 0); i += 1) {
    const point: Point = [random() * width, 200 + random() * (height - 200)];
    if (!isTaken(point, 4)) art += oval(point[0], point[1], 1.5, 1.2, p.flowers[Math.floor(random() * p.flowers.length)], 'opacity="0.9"');
  }
  // Mist where the mountains meet the valley.
  for (const [x, y, rx] of [[640, 128, 150], [1000, 124, 120], [1330, 138, 170], [30, 150, 130]]) art += oval(x, y, rx, 26, 'url(#mist)');

  // The main line: from the dam past the coal plant to the town.
  const tops = [[560, 318], ...MAIN_LINE.map(([x, y]) => [x, y])].map(([x, y]) => [x, y - PYLON_TOP] as const);
  const wire = ([ax, ay]: Point, [bx, by]: Point, sag: number) => path(`M${ax} ${ay}Q${(ax + bx) / 2} ${(ay + by) / 2 + sag * 2} ${bx} ${by}`, 'fill="none" stroke="#33403f" stroke-width="1.1" opacity="0.75"');
  const wires = tops.slice(1).map((to, i) => [-12, 0, 12].map((dx) => wire([tops[i][0] + dx, tops[i][1]], [to[0] + dx, to[1]], 16)).join('')).join('') + wire([894, 390], [1000, 306], 14);
  const defs = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9d9ea"/><stop offset="1" stop-color="${p.sun}"/></linearGradient>`
    + `<linearGradient id="hill" x1="0.2" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="${p.sun}"/><stop offset="0.45" stop-color="${p.grass}"/><stop offset="1" stop-color="${p.shade}"/></linearGradient>`
    + `<radialGradient id="lit"><stop offset="0" stop-color="${p.sun}" stop-opacity="0.75"/><stop offset="1" stop-color="${p.sun}" stop-opacity="0"/></radialGradient><radialGradient id="mist"><stop offset="0" stop-color="#ffffff" stop-opacity="0.5"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient><radialGradient id="dim"><stop offset="0" stop-color="${p.shade}" stop-opacity="0.6"/><stop offset="1" stop-color="${p.shade}" stop-opacity="0"/></radialGradient>${trees}</defs>`;
  return defs + art + wires;
}

/** The reservoir's water, drawn at full level. Coordinates are the world's. */
export function drawLake(): string {
  const random = dice(4);
  const shape = curve(LAKE, true);
  let waves = '';
  for (let i = 0; i < 70; i += 1) {
    const [x, y] = [30 + random() * 460, 100 + random() * 170];
    if (inside([x, y - 5], LAKE) && inside([x + 22, y + 5], LAKE) && inside([x - 6, y], LAKE)) waves += path(`M${x} ${y}q6 -3 11 0t11 0`, 'fill="none" stroke="#a9dcec" stroke-width="1.5" stroke-linecap="round" opacity="0.6"');
  }
  return `<defs><linearGradient id="deep" x1="0.1" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#58b3cf"/><stop offset="0.5" stop-color="#2b87ad"/><stop offset="1" stop-color="#1a5f86"/></linearGradient></defs>`
    + path(shape, 'fill="url(#deep)" stroke="#a9dcea" stroke-width="2"') + waves;
}
