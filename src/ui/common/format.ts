import type { SiteRating, TechnologyId } from '../../contract/config';
import { dateOf } from '../../sim/calendar';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MINUS = '\u2212';
const number = (value: number, digits = 0): string => value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: digits }).replace('-', MINUS);

/** `$38M`, `$1.4M`, `$250,000`. */
export function money(usd: number): string {
  const size = Math.abs(usd);
  const sign = usd < 0 && size >= 0.5 ? MINUS : '';
  if (size >= 9_950_000) return `${sign}$${number(Math.round(size / 1e6))}M`;
  if (size >= 950_000) return `${sign}$${number(size / 1e6, 1)}M`;
  return `${sign}$${number(size >= 1000 ? Math.round(size / 1000) * 1000 : size)}`;
}
/** One decimal, for amounts the player may want to add up: `$29.7M`. */
export function exactMoney(usd: number): string {
  const size = Math.abs(usd);
  return size < 950_000 ? money(usd) : `${usd < 0 ? MINUS : ''}$${size >= 999.95e6 ? number(size / 1e6) : (size / 1e6).toFixed(1)}M`;
}
/** `+$14M` or `−$3.4M`. */
export function signedMoney(usd: number): string { return usd > 0 ? `+${money(usd)}` : money(usd); }
export function mw(value: number): string { return `${number(Math.round(value))} MW`; }
export function mwh(value: number): string { return `${number(Math.round(value))} MWh`; }
export function percent(share: number, digits = 0): string { return `${number(share * 100, digits)}%`; }
/** `1.8 Mt`-style amounts in plain words: `1.8 million tonnes`, `200,000 tonnes`. */
export function tonnes(value: number): string {
  return value >= 950_000 ? `${number(value / 1e6, 1)} million tonnes` : `${number(Math.round(value))} tonnes`;
}
export function megatonnes(value: number): string { return `${number(value / 1e6, value < 100_000 ? 2 : 1)} Mt`; }
/** `12 October, Year 2`. */
export function longDate(hour: number): string { const d = dateOf(hour); return `${d.day} ${MONTHS[d.month - 1]}, Year ${d.year}`; }
/** `Year 2, 12 October`. */
export function yearDate(hour: number): string { const d = dateOf(hour); return `Year ${d.year}, ${d.day} ${MONTHS[d.month - 1]}`; }
/** How long ago a moment was, from two real-world times in milliseconds: `a minute ago`, `yesterday`. */
export function ago(then: number, now: number = Date.now()): string {
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes === 1 ? 'a minute ago' : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? 'an hour ago' : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : `${number(days)} days ago`;
}
/** `1 Jan`. */
export function shortDate(hour: number): string { const d = dateOf(hour); return `${d.day} ${MONTHS[d.month - 1].slice(0, 3)}`; }
/** `June, Year 3`. */
export function monthName(hour: number): string { const d = dateOf(hour); return `${MONTHS[d.month - 1]}, Year ${d.year}`; }
/** `Jun Y3`. */
export function shortMonth(hour: number): string { const d = dateOf(hour); return `${MONTHS[d.month - 1].slice(0, 3)} Y${d.year}`; }
export function clock(hour: number): string { return `${String(dateOf(hour).hour).padStart(2, '0')}:00`; }
/** `6 months`, `1 year 7 months`, `12 days`. */
export function duration(hours: number): string {
  const days = Math.round(hours / 24);
  if (days < 45) return `${days} ${days === 1 ? 'day' : 'days'}`;
  const months = Math.round(days / (365 / 12));
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [years > 0 ? `${years} ${years === 1 ? 'year' : 'years'}` : '', rest > 0 ? `${rest} ${rest === 1 ? 'month' : 'months'}` : ''];
  return parts.filter(Boolean).join(' ');
}

/** Short everyday names, as in the wireframes. */
export const SOURCE_NAMES: Record<TechnologyId, string> = {
  solar: 'Solar', onshore_wind: 'Wind', offshore_wind: 'Sea wind', hydro: 'Dam', gas_cc: 'Gas', gas_peaker: 'Quick gas',
  nuclear_smr: 'Nuclear', battery: 'Battery', coal: 'New coal', legacy_coal: 'Coal',
};
export const SITE_WORDS: Record<SiteRating, { stars: string; word: string }> = {
  good: { stars: '★★★', word: 'Good' }, fair: { stars: '★★', word: 'Fair' }, poor: { stars: '★', word: 'Poor' },
};
