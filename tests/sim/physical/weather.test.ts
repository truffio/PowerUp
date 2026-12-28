import { describe, expect, it } from 'vitest';
import type { GameState } from '../../../src/contract/state';
import { hourOfMonth } from '../../../src/sim/calendar';
import { daylight, isHotDrySpell, solarShare, updateWeather, windShare } from '../../../src/sim/physical';
import { cfg, game, YEAR } from './helpers';

const plot = (id: string) => cfg.plots.find((item) => item.id === id)!;

function eachHour(state: GameState, hours: number, visit: (state: GameState) => void): void {
  const end = state.hour + hours;
  for (; state.hour < end; state.hour += 1) { updateWeather(state, cfg); visit(state); }
}
function correlation(a: number[], b: number[]): number {
  const mean = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const [ma, mb] = [mean(a), mean(b)];
  let ab = 0; let aa = 0; let bb = 0;
  a.forEach((value, i) => { ab += (value - ma) * (b[i] - mb); aa += (value - ma) ** 2; bb += (b[i] - mb) ** 2; });
  return ab / Math.sqrt(aa * bb);
}

describe('weather', () => {
  it('repeats exactly for the same seed and differs for another', () => {
    const trace = (seed: number) => { const list: number[] = []; eachHour(game(seed), 60 * 24, (state) => list.push(windShare(state, cfg, plot('north-ridge')), state.weather.cloudiness, state.weather.demandFactor)); return list; };
    expect(trace(4)).toEqual(trace(4));
    expect(trace(4)).not.toEqual(trace(5));
  });

  it('continues the same after saving and loading', () => {
    const state = game(9);
    eachHour(state, 100, () => {});
    const loaded = JSON.parse(JSON.stringify(state)) as GameState;
    eachHour(state, 500, () => {});
    eachHour(loaded, 500, () => {});
    expect(loaded).toEqual(state);
  });

  it('keeps separate random streams for wind, cloud and demand', () => {
    const plain = game(3);
    const other = game(3);
    other.rng.cloud = 12345;
    eachHour(plain, 240, () => {});
    eachHour(other, 240, () => {});
    expect(other.weather.windToday).toBe(plain.weather.windToday);
    expect(other.weather.demandFactor).toBe(plain.weather.demandFactor);
    expect(other.weather.cloudiness).not.toBe(plain.weather.cloudiness);
  });

  it('gives every plot its average wind and sun, always between 0 and 1', () => {
    const years = 20;
    const wind = cfg.plots.map(() => 0);
    const sun = cfg.plots.map(() => 0);
    let lowest = 1;
    let highest = 0;
    let demand = 0;
    eachHour(game(1), years * YEAR, (state) => {
      demand += state.weather.demandFactor;
      cfg.plots.forEach((item, i) => {
        const w = windShare(state, cfg, item);
        const s = solarShare(state, cfg, item);
        wind[i] += w; sun[i] += s;
        lowest = Math.min(lowest, w, s); highest = Math.max(highest, w, s);
      });
    });
    expect(lowest).toBeGreaterThanOrEqual(0);
    expect(highest).toBeLessThanOrEqual(1);
    expect(demand / (years * YEAR)).toBeCloseTo(1, 2);
    cfg.plots.forEach((item, i) => {
      expect(Math.abs(wind[i] / (years * YEAR) / item.windPotentialCF - 1)).toBeLessThan(0.05);
      expect(Math.abs(sun[i] / (years * YEAR) / item.solarPotentialCF - 1)).toBeLessThan(0.05);
    });
  });

  it('makes the two ridges behave alike but not identically', () => {
    const north: number[] = []; const east: number[] = [];
    eachHour(game(2), 2 * YEAR, (state) => { north.push(windShare(state, cfg, plot('north-ridge'))); east.push(windShare(state, cfg, plot('east-ridge'))); });
    const related = correlation(north, east);
    expect(related).toBeGreaterThan(0.9);
    expect(related).toBeLessThan(0.995);
  });

  it('changes the wind smoothly from hour to hour, also at midnight', () => {
    let last: number | null = null;
    let biggest = 0;
    eachHour(game(6), 28 * 24, (state) => { const now = windShare(state, cfg, plot('north-ridge')); if (last !== null) biggest = Math.max(biggest, Math.abs(now - last)); last = now; });
    expect(biggest).toBeLessThan(0.07);
  });

  it('has calm spells of several days, but not all the time', () => {
    const years = 20;
    let run = 0;
    let spells = 0;
    let calmDays = 0;
    eachHour(game(8), years * YEAR, (state) => {
      if (state.hour % 24 !== 0) return;
      if (state.weather.windToday < 0.55) { run += 1; calmDays += 1; if (run === 3) spells += 1; } else run = 0;
    });
    expect(spells / years).toBeGreaterThan(1);
    expect(spells / years).toBeLessThan(8);
    expect(calmDays / (years * 365)).toBeLessThan(0.2);
  });

  it('gives no sun at night, most at midday, longer summer days and less under cloud', () => {
    const hoursOfSun = [0, 0];
    eachHour(game(1), YEAR, (state) => {
      const time = state.hour % 24;
      const share = solarShare(state, cfg, plot('south-meadow'));
      if (time < 4 || time >= 20) expect(share).toBe(0);
      if (share > 0) { expect(daylight(state.hour)).toBeGreaterThan(0); const day = Math.floor(state.hour / 24); if (day === 0) hoursOfSun[0] += 1; if (day === 172) hoursOfSun[1] += 1; }
    });
    expect(hoursOfSun[1]).toBeGreaterThan(hoursOfSun[0] + 4);

    const state = game(1);
    state.hour = hourOfMonth(1, 6) + 12;
    state.weather.cloudiness = 0.1;
    const clear = solarShare(state, cfg, plot('south-meadow'));
    state.weather.cloudiness = 0.9;
    expect(solarShare(state, cfg, plot('south-meadow'))).toBeLessThan(clear * 0.7);
    state.weather.cloudiness = 0.1;
    state.hour -= 4;
    expect(solarShare(state, cfg, plot('south-meadow'))).toBeLessThan(clear);
  });

  it('fades daylight in at dawn and out at dusk', () => {
    const midsummer = 172 * 24;
    expect(daylight(midsummer)).toBe(0);
    expect(daylight(midsummer + 12)).toBeCloseTo(1, 2);
    let partial = 0;
    for (let hour = 0; hour < YEAR; hour += 0.5) {
      const light = daylight(hour);
      expect(light).toBeGreaterThanOrEqual(0);
      expect(light).toBeLessThanOrEqual(1);
      expect(Math.abs(daylight(hour + 0.5) - light)).toBeLessThan(0.3);
      if (light > 0 && light < 0.8) partial += 1;
    }
    expect(partial).toBeGreaterThan(365);
  });

  it('recognises hot, dry spells only on clear summer days, more easily in the dry season', () => {
    const state = game(1);
    const at = (year: number, month: number, cloudiness: number) => { state.hour = hourOfMonth(year, month); state.weather.cloudiness = cloudiness; return isHotDrySpell(state, cfg); };
    expect(at(1, 7, 0.2)).toBe(true);
    expect(at(1, 7, 0.5)).toBe(false);
    expect(at(1, 1, 0.1)).toBe(false);
    expect(at(1, 7, 0.3)).toBe(false);
    expect(at(3, 7, 0.3)).toBe(true);
    expect(at(3, 10, 0.1)).toBe(false);
  });
});
