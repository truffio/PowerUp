/** Cash, government funding, running costs and carbon totals. */
import type { GameConfig } from '../../contract/config';
import type { Asset, GameState, HourResult, LedgerKey, LedgerMonth } from '../../contract/state';
import { HOURS_PER_DAY, HOURS_PER_YEAR, monthStart, quarterStart } from '../calendar';
import { referenceDemandMWh } from '../physical/demand';
import { announce } from './alerts';
import { longDate, moneyPair, percent } from './words';
import { tr } from '../../contract/language';

/** Money moves in steps of 1/256 dollar: small enough not to matter, and computers add such steps without any rounding error. */
const STEPS_PER_USD = 256;

function openMonth(state: GameState): LedgerMonth {
  const { ledger, cashUSD } = state.money;
  const startHour = monthStart(state.hour);
  let month = ledger.at(-1);
  if (!month || month.startHour !== startHour) {
    month = { startHour, openingCashUSD: cashUSD, lines: {} };
    ledger.push(month);
  }
  return month;
}

/** Every change of cash goes through here, so the ledger always adds up. Positive is money in. */
export function post(state: GameState, key: LedgerKey, amountUSD: number): void {
  const amount = Math.round(amountUSD * STEPS_PER_USD) / STEPS_PER_USD;
  const { lines } = openMonth(state);
  if (amount === 0) return;
  lines[key] = (lines[key] ?? 0) + amount;
  state.money.cashUSD += amount;
}

/** Remembers since when cash has been below zero. Called after a group of payments, not between them. */
export function noteNegativeCash(state: GameState): void {
  if (state.money.cashUSD >= 0) state.money.negativeSinceHour = null;
  else state.money.negativeSinceHour ??= state.hour;
}
/** Hours left to get back above zero before the game is lost. */
export function negativeHoursLeft(state: GameState, cfg: GameConfig): number | null {
  const since = state.money.negativeSinceHour;
  return since === null ? null : Math.max(0, since + cfg.rules.defeat.negativeCashDays * HOURS_PER_DAY - state.hour);
}

const fundingByQuarter = new WeakMap<GameConfig, Map<number, number>>();
/** A quarter's payment without any reduction. Remembered, because the screens ask for it all the time. */
export function fullFundingUSD(cfg: GameConfig, quarterHour: number): number {
  let known = fundingByQuarter.get(cfg);
  if (!known) fundingByQuarter.set(cfg, known = new Map());
  let amount = known.get(quarterHour);
  if (amount === undefined) {
    amount = Math.round(referenceDemandMWh(cfg, quarterHour, quarterStart(quarterHour, 1)) * cfg.funding.usdPerReferenceDemandMWh);
    known.set(quarterHour, amount);
  }
  return amount;
}

/**
 * The next payment. Its reduction is estimated from the shortages of this quarter so far, assuming
 * none in the days left. So it starts at the full amount, only falls when a shortage happens, and
 * is exactly right on the day of the payment.
 */
export function nextFunding(state: GameState, cfg: GameConfig): { hour: number; amountUSD: number; fullAmountUSD: number; reliabilityFactor: number } {
  const thisQuarter = quarterStart(state.hour);
  const last = state.money.lastFunding;
  const isPaid = last !== null && last.hour >= thisQuarter;
  const hour = isPaid ? quarterStart(state.hour, 1) : thisQuarter;
  const { demandMWh, servedMWh } = state.reliability.quarter;
  const unservedMWh = demandMWh - servedMWh;
  const isReduced = last !== null && demandMWh > 0 && unservedMWh > demandMWh * 1e-9;
  const wholeQuarterMWh = isReduced ? demandMWh + referenceDemandMWh(cfg, state.hour, hour) : 0;
  const factor = isReduced ? Math.max(cfg.funding.minimumReliabilityFactor, 1 - unservedMWh / wholeQuarterMWh) : 1;
  const fullAmountUSD = fullFundingUSD(cfg, hour);
  return { hour, amountUSD: Math.round(fullAmountUSD * factor), fullAmountUSD, reliabilityFactor: factor };
}

/** Pays the funding if this quarter's payment has not been made yet. */
export function payFundingIfDue(state: GameState, cfg: GameConfig): void {
  const last = state.money.lastFunding;
  if (last && last.hour >= quarterStart(state.hour)) return;
  const { amountUSD, fullAmountUSD, reliabilityFactor: factor } = nextFunding(state, cfg);
  post(state, 'funding', amountUSD);
  state.money.lastFunding = { hour: state.hour, amountUSD, fullAmountUSD, reliabilityFactor: factor };
  state.reliability.quarter = { demandMWh: 0, servedMWh: 0 };
  if (amountUSD < fullAmountUSD) {
    announce(state, () => ({
      kind: 'funding-reduced', severity: 'warning', title: tr('Government funding was reduced', 'Le financement public a été réduit'),
      text: receivedText(amountUSD, fullAmountUSD) + reductionReason(cfg, factor, tr('last quarter', 'au dernier trimestre')),
      suggestion: tr('Avoid shortages this quarter to get the full amount next time', "Évitez les pénuries ce trimestre pour recevoir le montant complet la prochaine fois"), destination: { panel: 'money' },
    }));
  }
}

