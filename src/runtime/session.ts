import type { SaveInfo, SaveResult } from '../contract/client';
import { commandSchema, type CommandResult } from '../contract/commands';
import type { GameConfig } from '../contract/config';
import { currentLanguage, dayOfMonth, isLanguage, MONTHS, setLanguage, tr, type Language } from '../contract/language';
import type { Snapshot, Speed } from '../contract/snapshot';
import type { GameState } from '../contract/state';
import { dateOf, monthStart } from '../sim/calendar';
import type * as simulation from '../sim/engine';
import type { Answers, Query } from '../contract/queries';
import { PlainError, plainMessage, type Request, type Results } from './messages';
import { createSaveFormat, damagedText, type ReadResult, type SaveFormat, type SaveRecord } from './saveFormat';
import type { SaveStore } from './storage';

export type Engine = Pick<typeof simulation, 'createGame' | 'advance' | 'runCommand' | 'answer' | 'snapshotOf'>;

export interface SessionOptions {
  cfg: GameConfig;
  engine: Engine;
  store: SaveStore;
  /** Milliseconds that only ever go up. */
  now(): number;
  /** Real date and time, for the list of saves. */
  wallClock(): number;
  /** A random 32-bit whole number. */
  random32(): number;
  publish(snapshot: Snapshot | null): void;
  /** Details of unexpected problems, for developers. */
  report?(problem: unknown): void;
}

export const AUTOSAVE_ID = 'auto';
export const SNAPSHOT_GAP_MS = 100;
export const AUTOSAVE_GAP_MS = 4000;
/** After a stall, at most this much real time is made up for. */
export const MAX_CATCH_UP_MS = 250;
/** A tick stops simulating after this long, so commands never wait. */
const TICK_BUDGET_MS = 20;
/** One hour at a time, so that time stops in the very hour in which a danger appears. */
const CHUNK_HOURS = 1;
/** A loaded game is first tried out on a copy for a little over a month. */
const TRIAL_HOURS = 32 * 24;
const MAX_NAME_LENGTH = 60;
/** For file names: small letters without accents. */
const plainLetters = (text: string): string => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const savedGame = (): string => tr('Saved game', 'Partie enregistrée');
const startFirst = (): string => tr('Start or open a game first.', "Commencez ou ouvrez d'abord une partie.");
/** Problems that stay on screen are kept as functions, so that they follow the language. */
const stoppedProblem = (): string => tr('Something went wrong, so this game has stopped. Open the menu and load your last save.', "Un problème est survenu et cette partie s'est arrêtée. Ouvrez le menu et chargez votre dernière sauvegarde.");
const autosaveProblem = (): string => tr('Your game could not be saved automatically. Open the menu and save it to a file.', "Votre partie n'a pas pu être enregistrée automatiquement. Ouvrez le menu et enregistrez-la dans un fichier.");

/**
 * Is there a danger the player has not been told about before? One that comes back only because the player
 * dismissed it a while ago is a reminder, and does not stop time again.
 */
function hasNewDanger(before: Pick<GameState['alerts'], 'active' | 'silenced'>, now: GameState): boolean {
  return now.alerts.active.some((alert) => {
    if (alert.severity !== 'danger' || before.active.some((old) => old.id === alert.id)) return false;
    const silentUntil = before.silenced[alert.kind];
    return silentUntil === undefined || silentUntil > now.hour;
  });
}

interface Game {
  id: string;
  state: GameState;
  speed: Speed;
  /** Part of an hour not simulated yet. */
  carry: number;
  /** Something happened since the game was opened or last autosaved. */
  changed: boolean;
  /** A month began, but the last autosave was too recent. */
  autosaveDue: boolean;
  /** The autosave slot holds this game, not an earlier one. */
  ownsAutosave: boolean;
  /** The simulation stopped with an error, so the state cannot be trusted. */
  broken: boolean;
  /** Shown to the player until it is solved. */
  problem: (() => string) | null;
}

/** Owns the running game. Lives in the background thread, but knows nothing about threads, so tests can drive it. */
export class Session {
  private game: Game | null = null;
  private readonly format: SaveFormat;
  /** Counts requests to change game, so that only the latest one counts. */
  private turn = 0;
  private hidden = false;
  private resumeSpeed: Speed = 0;
  private lastTick = 0;
  private lastPublished = -Infinity;
  private publishDue = false;
  private lastAutosave = -Infinity;

  constructor(private readonly options: SessionOptions) { this.format = createSaveFormat(options.cfg); }

