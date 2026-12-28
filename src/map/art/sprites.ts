import { INK, boulder, box, curve, darker, dice, iso, leafy, lighter, line, oval, patch, path, poly, roof, spruce, tower, type Block, type Point } from './kit';

/** One picture, drawn around the point where it touches the ground (0,0). The four numbers say how far it reaches. */
export interface Sprite { left: number; up: number; right: number; down: number; art: string }

/** Where smoke or vapour leaves each kind of station, from the same 0,0 as the picture. */
export const CHIMNEYS: Record<string, readonly { at: Point; width: number }[]> = {
  'coal-old': [{ at: [-26, -138], width: 8 }, { at: [2, -146], width: 8 }],
  'coal-new': [{ at: [22, -128], width: 6 }],
  gas: [{ at: [24, -80], width: 5 }],
  'gas-quick': [{ at: [-20, -47], width: 4 }, { at: [16, -30], width: 4 }],
  nuclear: [{ at: [34, -78], width: 19 }],
};

const GREENS = ['#2c5a30', '#4a8239', '#86b24d'];
const PINES = ['#1c4433', '#2b6143', '#4b8a52'];
const SNOW = '#f4f9fc';
const LAMP = '#ffd66b';
const GLASS = '#48647a';
const ground = (rx: number, ry: number, colour: string): string => oval(0, 0, rx, ry, colour, 'opacity="0.95"') + oval(-rx * 0.06, -ry * 0.08, rx * 0.86, ry * 0.8, lighter(colour, 0.14), 'opacity="0.8"');
const shadow = (x: number, y: number, rx: number, ry: number): string => oval(x, y, rx, ry, '#13231d', 'opacity="0.3"');
const put = (x: number, y: number, art: string): string => `<g transform="translate(${x} ${y})">${art}</g>`;

/** Windows on one wall: glass by day, and the same shapes as light for the layer drawn above the night. */
function windows(block: Block, side: 'L' | 'R', columns: number, rows: number, from = 0.25, to = 0.85): { day: string; night: string } {
  let [day, night] = ['', ''];
  const cell = 1 / columns;
  const tall = (to - from) / rows;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const shape = patch(block, side, (column + 0.22) * cell, from + row * tall, (column + 0.78) * cell, from + (row + 0.72) * tall);
      day += poly(shape, GLASS, 'stroke="#fff6e0" stroke-width="0.9"');
      night += poly(shape, LAMP, `stroke="${LAMP}" stroke-opacity="0.35" stroke-width="3.5" stroke-linejoin="round"`);
    }
  }
  return { day, night };
}

interface HouseStyle { w: number; d: number; h: number; rise: number; wall: string; roof: string; ridge: 'x' | 'y' }
function house(style: HouseStyle, snow: boolean, seed: number): { day: string; night: string } {
  const random = dice(seed);
  const block: Block = { x: -style.w / 2, y: -style.d / 2, w: style.w, d: style.d, h: style.h };
  const front = windows(block, 'L', style.w > 30 ? 3 : 2, 1, 0.35, 0.95);
  const side = windows(block, 'R', 2, 1, 0.35, 0.95);
  const cover = snow ? SNOW : style.roof;
  const [cx, cy] = style.ridge === 'x' ? iso(-style.w * 0.2, 0, style.h + style.rise + 5) : iso(0, -style.d * 0.2, style.h + style.rise + 5);
  const chimney = `<rect x="${cx - 2.5}" y="${cy - 3}" width="5" height="9" fill="#9b6a55" ${INK}/><rect x="${cx - 3.2}" y="${cy - 4.5}" width="6.4" height="2.4" fill="${snow ? SNOW : '#6e4b3d'}"/>`;
  const door = poly(patch(block, 'R', 0.42, 0, 0.62, 0.62), '#7a4b2c');
  const bush = (x: number, y: number, size: number) => put(x, y, leafy(size, GREENS, random, snow ? SNOW : null, false));
  const [lx, ly] = iso(-style.w / 2, style.d / 2);
  const [rx, ry] = iso(style.w / 2, -style.d / 2);
  return {
    day: shadow(5, 3, (style.w + style.d) * 0.52, (style.w + style.d) * 0.26) + box(block, style.wall) + front.day + side.day + door
      + roof(block, style.rise, cover, style.wall, style.ridge) + chimney + bush(lx + 1, ly + 5, 13) + bush(rx + 2, ry + 6, 11),
    night: front.night + side.night,
  };
}

const HOUSES: HouseStyle[] = [
  { w: 28, d: 22, h: 14, rise: 12, wall: '#f4e4c6', roof: '#b9523f', ridge: 'x' },
  { w: 24, d: 28, h: 15, rise: 12, wall: '#e9eceb', roof: '#4a6c8b', ridge: 'y' },
  { w: 32, d: 22, h: 16, rise: 13, wall: '#e8c9a0', roof: '#7c5a41', ridge: 'x' },
  { w: 26, d: 24, h: 20, rise: 13, wall: '#f1d9cd', roof: '#a8432f', ridge: 'y' },
  { w: 24, d: 22, h: 14, rise: 11, wall: '#dfe6d2', roof: '#5c6f78', ridge: 'x' },
];

