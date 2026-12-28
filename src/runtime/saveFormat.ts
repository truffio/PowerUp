import { z } from 'zod';
import { commandSchema } from '../contract/commands';
import { BUILDABLE, technologyIdSchema, type GameConfig } from '../contract/config';
import { GOAL_IDS, STATE_VERSION, type GameState } from '../contract/state';
import { tr } from '../contract/language';

export const SAVE_FORMAT = 'power-balance-save';
/** A long game is well below this. Counted in characters. */
export const MAX_FILE_LENGTH = 20_000_000;

export interface SaveRecord {
  format: typeof SAVE_FORMAT;
  version: typeof STATE_VERSION;
  parameterSet: string;
  difficultyId: string;
  name: string;
  /** Real time, in milliseconds since 1970. */
  savedAt: number;
  hour: number;
  state: GameState;
}
export type ReadResult =
  | { ok: true; record: SaveRecord }
  /** `detail` is for developers. */
  | { ok: false; reason: 'foreign' | 'unsupported' | 'damaged'; message: string; detail: string };

export const damagedText = (): string => tr('This saved game is damaged and cannot be opened. Your other games are not affected.', "Cette partie est abîmée et ne peut pas être ouverte. Vos autres parties ne sont pas touchées.");
const notOurs = (): string => tr('This file is not a Power Balance game.', "Ce fichier n'est pas une partie de Power Balance.");
const otherVersion = (): string => tr('This game was saved by a different version of Power Balance and cannot be opened here.', 'Cette partie vient d’une autre version de Power Balance et ne peut pas être ouverte ici.');
const otherNumbers = (): string => tr('This game was saved with different game figures (prices, weather or rules) and cannot be opened here.', "Cette partie utilise d'autres chiffres (prix, météo ou règles) et ne peut pas être ouverte ici.");
const otherLevel = (): string => tr('This game was played on a map or level that is not available here.', "Cette partie utilise une carte ou un niveau qui n'est pas disponible ici.");

/** Rounding can leave a tiny negative amount, so zero is not an exact limit. */
const SLACK = 0.001;
const amount = z.number().min(-SLACK).max(1e15);
const share = z.number().min(-1e-6).max(1 + 1e-6);
const usd = z.number().min(-1e15).max(1e15);
const hour = z.number().int().min(0).max(8760 * 1000);
const word32 = z.number().int().min(0).max(0xffffffff);
const id = z.string().min(1).max(200);
const text = z.string().max(5000);
const unique = (items: { id: string }[]): boolean => new Set(items.map((item) => item.id)).size === items.length;

