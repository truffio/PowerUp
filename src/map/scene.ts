import * as Phaser from 'phaser';
import type { Season, Speed } from '../contract/snapshot';
import type { MapLook, Movement, Plume, StationLook } from './appearance';
import type { Point } from './art/kit';
import { CHIMNEYS, drawSprites, type Sprite } from './art/sprites';
import type { Size, View } from './camera';
import { BUILDINGS, COAL, DAM, DAM_WALL, GRID, LAKE_DEEP, PLOTS, POWERHOUSE, PYLON_TOP, RIVER, unitSlots, WORLD, type Place, type Slot } from './layout';
import { LAKE_AREA, lakeSvg, pack, paint, sheetSvg, valleySvg } from './textures';

/** The drawn part of the map. It only shows what it is told; React and the camera live outside. */
export interface Stage {
  show(look: MapLook, speed: Speed): void;
  look(view: View, size: Size): void;
  /** Outlines the chosen place, and rings the place the tutorial points at. */
  mark(selected: Place | null, highlighted: Place | null): void;
  setMovement(movement: Movement): void;
  destroy(): void;
}

const LAYER = { valley: 0, lake: 1, wires: 2, standing: 100, smoke: 1200, shade: 1300, cloud: 50, night: 1400, lamps: 1500, signs: 1550, marks: 1600 } as const;
/** The sun or moon stands in a gap between the peaks. */
const SKY: Point = [462, 40];
type Picture = Phaser.GameObjects.Image;

interface Puffs { kind: Plume; at: Point; width: number; amount: number; goal: number; pictures: Picture[]; phase: number }
interface Standing {
  key: string;
  look: StationLook;
  pictures: Picture[]; lamps: Picture[]; blades: Picture[]; bars: Picture[]; flows: Picture[]; pond: Picture | null;
  puffs: Puffs[]; wires: Phaser.GameObjects.Graphics | null;
  turns: number; angle: number;
}

const PLUMES: Record<Plume, { count: number; rise: number; drift: number; size: number; seconds: number; alpha: number }> = {
  smoke: { count: 9, rise: 74, drift: 74, size: 1.05, seconds: 5, alpha: 0.82 },
  exhaust: { count: 5, rise: 34, drift: 30, size: 0.5, seconds: 3.4, alpha: 0.5 },
  vapour: { count: 6, rise: 56, drift: 40, size: 0.95, seconds: 8, alpha: 0.92 },
};

const PICTURE_OF: Partial<Record<StationLook['technologyId'], string>> = { legacy_coal: 'coal-old', coal: 'coal-new', gas_cc: 'gas', gas_peaker: 'gas-quick', nuclear_smr: 'nuclear', solar: 'solar', battery: 'battery' };

/** Points along the river, evenly spaced, for the moving glints. */
const RIVER_LINE: readonly { x: number; y: number; turn: number }[] = (() => {
  const spline = new Phaser.Curves.Spline(RIVER.map(([x, y]) => new Phaser.Math.Vector2(x, y)));
  const points = spline.getSpacedPoints(240);
  return points.map((point, i) => { const next = points[Math.min(points.length - 1, i + 1)]; const last = points[Math.max(0, i - 1)]; return { x: point.x, y: point.y, turn: Math.atan2(next.y - last.y, next.x - last.x) }; });
})();