function shop(snow: boolean, wall: string, stripe: string): { day: string; night: string } {
  const block: Block = { x: -20, y: -15, w: 40, d: 30, h: 22 };
  const upper = windows(block, 'L', 4, 1, 0.62, 0.98);
  const side = windows(block, 'R', 2, 1, 0.55, 0.95);
  const display = patch(block, 'L', 0.08, 0.05, 0.66, 0.42);
  const awning = [0, 1, 2, 3, 4, 5].map((i) => {
    const [a, b] = [-20 + i * 6.66, -20 + (i + 1) * 6.66];
    return poly([iso(a, 15, 12), iso(b, 15, 12), iso(b, 22, 8), iso(a, 22, 8)], i % 2 ? '#fdf5e4' : stripe);
  }).join('');
  return {
    day: shadow(5, 4, 38, 18) + box(block, wall, snow ? SNOW : '#a9adab') + box({ x: -10, y: -8, w: 10, d: 8, h: 5, z: 22 }, '#b9bfbd', snow ? SNOW : undefined)
      + upper.day + side.day + poly(display, '#6f95a8') + poly(patch(block, 'L', 0.72, 0, 0.88, 0.42), '#6d4630') + awning,
    night: upper.night + side.night + poly(display, LAMP, `stroke="${LAMP}" stroke-opacity="0.35" stroke-width="3"`),
  };
}

function flats(snow: boolean): { day: string; night: string } {
  const block: Block = { x: -22, y: -14, w: 44, d: 28, h: 44 };
  const [front, side] = [windows(block, 'L', 5, 4, 0.08, 0.98), windows(block, 'R', 3, 4, 0.08, 0.98)];
  return {
    day: shadow(8, 4, 42, 20) + box(block, '#e6cfa9', snow ? SNOW : '#b3a58c') + front.day + side.day + box({ x: -8, y: -8, w: 12, d: 10, h: 7, z: 44 }, '#c9b592', snow ? SNOW : undefined),
    night: front.night + side.night,
  };
}

function hall(snow: boolean): { day: string; night: string } {
  const body: Block = { x: -26, y: -16, w: 52, d: 32, h: 22 };
  const clock: Block = { x: 2, y: 6, w: 15, d: 15, h: 50 };
  const slate = snow ? SNOW : '#44698c';
  const [front, side, high] = [windows(body, 'L', 5, 1, 0.25, 0.95), windows(body, 'R', 3, 1, 0.25, 0.95), windows(clock, 'R', 1, 1, 0.3, 0.55)];
  const tip = iso(9.5, 13.5, 76);
  const spire = poly([iso(1, 22, 50), iso(18, 22, 50), tip], slate) + poly([iso(18, 22, 50), iso(18, 5, 50), tip], darker(slate, 0.25)) + line([tip, [tip[0], tip[1] - 8]], '#c89b2c', 1.6);
  const [fx, fy] = iso(9.5, 21, 40);
  const [sx, sy] = iso(17, 13.5, 40);
  const face = (x: number, y: number, fill: string) => oval(x, y, 4.2, 4.8, fill, INK) + line([[x, y - 2.8], [x, y], [x + 2, y + 1]], '#33413c', 0.9);
  return {
    day: shadow(6, 5, 52, 23) + box(body, '#f2e6cd') + front.day + side.day + roof(body, 15, slate, '#f2e6cd', 'x') + box(clock, '#f7edd8') + high.day + spire
      + poly(patch(clock, 'L', 0.3, 0, 0.7, 0.22), '#6f4429') + face(fx, fy, '#fffdf4') + face(sx, sy, '#e9e4d4'),
    night: front.night + side.night + high.night + oval(fx, fy, 4, 4.6, LAMP) + oval(sx, sy, 4, 4.6, LAMP),
  };
}

function church(snow: boolean): { day: string; night: string } {
  const nave: Block = { x: -20, y: -11, w: 36, d: 22, h: 18 };
  const bell: Block = { x: 10, y: -8, w: 15, d: 15, h: 40 };
  const cover = snow ? SNOW : '#8a4a37';
  const front = windows(nave, 'L', 4, 1, 0.2, 0.95);
  const high = windows(bell, 'L', 1, 2, 0.45, 0.95);
  const tip = iso(17.5, -0.5, 82);
  return {
    day: shadow(8, 4, 40, 18) + box(nave, '#f8f4ea') + front.day + roof(nave, 16, cover, '#f8f4ea', 'x') + box(bell, '#fbf8f0') + high.day
      + poly(patch(bell, 'R', 0.3, 0, 0.7, 0.3), '#7a4b2c') + poly([iso(9, 8, 40), iso(26, 8, 40), tip], cover) + poly([iso(26, 8, 40), iso(26, -9, 40), tip], darker(cover, 0.25))
      + line([tip, [tip[0], tip[1] - 9]], '#c89b2c', 1.6) + line([[tip[0] - 2.8, tip[1] - 6], [tip[0] + 2.8, tip[1] - 6]], '#c89b2c', 1.6),
    night: front.night + high.night,
  };
}