function stateSchema(cfg: GameConfig) {
  const plotIds = new Set(cfg.plots.map((plot) => plot.id));
  const plotId = z.string().refine((value) => plotIds.has(value), 'unknown plot');
  const bySource = z.partialRecord(technologyIdSchema, amount);
  const byAsset = z.record(z.string(), amount);
  const served = z.strictObject({ demandMWh: amount, servedMWh: amount });

  const asset = z.strictObject({
    id, technologyId: technologyIdSchema, name: text, plotId: plotId.nullable(),
    units: z.number().int().min(1).max(1000), ratedMW: z.number().positive().max(1e6), limitMW: amount,
    status: z.enum(['operating', 'mothballed', 'reactivating', 'retired']),
    openedAtHour: hour, reactivatesAtHour: hour.nullable(), retiresAtHour: hour.nullable(), retiredAtHour: hour.nullable(),
    fullPriceUSD: amount, energyCapacityMWh: amount, storedMWh: amount, reservoirId: id.nullable(),
    outputMW: amount, chargingMW: amount, monthlyMWh: z.array(amount).max(13),
  }).refine((item) => item.limitMW <= item.ratedMW + SLACK, 'limit above rated size')
    .refine((item) => item.storedMWh <= item.energyCapacityMWh + SLACK, 'more stored than fits')
    .refine((item) => item.status !== 'reactivating' || item.reactivatesAtHour !== null, 'restart without a date');

  const project = z.strictObject({
    id, technologyId: z.enum(BUILDABLE), plotId, name: text,
    units: z.number().int().min(1).max(1000), ratedMW: z.number().positive().max(1e6),
    startedAtHour: hour, opensAtHour: hour, fullPriceUSD: amount, subsidyUSD: amount, paidUSD: amount,
  }).refine((item) => item.opensAtHour > item.startedAtHour, 'opens before it starts');

  const reservoir = z.strictObject({
    id, name: text, capacityMWh: amount, levelMWh: amount, annualInflowMWh: amount, recentLevelsMWh: z.array(amount).max(8),
  }).refine((item) => item.levelMWh <= item.capacityMWh + SLACK, 'fuller than full');

  const record = z.strictObject({
    startHour: hour, hours: hour, demandMWh: amount, servedMWh: amount, shortMWh: amount, peakDemandMW: amount,
    bySource, batteryMWh: amount, reservoirMWh: amount, carbonUsedTonnes: amount,
  });
  const destination = z.union([
    z.strictObject({ panel: z.enum(['plan', 'money', 'goals', 'glossary', 'menu']) }),
    z.strictObject({ panel: z.literal('build'), plotId }),
    z.strictObject({ panel: z.literal('station'), assetId: id }),
    z.strictObject({ panel: z.literal('project'), projectId: id }),
  ]);
  const alert = z.strictObject({
    id, kind: id, severity: z.enum(['info', 'good', 'warning', 'danger']), title: text, text, suggestion: text, destination, sinceHour: hour,
    fr: z.strictObject({ title: text, text, suggestion: text }).optional(),
  });

  return z.strictObject({
    version: z.literal(STATE_VERSION),
    parameterSet: z.literal(cfg.parameterSet), scenarioId: z.literal(cfg.scenarioId), difficultyId: z.literal(cfg.difficulty.id),
    seed: z.number().int().min(0), hour, nextId: z.number().int().min(0),
    rng: z.strictObject({ wind: word32, cloud: word32, demand: word32 }),
    weather: z.strictObject({
      windToday: z.number().min(0).max(100), windTomorrow: z.number().min(0).max(100), cloudiness: share, demandFactor: z.number().min(0).max(100),
      memory: z.strictObject({ wind: z.number(), cloud: z.number(), demand: z.number() }),
    }),
    assets: z.array(asset).max(1000).refine(unique, 'repeated station'),
    projects: z.array(project).max(1000).refine(unique, 'repeated project'),
    reservoirs: z.array(reservoir).max(1000).refine(unique, 'repeated reservoir'),
    last: z.strictObject({
      hour, demandMW: amount, servedMW: amount, shortMW: amount, curtailedMW: amount, chargingMW: amount,
      bySource, byAsset, co2Tonnes: amount, inflowMWh: amount, spilledMWh: amount, lossMWh: amount,
    }),
    money: z.strictObject({
      cashUSD: usd,
      ledger: z.array(z.strictObject({ startHour: hour, openingCashUSD: usd, lines: z.record(z.string(), usd) })),
      lastFunding: z.strictObject({ hour, amountUSD: amount, fullAmountUSD: amount, reliabilityFactor: share }).nullable(),
      negativeSinceHour: hour.nullable(),
    }),
    carbon: z.strictObject({ usedTonnes: amount, byAsset, monthly: z.array(z.strictObject({ startHour: hour, tonnes: amount, byAsset })) }),
    reliability: z.strictObject({
      days: z.array(served), quarter: served, month: served, totalUnservedMWh: amount, hoursShort: hour, shortSinceHour: hour.nullable(),
    }),
    goals: z.strictObject({
      monthsInARow: z.number().int().min(0),
      lastMonth: z.record(z.enum(GOAL_IDS), z.boolean()).nullable(),
      lastReset: z.strictObject({ hour, missed: z.array(z.enum(GOAL_IDS)), monthsLost: z.number().int().min(0) }).nullable(),
    }),
    history: z.strictObject({ hours: z.array(record), days: z.array(record), months: z.array(record) }),
    alerts: z.strictObject({ active: z.array(alert), silenced: z.record(z.string(), z.number()), announced: z.array(z.string()) }),
    savingsTarget: z.strictObject({ plotId, technologyId: z.enum(BUILDABLE), units: z.number().int().positive(), reached: z.boolean() }).nullable(),
    outcome: z.union([
      z.strictObject({ kind: z.literal('won'), hour }),
      z.strictObject({ kind: z.literal('lost'), reason: z.enum(['carbon', 'shortage', 'cash']), hour }),
    ]).nullable(),
    commandLog: z.array(z.strictObject({ hour, command: commandSchema })),
  }).refine((state) => {
    const reservoirs = new Set(state.reservoirs.map((item) => item.id));
    return state.assets.every((item) => item.reservoirId === null || reservoirs.has(item.reservoirId));
  }, 'station without its reservoir').refine((state) => {
    const used = [...state.assets.filter((item) => item.status !== 'retired' && item.plotId !== null), ...state.projects].map((item) => item.plotId);
    return new Set(used).size === used.length;
  }, 'two things on one plot');
}