class ValleyScene extends Phaser.Scene {
  private sprites: Record<string, Sprite> = {};
  private sheetOf = new Map<string, string>();
  private paintedSheets = new Set<string>();
  private snow = false;
  private season: Season | null = null;
  private wanted: Season | null = null;
  private painting = false;
  private valley: Picture | null = null;
  private lake: Picture | null = null;
  private town: { house: Picture; lamp: Picture; glow: Picture; sign: Picture; power: number }[] = [];
  private stations = new Map<string, Standing>();
  private sites = new Map<string, { key: string; pictures: Picture[] }>();
  private clouds: { picture: Picture; shade: Picture; x: number; y: number; pace: number; need: number }[] = [];
  private glints: { picture: Picture; at: number; off: number; pace: number }[] = [];
  private sun: Picture | null = null;
  private moon: Picture | null = null;
  private night: Phaser.GameObjects.Rectangle | null = null;
  private marks: Phaser.GameObjects.Graphics | null = null;
  private current: MapLook | null = null;
  private speed: Speed = 0;
  private movement: Movement = { decoration: true, working: 1 };
  private selected: Place | null = null;
  private highlighted: Place | null = null;
  private tint = new Phaser.Display.Color(255, 255, 255);
  private lampLevel = 0;
  private cloudLevel = 0.3;
  private wind = 0.5;
  private waterLevel = -1;
  private settled = false;
  private seconds = 0;
  private closed = false;

  constructor(private readonly ready: (scene: ValleyScene) => void, private readonly failed: (reason: unknown) => void) { super('valley'); }