/** The town's workshops: saw-tooth roof. */
function works(snow: boolean): { day: string; night: string } {
  const block: Block = { x: -30, y: -17, w: 60, d: 34, h: 18 };
  const [front, side] = [windows(block, 'L', 6, 1, 0.3, 0.9), windows(block, 'R', 3, 1, 0.3, 0.9)];
  const teeth = [0, 1, 2].map((i) => {
    const x = -30 + i * 20;
    return poly([iso(x, -17, 18), iso(x, 17, 18), iso(x + 4, 17, 30), iso(x + 4, -17, 30)], '#b9d3de') + poly([iso(x, 17, 18), iso(x + 20, 17, 18), iso(x + 4, 17, 30)], '#b8694f')
      + poly([iso(x + 4, 17, 30), iso(x + 4, -17, 30), iso(x + 20, -17, 18), iso(x + 20, 17, 18)], snow ? SNOW : '#7e8b8f');
  }).join('');
  return { day: shadow(8, 5, 56, 25) + box(block, '#b8694f') + front.day + side.day + teeth, night: front.night + side.night };
}

function gutters(points: readonly Point[], colour: string, width: number): string {
  return line(points, darker(colour, 0.45), width + 1.6) + line(points, colour, width) + line(points.map(([x, y]) => [x - width * 0.2, y - width * 0.25] as const), lighter(colour, 0.5), width * 0.28);
}

function oldCoal(snow: boolean): { day: string; night: string } {
  const boiler: Block = { x: -34, y: -26, w: 42, d: 40, h: 62 };
  const turbines: Block = { x: 8, y: -22, w: 58, d: 34, h: 28 };
  const brick = '#a5715b';
  const [a, b, c] = [windows(boiler, 'L', 4, 3, 0.2, 0.95), windows(turbines, 'L', 6, 1, 0.3, 0.9), windows(turbines, 'R', 3, 1, 0.3, 0.9)];
  const bands = [{ from: 0.72, to: 0.8, colour: '#c8473a' }, { from: 0.88, to: 0.96, colour: '#c8473a' }];
  const heap = poly([[-112, 20], [-96, -3], [-78, -14], [-62, -2], [-48, 22], [-78, 31]], '#2d3033') + poly([[-96, -3], [-78, -14], [-74, 4], [-92, 18]], snow ? SNOW : '#4a4f52', '') + poly([[-78, -14], [-62, -2], [-74, 4]], '#3b4043', '');
  const belt = [line([[-82, -8], [-36, -58]], '#4b5356', 9), line([[-82, -10], [-36, -60]], '#c9b27a', 4), line([[-66, 6], [-66, -26]], '#4b5356', 2.4), line([[-51, 4], [-51, -42]], '#4b5356', 2.4)].join('');
  const fence = [[-118, 28], [-60, 52], [0, 62], [58, 48], [112, 22]] as Point[];
  return {
    day: ground(122, 60, '#a39a88') + shadow(14, 12, 96, 40) + tower([-26, -14], 11, 8, 124, '#d9cfc0', bands) + tower([2, -20], 11, 8, 126, '#d9cfc0', bands)
      + heap + belt + box(boiler, brick, snow ? SNOW : '#7a6d66') + a.day + box({ x: -26, y: -16, w: 20, d: 18, h: 12, z: 62 }, '#8d8b86', snow ? SNOW : undefined)
      + box(turbines, '#c9b394') + b.day + c.day + roof(turbines, 11, snow ? SNOW : '#6b5a52', '#c9b394')
      + gutters([[34, -30], [34, -52], [8, -62]], '#a8b0b0', 6) + box({ x: 52, y: 20, w: 16, d: 12, h: 11 }, '#8f9a9b', snow ? SNOW : undefined)
      + line(fence, '#5b6462', 1.2) + fence.flatMap(([x, y], i) => i === fence.length - 1 ? [] : [0, 0.33, 0.66].map((t) => line([[x + (fence[i + 1][0] - x) * t, y + (fence[i + 1][1] - y) * t], [x + (fence[i + 1][0] - x) * t, y + (fence[i + 1][1] - y) * t - 8]], '#5b6462', 1.4))).join(''),
    night: a.night + b.night + c.night + oval(-26, -139, 3, 2.4, '#ff6a4a') + oval(2, -147, 3, 2.4, '#ff6a4a'),
  };
}

function newCoal(snow: boolean): { day: string; night: string } {
  const boiler: Block = { x: -30, y: -20, w: 34, d: 34, h: 66 };
  const filter: Block = { x: 6, y: -20, w: 30, d: 26, h: 34 };
  const [a, b] = [windows(boiler, 'L', 3, 4, 0.12, 0.95), windows(filter, 'L', 3, 1, 0.3, 0.7)];
  return {
    day: ground(98, 48, '#a7a79c') + shadow(12, 10, 74, 32) + tower([22, -18], 8, 6, 110, '#e8e6df', [{ from: 0.86, to: 0.94, colour: '#3b6e96' }]) + box(boiler, '#6d8798', snow ? SNOW : '#93a7b1') + a.day
      + poly(patch(boiler, 'L', 0, 0.9, 1, 1), '#3b6e96') + poly(patch(boiler, 'R', 0, 0.9, 1, 1), '#2b5474') + box(filter, '#c3c9c6', snow ? SNOW : undefined) + b.day + gutters([[10, -50], [24, -58], [26, -34]], '#a8b0b0', 7)
      + poly([[-88, 14], [-74, -6], [-60, -12], [-46, 2], [-38, 18], [-62, 26]], '#2d3033') + poly([[-74, -6], [-60, -12], [-58, 4], [-72, 14]], snow ? SNOW : '#4a4f52', '')
      + line([[-60, -8], [-32, -52]], '#4b5356', 8) + line([[-60, -10], [-32, -54]], '#8fb0c4', 3.4),
    night: a.night + b.night + oval(22, -129, 3, 2.4, '#ff6a4a'),
  };
}

