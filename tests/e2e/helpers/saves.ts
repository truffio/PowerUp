/**
 * Prepared games. Waiting years in the browser is too slow, so late situations are made here with the
 * real engine and save format, and then opened through the game's own "Open a file".
 */
import type { Command } from '../../../src/contract/commands';
import type { GameState } from '../../../src/contract/state';
import type { SaveRecord } from '../../../src/runtime/saveFormat';

type Game = typeof import('./game');
let loaded: Promise<Game> | null = null;
/** The bundle made by `global-setup.ts`. */
export function engine(): Promise<Game> {
  loaded ??= import(new URL('../../../test-results/engine/game.mjs', import.meta.url).href) as Promise<Game>;
  return loaded;
}

export const HOURS_PER_YEAR = 8760;

export class Prepared {
  constructor(readonly g: Game, public state: GameState) {}
  get cfg() { return this.g.loadGameConfig(); }
  command(command: Command): this {
    const result = this.g.runCommand(this.state, this.cfg, command);
    if (!result.ok) throw new Error(`${JSON.stringify(command)}: ${result.message}`);
    return this;
  }
  build(plotId: string, technologyId: Extract<Command, { type: 'build' }>['technologyId'], units = 1): this {
    return this.command({ type: 'build', plotId, technologyId, units });
  }
  /** Plays on to an hour counted from the start of the game. */
  to(hour: number): this {
    this.g.advance(this.state, this.cfg, hour - this.state.hour);
    if (this.state.hour !== hour) throw new Error(`The game ended at hour ${this.state.hour}: ${JSON.stringify(this.state.outcome)}`);
    return this;
  }
  hours(count: number): this { return this.to(this.state.hour + count); }
  /** A day at a time until something holds. */
  until(done: (state: GameState) => boolean, step = 24): this {
    for (let i = 0; !done(this.state); i += 1) {
      if (i > 5000 || this.state.outcome) throw new Error('The wanted situation never came');
      this.g.advance(this.state, this.cfg, step);
    }
    return this;
  }
  /** The file as the game itself would write it, after a check that the game will accept it. */
  file(): string {
    const format = this.g.createSaveFormat(this.cfg);
    const text = JSON.stringify(format.create(this.state, 'Prepared game', Date.now()));
    const check = format.readText(text);
    if (!check.ok) throw new Error(`The prepared save is not valid: ${check.detail}`);
    return text;
  }
}

/** A new game with seed 1, the game every procedure starts from. */
export async function newState(seed = 1): Promise<Prepared> {
  const g = await engine();
  return new Prepared(g, g.createGame(g.loadGameConfig(), seed));
}

/** Goes on from a file saved by the game. */
export async function fromRecord(record: SaveRecord): Promise<Prepared> {
  const g = await engine();
  return new Prepared(g, structuredClone(record.state));
}

/**
 * A clean valley that meets every goal: money to build with, wind, sun, batteries and a second dam,
 * and the coal plant held at 0 MW. Ten goal months are done and the eleventh is two days from its end.
 */
export async function nearlyWon(monthsDone = 10): Promise<Prepared> {
  const game = await newState();
  game.state.money.cashUSD = 1e9;
  game.build('north-ridge', 'onshore_wind', 3).build('east-ridge', 'onshore_wind', 3).build('south-meadow', 'solar', 4)
    .build('old-quarry', 'battery', 2).build('river-gorge', 'hydro').build('town-edge', 'battery', 2).build('forest-slope', 'onshore_wind', 2)
    .until((state) => state.projects.length === 0)
    .command({ type: 'setLimit', assetId: 'coal-plant', limitMW: 0 })
    .until((state) => state.goals.monthsInARow === monthsDone);
  const { year, month } = dateOfHour(game.state.hour);
  return game.to(hourOfMonth(year, month + 1) - 48);
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export function hourOfMonth(year: number, month: number): number {
  const days = (year - 1) * 365 + Math.floor((month - 1) / 12) * 365 + MONTH_DAYS.slice(0, (month - 1) % 12).reduce((a, b) => a + b, 0);
  return days * 24;
}
function dateOfHour(hour: number): { year: number; month: number } {
  const year = Math.floor(hour / HOURS_PER_YEAR) + 1;
  let month = 1;
  while (hourOfMonth(year, month + 1) <= hour) month += 1;
  return { year, month };
}
