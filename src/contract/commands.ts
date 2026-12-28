import { z } from 'zod';
import { BUILDABLE } from './config';

const savingsTargetSchema = z.object({ plotId: z.string(), technologyId: z.enum(BUILDABLE), units: z.number().int().positive() });
export type SavingsTarget = z.infer<typeof savingsTargetSchema>;

export const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('build'), plotId: z.string(), technologyId: z.enum(BUILDABLE), units: z.number().int().positive() }),
  z.object({ type: z.literal('cancelProject'), projectId: z.string() }),
  /** Highest output the player allows, in MW. The rated size means no limit. */
  z.object({ type: z.literal('setLimit'), assetId: z.string(), limitMW: z.number().nonnegative() }),
  z.object({ type: z.literal('mothball'), assetId: z.string() }),
  z.object({ type: z.literal('reactivate'), assetId: z.string() }),
  /** Closes for good, now (`atHour: null`) or at a planned hour. */
  z.object({ type: z.literal('retire'), assetId: z.string(), atHour: z.number().int().nullable() }),
  z.object({ type: z.literal('keepOpen'), assetId: z.string() }),
  z.object({ type: z.literal('setSavingsTarget'), target: savingsTargetSchema.nullable() }),
  z.object({ type: z.literal('dismissAlert'), alertId: z.string() }),
]);
export type Command = z.infer<typeof commandSchema>;

export type RefusalCode = 'unknown' | 'occupied' | 'too_big' | 'too_expensive' | 'wrong_state' | 'game_over';
/** A refused command changes nothing. `message` is ready to show to the player. */
export type CommandResult = { ok: true } | { ok: false; code: RefusalCode; message: string };