function gas(snow: boolean): { day: string; night: string } {
  const main: Block = { x: -38, y: -14, w: 46, d: 34, h: 26 };
  const boiler: Block = { x: 12, y: -16, w: 22, d: 30, h: 38 };
  const [a, b] = [windows(main, 'L', 4, 1, 0.3, 0.85), windows(boiler, 'R', 2, 2, 0.2, 0.9)];
  return {
    day: ground(90, 45, '#b0aa9a') + shadow(10, 9, 70, 30) + tower([24, -14], 7, 5.5, 66, '#dfe3e0', [{ from: 0.8, to: 0.92, colour: '#d99a2b' }]) + box(boiler, '#b9c3c4', snow ? SNOW : undefined) + b.day
      + box(main, '#e9dfc8') + a.day + roof(main, 9, snow ? SNOW : '#4e7f8c', '#e9dfc8') + gutters([[-58, 24], [-58, 10], [-40, 2]], '#e0a92e', 5) + gutters([[-48, 32], [-10, 46], [14, 36], [14, 20]], '#e0a92e', 4.5)
      + tower([60, 12], 13, 13, 15, '#eef0ea', [{ from: 0.4, to: 0.55, colour: '#d99a2b' }]),
    night: a.night + b.night,
  };
}

function quickGas(snow: boolean): { day: string; night: string } {
  const unit = (x: number, y: number): string => {
    const block: Block = { x, y, w: 40, d: 15, h: 14 };
    return tower([iso(x + 8, y + 7)[0], iso(x + 8, y + 7)[1] - 8], 5.5, 4.5, 24, '#c9cecb', [{ from: 0.75, to: 0.92, colour: '#c0562f' }]) + box(block, '#e4e8e4', snow ? SNOW : '#c9d1cf')
      + poly(patch(block, 'L', 0.55, 0.15, 0.95, 0.85), '#5f7480') + [0.62, 0.7, 0.78, 0.86].map((u) => line([patch(block, 'L', u, 0.18, u, 0.8)[0], patch(block, 'L', u, 0.18, u, 0.8)[2]], '#c4d0d3', 1)).join('') + poly(patch(block, 'L', 0, 0.8, 1, 1), '#c0562f', '');
  };
  const lamp = (x: number, y: number) => oval(x, y, 3, 3, LAMP);
  return {
    day: ground(72, 37, '#b3ac9b') + shadow(6, 8, 56, 24) + unit(-30, -22) + unit(-12, 8) + tower([46, 6], 11, 11, 18, '#f3efe2', [{ from: 0.4, to: 0.6, colour: '#c0562f' }]) + gutters([[36, 14], [22, 20], [14, 14]], '#e0a92e', 4),
    night: lamp(-34, 2) + lamp(-2, 24) + lamp(46, -14),
  };
}

function nuclear(snow: boolean): { day: string; night: string } {
  const [x, y, h] = [34, -4, 74];
  const side = (t: number) => 30 - 26 * t + 17.5 * t * t;
  const wall = Array.from({ length: 11 }, (_, i) => i / 10);
  const cooling = path(`${curve([...wall.map((t) => [x - side(t), y - h * t] as const)])}L${x + side(1)} ${y - h}${curve([...wall].reverse().map((t) => [x + side(t), y - h * t] as const)).replace(/^M[^C]*/, '')}A${side(0)} ${side(0) * 0.42} 0 0 1 ${x - side(0)} ${y}Z`, `fill="#e6e3da" ${INK}`)
    + path(`${curve(wall.map((t) => [x + side(t) * 0.1, y + side(t) * 0.4 - h * t] as const))}L${x + side(1)} ${y - h}${curve([...wall].reverse().map((t) => [x + side(t), y - h * t] as const)).replace(/^M[^C]*/, '')}Z`, 'fill="#16282f" opacity="0.2"')
    + oval(x, y - h, side(1), side(1) * 0.42, '#c9c7bf', INK) + oval(x, y - h, side(1) * 0.82, side(1) * 0.32, '#5d6769');
  const hallBlock: Block = { x: -34, y: 6, w: 44, d: 22, h: 18 };
  const a = windows(hallBlock, 'L', 5, 1, 0.3, 0.85);
  const dome = `<path d="M-60 -8V-36A24 26 0 0 1 -12 -36V-8A24 11 0 0 1 -60 -8Z" fill="#dfe6ea" ${INK}/><path d="M-32 2V-61Q-12 -58 -12 -36V-8Q-14 1 -32 3Z" fill="#16282f" opacity="0.18"/><path d="M-60 -34A24 9 0 0 0 -12 -34" fill="none" stroke="#7b5ea7" stroke-width="4"/>${snow ? `<path d="M-57 -44A22 24 0 0 1 -15 -44Q-36 -52 -57 -44Z" fill="${SNOW}"/>` : ''}`;
  return {
    day: ground(98, 48, '#b0b0a6') + shadow(16, 6, 78, 30) + cooling + dome + box(hallBlock, '#ccd6dc') + a.day + roof(hallBlock, 6, snow ? SNOW : '#7b6a9a', '#ccd6dc'),
    night: a.night + oval(-36, -64, 3, 2.4, '#ff6a4a'),
  };
}

