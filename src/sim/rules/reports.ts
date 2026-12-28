/** Answers for the station, project, plan, history, money and carbon screens. */
import type { GameConfig } from '../../contract/config';
import type { CarbonReport, Forecast, ForecastMonth, HistoryRange, HistoryReport, MoneyLine, MoneyReport, ProjectReport, StationReport, UpcomingEvent } from '../../contract/queries';
import type { Asset, GameState, HistoryRecord } from '../../contract/state';
import { HOURS_PER_DAY, HOURS_PER_YEAR, hourOfMonth, monthStart, seasonOf, dateOf } from '../calendar';
import { forecastMonths } from '../physical/forecast';
import { stationView } from '../snapshot';
import { closingCostUSD, fixedCostPerYear, fundingText, negativeHoursLeft, nextFunding } from './books';
import { refundUSD } from './commands';
import { NOTICEABLE_MW, reserveTest } from './goals';
import { averageMW } from './history';
import { supplyText } from './lifecycle';
import { findPlot, savingsPrice, targetName } from './quotes';
import { estimatedSavingsHour } from './savings';
import { capital, inSentence, monthName, monthOnly, mw, number, percent } from './words';

// ---- Station and project ------------------------------------------------------------------------

function worstOf(months: ForecastMonth[]): ForecastMonth | null {
  const worst = months.reduce<ForecastMonth | null>((most, month) => (month.shortMW > (most?.shortMW ?? 0) ? month : most), null);
  return worst && worst.shortMW >= NOTICEABLE_MW ? worst : null;
}

function closingText(asset: Asset, without: ForecastMonth | null, asIs: ForecastMonth | null): string {
  if (asset.status === 'retired') return 'This station is closed for good.';
  if (!without) return `The forecast shows no shortage without ${inSentence(asset)} in the next two years (estimate).`;
  const extraMW = without.shortMW - (asIs?.shortMW ?? 0);
  const when = `${capital(seasonOf(dateOf(without.startHour).month))} could be up to ${mw(without.shortMW)} short, worst in ${monthName(without.startHour)} (estimate).`;
  if (asIs && extraMW < NOTICEABLE_MW) return `${when} That is the same if ${inSentence(asset)} stays open.`;
  const now = asIs ? ` If it stays open, that is ${mw(asIs.shortMW)}.` : '';
  return `${when}${now} Build about ${mw(Math.ceil(without.shortMW))} of supply you can count on first.`;
}

/** Cost in the last whole month, or so far when the station is new. */
function lastMonthCost(state: GameState, asset: Asset): number {
  const key = `run:${asset.id}`;
  const { ledger } = state.money;
  const whole = ledger.filter((month) => month.startHour < monthStart(state.hour)).at(-1)?.lines[key];
  return -(whole ?? ledger.at(-1)?.lines[key] ?? 0);
}

export function stationReport(state: GameState, cfg: GameConfig, assetId: string): StationReport {
  const asset = state.assets.find((item) => item.id === assetId);
  if (!asset) throw new Error('This station does not exist.');
  const tech = cfg.technologies[asset.technologyId];
  const emission = (item: Asset) => item.outputMW * cfg.technologies[item.technologyId].co2TonnesPerMWh;
  const isRetired = asset.status === 'retired';
  const asIs = isRetired ? null : worstOf(forecastMonths(state, cfg));
  const without = isRetired ? null : worstOf(forecastMonths(state, cfg, { withoutAssetId: asset.id }));
  const averageOutput = state.hour - asset.openedAtHour >= 30 * HOURS_PER_DAY ? averageMW(state, asset, 12) : null;
  const { fixedCostShare, reactivationDays } = cfg.rules.mothball;
  return {
    station: stationView(state, asset),
    fixedCostUSDPerYear: fixedCostPerYear(cfg, asset),
    lastMonthCostUSD: lastMonthCost(state, asset),
    variableUSDPerMWh: tech.variableUSDPerMWh,
    co2TonnesPerHour: emission(asset),
    highestEmitter: emission(asset) > 0 && state.assets.every((item) => emission(item) <= emission(asset)),
    yearShare: averageOutput === null ? null : averageOutput / asset.ratedMW,
    closing: {
      costUSD: isRetired ? 0 : closingCostUSD(cfg, asset),
      worstShortMW: without?.shortMW ?? 0, worstHour: without?.startHour ?? null, text: closingText(asset, without, asIs),
    },
    mothball: {
      savesUSDPerYear: isRetired ? 0 : asset.ratedMW * tech.fixedUSDPerMWYear * (1 - fixedCostShare),
      restartDays: reactivationDays, worstShortMW: without?.shortMW ?? 0,
    },
  };
}

