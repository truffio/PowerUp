/** Small vector drawing kit. Everything on the map is drawn with these few shapes, so the light always comes from the upper left. */
export type Point = readonly [number, number];

const round = (value: number): number => Math.round(value * 10) / 10;
export const list = (points: readonly Point[]): string => points.map(([x, y]) => `${round(x)},${round(y)}`).join(' ');

/** Repeatable random numbers from 0 to 1: the valley looks the same every time. */
export function dice(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mixes two `#rrggbb` colours; 0 gives the first, 1 the second. */
export function mix(from: string, to: string, share: number): string {
  const part = (colour: string, at: number) => parseInt(colour.slice(at, at + 2), 16);
  return `#${[1, 3, 5].map((at) => Math.round(part(from, at) + (part(to, at) - part(from, at)) * share).toString(16).padStart(2, '0')).join('')}`;
}
export const lighter = (colour: string, share = 0.2): string => mix(colour, '#fffbe8', share);
export const darker = (colour: string, share = 0.2): string => mix(colour, '#16282f', share);

export const INK = 'stroke="#25352f" stroke-opacity="0.6" stroke-width="0.9" stroke-linejoin="round"';
export const poly = (points: readonly Point[], fill: string, extra = INK): string => `<polygon points="${list(points)}" fill="${fill}" ${extra}/>`;
export const path = (d: string, extra: string): string => `<path d="${d}" ${extra}/>`;
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, extra = ''): string =>
  `<ellipse cx="${round(x)}" cy="${round(y)}" rx="${round(rx)}" ry="${round(ry)}" fill="${fill}" ${extra}/>`;
export const line = (points: readonly Point[], colour: string, width: number, extra = ''): string =>
  `<polyline points="${list(points)}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

/** A soft curve through every point. */
export function curve(points: readonly Point[], closed = false): string {
  const count = points.length;
  const at = (index: number): Point => closed ? points[(index + count) % count] : points[Math.max(0, Math.min(count - 1, index))];
  let d = `M${round(points[0][0])} ${round(points[0][1])}`;
  for (let i = 0; i < (closed ? count : count - 1); i += 1) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${round(b[0] + (c[0] - a[0]) / 6)} ${round(b[1] + (c[1] - a[1]) / 6)} ${round(c[0] - (e[0] - b[0]) / 6)} ${round(c[1] - (e[1] - b[1]) / 6)} ${round(c[0])} ${round(c[1])}`;
  }
  return closed ? `${d}Z` : d;
}

/** Ground to screen: x runs down to the right, y down to the left, z up. */
export const iso = (x: number, y: number, z = 0): Point => [(x - y) * 0.86, (x + y) * 0.46 - z];

export interface Block { x: number; y: number; w: number; d: number; h: number; z?: number }
type Side = 'L' | 'R';
/** A patch of a wall, measured from 0 to 1 along and up it. */
export function patch(block: Block, side: Side, u0: number, v0: number, u1: number, v1: number): Point[] {
  const z = block.z ?? 0;
  const on = (u: number, v: number): Point => side === 'L'
    ? iso(block.x + u * block.w, block.y + block.d, z + v * block.h)
    : iso(block.x + block.w, block.y + block.d * (1 - u), z + v * block.h);
  return [on(u0, v0), on(u1, v0), on(u1, v1), on(u0, v1)];
}

export function box(block: Block, colour: string, top = lighter(colour, 0.35)): string {
  const { x, y, w, d, h, z = 0 } = block;
  return poly(patch(block, 'L', 0, 0, 1, 1), colour) + poly(patch(block, 'R', 0, 0, 1, 1), darker(colour, 0.22))
    + poly([iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], top);
}

