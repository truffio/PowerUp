import { dollars, tr } from '../../contract/language';
const MINUS = '\u2212';

export interface LedgerText { opening: string; closing: string; lines: string[]; change: string }

/**
 * Writes a ledger so that the player can add it up: every amount in the same unit, and the rounded
 * lines still give the rounded change. Millions with one decimal, or whole thousands when a line is
 * too small for that.
 */
export function ledgerText(openingUSD: number, closingUSD: number, lineUSD: number[]): LedgerText {
  const millions = lineUSD.every((value) => value === 0 || Math.abs(value) >= 100_000);
  const unit = millions ? 100_000 : 1000;
  const opening = Math.round(openingUSD / unit);
  const closing = Math.round(closingUSD / unit);
  const change = closing - opening;

  const exact = lineUSD.map((value) => value / unit);
  const rounded = exact.map(Math.floor);
  let spare = change - rounded.reduce((sum, value) => sum + value, 0);
  // Hand out what rounding down lost, largest remainder first.
  const order = exact.map((value, index) => ({ index, rest: value - rounded[index] })).sort((a, b) => b.rest - a.rest);
  for (const item of order) {
    if (spare <= 0 || item.rest === 0) break;
    rounded[item.index] += 1;
    spare -= 1;
  }
  if (spare !== 0 && rounded.length > 0) {
    let largest = 0;
    exact.forEach((value, index) => { if (Math.abs(value) > Math.abs(exact[largest])) largest = index; });
    rounded[largest] += spare;
  }

  const amount = (units: number) => {
    if (units === 0) return dollars('0');
    const size = Math.abs(units) * unit;
    const locale = tr('en-US', 'fr-FR');
    const text = millions ? dollars((size / 1e6).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), true) : dollars(size.toLocaleString(locale));
    return units < 0 ? `${MINUS}${text}` : text;
  };
  const signed = (units: number) => (units > 0 ? `+${amount(units)}` : amount(units));
  return { opening: amount(opening), closing: amount(closing), lines: rounded.map(signed), change: signed(change) };
}
