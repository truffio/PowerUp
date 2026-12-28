import type { Season } from '../contract/snapshot';
import { SHEET_DEFS, type Sprite } from './art/sprites';
import { drawLake, drawValley } from './art/valley';
import { WORLD } from './layout';

/** Turns the vector drawings into pictures for WebGL. */
export interface Frame { name: string; x: number; y: number; width: number; height: number }
/** Sheets are a power of two in size, so they stay sharp when the map is small. */
export const SHEET = 2048;
/** Pixels per world unit. */
export const DETAIL = 2;
const GAP = 4;

/** Lays pictures out in rows, tallest first, over as many sheets as needed. */
export function pack(sprites: Record<string, Sprite>): Frame[][] {
  const sheets: Frame[][] = [[]];
  let [x, y, row] = [0, 0, 0];
  const sizes = Object.entries(sprites).map(([name, { left, up, right, down }]) => ({ name, width: Math.ceil((left + right) * DETAIL), height: Math.ceil((up + down) * DETAIL) }));
  for (const { name, width, height } of sizes.sort((a, b) => b.height - a.height || a.name.localeCompare(b.name))) {
    if (x + width > SHEET) [x, y, row] = [0, y + row + GAP, 0];
    if (y + height > SHEET) { sheets.push([]); [x, y, row] = [0, 0, 0]; }
    sheets[sheets.length - 1].push({ name, x, y, width, height });
    x += width + GAP;
    row = Math.max(row, height);
  }
  return sheets;
}

const XMLNS = 'xmlns="http://www.w3.org/2000/svg"';
export function sheetSvg(frames: readonly Frame[], sprites: Record<string, Sprite>): string {
  const body = frames.map(({ name, x, y, width, height }) => {
    const { left, up, right, down, art } = sprites[name];
    return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${-left} ${-up} ${left + right} ${up + down}" overflow="hidden">${art}</svg>`;
  }).join('');
  return `<svg ${XMLNS} width="${SHEET}" height="${SHEET}">${SHEET_DEFS}${body}</svg>`;
}
export function valleySvg(season: Season, pylon: string, width: number, height: number): string {
  return `<svg ${XMLNS} width="${width}" height="${height}" viewBox="0 0 ${WORLD.width} ${WORLD.height}" preserveAspectRatio="none">${drawValley(season, pylon)}</svg>`;
}
/** The part of the world that the lake picture covers. */
export const LAKE_AREA = { x: 0, y: 70, width: 512, height: 224 } as const;
export function lakeSvg(): string {
  const { x, y, width, height } = LAKE_AREA;
  return `<svg ${XMLNS} width="1024" height="512" viewBox="${x} ${y} ${width} ${height}" preserveAspectRatio="none">${drawLake()}</svg>`;
}

const STRIPS = 8;
export async function paint(svg: string, width: number, height: number): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image(width, height);
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    // In strips with a pause between them, so the game keeps moving while a new season is painted.
    const strip = Math.ceil(height / STRIPS);
    for (let y = 0; y < height; y += strip) {
      const tall = Math.min(strip, height - y);
      context?.drawImage(image, 0, y, width, tall, 0, y, width, tall);
      await new Promise((resume) => setTimeout(resume));
    }
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}
