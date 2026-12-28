/**
 * The two languages of the game. Both texts stand side by side in the code: `tr('Goals', 'Objectifs')`.
 * The page and the background thread each keep their own current language; `GameClient.setLanguage` tells the thread.
 * The language only changes words. It never changes what happens in a game, nor what is saved.
 */
export const LANGUAGES = ['fr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'fr';
export const isLanguage = (value: unknown): value is Language => LANGUAGES.some((item) => item === value);

let current: Language = DEFAULT_LANGUAGE;
export const currentLanguage = (): Language => current;
export function setLanguage(language: Language): void { current = language; }

/** Runs `make` in the given language. For text that is kept, such as alerts. `make` must not wait for anything. */
export function inLanguage<T>(language: Language, make: () => T): T {
  const before = current;
  current = language;
  try { return make(); } finally { current = before; }
}

const NBSP = '\u00A0';
/** French typography: curly apostrophes, and no line break before `:`, `;`, `!`, `?`, `%` or inside quotation marks. */
const typeset = (text: string): string => text.replace(/'/g, '’').replace(/ (?=[:;!?%»])/g, NBSP).replace(/« /g, `«${NBSP}`);

/** The text for the current language. */
export function tr(en: string, fr: string): string { return current === 'fr' ? typeset(fr) : en; }

/** A table of words that follows the language, used like a normal object or array. */
export function wordTable<T extends object>(en: T, fr: NoInfer<T>): T {
  const table = (Array.isArray(en) ? [] : {}) as T;
  for (const key of Object.keys(en) as (keyof T)[]) {
    Object.defineProperty(table, key, { enumerable: true, get: () => (current === 'fr' ? fr : en)[key] });
  }
  return table;
}

/** `value` with the separators of the language: `1,234.5` or `1 234,5`. `text` must be written the English way. */
export const separators = (text: string): string => (current === 'fr' ? text.replace(/,/g, '\u202F').replace('.', ',') : text);
/** `$38M` or `38 M$`. `amount` is ready to show and without a sign. */
export const dollars = (amount: string, inMillions = false): string => (current === 'fr' ? `${amount}${NBSP}${inMillions ? 'M' : ''}$` : `$${amount}${inMillions ? 'M' : ''}`);
/** `25%` or `25 %`. */
export const percentSign = (amount: string): string => (current === 'fr' ? `${amount}${NBSP}%` : `${amount}%`);

export const MONTHS: readonly string[] = wordTable(
  ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
);
export const SHORT_MONTHS: readonly string[] = wordTable(
  ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
);
/** `12` or, for the first of the month in French, `1er`. */
export const dayOfMonth = (day: number): string => (current === 'fr' && day === 1 ? '1er' : String(day));
export const clockTime = (hour: number): string => tr(`${String(hour).padStart(2, '0')}:00`, `${hour}${NBSP}h`);
