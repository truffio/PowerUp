/** Small helpers for sentences shown to the player. The simulation may not import from `src/ui`. */
import type { TechnologyId } from '../../contract/config';
import { MONTHS, clockTime, dayOfMonth, dollars, percentSign, separators, tr, wordTable } from '../../contract/language';
import { DAYS_PER_YEAR, HOURS_PER_DAY, dateOf } from '../calendar';

export { capital, inSentence, nameOf, plotName, stationName, stationWord } from '../../contract/names';

const MINUS = '\u2212';

/** `1,234.5`. Written by hand so every browser gives the same text in saved alerts. */
export function number(value: number, digits = 0): string {
  const [whole, fraction = ''] = Math.abs(value).toFixed(digits).split('.');
  const decimals = fraction.replace(/0+$/, '');
  const text = separators(whole.replace(/\B(?=(\d{3})+$)/g, ',') + (decimals ? `.${decimals}` : ''));
  return value < 0 && text !== '0' ? MINUS + text : text;
}

/** `$38M`, `$1.4M`, `$250,000`. Same style as the screens. */
export function money(usd: number): string {
  const size = Math.abs(usd);
  const sign = usd < 0 && size >= 0.5 ? MINUS : '';
  if (size >= 9_950_000) return sign + dollars(number(size / 1e6), true);
  if (size >= 950_000) return sign + dollars(number(size / 1e6, 1), true);
  return sign + dollars(number(size >= 1000 ? Math.round(size / 1000) * 1000 : size));
}
/** Two different amounts, with as many decimals as it takes to see the difference: `$14.1M` and `$14.4M`. */
export function moneyPair(first: number, second: number): [string, string] {
  for (const digits of [0, 1, 2, 3]) {
    const pair = [first, second].map((usd) => (Math.abs(usd) >= 950_000 ? (usd < 0 ? MINUS : '') + dollars(number(Math.abs(usd) / 1e6, digits), true) : money(usd)));
    if (pair[0] !== pair[1]) return [pair[0], pair[1]];
  }
  return [dollars(number(first)), dollars(number(second))];
}
/** Like `money`, but never says less than is really needed. */
export function moneyNeeded(usd: number): string {
  const step = usd > 9_900_000 ? 1e6 : usd > 900_000 ? 1e5 : usd > 1000 ? 1000 : 1;
  return money(Math.ceil(usd / step) * step);
}

export const mw = (value: number): string => `${number(value)} MW`;
export const mwh = (value: number): string => `${number(value)} MWh`;
/** Never rounds up to "100%" or down to "0%" when that would hide something. */
export function percent(share: number, digits = 0): string {
  const text = number(share * 100, digits);
  if (text === '100' && share < 1 - 1e-9) return digits < 1 ? percent(share, 1) : tr('just under 100%', 'un peu moins de 100 %');
  if (text === '0' && share > 1e-9) return tr('less than 1%', 'moins de 1 %');
  return percentSign(text);
}
export function tonnes(value: number): string {
  return value >= 950_000 ? tr(`${number(value / 1e6, 1)} million tonnes`, `${number(value / 1e6, 1)} ${value < 1_950_000 ? 'million' : 'millions'} de tonnes`) : `${number(value)} tonnes`;
}

export function longDate(hour: number): string { const d = dateOf(hour); return tr(`${d.day} ${MONTHS[d.month - 1]}, Year ${d.year}`, `${dayOfMonth(d.day)} ${MONTHS[d.month - 1]}, an ${d.year}`); }
export function monthName(hour: number): string { const d = dateOf(hour); return `${MONTHS[d.month - 1]}, ${tr('Year', 'an')} ${d.year}`; }
export const monthOnly = (hour: number): string => MONTHS[dateOf(hour).month - 1];
export function clock(hour: number): string { return clockTime(dateOf(hour).hour); }

/** In French, zero is singular too. */
const count = (value: number, one: string, many: string): string => `${number(value)} ${value === 1 || (value === 0 && tr('en', 'fr') === 'fr') ? one : many}`;
export const days = (value: number): string => count(value, tr('day', 'jour'), tr('days', 'jours'));
export const months = (value: number): string => count(value, tr('month', 'mois'), tr('months', 'mois'));
/** `12 days`, `6 months`, `1 year 7 months`. */
export function duration(hours: number): string {
  const dayCount = Math.round(hours / HOURS_PER_DAY);
  if (dayCount < 45) return days(dayCount);
  const monthCount = Math.round(dayCount / (DAYS_PER_YEAR / 12));
  const years = Math.floor(monthCount / 12);
  const rest = monthCount % 12;
  return [years > 0 ? count(years, tr('year', 'an'), tr('years', 'ans')) : '', rest > 0 ? months(rest) : ''].filter(Boolean).join(tr(' ', ' et '));
}

export function list(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${tr('and', 'et')} ${items[items.length - 1]}`;
}

const SOURCE_WORD: Record<TechnologyId, string> = wordTable({
  solar: 'sun', onshore_wind: 'wind', offshore_wind: 'sea wind', hydro: 'water', gas_cc: 'gas', gas_peaker: 'gas',
  nuclear_smr: 'nuclear', battery: 'batteries', coal: 'coal', legacy_coal: 'coal',
}, {
  solar: 'du soleil', onshore_wind: 'du vent', offshore_wind: 'du vent en mer', hydro: "de l’eau", gas_cc: 'du gaz', gas_peaker: 'du gaz',
  nuclear_smr: 'du nucléaire', battery: 'des batteries', coal: 'du charbon', legacy_coal: 'du charbon',
});
/** What the electricity is made from, to go after `from`: `water`, `coal`. In French with its article: `de l’eau`, `du charbon`. */
export const sourceWord = (id: TechnologyId): string => SOURCE_WORD[id];