function dam(): { wall: string; flow: string; night: string } {
  const crest = -66;
  const wallShape: Point[] = [[-112, crest], [112, crest], [92, 0], [70, 10], [-70, 10], [-92, 0]];
  const gate = (x: number) => ({ mouth: [[x - 15, crest + 14], [x + 15, crest + 14], [x + 17, 12], [x - 17, 12]] as Point[] });
  const gates = [-44, 0, 44];
  const joints = [-88, -66, -22, 22, 66, 88].map((x) => line([[x * 1.02, crest + 6], [x * 0.94, 8]], '#8d8778', 1, 'opacity="0.7"')).join('');
  const pier = (x: number) => poly([[x - 5, crest + 4], [x + 5, crest + 4], [x + 7, 14], [x - 7, 14]], '#d8d1c1') + poly([[x + 1, crest + 4], [x + 5, crest + 4], [x + 7, 14], [x + 2, 14]], '#a59d8c', '');
  const cabin = (x: number) => poly([[x - 9, crest - 14], [x + 9, crest - 14], [x + 9, crest + 3], [x - 9, crest + 3]], '#d9d2c3') + poly([[x - 11, crest - 18], [x + 11, crest - 18], [x + 9, crest - 13], [x - 9, crest - 13]], '#5d7a8f') + `<rect x="${x - 5}" y="${crest - 10}" width="10" height="7" fill="${GLASS}" stroke="#fff6e0" stroke-width="0.8"/>`;
  const random = dice(77);
  const flank = [[-108, 10, 40], [-92, 20, 26], [106, 12, 38], [90, 21, 24], [-120, -14, 34], [120, -14, 34]].map(([x, y, size]) => put(x, y, boulder(size, '#94938c', random, null))).join('');
  return {
    wall: oval(0, 12, 104, 13, '#14251d', 'opacity="0.35"') + poly(wallShape, '#bdb5a4') + poly([[20, crest], [112, crest], [92, 0], [70, 10], [20, 10]], '#16282f', 'opacity="0.09"') + joints
      + gates.map((x) => poly(gate(x).mouth, '#6e6a60')).join('') + [-66, -22, 22, 66].map(pier).join('') + poly([[-116, crest - 5], [116, crest - 5], [112, crest + 5], [-112, crest + 5]], '#e2dbcc')
      + line([[-112, crest - 11], [112, crest - 11]], '#6b7370', 1) + Array.from({ length: 23 }, (_, i) => line([[-110 + i * 10, crest - 11], [-110 + i * 10, crest - 5]], '#6b7370', 0.9)).join('') + gates.map(cabin).join('') + flank,
    flow: gates.map((x) => poly(gate(x).mouth, '#8fd0ea', '') + [-9, -2, 6, 11].map((dx, i) => line([[x + dx, crest + 16 + i], [x + dx * 1.2, 10]], i % 2 ? '#d9f3fc' : '#fafeff', i % 2 ? 3.4 : 2.2, 'opacity="0.85"')).join('')).join('')
      + Array.from({ length: 26 }, (_, i) => oval(-66 + i * 5.3, 13 + (i % 3) * 2.4, 7 - (i % 4), 4, '#f8feff', 'opacity="0.85"')).join(''),
    night: gates.map((x) => `<rect x="${x - 5}" y="${crest - 10}" width="10" height="7" fill="${LAMP}" stroke="${LAMP}" stroke-opacity="0.4" stroke-width="4"/>`).join(''),
  };
}

function powerhouse(snow: boolean): { day: string; night: string } {
  const block: Block = { x: -26, y: -15, w: 52, d: 30, h: 26 };
  const [a, b] = [windows(block, 'L', 5, 1, 0.18, 0.95), windows(block, 'R', 3, 1, 0.18, 0.95)];
  return {
    day: box({ x: -32, y: -21, w: 64, d: 42, h: 9, z: -8 }, '#b9b1a0') + box(block, '#efe3c9') + a.day + b.day + roof(block, 11, snow ? SNOW : '#3f7396', '#efe3c9')
      + gutters([[-50, -34], [-38, -34], [-34, -22], [-34, -8]], '#aab3b4', 7),
    night: a.night + b.night,
  };
}

function solarUnit(snow: boolean): string {
  const row = (y: number): string => {
    const at = (u: number, v: number): Point => iso(-34 + u * 68, y + 8 - v * 13, 4 + v * 13);
    let art = shadow(iso(0, y + 4)[0] + 3, iso(0, y + 4)[1] + 3, 33, 17) + [0.1, 0.5, 0.9].map((u) => line([iso(-34 + u * 68, y - 4, 0), at(u, 0.95)], '#69757a', 1.8)).join('');
    art += poly([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], '#214f86', 'stroke="#e9f0f2" stroke-width="1.6" stroke-linejoin="round"');
    art += poly([at(0.02, 0.55), at(0.42, 0.05), at(0.62, 0.05), at(0.18, 0.95), at(0.02, 0.95)], '#6fa3d8', 'opacity="0.5"');
    for (let i = 1; i < 6; i += 1) art += line([at(i / 6, 0), at(i / 6, 1)], '#a9c6e2', 0.9);
    art += line([at(0, 0.5), at(1, 0.5)], '#a9c6e2', 0.9);
    if (snow) art += poly([at(0, 0), at(1, 0), at(1, 0.14), at(0, 0.14)], SNOW, '');
    return art;
  };
  return row(-14) + row(12);
}