export function projectReport(state: GameState, cfg: GameConfig, projectId: string): ProjectReport {
  const project = state.projects.find((item) => item.id === projectId);
  if (!project) throw new Error('This project is finished or no longer exists.');
  const { id, technologyId, name, plotId, units, ratedMW, startedAtHour, opensAtHour, paidUSD } = project;
  return {
    id, technologyId, name, plotId, units, ratedMW, startedAtHour, opensAtHour, paidUSD,
    plotName: findPlot(cfg, plotId)?.name ?? plotId,
    progress: Math.min(1, (state.hour - startedAtHour) / (opensAtHour - startedAtHour)),
    refundUSD: refundUSD(state, cfg, project),
  };
}

// ---- Plan and history ---------------------------------------------------------------------------

export function forecast(state: GameState, cfg: GameConfig): Forecast {
  const months = forecastMonths(state, cfg);
  const event = cfg.stressEvent;
  const events: UpcomingEvent[] = [];
  const spells = [
    { kind: 'dry', start: event.dryStart, end: event.dryEnd, title: 'Dry season', text: `Rivers bring ${percent(1 - event.inflowFactor)} less water` },
    { kind: 'cold', start: event.coldStart, end: event.coldEnd, title: 'Cold winter', text: `Demand is about ${percent(event.demandFactor - 1)} higher than usual` },
  ] as const;
  const horizon = monthStart(state.hour, 24);
  for (const { kind, start, end, title, text } of spells) {
    const from = hourOfMonth(start.year, start.month);
    const to = hourOfMonth(end.year, end.month + 1);
    if (to <= state.hour || from >= horizon) continue;
    const worst = worstOf(months.filter((month) => month.startHour >= from && month.startHour < to));
    events.push({
      hour: from, kind, title: worst ? `${title}: up to ${mw(worst.shortMW)} short` : title,
      text: `${text} until the end of ${monthOnly(to - 1)}.`,
    });
  }
  for (const project of state.projects) events.push({ hour: project.opensAtHour, kind: 'opens', title: `${project.name} opens`, text: supplyText(cfg, project) });
  for (const asset of state.assets) {
    if (asset.status === 'retired') continue;
    if (asset.retiresAtHour !== null) events.push({ hour: asset.retiresAtHour, kind: 'closes', title: `${asset.name} closes`, text: `The valley loses up to ${mw(asset.ratedMW)}.` });
    if (asset.status === 'reactivating' && asset.reactivatesAtHour !== null) events.push({ hour: asset.reactivatesAtHour, kind: 'restarts', title: `${asset.name} restarts`, text: `Can supply up to ${mw(Math.min(asset.ratedMW, asset.limitMW))} again.` });
  }
  return { months, events: events.sort((a, b) => a.hour - b.hour), reserve: reserveTest(months) };
}

/**
 * The last 24 hours, 30 days or 12 months, or every month. Days and months are whole ones, so that
 * they can be compared; the one in progress is shown only while there is no whole one yet.
 */
export function historyReport(state: GameState, cfg: GameConfig, range: HistoryRange): HistoryReport {
  const { hours, days, months } = state.history;
  const whole = (records: HistoryRecord[], isDone: boolean) => (isDone || records.length < 2 ? records : records.slice(0, -1));
  const wholeMonths = whole(months, months.length > 0 && months[months.length - 1].startHour < monthStart(state.hour));
  const records = {
    day: () => hours.slice(-24),
    month: () => whole(days, state.hour % HOURS_PER_DAY === 0).slice(-30),
    year: () => wholeMonths.slice(-12),
    all: () => wholeMonths,
  }[range]();
  return { range, unit: ({ day: 'hour', month: 'day', year: 'month', all: 'month' } as const)[range], records, totalUnservedMWh: state.reliability.totalUnservedMWh, carbonBudgetTonnes: cfg.carbonBudgetTonnes };
}

// ---- Money --------------------------------------------------------------------------------------

function moneyLines(state: GameState, cfg: GameConfig, totals: Map<string, number>): MoneyLine[] {
  const stations = state.assets.flatMap((asset): MoneyLine[] => {
    const amountUSD = totals.get(`run:${asset.id}`);
    if (amountUSD === undefined) return [];
    const burnsFuel = cfg.technologies[asset.technologyId].co2TonnesPerMWh > 0 || asset.technologyId === 'nuclear_smr';
    return [{ key: `run:${asset.id}`, label: `${asset.name}: ${burnsFuel ? 'fuel and upkeep' : 'upkeep'}`, amountUSD, assetId: asset.id }];
  });
  const line = (key: string, label: string): MoneyLine => ({ key, label, amountUSD: totals.get(key) ?? 0, assetId: null });
  const extra = [line('refund', 'Refunds for cancelled projects'), line('closing', 'Closing stations')].filter((item) => item.amountUSD !== 0);
  return [line('funding', 'Government funding'), ...stations.sort((a, b) => a.amountUSD - b.amountUSD), line('building', 'Building'), ...extra];
}

