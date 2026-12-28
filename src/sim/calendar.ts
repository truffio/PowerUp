import type { GameDate, Season } from '../contract/snapshot';

export const HOURS_PER_DAY = 24;
export const DAYS_PER_YEAR = 365;
export const HOURS_PER_YEAR = HOURS_PER_DAY * DAYS_PER_YEAR;
export const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

const monthStartDay: number[] = [];
let total = 0;
for (const days of MONTH_DAYS) { monthStartDay.push(total); total += days; }

export function seasonOf(month: number): Season {
  if (month === 12 || month <= 2) return 'winter';
  if (month <= 5) return 'spring';
  return month <= 8 ? 'summer' : 'autumn';
}

/** Calendar date of an hour. Months and days count from 1. */
export function dateOf(hour: number): GameDate {
  const year = Math.floor(hour / HOURS_PER_YEAR);
  const dayOfYear = Math.floor((hour - year * HOURS_PER_YEAR) / HOURS_PER_DAY);
  let month = 11;
  while (monthStartDay[month] > dayOfYear) month -= 1;
  return { year: year + 1, month: month + 1, day: dayOfYear - monthStartDay[month] + 1, hour: hour % HOURS_PER_DAY, season: seasonOf(month + 1) };
}

/** Hour at which a calendar month begins. `month` may exceed 12 and rolls into later years. */
export function hourOfMonth(year: number, month: number): number {
  const index = month - 1;
  const extraYears = Math.floor(index / 12);
  return ((year - 1 + extraYears) * DAYS_PER_YEAR + monthStartDay[index - extraYears * 12]) * HOURS_PER_DAY;
}

/** Start of the calendar month containing `hour`, moved by `offset` months. */
export function monthStart(hour: number, offset = 0): number {
  const { year, month } = dateOf(hour);
  return hourOfMonth(year, month + offset + 1200) - 100 * HOURS_PER_YEAR;
}

export function isMonthStart(hour: number): boolean {
  return hour % HOURS_PER_DAY === 0 && dateOf(hour).day === 1;
}

/** Start of the funding quarter (January, April, July, October) containing `hour`, moved by `offset` quarters. */
export function quarterStart(hour: number, offset = 0): number {
  const { month } = dateOf(hour);
  return monthStart(hour, offset * 3 - ((month - 1) % 3));
}