  create(): void {
    this.cameras.main.setBackgroundColor('#7f9f86');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.closed = true; });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => { this.closed = true; });
    this.ready(this);
  }

  async start(season: Season): Promise<void> {
    try {
      this.wanted = season;
      const lake = await paint(lakeSvg(), 1024, 512);
      if (this.closed) return;
      this.textures.addCanvas('lake', lake);
      await this.changeSeason();
    } catch (reason) { this.failed(reason); }
  }

  /** Paints the new season first and then swaps, so the map never goes blank. */
  private async changeSeason(): Promise<void> {
    if (this.painting) return;
    this.painting = true;
    try {
      while (this.wanted !== null && this.wanted !== this.season && !this.closed) {
        const season = this.wanted;
        const snow = season === 'winter';
        const sprites = drawSprites(snow);
        const key = `valley-${season}`;
        if (!this.textures.exists(key)) {
          const large = Math.min(4096, (this.renderer as Phaser.Renderer.WebGL.WebGLRenderer).getMaxTextureSize());
          const canvas = await paint(valleySvg(season, sprites.pylon.art, large, large / 2), large, large / 2);
          if (this.closed) return;
          this.textures.addCanvas(key, canvas);
        }
        await this.paintSheets(sprites, snow);
        if (this.closed) return;
        this.swapValley(key);
        const redraw = this.season === null || snow !== this.snow;
        this.season = season;
        this.snow = snow;
        this.sprites = sprites;
        if (redraw) this.buildAll();
        if (this.current) this.refresh(this.current);
      }
    } finally { this.painting = false; }
  }

  private async paintSheets(sprites: Record<string, Sprite>, snow: boolean): Promise<void> {
    const prefix = snow ? 'snow' : 'green';
    const sheets = pack(sprites);
    if (!this.paintedSheets.has(prefix)) {
      const canvases = await Promise.all(sheets.map((frames) => paint(sheetSvg(frames, sprites), 2048, 2048)));
      if (this.closed) return;
      canvases.forEach((canvas, i) => {
        const texture = this.textures.addCanvas(`${prefix}-${i}`, canvas);
        for (const { name, x, y, width, height } of sheets[i]) texture?.add(name, 0, x, y, width, height);
      });
      this.paintedSheets.add(prefix);
    }
    this.sheetOf = new Map(sheets.flatMap((frames, i) => frames.map((frame) => [frame.name, `${prefix}-${i}`] as const)));
  }

  private swapValley(key: string): void {
    const old = this.valley;
    this.valley = this.add.image(0, 0, key).setOrigin(0).setDisplaySize(WORLD.width, WORLD.height).setDepth(LAYER.valley);
    if (!old) return;
    const oldKey = old.texture.key;
    this.valley.setAlpha(0);
    this.tweens.add({ targets: this.valley, alpha: 1, duration: 900, onComplete: () => { old.destroy(); if (this.valley?.texture.key !== oldKey) this.textures.remove(oldKey); } });
  }

  private picture(name: string, x: number, y: number, size = 1, depth: number = LAYER.standing + y): Picture {
    const { left, up, right, down } = this.sprites[name];
    return this.add.image(x, y, this.sheetOf.get(name) ?? '', name).setOrigin(left / (left + right), up / (up + down)).setScale(size / 2).setDepth(depth);
  }

  /** Everything whose look depends on snow. Called at the start and when winter comes or goes. */
  private buildAll(): void {
    for (const id of [...this.stations.keys()]) this.removeStation(id);
    for (const { pictures } of this.sites.values()) pictures.forEach((picture) => picture.destroy());
    this.sites.clear();
    for (const { house, lamp, glow, sign } of this.town) [house, lamp, glow, sign].forEach((picture) => picture.destroy());
    this.town = BUILDINGS.map(({ kind, at: [x, y], size }) => ({
      house: this.picture(kind, x, y, size), lamp: this.picture(`${kind}:lights`, x, y, size, LAYER.lamps),
      glow: this.picture('glow', x, y - 10, 1.5, LAYER.lamps - 1).setBlendMode(Phaser.BlendModes.ADD),
      sign: this.picture('no-power', x, y - 30, 1, LAYER.signs).setVisible(false), power: 1,
    }));
    if (this.lake) return;
    const { x, y, width, height } = LAKE_AREA;
    const [deepX, deepY] = LAKE_DEEP;
    this.lake = this.add.image(deepX, deepY, 'lake').setOrigin((deepX - x) / width, (deepY - y) / height).setDisplaySize(width, height).setDepth(LAYER.lake);
    for (let i = 0; i < 42; i += 1) this.glints.push({ picture: this.picture('glint', 0, 0, 0.8, LAYER.lake), at: (i * 0.618) % 1, off: ((i * 7) % 11) - 5, pace: 0.8 + ((i * 5) % 7) * 0.06 });
    const places: [number, number, number, number][] = [[120, 88, 0.85, 0.1], [1240, 74, 1, 0.12], [700, 66, 0.8, 0.35], [1010, 108, 0.65, 0.4], [420, 58, 0.75, 0.5], [1520, 104, 0.9, 0.55], [860, 48, 1.1, 0.7], [250, 116, 0.7, 0.75], [1390, 40, 1.15, 0.85], [560, 100, 0.9, 0.9]];
    for (const [cx, cy, size, need] of places) {
      this.clouds.push({ x: cx, y: cy, pace: 0.7 + size * 0.4, need, picture: this.picture('cloud', cx, cy, size, LAYER.cloud),
        shade: this.picture('cloud', cx, cy, size * 1.5, LAYER.shade).setTint(0x1c3a34).setTintMode(Phaser.TintModes.FILL) });
    }
    this.sun = this.picture('sun', SKY[0], SKY[1], 0.95, LAYER.lake);
    this.moon = this.picture('moon', SKY[0], SKY[1], 0.9, LAYER.lamps);
    this.night = this.add.rectangle(-200, -200, WORLD.width + 400, WORLD.height + 400, 0xffffff).setOrigin(0).setDepth(LAYER.night).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.marks = this.add.graphics().setDepth(LAYER.marks);
  }

  setSpeed(speed: Speed): void { this.speed = speed; }
  setMovement(movement: Movement): void { this.movement = movement; }
  mark(selected: Place | null, highlighted: Place | null): void { this.selected = selected; this.highlighted = highlighted; }

  show(look: MapLook): void {
    this.current = look;
    this.wanted = look.sky.season;
    if (this.season === null) return;
    if (this.wanted !== this.season) void this.changeSeason().catch(this.failed);
    this.refresh(look);
  }

  private refresh(look: MapLook): void {
    const seen = new Set(look.stations.map((station) => station.id));
    for (const id of [...this.stations.keys()]) if (!seen.has(id)) this.removeStation(id);
    for (const station of look.stations) this.updateStation(station);
    const building = new Set(look.projects.map((project) => project.id));
    for (const [id, { pictures }] of this.sites) if (!building.has(id)) { pictures.forEach((picture) => picture.destroy()); this.sites.delete(id); }
    for (const { id, stage, place: { at: [x, y] } } of look.projects) {
      const old = this.sites.get(id);
      if (old?.key === String(stage)) continue;
      old?.pictures.forEach((picture) => picture.destroy());
      this.sites.set(id, { key: String(stage), pictures: [this.picture('crane', x + 60, y - 12, 0.86, LAYER.standing + y - 1), this.picture(`site-${stage}`, x - 6, y + 2)] });
    }
    const dark = new Set(look.dark);
    this.town.forEach((building, i) => { building.sign.setVisible(dark.has(i)); });
  }

  private removeStation(id: string): void {
    const old = this.stations.get(id);
    if (!old) return;
    [...old.pictures, ...old.lamps, ...old.blades, ...old.bars, ...old.flows, ...old.puffs.flatMap((puff) => puff.pictures)].forEach((picture) => picture.destroy());
    old.pond?.destroy();
    old.wires?.destroy();
    this.stations.delete(id);
  }

  private updateStation(look: StationLook): void {
    const key = `${look.technologyId}:${look.units}:${look.closed}`;
    if (this.stations.get(look.id)?.key !== key) { this.removeStation(look.id); this.stations.set(look.id, this.buildStation(key, look)); }
    const standing = this.stations.get(look.id)!;
    standing.look = look;
    const grey = look.closed ? 0x8f8f8f : look.asleep ? 0xbdbdbd : 0xffffff;
    for (const picture of [...standing.pictures, ...standing.blades]) picture.setTint(grey);
    for (const lamp of standing.lamps) lamp.setVisible(!look.asleep);
    if (look.charge !== null) standing.bars.forEach((bar, i) => bar.setVisible(Math.ceil(look.charge! * 5 - 0.01) > i % 5));
    standing.flows.forEach((flow) => flow.setVisible(look.share > 0));
    if (standing.pond && look.water !== null) standing.pond.setScale(0.5 * (0.55 + 0.45 * look.water));
    for (const puff of standing.puffs) puff.goal = look.plume?.amount ?? 0;
  }

  private buildStation(key: string, look: StationLook): Standing {
    const [x, y] = look.place.at;
    const made: Standing = { key, look, pictures: [], lamps: [], blades: [], bars: [], flows: [], pond: null, puffs: [], wires: null, turns: 0, angle: 0 };
    const chimneys = (name: string, slot: Slot) => {
      const kind: Plume = name === 'nuclear' ? 'vapour' : name.startsWith('coal') ? 'smoke' : 'exhaust';
      for (const { at, width } of CHIMNEYS[name] ?? []) {
        const pictures = Array.from({ length: PLUMES[kind].count }, () => this.picture(kind, 0, 0, 1, LAYER.smoke).setVisible(false));
        made.puffs.push({ kind, at: [x + slot.dx + at[0] * slot.size, y + slot.dy + at[1] * slot.size], width: width * slot.size, amount: 0, goal: 0, pictures, phase: made.puffs.length * 0.37 });
      }
    };
    if (look.place === COAL) {
      made.pictures.push(this.picture('coal-old', x, y));
      made.lamps.push(this.picture('coal-old:lights', x, y, 1, LAYER.lamps));
      chimneys('coal-old', { dx: 0, dy: 0, size: 1 });
      return made;
    }
    if (look.technologyId === 'hydro') {
      const own = look.place === DAM;
      const [size, wallX, wallY] = own ? [1, DAM_WALL[0], DAM_WALL[1]] : [0.72, x, y + 14];
      if (!own) {
        made.pictures.push(this.picture('pond-bed', x, wallY - 48, 1, LAYER.lake));
        made.pond = this.picture('pond', x, wallY - 48, 1, LAYER.lake);
      }
      made.pictures.push(this.picture('dam', wallX, wallY, size));
      made.flows.push(this.picture('dam:flow', wallX, wallY, size, LAYER.standing + wallY + 1));
      made.lamps.push(this.picture('dam:lights', wallX, wallY, size, LAYER.lamps));
      const [houseX, houseY, houseSize] = own ? [POWERHOUSE[0], POWERHOUSE[1], 1] : [x + 86, y + 22, 0.6];
      made.pictures.push(this.picture('powerhouse', houseX, houseY, houseSize));
      made.lamps.push(this.picture('powerhouse:lights', houseX, houseY, houseSize, LAYER.lamps));
    } else for (const slot of unitSlots(look.technologyId, look.units)) {
      const [px, py] = [x + slot.dx, y + slot.dy];
      if (look.technologyId === 'onshore_wind' || look.technologyId === 'offshore_wind') {
        made.pictures.push(this.picture('turbine', px, py, slot.size));
        made.blades.push(this.picture('blades', px - 1, py - 99 * slot.size, slot.size, LAYER.standing + py + 0.5));
        continue;
      }
      const name = PICTURE_OF[look.technologyId]!;
      made.pictures.push(this.picture(name, px, py, slot.size));
      if (this.sprites[`${name}:lights`]) made.lamps.push(this.picture(`${name}:lights`, px, py, slot.size, LAYER.lamps));
      if (name === 'battery') for (let i = 0; i < 5; i += 1) made.bars.push(this.picture(`battery:${i}`, px, py, slot.size, LAYER.standing + py + 0.5));
      chimneys(name, slot);
    }
    const grid = Object.entries(PLOTS).find(([, place]) => place === look.place)?.[0];
    if (grid && !look.closed) made.wires = this.connect([x, y], GRID[grid]);
    return made;
  }

  /** A small line of poles from a new station to the main line. */
  private connect([x, y]: Point, [toX, toY]: Point): Phaser.GameObjects.Graphics {
    const wires = this.add.graphics().setDepth(LAYER.standing + Math.max(y, toY) - 40);
    const steps = Math.max(2, Math.round(Math.hypot(toX - x, toY - y) / 70));
    const side = toX > x ? 1 : -1;
    const start: Point = [x + side * 70, y + (toY > y ? 20 : -20)];
    let last: Point | null = null;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const [px, py] = [start[0] + (toX - start[0]) * t, start[1] + (toY - start[1]) * t];
      const top: Point = [px, py - (i === steps ? PYLON_TOP * 0.8 : 30)];
      wires.lineStyle(3, 0x5b4330).lineBetween(px, py, top[0], top[1]);
      if (i < steps) wires.lineBetween(px - 7, py - 26, px + 7, py - 26);
      if (last) {
        const hang = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(...last), new Phaser.Math.Vector2((last[0] + top[0]) / 2, (last[1] + top[1]) / 2 + 14), new Phaser.Math.Vector2(...top));
        wires.lineStyle(1.4, 0x2b3836, 0.85);
        hang.draw(wires, 10);
      }
      last = top;
    }
    return wires;
  }

  override update(_time: number, delta: number): void {
    const look = this.current;
    if (!look || this.season === null || !this.night) return;
    const step = Math.min(delta, 100) / 1000;
    this.seconds += step;
    const { decoration, working } = this.movement;
    // Days pass quickly at high speed. Slow, soft changes keep the map from flashing.
    const calm = [0.3, 0.35, 1.6, 4][this.speed] * (decoration ? 1 : 2);
    // The first picture shows the state as it is; only later changes are gradual.
    const ease = this.settled ? 1 - Math.exp(-step / calm) : 1;
    const follow = this.settled ? 1 - Math.exp(-step / Math.max(0.4, calm / 2)) : 1;
    this.settled = true;

    const goal = Phaser.Display.Color.IntegerToRGB(look.sky.tint);
    this.tint.setTo(this.tint.red + (goal.r - this.tint.red) * ease, this.tint.green + (goal.g - this.tint.green) * ease, this.tint.blue + (goal.b - this.tint.blue) * ease);
    this.night.setFillStyle(this.tint.color);
    this.lampLevel += (look.sky.lamps - this.lampLevel) * ease;
    this.cloudLevel += (look.sky.cloud - this.cloudLevel) * ease;
    this.wind += (look.sky.windSpeed - this.wind) * follow;

    const open = Phaser.Math.Clamp((0.9 - this.cloudLevel) * 3, 0, 1);
    this.sun?.setAlpha(open * Phaser.Math.Clamp(1.4 - this.lampLevel * 2.4, 0, 1));
    this.moon?.setAlpha(open * Phaser.Math.Clamp(this.lampLevel * 3 - 1.8, 0, 1));
    this.moveWater(look, step, decoration, follow);
    this.moveClouds(step, decoration);
    const dark = new Set(look.dark);
    this.town.forEach((building, i) => {
      building.power += ((dark.has(i) ? 0 : 1) - building.power) * follow;
      const shade = Math.round(70 + 185 * building.power);
      building.house.setTint(Phaser.Display.Color.GetColor(shade, shade, Math.min(255, shade + 12)));
      building.lamp.setAlpha((0.12 + 0.88 * this.lampLevel) * building.power);
      building.glow.setAlpha(0.75 * this.lampLevel * building.power);
    });
    for (const standing of this.stations.values()) {
      standing.turns += (standing.look.turns - standing.turns) * follow;
      if (standing.look.turns === 0 && standing.turns < 0.02) standing.turns = 0;
      standing.angle += standing.turns * working * step * 360;
      standing.blades.forEach((blade, i) => blade.setAngle(standing.angle + i * 47));
      for (const lamp of standing.lamps) lamp.setAlpha(this.lampLevel);
      standing.flows.forEach((flow) => flow.setAlpha((0.45 + 0.55 * standing.look.share) * (decoration ? 0.93 + 0.07 * Math.sin(this.seconds * 9) : 1)));
      for (const puff of standing.puffs) this.movePuffs(puff, step, working, follow);
    }
    this.drawMarks(decoration);
  }

  private moveWater(look: MapLook, step: number, decoration: boolean, follow: number): void {
    if (this.lake && look.reservoir) {
      const share = look.reservoir.share;
      this.waterLevel = this.waterLevel < 0 ? share : this.waterLevel + (share - this.waterLevel) * follow;
      const size = 0.55 + 0.45 * this.waterLevel;
      this.lake.setDisplaySize(LAKE_AREA.width * size, LAKE_AREA.height * size);
    }
    for (const glint of this.glints) {
      if (decoration) glint.at = (glint.at + step * 0.028 * glint.pace) % 1;
      const point = RIVER_LINE[Math.floor(glint.at * (RIVER_LINE.length - 1))];
      const underBridge = Math.abs(point.x - 742) < 30 && point.y > 590 && point.y < 650;
      glint.picture.setPosition(point.x - Math.sin(point.turn) * glint.off, point.y + Math.cos(point.turn) * glint.off).setRotation(point.turn).setAlpha(underBridge ? 0 : 0.75 * Math.sin(Math.PI * glint.at));
    }
  }

  private moveClouds(step: number, decoration: boolean): void {
    const span = WORLD.width + 420;
    for (const cloud of this.clouds) {
      if (decoration) cloud.x = (cloud.x + step * this.wind * 14 * cloud.pace + 210) % span - 210;
      const shown = Phaser.Math.Clamp((this.cloudLevel - cloud.need) * 5 + 0.5, 0, 1);
      const edge = Phaser.Math.Clamp(Math.min(cloud.x + 210, WORLD.width + 210 - cloud.x) / 120, 0, 1);
      cloud.picture.setPosition(cloud.x, cloud.y).setAlpha(0.9 * shown * edge);
      cloud.shade.setPosition(cloud.x - 60, cloud.y * 4 + 260).setAlpha(0.13 * shown * edge);
    }
  }

  private movePuffs(puff: Puffs, step: number, working: number, follow: number): void {
    puff.amount += (puff.goal - puff.amount) * follow;
    if (puff.goal === 0 && puff.amount < 0.02) puff.amount = 0;
    const style = PLUMES[puff.kind];
    puff.phase = (puff.phase + step * working / style.seconds) % 1;
    const shown = Math.ceil(style.count * Math.min(1, 0.25 + puff.amount * 0.75));
    puff.pictures.forEach((picture, i) => {
      if (puff.amount === 0 || i >= shown) { picture.setVisible(false); return; }
      const age = (puff.phase + i / shown) % 1;
      const strength = 0.55 + 0.45 * puff.amount;
      const wobble = Math.sin((i * 2.4 + age * 3) * 2) * 3 * age;
      picture.setVisible(true)
        .setPosition(puff.at[0] + (this.wind * 0.8 + 0.12) * style.drift * age ** 1.4 * strength + wobble, puff.at[1] - style.rise * age * strength)
        .setScale(0.5 * (puff.width / 17) * (0.8 + age * 3.2 * style.size * strength))
        .setAlpha(style.alpha * strength * Math.min(1, age * 8) * (1 - age) ** 0.8);
    });
  }

  private drawMarks(decoration: boolean): void {
    const marks = this.marks!;
    marks.clear();
    const ring = ({ at: [x, y], reach: [rx, ry] }: Place, grow: number, width: number, colour: number, alpha = 1) => marks.lineStyle(width, colour, alpha).strokeEllipse(x, y, (rx + grow) * 2, (ry + grow) * 2, 72);
    if (this.selected) { ring(this.selected, 5, 11, 0x0a4567); ring(this.selected, 5, 5.5, 0xffffff); }
    if (this.highlighted) {
      const beat = decoration ? (this.seconds * 0.7) % 1 : 0.35;
      ring(this.highlighted, 7, 12, 0x17332f);
      ring(this.highlighted, 7, 7, 0xffc83d);
      ring(this.highlighted, 14 + beat * 26, 5, 0xffc83d, decoration ? 1 - beat : 0.8);
    }
  }
}