  /** Everything except storage happens before this returns, so requests take effect in the order they arrive. */
  async handle(request: Request): Promise<Results[Request['op']]> {
    switch (request.op) {
      case 'newGame': return this.newGame(request.seed);
      case 'send': return this.send(request.command, request.gameId);
      case 'ask': return this.ask(request.query);
      case 'setSpeed': return this.setSpeed(request.speed);
      case 'setLanguage': return this.setLanguage(request.language);
      case 'setVisible': return this.setVisible(request.visible);
      case 'leave': return this.leave();
      case 'listSaves': return this.listSaves();
      case 'save': return this.save(request.name);
      case 'load': return this.load(request.id);
      case 'deleteSave': return this.options.store.delete(request.id);
      case 'exportGame': return this.exportGame();
      case 'importGame': return this.importGame(request.text);
    }
  }

  /** Moves time on. Call often; the result does not depend on how often. */
  tick(): void {
    const { cfg, engine, now } = this.options;
    const started = now();
    const elapsed = Math.min(Math.max(0, started - this.lastTick), MAX_CATCH_UP_MS);
    this.lastTick = started;
    const game = this.game;
    if (!game || game.speed === 0) return;

    const hoursPerMs = cfg.rules.speedsHoursPerSecond[game.speed - 1] / 1000;
    game.carry += elapsed * hoursPerMs;
    const month = monthStart(game.state.hour);
    let moved = false;
    let danger = false;
    try {
      while (game.carry >= 1 && !game.state.outcome) {
        const before = { active: game.state.alerts.active, silenced: { ...game.state.alerts.silenced } };
        const done = engine.advance(game.state, cfg, Math.min(Math.floor(game.carry), CHUNK_HOURS));
        game.carry -= done;
        moved ||= done > 0;
        danger = hasNewDanger(before, game.state);
        if (danger || done === 0 || now() - started >= TICK_BUDGET_MS) break;
      }
    } catch (error) {
      this.options.report?.(error);
      game.broken = true;
      game.problem = stoppedProblem;
      game.speed = 0;
      this.publish();
      return;
    }
    // A slow device plays more slowly instead of falling further and further behind.
    game.carry = Math.min(game.carry, MAX_CATCH_UP_MS * hoursPerMs);

    if (moved) {
      game.changed = true;
      this.publishDue = true;
      if (monthStart(game.state.hour) !== month) game.autosaveDue = true;
    }
    if (game.state.outcome) { this.finish(game); return; }
    if (danger) { this.stopForDanger(game); return; }
    if (this.publishDue && started - this.lastPublished >= SNAPSHOT_GAP_MS) this.publish();
    if (game.autosaveDue && started - this.lastAutosave >= AUTOSAVE_GAP_MS) void this.autosave(game);
  }

  /** Gives the player time to read the warning and act, at any speed. */
  private stopForDanger(game: Game): void {
    game.speed = 0;
    game.carry = 0;
    this.resumeSpeed = 0;
    this.publish();
    void this.autosave(game);
  }

  private current(): Game {
    if (!this.game) throw new PlainError(startFirst());
    return this.game;
  }

  private publish(): void {
    const { cfg, engine, now, publish } = this.options;
    this.lastPublished = now();
    this.publishDue = false;
    const { game } = this;
    publish(game && { ...engine.snapshotOf(game.state, cfg, game.speed, game.id), problem: game.problem?.() ?? null });
  }

  private newGame(seed = this.options.random32()): void {
    if (!Number.isSafeInteger(seed) || seed < 0) throw new PlainError(tr('The weather number must be a whole number, zero or more.', 'Le numéro de la météo doit être un nombre entier, zéro ou plus.'));
    const state = this.options.engine.createGame(this.options.cfg, seed);
    this.turn += 1;
    void this.autosave(this.game);
    this.open(state, false);
  }

  private open(state: GameState, ownsAutosave: boolean): void {
    const id = `g${this.options.random32().toString(36)}-${this.turn}`;
    this.game = { id, state, speed: 0, carry: 0, changed: false, autosaveDue: false, ownsAutosave, broken: false, problem: null };
    this.resumeSpeed = 0;
    this.publish();
  }