export function moneyReport(state: GameState, cfg: GameConfig): MoneyReport {
  const { cashUSD, ledger } = state.money;
  const recent = ledger.slice(-3);
  const totals = new Map<string, number>();
  for (const month of recent) for (const [key, amount] of Object.entries(month.lines)) totals.set(key, (totals.get(key) ?? 0) + amount);
  const hoursLeft = negativeHoursLeft(state, cfg);

  const target = state.savingsTarget;
  const plot = target && findPlot(cfg, target.plotId);
  let savings: MoneyReport['savings'] = null;
  if (target && plot) {
    const priceUSD = savingsPrice(state, cfg);
    savings = {
      ...target, name: capital(targetName(plot, target.technologyId)), priceUSD, toGoUSD: Math.max(0, priceUSD - cashUSD),
      progress: Math.min(1, Math.max(0, cashUSD / priceUSD)), estimatedHour: estimatedSavingsHour(state, cfg, priceUSD),
    };
  }
  return {
    cashUSD,
    nextFunding: { ...nextFunding(state, cfg), text: fundingText(state, cfg) },
    period: {
      fromHour: recent[0]?.startHour ?? state.hour, toHour: state.hour,
      openingUSD: recent[0]?.openingCashUSD ?? cashUSD, closingUSD: cashUSD, lines: moneyLines(state, cfg, totals),
    },
    negative: hoursLeft === null ? null : { daysLeft: Math.ceil(hoursLeft / HOURS_PER_DAY) },
    savings,
  };
}

// ---- Carbon -------------------------------------------------------------------------------------

const LONGEST_PROJECTION_YEARS = 20;

function carbonAdvice(state: GameState, cfg: GameConfig, top: { name: string; tonnes: number; asset: Asset | undefined } | undefined): string {
  if (!top || top.tonnes <= 0) return 'Your stations make no carbon now. The budget stays as it is.';
  const isActive = top.asset && top.asset.status !== 'retired' && top.asset.status !== 'mothballed';
  if (!top.asset || !isActive) return `Most of it came from ${top.asset ? inSentence(top.asset) : top.name}, which no longer runs. That saves carbon every day.`;
  const name = capital(inSentence(top.asset));
  const cleanWord = state.assets.some((item) => item.status === 'operating' && cfg.technologies[item.technologyId].co2TonnesPerMWh === 0) ? 'your cleaner stations cannot' : 'nothing else can';
  return `${name} makes most of it. It runs when ${cleanWord} cover demand, so more clean supply cuts carbon straight away. You can also limit how much it runs, if there is enough other supply.`;
}

export function carbonReport(state: GameState, cfg: GameConfig): CarbonReport {
  const budgetTonnes = cfg.carbonBudgetTonnes;
  const { usedTonnes } = state.carbon;
  const leftTonnes = Math.max(0, budgetTonnes - usedTonnes);
  // Twelve calendar months, counting the one in progress. The rate allows for how much of it has passed.
  const year = state.carbon.monthly.slice(-12);
  const hours = year.length > 0 ? state.hour - year[0].startHour : 0;
  const tonnesPerYear = hours > 0 ? year.reduce((sum, month) => sum + month.tonnes, 0) / hours * HOURS_PER_YEAR : state.last.co2Tonnes * HOURS_PER_YEAR;
  const yearsLeft = tonnesPerYear > 0 ? leftTonnes / tonnesPerYear : null;

  const lastYear = state.assets
    .map((asset) => ({ asset, tonnes: year.reduce((sum, month) => sum + (month.byAsset[asset.id] ?? 0), 0) }))
    .filter(({ asset, tonnes }) => asset.status !== 'retired' || tonnes > 0)
    .map(({ asset, tonnes }) => ({ assetId: asset.id, name: asset.name, tonnes }))
    .sort((a, b) => b.tonnes - a.tonnes);

  let used = 0;
  const soFar = state.carbon.monthly.map((month) => { const point = { hour: month.startHour, leftTonnes: Math.max(0, budgetTonnes - used) }; used += month.tonnes; return point; });
  if (soFar.length === 0 || soFar[soFar.length - 1].hour < state.hour) soFar.push({ hour: state.hour, leftTonnes });
  const years = Math.min(yearsLeft ?? LONGEST_PROJECTION_YEARS, LONGEST_PROJECTION_YEARS);
  const [top] = lastYear;
  return {
    budgetTonnes, usedTonnes, leftTonnes, yearsLeft, lastYear, soFar,
    ifNothingChanges: [{ hour: state.hour, leftTonnes }, { hour: state.hour + Math.round(years * HOURS_PER_YEAR), leftTonnes: Math.max(0, leftTonnes - years * tonnesPerYear) }],
    advice: hours > 0 ? carbonAdvice(state, cfg, top && { ...top, asset: state.assets.find((asset) => asset.id === top.assetId) })
      : `Every MWh from burning fuel uses up some of the budget. ${number(state.last.co2Tonnes)} tonnes an hour right now.`,
  };
}