/** A pitched roof with its ridge along `x` or `y`, with tile lines. */
export function roof(block: Block, rise: number, colour: string, wall: string, ridge: 'x' | 'y' = 'x', over = 3): string {
  const { x, y, w, d } = block;
  const z = (block.z ?? 0) + block.h;
  const [x0, x1, y0, y1] = [x - over, x + w + over, y - over, y + d + over];
  const drop = z - rise * over / ((ridge === 'x' ? d : w) / 2);
  const rows = [0.25, 0.5, 0.75];
  if (ridge === 'x') {
    const middle = y + d / 2;
    return poly([iso(x0, y0, drop), iso(x1, y0, drop), iso(x1, middle, z + rise), iso(x0, middle, z + rise)], darker(colour, 0.25))
      + poly([iso(x + w, y + d, z), iso(x + w, y, z), iso(x + w, middle, z + rise)], darker(wall, 0.22))
      + poly([iso(x0, y1, drop), iso(x1, y1, drop), iso(x1, middle, z + rise), iso(x0, middle, z + rise)], colour)
      + rows.map((t) => line([iso(x0, y1 + (middle - y1) * t, drop + (z + rise - drop) * t), iso(x1, y1 + (middle - y1) * t, drop + (z + rise - drop) * t)], darker(colour, 0.3), 0.6, 'opacity="0.7"')).join('');
  }
  const middle = x + w / 2;
  return poly([iso(x0, y0, drop), iso(x0, y1, drop), iso(middle, y1, z + rise), iso(middle, y0, z + rise)], lighter(colour, 0.15))
    + poly([iso(x, y + d, z), iso(x + w, y + d, z), iso(middle, y + d, z + rise)], wall)
    + poly([iso(x1, y1, drop), iso(x1, y0, drop), iso(middle, y0, z + rise), iso(middle, y1, z + rise)], darker(colour, 0.12))
    + rows.map((t) => line([iso(x1 + (middle - x1) * t, y1, drop + (z + rise - drop) * t), iso(x1 + (middle - x1) * t, y0, drop + (z + rise - drop) * t)], darker(colour, 0.35), 0.6, 'opacity="0.7"')).join('');
}

/** A round tower standing at a screen point, narrowing from `bottom` to `top` radius. */
export function tower([x, y]: Point, bottom: number, top: number, height: number, colour: string, bands: { from: number; to: number; colour: string }[] = []): string {
  const radius = (t: number) => bottom + (top - bottom) * t;
  const ring = (from: number, to: number, fill: string, extra: string) => {
    const [a, b, ya, yb] = [radius(from), radius(to), y - height * from, y - height * to];
    return path(`M${round(x - a)} ${round(ya)}A${round(a)} ${round(a * 0.5)} 0 0 0 ${round(x + a)} ${round(ya)}L${round(x + b)} ${round(yb)}A${round(b)} ${round(b * 0.5)} 0 0 1 ${round(x - b)} ${round(yb)}Z`, `fill="${fill}" ${extra}`);
  };
  const shade = path(`M${round(x + bottom * 0.15)} ${round(y + bottom * 0.49)}A${round(bottom)} ${round(bottom * 0.5)} 0 0 0 ${round(x + bottom)} ${round(y)}L${round(x + top)} ${round(y - height)}A${round(top)} ${round(top * 0.5)} 0 0 1 ${round(x + top * 0.15)} ${round(y - height + top * 0.49)}Z`, 'fill="#16282f" opacity="0.24"');
  const shine = path(`M${round(x - bottom * 0.75)} ${round(y + bottom * 0.3)}L${round(x - bottom * 0.4)} ${round(y + bottom * 0.42)}L${round(x - top * 0.4)} ${round(y - height + top * 0.42)}L${round(x - top * 0.75)} ${round(y - height + top * 0.3)}Z`, 'fill="#fffbe8" opacity="0.35"');
  return ring(0, 1, colour, INK) + bands.map((band) => ring(band.from, band.to, band.colour, '')).join('') + shade + shine
    + oval(x, y - height, top, top * 0.5, darker(colour, 0.15), INK) + oval(x, y - height, top * 0.7, top * 0.32, '#2c3335');
}