  private send(input: unknown, gameId: string | null): CommandResult {
    const game = this.game;
    if (!game) return { ok: false, code: 'unknown', message: startFirst() };
    if (gameId !== null && gameId !== game.id) return { ok: false, code: 'unknown', message: tr('Another game was opened, so nothing was changed.', "Une autre partie a été ouverte, donc rien n'a changé.") };
    if (game.broken) return { ok: false, code: 'wrong_state', message: tr('Something went wrong in this game. Open your last save to go on.', 'Un problème est survenu dans cette partie. Ouvrez votre dernière sauvegarde pour continuer.') };
    const command = commandSchema.safeParse(input);
    if (!command.success) return { ok: false, code: 'unknown', message: tr('That is not possible.', "Ce n'est pas possible.") };
    const before = structuredClone(game.state);
    try {
      const result = this.options.engine.runCommand(game.state, this.options.cfg, command.data);
      if (!result.ok) return result;
      game.changed = true;
      if (game.state.outcome) this.finish(game);
      else if (game.speed !== 0 && hasNewDanger(before.alerts, game.state)) this.stopForDanger(game);
      else this.publish();
      return result;
    } catch (error) {
      game.state = before;
      throw error;
    }
  }

  private setLanguage(language: Language): void {
    if (!isLanguage(language) || language === currentLanguage()) return;
    setLanguage(language);
    if (this.game) this.publish();
  }

  private setSpeed(speed: Speed): void {
    const game = this.game;
    if (![0, 1, 2, 3].includes(speed) || !game || game.broken || game.state.outcome) return;
    if (this.hidden) { this.resumeSpeed = speed; return; }
    this.changeSpeed(game, speed);
  }

  private changeSpeed(game: Game, speed: Speed): void {
    if (game.speed === speed) return;
    // Time already waited still counts at the old speed.
    const old = game.speed;
    this.tick();
    // The game may just have ended, or stopped for a danger the player has not seen yet.
    if (game.state.outcome || game.broken || game.speed !== old) return;
    game.speed = speed;
    this.publish();
    if (speed === 0) void this.autosave(game);
  }

  private setVisible(visible: boolean): void {
    if (this.hidden === !visible) return;
    const game = this.game;
    if (visible) {
      this.hidden = false;
      this.lastTick = this.options.now();
      if (game && !game.broken && !game.state.outcome) this.changeSpeed(game, this.resumeSpeed);
      return;
    }
    this.hidden = true;
    this.resumeSpeed = game?.speed ?? 0;
    if (!game) return;
    this.changeSpeed(game, 0);
    void this.autosave(game);
  }

  /** The end of a game removes its autosave, so "Continue" never leads back into a finished game. Named saves stay. */
  private finish(game: Game): void {
    game.speed = 0;
    this.publish();
    if (game.ownsAutosave) this.options.store.delete(AUTOSAVE_ID).catch((error: unknown) => this.options.report?.(error));
    game.ownsAutosave = false;
  }

  /** Never fails: the player can always go on playing. A game in which nothing happened does not replace an older autosave. */
  private async autosave(game: Game | null): Promise<void> {
    if (!this.needsAutosave(game)) return;
    const { ownsAutosave } = game;
    this.lastAutosave = this.options.now();
    game.changed = false;
    game.autosaveDue = false;
    try {
      const record = this.record(game, 'Autosave');
      game.ownsAutosave = true;
      await this.options.store.put(AUTOSAVE_ID, record);
      this.setProblem(game, null);
    } catch (error) {
      game.changed = true;
      game.ownsAutosave = ownsAutosave;
      this.setProblem(game, autosaveProblem);
      this.options.report?.(error);
    }
  }

  private setProblem(game: Game, problem: (() => string) | null): void {
    if (game.problem === problem || game.broken) return;
    game.problem = problem;
    if (this.game === game) this.publish();
  }

  private needsAutosave(game: Game | null): game is Game {
    return game !== null && game.changed && !game.broken && !game.state.outcome;
  }

  /** Checked before it is written, so a fault in the simulation cannot replace a good save with a bad one. */
  private record(game: Game, name: string): SaveRecord {
    const record = this.format.create(game.state, name, this.options.wallClock());
    const check = game.broken ? null : this.format.read(record);
    if (check?.ok) return record;
    if (check) this.options.report?.(check.detail);
    throw new PlainError(tr('Something went wrong in this game, so it cannot be saved. Your earlier saves are not affected.', 'Un problème est survenu dans cette partie, elle ne peut donc pas être enregistrée. Vos sauvegardes précédentes ne sont pas touchées.'));
  }

  private async leave(): Promise<void> {
    const game = this.game;
    this.turn += 1;
    this.game = null;
    this.publish();
    await this.autosave(game);
  }

