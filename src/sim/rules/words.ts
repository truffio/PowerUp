/** Small helpers for sentences shown to the player. The simulation may not import from `src/ui`. */
import type { BuildableId, TechnologyId } from '../../contract/config';
import type { Asset } from '../../contract/state';
import { DAYS_PER_YEAR, HOURS_PER_DAY, dateOf } from '../calendar';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MINUS = '\u2212';

/** `1,234.5`. Written by hand so every browser gives the same text in saved alerts. */
export function number(value: number, digits = 0): string {
  const [whole, fraction = ''] = Math.abs(value).toFixed(digits).split('.');
  const decimals = fraction.replace(/0+$/, '');
  const text = whole.replace(/\B(?=(\d{3})+$)/g, ',') + (decimals ? `.${decimals}` : '');
  return value < 0 && text !== '0' ? MINUS + text : text;
}

/** `$38M`, `$1.4M`, `$250,000`. Same style as the screens. */
export function money(usd: number): string {
  const size = Math.abs(usd);
  const sign = usd < 0 && size >= 0.5 ? MINUS : '';
  if (size >= 9_950_000) return `${sign}$${number(size / 1e6)}M`;
  if (size >= 950_000) return `${sign}$${number(size / 1e6, 1)}M`;
  return `${sign}$${number(size >= 1000 ? Math.round(size / 1000) * 1000 : size)}`;
}
/** Two different amounts, with as many decimals as it takes to see the difference: `$14.1M` and `$14.4M`. */
export function moneyPair(first: number, second: number): [string, string] {
  for (const digits of [0, 1, 2, 3]) {
    const pair = [first, second].map((usd) => (Math.abs(usd) >= 950_000 ? `${usd < 0 ? MINUS : ''}$${number(Math.abs(usd) / 1e6, digits)}M` : money(usd)));
    if (pair[0] !== pair[1]) return [pair[0], pair[1]];
  }
  return [`$${number(first)}`, `$${number(second)}`];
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
  if (text === '100' && share < 1 - 1e-9) return digits < 1 ? percent(share, 1) : 'just under 100%';
  if (text === '0' && share > 1e-9) return 'less than 1%';
  return `${text}%`;
}
export function tonnes(value: number): string {
  return value >= 950_000 ? `${number(value / 1e6, 1)} million tonnes` : `${number(value)} tonnes`;
}

export function longDate(hour: number): string { const d = dateOf(hour); return `${d.day} ${MONTHS[d.month - 1]}, Year ${d.year}`; }
export function monthName(hour: number): string { const d = dateOf(hour); return `${MONTHS[d.month - 1]}, Year ${d.year}`; }
export const monthOnly = (hour: number): string => MONTHS[dateOf(hour).month - 1];
export function clock(hour: number): string { return `${String(dateOf(hour).hour).padStart(2, '0')}:00`; }

const count = (value: number, word: string): string => `${number(value)} ${word}${value === 1 ? '' : 's'}`;
export const days = (value: number): string => count(value, 'day');
export const months = (value: number): string => count(value, 'month');
/** `12 days`, `6 months`, `1 year 7 months`. */
export function duration(hours: number): string {
  const dayCount = Math.round(hours / HOURS_PER_DAY);
  if (dayCount < 45) return days(dayCount);
  const monthCount = Math.round(dayCount / (DAYS_PER_YEAR / 12));
  const years = Math.floor(monthCount / 12);
  const rest = monthCount % 12;
  return [years > 0 ? count(years, 'year') : '', rest > 0 ? months(rest) : ''].filter(Boolean).join(' ');
}

export function list(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const STATION_WORD: Record<TechnologyId, string> = {
  solar: 'solar farm', onshore_wind: 'wind farm', offshore_wind: 'sea wind farm', hydro: 'dam', gas_cc: 'gas plant',
  gas_peaker: 'quick gas plant', nuclear_smr: 'nuclear plant', battery: 'battery', coal: 'coal plant', legacy_coal: 'coal plant',
};
/** What one station of this kind is called: `solar farm`. */
export const stationWord = (id: TechnologyId): string => STATION_WORD[id];
/** `South Meadow solar farm`. */
export const stationName = (plotName: string, id: BuildableId): string => `${plotName} ${STATION_WORD[id]}`;
/** The name inside a sentence: `the coal plant`, `South Meadow solar farm`. */
export const inSentence = (asset: Pick<Asset, 'name' | 'plotId'>): string => (asset.plotId === null ? `the ${asset.name.toLowerCase()}` : asset.name);

const SOURCE_WORD: Record<TechnologyId, string> = {
  solar: 'sun', onshore_wind: 'wind', offshore_wind: 'sea wind', hydro: 'water', gas_cc: 'gas', gas_peaker: 'gas',
  nuclear_smr: 'nuclear', battery: 'batteries', coal: 'coal', legacy_coal: 'coal',
};
/** What the electricity is made from: `water`, `coal`. */
export const sourceWord = (id: TechnologyId): string => SOURCE_WORD[id];
