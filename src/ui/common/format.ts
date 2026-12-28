import type { SiteRating, TechnologyId } from '../../contract/config';
import { clockTime, dayOfMonth, dollars, MONTHS, percentSign, SHORT_MONTHS, tr, wordTable } from '../../contract/language';
import { dateOf } from '../../sim/calendar';

const MINUS = '\u2212';
const number = (value: number, digits = 0): string => value.toLocaleString(tr('en-US', 'fr-FR'), { minimumFractionDigits: 0, maximumFractionDigits: digits }).replace('-', MINUS);

/** `$38M`, `$1.4M`, `$250,000`. */
export function money(usd: number): string {
  const size = Math.abs(usd);
  const sign = usd < 0 && size >= 0.5 ? MINUS : '';
  if (size >= 9_950_000) return sign + dollars(number(Math.round(size / 1e6)), true);
  if (size >= 950_000) return sign + dollars(number(size / 1e6, 1), true);
  return sign + dollars(number(size >= 1000 ? Math.round(size / 1000) * 1000 : size));
}
/** One decimal, for amounts the player may want to add up: `$29.7M`. */
export function exactMoney(usd: number): string {
  const size = Math.abs(usd);
  return size < 950_000 ? money(usd) : (usd < 0 ? MINUS : '') + dollars(size >= 999.95e6 ? number(size / 1e6) : (size / 1e6).toFixed(1).replace('.', tr('.', ',')), true);
}
/** `+$14M` or `−$3.4M`. */
export function signedMoney(usd: number): string { return usd > 0 ? `+${money(usd)}` : money(usd); }
export function mw(value: number): string { return `${number(Math.round(value))} MW`; }
export function mwh(value: number): string { return `${number(Math.round(value))} MWh`; }
export function percent(share: number, digits = 0): string { return percentSign(number(share * 100, digits)); }
/** `1.8 Mt`-style amounts in plain words: `1.8 million tonnes`, `200,000 tonnes`. */
export function tonnes(value: number): string {
  return value >= 950_000 ? tr(`${number(value / 1e6, 1)} million tonnes`, `${number(value / 1e6, 1)} ${value < 1_950_000 ? 'million' : 'millions'} de tonnes`) : `${number(Math.round(value))} tonnes`;
}
export function megatonnes(value: number): string { return `${number(value / 1e6, value < 100_000 ? 2 : 1)} Mt`; }
/** `12 October, Year 2`. */
export function longDate(hour: number): string { const d = dateOf(hour); return `${dayOfMonth(d.day)} ${MONTHS[d.month - 1]}, ${tr('Year', 'an')} ${d.year}`; }
/** `Year 2, 12 October`. */
export function yearDate(hour: number): string { const d = dateOf(hour); return `${tr('Year', 'An')} ${d.year}, ${dayOfMonth(d.day)} ${MONTHS[d.month - 1]}`; }
/** How long ago a moment was, from two real-world times in milliseconds: `a minute ago`, `yesterday`. */
export function ago(then: number, now: number = Date.now()): string {
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return tr('just now', "à l'instant");
  if (minutes < 60) return minutes === 1 ? tr('a minute ago', 'il y a une minute') : tr(`${minutes} minutes ago`, `il y a ${minutes} minutes`);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? tr('an hour ago', 'il y a une heure') : tr(`${hours} hours ago`, `il y a ${hours} heures`);
  const days = Math.floor(hours / 24);
  return days === 1 ? tr('yesterday', 'hier') : tr(`${number(days)} days ago`, `il y a ${number(days)} jours`);
}
/** `1 Jan`. */
export function shortDate(hour: number): string { const d = dateOf(hour); return `${dayOfMonth(d.day)} ${SHORT_MONTHS[d.month - 1]}`; }
/** `June, Year 3`. */
export function monthName(hour: number): string { const d = dateOf(hour); return `${MONTHS[d.month - 1]}, ${tr('Year', 'an')} ${d.year}`; }
/** `Jun Y3`. */
export function shortMonth(hour: number): string { const d = dateOf(hour); return `${SHORT_MONTHS[d.month - 1]} ${tr('Y', 'A')}${d.year}`; }
export function clock(hour: number): string { return clockTime(dateOf(hour).hour); }
/** `1 day`, `12 days`. In French, zero is singular too. */
export function countDays(days: number): string { return `${days} ${tr(days === 1 ? 'day' : 'days', days < 2 ? 'jour' : 'jours')}`; }
/** `6 months`, `1 year 7 months`, `12 days`. */
export function duration(hours: number): string {
  const days = Math.round(hours / 24);
  if (days < 45) return countDays(days);
  const months = Math.round(days / (365 / 12));
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [years > 0 ? `${years} ${tr(years === 1 ? 'year' : 'years', years === 1 ? 'an' : 'ans')}` : '', rest > 0 ? `${rest} ${tr(rest === 1 ? 'month' : 'months', 'mois')}` : ''];
  return parts.filter(Boolean).join(tr(' ', ' et '));
}

/** Short everyday names, as in the wireframes. */
export const SOURCE_NAMES: Record<TechnologyId, string> = wordTable({
  solar: 'Solar', onshore_wind: 'Wind', offshore_wind: 'Sea wind', hydro: 'Dam', gas_cc: 'Gas', gas_peaker: 'Quick gas',
  nuclear_smr: 'Nuclear', battery: 'Battery', coal: 'New coal', legacy_coal: 'Coal',
}, {
  solar: 'Solaire', onshore_wind: 'Éolien', offshore_wind: 'Éolien en mer', hydro: 'Barrage', gas_cc: 'Gaz', gas_peaker: 'Gaz rapide',
  nuclear_smr: 'Nucléaire', battery: 'Batterie', coal: 'Charbon neuf', legacy_coal: 'Charbon',
});
export const SITE_WORDS: Record<SiteRating, { stars: string; word: string }> = wordTable({
  good: { stars: '★★★', word: 'Good' }, fair: { stars: '★★', word: 'Fair' }, poor: { stars: '★', word: 'Poor' },
}, {
  good: { stars: '★★★', word: 'Bon' }, fair: { stars: '★★', word: 'Moyen' }, poor: { stars: '★', word: 'Mauvais' },
});