export function openStage(parent: HTMLElement, first: MapLook, failed: (reason: unknown) => void): Stage {
  let scene: ValleyScene | null = null;
  let latest = { look: first, speed: 0 as Speed };
  let marked: [Place | null, Place | null] = [null, null];
  let movement: Movement = { decoration: true, working: 1 };
  let camera: { view: View; size: Size } | null = null;
  let shown = { width: 0, height: 0, dpr: 0 };

  const game = new Phaser.Game({
    type: Phaser.WEBGL, parent, width: 16, height: 16, banner: false, transparent: false,
    scale: { mode: Phaser.Scale.NONE }, render: { antialias: true, mipmapFilter: 'LINEAR_MIPMAP_LINEAR', powerPreference: 'default' },
    audio: { noAudio: true }, input: { mouse: false, touch: false, keyboard: false, gamepad: false },
    scene: new ValleyScene((ready) => {
      scene = ready;
      ready.setMovement(movement);
      ready.mark(...marked);
      ready.setSpeed(latest.speed);
      ready.show(latest.look);
      aim();
      void ready.start(latest.look.sky.season);
    }, failed),
  });

  function aim(): void {
    if (!scene || !camera) return;
    const { view, size } = camera;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (size.width !== shown.width || size.height !== shown.height || dpr !== shown.dpr) {
      shown = { ...size, dpr };
      game.scale.resize(Math.max(1, Math.round(size.width * dpr)), Math.max(1, Math.round(size.height * dpr)));
      game.canvas.style.width = `${size.width}px`;
      game.canvas.style.height = `${size.height}px`;
    }
    scene.cameras.main.setZoom(view.zoom * dpr).centerOn(view.x, view.y);
  }

  return {
    show(look, speed) { latest = { look, speed }; scene?.setSpeed(speed); scene?.show(look); },
    look(view, size) { camera = { view, size }; aim(); },
    mark(...places) { marked = places; scene?.mark(...places); },
    setMovement(value) { movement = value; scene?.setMovement(value); },
    destroy() { scene = null; game.destroy(true); },
  };
}