const CELL: Block = { x: -24, y: -10, w: 48, d: 20, h: 22 };
function batteryUnit(snow: boolean): string {
  return shadow(5, 4, 36, 16) + box(CELL, '#eef3ef', snow ? SNOW : '#cfdad4') + poly(patch(CELL, 'L', 0.08, 0.22, 0.86, 0.78), '#24332e') + poly(patch(CELL, 'L', 0.86, 0.38, 0.91, 0.62), '#24332e')
    + poly(patch(CELL, 'L', 0, 0.88, 1, 1), '#3d9a5f', '') + [0.25, 0.5, 0.75].map((u) => line([patch(CELL, 'R', u, 0.2, u, 0.8)[0], patch(CELL, 'R', u, 0.2, u, 0.8)[2]], '#7f908a', 1.6)).join('');
}
const batteryBar = (index: number): string => poly(patch(CELL, 'L', 0.11 + index * 0.148, 0.29, 0.225 + index * 0.148, 0.71), '#7dea8f', 'stroke="#c9ffd2" stroke-width="0.6"');

function turbine(): { tower: string; blades: string } {
  const blade = `<path d="M-2.2 -3C-5 -14 -2.6 -34 0 -46C1.6 -34 3 -14 2 -3Z" fill="#fdfefe" stroke="#4e6068" stroke-width="1"/><path d="M0.4 -4L0 -44C1.4 -32 2.6 -14 1.8 -4Z" fill="#b9c8cf"/>`;
  return {
    tower: shadow(9, 1, 17, 5) + oval(0, 0, 9, 4, '#a9a99f', INK) + poly([[-3.6, 0], [3.6, 0], [1.9, -98], [-1.9, -98]], '#f7faf9') + poly([[0.8, 0], [3.6, 0], [1.9, -98], [0.6, -98]], '#a9b9bf', '') + `<rect x="-4" y="-103" width="13" height="7.5" rx="3" fill="#eef3f2" ${INK}/>`,
    blades: [0, 120, 240].map((turn) => `<g transform="rotate(${turn})">${blade}</g>`).join('') + oval(0, 0, 4, 4, '#dfe7e8', INK),
  };
}

/** Four steps from cleared ground to an almost finished building, always the same place and size. */
function site(stage: number): string {
  const random = dice(5);
  const levels = [0, 1, 2, 3][stage];
  let art = ground(92, 46, '#b9956a') + [[-60, 10], [40, 26], [-10, 34], [62, -6]].map(([x, y]) => oval(x, y, 9, 3, '#8d6c49', 'opacity="0.6"')).join('');
  const slab: Block = { x: -34, y: -24, w: 68, d: 48, h: 4 };
  if (stage === 0) {
    art += line([iso(-34, -24), iso(34, -24), iso(34, 24), iso(-34, 24), iso(-34, -24)], '#fff3cf', 1.8, 'stroke-dasharray="6 5"') + [[-34, -24], [34, -24], [34, 24], [-34, 24]].map(([x, y]) => line([iso(x, y), iso(x, y, 11)], '#d8562f', 2.6)).join('');
    art += put(-8, 8, `<path d="M-20 0H8L10 -8H-22Z" fill="#3c4446" ${INK}/><path d="M-16 -8H6V-15L0 -24H-10V-15H-16Z" fill="#f0b323" ${INK}/><path d="M-8 -22H-2L3 -15H-8Z" fill="#8fb3c4"/>${line([[6, -14], [24, -32], [36, -16]], '#f0b323', 4)}<path d="M32 -18L42 -14L34 -4L28 -10Z" fill="#59615f" ${INK}/>`);
  } else {
    art += shadow(6, 8, 62, 28) + box(slab, '#c9c6bc');
    const walls: Block = { x: -26, y: -17, w: 52, d: 34, h: levels * 16, z: 4 };
    if (stage > 1) art += box({ ...walls, h: (levels - 1) * 16 + (stage === 3 ? 12 : 0) }, '#d9d3c4');
    if (stage === 3) art += [0.2, 0.5, 0.8].map((u) => poly(patch({ ...walls, h: 44 }, 'L', u - 0.09, 0.45, u + 0.09, 0.8), '#7c98a6')).join('');
    const [scaffold, deck] = ['#7a8488', '#d8a24a'];
    const reach = { x: -32, y: -22, w: 64, d: 44 };
    for (let level = 0; level <= levels; level += 1) {
      const z = 4 + level * 16;
      if (level > 0) art += line([iso(reach.x, reach.y + reach.d, z), iso(reach.x + reach.w, reach.y + reach.d, z), iso(reach.x + reach.w, reach.y, z)], deck, 2.6) + line([iso(reach.x, reach.y + reach.d, z + 6), iso(reach.x + reach.w, reach.y + reach.d, z + 6), iso(reach.x + reach.w, reach.y, z + 6)], scaffold, 1);
    }
    const top = 4 + levels * 16 + 8;
    for (let i = 0; i <= 5; i += 1) art += line([iso(reach.x + reach.w * i / 5, reach.y + reach.d, 0), iso(reach.x + reach.w * i / 5, reach.y + reach.d, top)], scaffold, 1.7);
    for (let i = 1; i <= 3; i += 1) art += line([iso(reach.x + reach.w, reach.y + reach.d * (1 - i / 3), 0), iso(reach.x + reach.w, reach.y + reach.d * (1 - i / 3), top)], scaffold, 1.7);
    for (let i = 0; i < 5; i += 2) art += line([iso(reach.x + reach.w * i / 5, reach.y + reach.d, 4), iso(reach.x + reach.w * (i + 1) / 5, reach.y + reach.d, 20)], scaffold, 1);
  }
  art += put(-62, 22, boulder(16, '#a58d6c', random, null)) + poly([[52, 30], [74, 20], [78, 24], [56, 34]], '#c9984f') + poly([[52, 26], [74, 16], [78, 20], [56, 30]], '#dfb26a');
  return art;
}