/** A spruce about `height` tall, standing at 0,0. */
export function spruce(height: number, [dark, middle, light]: readonly string[], random: () => number, snow: string | null): string {
  const tiers = 5;
  let art = oval(4, 1, height * 0.27, height * 0.09, '#14251d', 'opacity="0.35"') + `<rect x="-1.6" y="-5" width="3.2" height="6" fill="#5a4330"/>`;
  for (let i = 0; i < tiers; i += 1) {
    const base = -height * (0.08 + i * 0.165);
    const tip = Math.max(-height, base - height * 0.36);
    const half = height * 0.29 * (1 - i / (tiers + 0.6)) * (0.92 + random() * 0.16);
    const jag = (x: number, down: number): Point => [x, base + down];
    const hem = [jag(-half, 1), jag(-half * 0.6, -height * 0.035), jag(-half * 0.38, 3), jag(-half * 0.05, -height * 0.02), jag(half * 0.3, 3), jag(half * 0.6, -height * 0.035), jag(half, 1)];
    art += poly([[0, tip], ...[...hem].reverse()], dark, 'stroke="#122a20" stroke-opacity="0.55" stroke-width="0.7" stroke-linejoin="round"')
      + poly([[0, tip], hem[4], hem[3], hem[2], hem[1], hem[0]], middle, '')
      + poly([[-half * 0.06, tip + height * 0.05], [-half * 0.45, base - height * 0.05], hem[0], hem[1]], light, 'opacity="0.85"');
    if (snow) art += poly([[0, tip], [half * 0.42, base - height * 0.09], [half * 0.1, base - height * 0.07], [-half * 0.3, base - height * 0.03], [-half * 0.86, base - 0.5]], snow, 'opacity="0.95"');
  }
  return art;
}

/** A round leafy tree or bush, standing at 0,0. In winter only branches and a little snow are left. */
export function leafy(size: number, [dark, middle, light]: readonly string[], random: () => number, snow: string | null, trunk = true): string {
  let art = oval(3, 0, size * 0.42, size * 0.13, '#14251d', 'opacity="0.32"');
  if (trunk) art += line([[0, 0], [0, -size * 0.45]], '#6a4d35', size * 0.09);
  const middleY = trunk ? -size * 0.62 : -size * 0.26;
  if (snow && trunk) {
    for (const [dx, dy] of [[-0.3, -0.28], [-0.12, -0.42], [0.12, -0.4], [0.3, -0.24]]) art += line([[0, -size * 0.36], [dx * size, middleY + dy * size * 0.8]], '#6a4d35', size * 0.05) + line([[dx * size * 0.4, -size * 0.36 + (middleY + dy * size * 0.8 + size * 0.36) * 0.4 - 1], [dx * size, middleY + dy * size * 0.8 - 1]], snow, size * 0.025);
    return art;
  }
  const puffs = [[-0.24, 0.06, 0.24], [0.24, 0.08, 0.23], [0, 0.12, 0.27], [-0.1, -0.14, 0.26], [0.14, -0.1, 0.22]].map(([x, y, r]) => [x * size, middleY + y * size, r * size * (0.9 + random() * 0.2)]);
  art += puffs.map(([x, y, r]) => oval(x, y, r, r * 0.9, dark, 'stroke="#1c3322" stroke-opacity="0.45" stroke-width="0.8"')).join('');
  art += puffs.map(([x, y, r]) => oval(x - r * 0.14, y - r * 0.14, r * 0.82, r * 0.72, middle)).join('');
  art += puffs.map(([x, y, r]) => oval(x - r * 0.32, y - r * 0.36, r * 0.42, r * 0.32, snow ?? light, 'opacity="0.85"')).join('');
  return art;
}

/** A faceted boulder about `width` wide, standing at 0,0. */
export function boulder(width: number, colour: string, random: () => number, snow: string | null): string {
  const height = width * (0.5 + random() * 0.25);
  const half = width / 2;
  const top: Point = [-width * 0.08, -height];
  const crease: Point = [width * 0.08, -height * 0.45];
  const [left, right, front] = [[-half, -height * 0.18], [half, -height * 0.22], [width * 0.02, height * 0.12]] as Point[];
  const [shoulderLeft, shoulderRight] = [[-half * 0.72, -height * 0.72], [half * 0.7, -height * 0.75]] as Point[];
  return oval(width * 0.06, 0, half * 1.08, height * 0.24, '#14251d', 'opacity="0.35"')
    + poly([left, shoulderLeft, top, shoulderRight, right, [half * 0.6, height * 0.06], front, [-half * 0.6, height * 0.08]], colour)
    + poly([shoulderLeft, top, crease, [-half * 0.45, -height * 0.4]], snow ?? lighter(colour, 0.45), '')
    + poly([top, shoulderRight, crease], snow ?? lighter(colour, 0.2), '')
    + poly([crease, shoulderRight, right, [half * 0.6, height * 0.06], front], darker(colour, 0.25), '');
}