export interface SaveFormat {
  create(state: GameState, name: string, savedAt: number): SaveRecord;
  read(value: unknown): ReadResult;
  readText(text: string): ReadResult;
}

export function createSaveFormat(cfg: GameConfig): SaveFormat {
  const state: z.ZodType<GameState> = stateSchema(cfg);
  const schema = z.strictObject({
    format: z.literal(SAVE_FORMAT), version: z.literal(STATE_VERSION), parameterSet: z.string(), difficultyId: z.string(),
    name: z.string().max(200), savedAt: z.number().min(0).max(8.64e15), hour, state,
  }).refine((record) => record.hour === record.state.hour, 'hour differs from the game');

  const refuse = (reason: 'foreign' | 'unsupported' | 'damaged', message: string, detail = message): ReadResult => ({ ok: false, reason, message, detail });

  /** What the save says about itself is checked first, so that an old save is not called damaged. */
  function read(value: unknown): ReadResult {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return refuse('foreign', notOurs());
    const head = value as Partial<Record<keyof SaveRecord, unknown>>;
    if (head.format !== SAVE_FORMAT) return refuse('foreign', notOurs());
    if (typeof head.version === 'number' && head.version !== STATE_VERSION) return refuse('unsupported', otherVersion());
    if (typeof head.parameterSet === 'string' && head.parameterSet !== cfg.parameterSet) return refuse('unsupported', otherNumbers());
    if (typeof head.difficultyId === 'string' && head.difficultyId !== cfg.difficulty.id) return refuse('unsupported', otherLevel());
    const scenarioId = (head.state as { scenarioId?: unknown } | null | undefined)?.scenarioId;
    if (typeof scenarioId === 'string' && scenarioId !== cfg.scenarioId) return refuse('unsupported', otherLevel());
    const result = schema.safeParse(value);
    return result.success ? { ok: true, record: result.data } : refuse('damaged', damagedText(), z.prettifyError(result.error));
  }

  return {
    create: (game, name, savedAt) => ({
      format: SAVE_FORMAT, version: STATE_VERSION, parameterSet: game.parameterSet, difficultyId: game.difficultyId, name, savedAt, hour: game.hour,
      state: structuredClone(game),
    }),
    read,
    readText(source) {
      if (source.length > MAX_FILE_LENGTH) return refuse('foreign', tr('This file is too big to be a Power Balance game.', 'Ce fichier est trop gros pour être une partie de Power Balance.'));
      let value: unknown;
      try { value = JSON.parse(source); } catch {
        return source.includes(SAVE_FORMAT) ? refuse('damaged', damagedText(), 'not valid JSON') : refuse('foreign', notOurs());
      }
      return read(value);
    },
  };
}