function crane(): string {
  const yellow = '#efb12a';
  const mast = Array.from({ length: 9 }, (_, i) => line([[-4, -i * 13], [4, -(i + 1) * 13]], '#b57c12', 1.3) + line([[4, -i * 13], [-4, -(i + 1) * 13]], '#b57c12', 1.3)).join('');
  const jib = Array.from({ length: 9 }, (_, i) => line([[-4 - i * 9, -117], [-8.5 - i * 9, -124], [-13 - i * 9, -117]], '#b57c12', 1.2)).join('');
  return shadow(4, 1, 16, 5) + poly([[-9, 0], [9, 0], [8, -5], [-8, -5]], '#8d918b') + mast + line([[-4, 0], [-4, -120]], yellow, 2.4) + line([[4, 0], [4, -120]], yellow, 2.4) + jib
    + line([[-86, -117], [34, -117]], yellow, 2.6) + line([[-84, -118], [-4, -125], [0, -136], [30, -118]], '#5b6462', 1.1) + poly([[-5, -120], [6, -120], [0, -137]], yellow)
    + poly([[20, -116], [34, -116], [34, -105], [20, -105]], '#7b817d') + poly([[4, -116], [14, -116], [14, -106], [4, -106]], '#a9cbd9') + line([[-62, -117], [-62, -74]], '#33403c', 1.1) + poly([[-70, -74], [-54, -74], [-54, -69], [-70, -69]], '#b9713f');
}

function pylon(): string {
  const steel = '#7f8d94';
  const arm = (y: number, half: number) => line([[-half, y], [0, y - 5], [half, y], [-half, y]], steel, 1.8) + line([[-half, y], [-half, y + 6]], '#2d7a5c', 2.2) + line([[half, y], [half, y + 6]], '#2d7a5c', 2.2);
  const brace = [0, 1, 2, 3].map((i) => {
    const [a, b] = [11 - i * 2.4, 11 - (i + 1) * 2.4];
    return line([[-a, -i * 15], [b, -(i + 1) * 15]], steel, 1.1) + line([[a, -i * 15], [-b, -(i + 1) * 15]], steel, 1.1);
  }).join('');
  return shadow(4, 0, 16, 5) + line([[-11, 0], [-2, -56], [0, -80]], steel, 2.3) + line([[11, 0], [2, -56], [0, -80]], darker(steel, 0.25), 2.3) + brace + arm(-54, 18) + arm(-68, 13);
}

/** A soft round cloud of one colour, for smoke and exhaust. */
const puff = (colour: string, edge: string): string => [[0, 0, 17], [-10, 4, 12], [11, 3, 12], [-4, -9, 12], [7, -8, 11]].map(([x, y, r]) => oval(x, y, r, r, edge)).join('') + [[-2, -2, 14], [-11, 2, 9], [9, 1, 9], [-5, -11, 9]].map(([x, y, r]) => oval(x, y, r, r, colour)).join('');
/** Water vapour is broad, white and flat underneath, with a pale blue edge. Nothing like a ragged grey puff of smoke. */
const vapour = (): string => path('M-34 8C-44 6 -42 -8 -30 -8C-30 -20 -12 -24 -5 -15C2 -26 22 -22 22 -10C34 -12 42 4 32 8Z', 'fill="#cfe5f0"') + path('M-32 5C-39 3 -37 -6 -28 -6C-28 -17 -12 -20 -5 -12C2 -22 20 -18 20 -8C30 -9 36 2 29 4Z', 'fill="#ffffff"');

const sun = (): string => Array.from({ length: 12 }, (_, i) => `<path d="M-3 -23L0 -33L3 -23Z" fill="#ffd34d" transform="rotate(${i * 30})"/>`).join('') + oval(0, 0, 20, 20, '#ffc93a', 'stroke="#fff3c4" stroke-width="2.5"') + oval(-5, -6, 10, 9, '#ffe48a', 'opacity="0.8"');
const moon = (): string => path('M6 -19A20 20 0 1 0 19 9A16 16 0 0 1 6 -19Z', 'fill="#fdf3cf" stroke="#ffffff" stroke-opacity="0.5" stroke-width="3"') + [[26, -20], [-26, -14], [30, 14]].map(([x, y]) => path(`M${x} ${y - 5}L${x + 1.3} ${y - 1.3}L${x + 5} ${y}L${x + 1.3} ${y + 1.3}L${x} ${y + 5}L${x - 1.3} ${y + 1.3}L${x - 5} ${y}L${x - 1.3} ${y - 1.3}Z`, 'fill="#fdf3cf"')).join('');