  private async listSaves(): Promise<SaveInfo[]> {
    const { report, store } = this.options;
    const saves: SaveInfo[] = [];
    let ids: string[] = [];
    try { ids = await store.ids(); } catch (error) { report?.(error); }
    for (const id of ids) {
      let value: unknown;
      try { value = await store.get(id); } catch (error) { report?.(error); }
      const { name, savedAt, hour } = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
      const result = this.format.read(value);
      saves.push({
        id, kind: id === AUTOSAVE_ID ? 'auto' : 'named',
        name: id === AUTOSAVE_ID ? tr('Autosave', 'Sauvegarde automatique') : typeof name === 'string' && name.trim() ? name.slice(0, MAX_NAME_LENGTH) : savedGame(),
        savedAt: typeof savedAt === 'number' && Number.isFinite(savedAt) ? savedAt : 0,
        hour: typeof hour === 'number' && Number.isInteger(hour) && hour >= 0 ? hour : 0,
        // A save from another version is whole. Opening it explains why it cannot be used.
        damaged: !result.ok && result.reason !== 'unsupported',
      });
    }
    return saves.sort((a, b) => b.savedAt - a.savedAt);
  }

  private async save(name: string): Promise<SaveResult> {
    try {
      const record = this.record(this.current(), name.trim().slice(0, MAX_NAME_LENGTH) || savedGame());
      await this.options.store.put(`save-${record.savedAt.toString(36)}-${this.options.random32().toString(36)}`, record);
      return { ok: true };
    } catch (error) { return this.failure(error); }
  }

  private async load(id: string): Promise<SaveResult> {
    this.turn += 1;
    const { turn } = this;
    try {
      const value = await this.options.store.get(id);
      if (turn !== this.turn) return { ok: false, message: tr('This game was not opened, because you chose something else.', "Cette partie n'a pas été ouverte, car vous avez choisi autre chose.") };
      if (value === undefined) return { ok: false, message: tr('This saved game no longer exists.', "Cette partie n'existe plus.") };
      const result = this.tryOut(this.format.read(value));
      if (!result.ok) {
        this.options.report?.(result.detail);
        return { ok: false, message: result.reason === 'foreign' ? damagedText() : result.message };
      }
      // The running game's own progress takes the autosave slot, so opening another game by mistake loses nothing.
      const slotTaken = this.needsAutosave(this.game);
      void this.autosave(this.game);
      this.open(result.record.state, id === AUTOSAVE_ID && !slotTaken);
      return { ok: true };
    } catch (error) { return this.failure(error); }
  }

  private exportGame(): { fileName: string; text: string } {
    const game = this.current();
    const { year, month, day } = dateOf(game.state.hour);
    const record = this.record(game, `${tr('Year', 'An')} ${year}, ${dayOfMonth(day)} ${MONTHS[month - 1]}`);
    return { fileName: `power-balance-${tr('year', 'an')}-${year}-${plainLetters(MONTHS[month - 1])}-${day}.json`, text: JSON.stringify(record) };
  }

  /** Other saves stay as they are. The running game is only replaced once the file has passed every check. */
  private importGame(text: string): SaveResult {
    const result = this.tryOut(this.format.readText(text));
    if (!result.ok) {
      this.options.report?.(result.detail);
      return { ok: false, message: result.reason === 'damaged' ? tr('This file is damaged and cannot be opened. Your saved games are not affected.', 'Ce fichier est abîmé et ne peut pas être ouvert. Vos parties enregistrées ne sont pas touchées.') : result.message };
    }
    this.turn += 1;
    this.open(result.record.state, false);
    return { ok: true };
  }

  /** Plays a copy for a month: catches a hand-edited game that looks right but would stop the simulation. */
  private tryOut(result: ReadResult): ReadResult {
    if (!result.ok) return result;
    const { cfg, engine } = this.options;
    const { record } = result;
    try {
      const copy = structuredClone(record.state);
      engine.snapshotOf(copy, cfg, 0, 'trial');
      engine.advance(copy, cfg, TRIAL_HOURS);
      const after = this.format.read(this.format.create(copy, record.name, record.savedAt));
      return after.ok ? result : { ...after, reason: 'damaged', message: damagedText() };
    } catch (error) {
      return { ok: false, reason: 'damaged', message: damagedText(), detail: String(error) };
    }
  }

  private ask(query: Query): Answers[Query['type']] {
    const { state } = this.current();
    // At high speed a project can open while the question is on its way. That is not a fault.
    if (query.type === 'project' && !state.projects.some((item) => item.id === query.projectId)) throw new PlainError(tr('This project is finished or no longer exists.', "Ce projet est terminé ou n'existe plus."));
    return this.options.engine.answer(state, this.options.cfg, query);
  }

  private failure(error: unknown): SaveResult {
    this.options.report?.(error);
    return { ok: false, message: plainMessage(error) };
  }
}