function receivedText(amountUSD: number, fullAmountUSD: number): string {
  const [received, full] = moneyPair(amountUSD, fullAmountUSD);
  return tr(`You received ${received} instead of ${full}. `, `Vous avez reçu ${received} au lieu de ${full}. `);
}

/** Why a payment is smaller than the full amount. */
export function reductionReason(cfg: GameConfig, factor: number, period: string): string {
  return factor <= cfg.funding.minimumReliabilityFactor
    ? tr(`A large part of demand was not met ${period}. A payment is never cut by more than ${percent(1 - factor)}.`, `Une grande partie de la demande n'a pas été couverte ${period}. Un versement n'est jamais réduit de plus de ${percent(1 - factor)}.`)
    : tr(`It is ${percent(1 - factor, 1)} lower, because that share of demand was not met ${period}.`, `C'est ${percent(1 - factor, 1)} de moins, car cette part de la demande n'a pas été couverte ${period}.`);
}
export function fundingText(state: GameState, cfg: GameConfig): string {
  const next = nextFunding(state, cfg);
  if (next.amountUSD >= next.fullAmountUSD) return tr('Full amount: no shortages so far this quarter.', "Montant complet : aucune pénurie ce trimestre jusqu'à présent.");
  return reductionReason(cfg, next.reliabilityFactor, tr('this quarter', 'ce trimestre'))
    + tr(` This is an estimate for ${longDate(next.hour)}, if there are no more shortages.`, ` C'est une estimation pour le ${longDate(next.hour)}, s'il n'y a plus de pénurie.`);
}

/** Fixed cost at the station's present status. */
export function fixedCostPerYear(cfg: GameConfig, asset: Asset): number {
  if (asset.status === 'retired') return 0;
  const full = asset.ratedMW * cfg.technologies[asset.technologyId].fixedUSDPerMWYear;
  return asset.status === 'operating' ? full : full * cfg.rules.mothball.fixedCostShare;
}
export function closingCostUSD(cfg: GameConfig, asset: Asset): number {
  return asset.technologyId === 'legacy_coal' ? cfg.rules.retire.legacyCoalUSD : Math.round(asset.fullPriceUSD * cfg.rules.retire.shareOfFullPrice);
}

/** Spec §4.1 step 7. */
export function applyMoneyAndCarbon(state: GameState, cfg: GameConfig, result: HourResult): void {
  payFundingIfDue(state, cfg);
  openMonth(state);

  const startHour = monthStart(state.hour);
  const { carbon } = state;
  let month = carbon.monthly.at(-1);
  if (!month || month.startHour !== startHour) {
    month = { startHour, tonnes: 0, byAsset: {} };
    carbon.monthly.push(month);
  }
  for (const asset of state.assets) {
    if (asset.status === 'retired') continue;
    const tech = cfg.technologies[asset.technologyId];
    const energyMWh = Math.max(0, result.byAsset[asset.id] ?? 0);
    post(state, `run:${asset.id}`, -(fixedCostPerYear(cfg, asset) / HOURS_PER_YEAR + energyMWh * tech.variableUSDPerMWh));
    const emitted = energyMWh * tech.co2TonnesPerMWh;
    if (emitted > 0) {
      carbon.usedTonnes += emitted;
      carbon.byAsset[asset.id] = (carbon.byAsset[asset.id] ?? 0) + emitted;
      month.tonnes += emitted;
      month.byAsset[asset.id] = (month.byAsset[asset.id] ?? 0) + emitted;
    }
  }
  noteNegativeCash(state);
}

const isRunning = (key: LedgerKey): boolean => key.startsWith('run:');
/** Funding received and running costs over the last 12 calendar months, including the one in progress. */
export function lastYearMoney(state: GameState): { fundingUSD: number; runningUSD: number } {
  let fundingUSD = 0;
  let runningUSD = 0;
  for (const month of state.money.ledger.slice(-12)) {
    for (const [key, amount] of Object.entries(month.lines)) {
      if (key === 'funding') fundingUSD += amount;
      else if (isRunning(key)) runningUSD -= amount;
    }
  }
  return { fundingUSD, runningUSD };
}
/** Average running cost of an hour over the last three calendar months. */
export function runningCostPerHour(state: GameState, cfg: GameConfig): number {
  const recent = state.money.ledger.slice(-3);
  const hours = recent.length > 0 ? state.hour - recent[0].startHour : 0;
  if (hours < HOURS_PER_DAY) return state.assets.reduce((sum, asset) => sum + fixedCostPerYear(cfg, asset) / HOURS_PER_YEAR + asset.outputMW * cfg.technologies[asset.technologyId].variableUSDPerMWh, 0);
  let total = 0;
  for (const month of recent) for (const [key, amount] of Object.entries(month.lines)) if (isRunning(key)) total -= amount;
  return total / hours;
}

/** Average tonnes an hour over the last `dayCount` days. */
export function recentCarbonPerHour(state: GameState, dayCount: number): number {
  const recent = state.history.days.slice(-dayCount - 1);
  if (recent.length < 2) return state.last.co2Tonnes;
  const hours = recent.slice(1).reduce((sum, day) => sum + day.hours, 0);
  return (recent[recent.length - 1].carbonUsedTonnes - recent[0].carbonUsedTonnes) / hours;
}