function cloud(): string {
  return path('M-92 14C-118 10 -112 -16 -84 -14C-84 -40 -44 -48 -28 -28C-10 -52 36 -48 40 -22C62 -34 92 -20 86 -2C112 -4 114 16 92 16Z', 'fill="#dfe8ec"') + path('M-86 4C-104 0 -98 -14 -80 -12C-80 -36 -44 -43 -28 -24C-10 -46 32 -43 36 -18C58 -30 86 -16 78 -2C54 -12 40 4 14 -4C-10 -12 -30 6 -50 -2C-64 -6 -76 0 -86 4Z', 'fill="#ffffff"');
}

/** A bolt with a line through it: this building has no electricity. */
const noPower = (): string => oval(0, 0, 9.5, 9.5, '#fff4d6', 'stroke="#7a1d14" stroke-width="2"') + poly([[1.5, -7], [-4.5, 1], [-0.5, 1], [-1.5, 7], [4.5, -1.5], [0.5, -1.5]], '#17332f', '') + line([[-6.4, -6.4], [6.4, 6.4]], '#a3261b', 2.4);

export function drawSprites(snow: boolean): Record<string, Sprite> {
  const sprites: Record<string, Sprite> = {};
  const add = (name: string, [left, up, right, down]: readonly [number, number, number, number], art: string) => { sprites[name] = { left, up, right, down, art }; };
  const pair = (name: string, size: readonly [number, number, number, number], both: { day: string; night: string }) => {
    add(name, size, both.day);
    add(`${name}:lights`, size, both.night);
  };
  HOUSES.forEach((style, i) => pair(`house-${i}`, [38, 46, 40, 22], house(style, snow, i + 1)));
  pair('shop-0', [42, 48, 46, 26], shop(snow, '#ead3ad', '#c8473a'));
  pair('shop-1', [42, 48, 46, 26], shop(snow, '#cfdcdf', '#3f7f6a'));
  pair('flats', [44, 72, 52, 24], flats(snow));
  pair('hall', [54, 90, 60, 30], hall(snow));
  pair('church', [40, 104, 50, 24], church(snow));
  pair('works', [52, 52, 66, 32], works(snow));
  pair('coal-old', [126, 154, 126, 66], oldCoal(snow));
  pair('coal-new', [100, 136, 100, 50], newCoal(snow));
  pair('gas', [92, 90, 92, 50], gas(snow));
  pair('gas-quick', [74, 52, 74, 40], quickGas(snow));
  pair('nuclear', [100, 86, 100, 50], nuclear(snow));
  const pond = curve([[-92, -6], [-60, -30], [0, -36], [60, -28], [92, -4], [74, 16], [-74, 16]], true);
  add('pond-bed', [104, 44, 104, 26], path(pond, `fill="${snow ? '#b9b6ae' : '#b7a684'}" stroke="#7b7566" stroke-width="7"`));
  add('pond', [104, 44, 104, 26], path(pond, 'fill="#2f86ab" stroke="#a9dcea" stroke-width="2"') + [[-40, -14], [10, -22], [36, -6], [-14, -4]].map(([x, y]) => path(`M${x} ${y}q6 -3 11 0t11 0`, 'fill="none" stroke="#a9dcec" stroke-width="1.6"')).join(''));
  const wall = dam();
  add('dam', [142, 90, 142, 34], wall.wall);
  add('dam:flow', [142, 90, 142, 34], wall.flow);
  add('dam:lights', [142, 90, 142, 34], wall.night);
  pair('powerhouse', [60, 58, 60, 36], powerhouse(snow));
  add('solar', [56, 40, 56, 44], solarUnit(snow));
  add('battery', [40, 42, 44, 24], batteryUnit(snow));
  for (let i = 0; i < 5; i += 1) add(`battery:${i}`, [40, 42, 44, 24], batteryBar(i));
  const wind = turbine();
  add('turbine', [12, 106, 28, 8], wind.tower);
  add('blades', [48, 48, 48, 48], wind.blades);
  for (let stage = 0; stage < 4; stage += 1) add(`site-${stage}`, [96, 76, 96, 50], site(stage));
  add('crane', [92, 140, 38, 8], crane());
  add('pylon', [22, 84, 22, 8], pylon());
  add('smoke', [24, 24, 24, 20], puff('#77716c', '#514c49'));
  add('exhaust', [24, 24, 24, 20], puff('#dcdad3', '#b9b7ae'));
  add('vapour', [46, 28, 44, 12], vapour());
  add('cloud', [120, 54, 118, 20], cloud());
  add('sun', [36, 36, 36, 36], sun());
  add('moon', [36, 36, 36, 36], moon());
  add('no-power', [12, 12, 12, 12], noPower());
  add('glint', [13, 5, 13, 5], path('M-11 1Q-5 -3 0 0T11 -1', 'fill="none" stroke="#f2fcff" stroke-width="2.4" stroke-linecap="round"'));
  add('glow', [32, 32, 32, 32], '<circle r="31" fill="url(#glow)"/>');
  add('tree', [16, 50, 18, 8], spruce(46, snow ? ['#1f4137', '#315c4a', '#567d68'] : PINES, dice(9), snow ? SNOW : null));
  return sprites;
}

export const SHEET_DEFS = `<defs><radialGradient id="glow"><stop offset="0" stop-color="${LAMP}" stop-opacity="0.75"/><stop offset="0.4" stop-color="${LAMP}" stop-opacity="0.28"/><stop offset="1" stop-color="${LAMP}" stop-opacity="0"/></radialGradient></defs>`;
