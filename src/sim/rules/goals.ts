/** The five goals, winning and losing (spec §11.2 and §11.3). */
import type { GameConfig } from '../../contract/config';
import type { ForecastMonth, GoalReport, GoalsReport } from '../../contract/queries';
import { GOAL_IDS, type DefeatReason, type GameState, type GoalId } from '../../contract/state';
import { HOURS_PER_DAY, isMonthStart, monthStart } from '../calendar';
import { forecastMonths } from '../physical/forecast';
import { announce, clearAlert } from './alerts';
import { lastYearMoney, negativeHoursLeft } from './books';
import { averageMW } from './history';
import { inSentence, list, money, monthName, months, mw, number, percent } from './words';
import { tr, wordTable } from '../../contract/language';

/** A shortage that would be shown as "0 MW" is not counted as one. */
export const NOTICEABLE_MW = 0.5;
export const GOAL_TITLES: Record<GoalId, string> = wordTable({
  reliable: 'Keep the lights on', clean: 'Run clean', carbon: 'Stay within the carbon budget', money: 'Live within your means', ready: 'Be ready for next year',
}, {
  reliable: 'Garder la lumière allumée', clean: 'Produire proprement', carbon: 'Respecter le budget carbone', money: 'Vivre selon ses moyens', ready: "Être prêt pour l’an prochain",
});
const share = (served: number, demand: number): number => (demand > 0 ? served / demand : 1);
const atLeast = (value: number, target: number): boolean => value >= target - 1e-9;

// ---- Losing -------------------------------------------------------------------------------------

export interface RecentService {
  /** Demand met over the last 30 days. Days that have not happened yet count as fully served. */
  servedShare: number;
  /** Energy that can still go missing before the game is lost. */
  spareMWh: number;
}
/**
 * With less than 30 days of play, the missing days count as fully served, at the average demand so far.
 * A new player therefore has the same allowance as anyone else (about three days without any electricity),
 * and one bad evening in week two cannot end the game.
 */
export function recentService(state: GameState, cfg: GameConfig): RecentService {
  const { rollingDays, servedShareBelow } = cfg.rules.defeat;
  const { days } = state.reliability;
  let demandMWh = 0;
  let servedMWh = 0;
  for (const day of days) { demandMWh += day.demandMWh; servedMWh += day.servedMWh; }
  if (demandMWh <= 0) return { servedShare: 1, spareMWh: Infinity };
  const hours = (days.length - 1) * HOURS_PER_DAY + (state.hour % HOURS_PER_DAY || HOURS_PER_DAY);
  const windowMWh = demandMWh * rollingDays * HOURS_PER_DAY / hours;
  const unservedMWh = demandMWh - servedMWh;
  return { servedShare: 1 - unservedMWh / windowMWh, spareMWh: Math.max(0, windowMWh * (1 - servedShareBelow) - unservedMWh) };
}

/** Carbon and cash are checked every hour, shortages at the end of each day after the first seven. */
export function defeatReason(state: GameState, cfg: GameConfig): DefeatReason | null {
  const { defeat } = cfg.rules;
  if (state.carbon.usedTonnes >= cfg.carbonBudgetTonnes) return 'carbon';
  if (negativeHoursLeft(state, cfg) === 0) return 'cash';
  if (state.hour % HOURS_PER_DAY === 0 && state.hour >= defeat.graceDays * HOURS_PER_DAY
    && !atLeast(recentService(state, cfg).servedShare, defeat.servedShareBelow)) return 'shortage';
  return null;
}

// ---- Checking the goals -------------------------------------------------------------------------

interface Facts {
  served: number;
  tonnesPerMWh: number;
  /** What the first two figures cover. */
  period: 'month' | 'so far' | 'now';
}

function monthFacts(state: GameState): Facts {
  const { month } = state.reliability;
  const tonnes = state.carbon.monthly.at(-1)?.tonnes ?? 0;
  return { served: share(month.servedMWh, month.demandMWh), tonnesPerMWh: tonnes / Math.max(month.servedMWh, 1), period: 'so far' };
}

/** The current month once it has a week of data, otherwise the last whole month, otherwise this moment. */
function currentFacts(state: GameState): Facts {
  const { months: records } = state.history;
  const current = records.at(-1);
  const isInProgress = current !== undefined && current.startHour === monthStart(state.hour);
  const finished = isInProgress ? records.at(-2) : current;
  if (isInProgress && (state.hour - current.startHour >= 7 * HOURS_PER_DAY || !finished)) return monthFacts(state);
  if (finished) {
    const before = records[records.indexOf(finished) - 1]?.carbonUsedTonnes ?? 0;
    return { served: share(finished.servedMWh, finished.demandMWh), tonnesPerMWh: (finished.carbonUsedTonnes - before) / Math.max(finished.servedMWh, 1), period: 'month' };
  }
  const { last } = state;
  return { served: share(last.servedMW, last.demandMW), tonnesPerMWh: last.co2Tonnes / Math.max(last.servedMW, 1), period: 'now' };
}

export interface Reserve { passed: boolean; worstShortMW: number; worstHour: number | null }
/** Can dependable supply meet the highest demand in each of the next 12 months? */
export function reserveTest(forecast: ForecastMonth[]): Reserve {
  const worst = forecast.slice(0, 12).reduce<ForecastMonth | null>((most, month) => (month.shortMW > (most?.shortMW ?? 0) ? month : most), null);
  if (!worst || worst.shortMW < NOTICEABLE_MW) return { passed: true, worstShortMW: 0, worstHour: null };
  return { passed: false, worstShortMW: worst.shortMW, worstHour: worst.startHour };
}

function check(state: GameState, cfg: GameConfig, facts: Facts, reserve: Reserve): Record<GoalId, boolean> {
  const { fundingUSD, runningUSD } = lastYearMoney(state);
  return {
    reliable: atLeast(facts.served, cfg.difficulty.reliabilityTarget),
    clean: facts.tonnesPerMWh <= cfg.rules.victory.maximumTonnesPerMWh + 1e-9,
    carbon: state.carbon.usedTonnes < cfg.carbonBudgetTonnes,
    money: state.money.cashUSD >= 0 && fundingUSD >= runningUSD,
    ready: reserve.passed,
  };
}

/** Called every hour, after the clock has moved on. Checks the month that has just ended. */
export function updateGoals(state: GameState, cfg: GameConfig): void {
  if (!isMonthStart(state.hour)) return;
  const { goals } = state;
  const results = check(state, cfg, monthFacts(state), reserveTest(forecastMonths(state, cfg, { months: 12 })));
  state.reliability.month = { demandMWh: 0, servedMWh: 0 };
  goals.lastMonth = results;
  const missed = GOAL_IDS.filter((id) => !results[id]);
  if (missed.length === 0) {
    goals.monthsInARow += 1;
    clearAlert(state, 'goals-lost');
    if (goals.monthsInARow >= cfg.rules.victory.monthsInARow) state.outcome = { kind: 'won', hour: state.hour };
    return;
  }
  if (goals.monthsInARow === 0) return;
  goals.lastReset = { hour: state.hour, missed, monthsLost: goals.monthsInARow };
  goals.monthsInARow = 0;
  announce(state, () => ({
    kind: 'goals-lost', severity: 'warning', title: tr('Your goal months start again from zero', 'Vos mois réussis repartent de zéro'), text: resetText(state) ?? '',
    suggestion: tr('See which goal needs work', 'Voyez quel objectif demande du travail'), destination: { panel: 'goals' },
  }));
}

function resetText(state: GameState): string | null {
  const reset = state.goals.lastReset;
  if (!reset) return null;
  const names = list(reset.missed.map((id) => tr(`"${GOAL_TITLES[id]}"`, `« ${GOAL_TITLES[id]} »`)));
  const one = reset.missed.length === 1;
  return tr(`${names} ${one ? 'was' : 'were'} missed in ${monthName(reset.hour - 1)}, after ${months(reset.monthsLost)} in a row.`,
    `${one ? 'Objectif manqué' : 'Objectifs manqués'} en ${monthName(reset.hour - 1)}, après ${months(reset.monthsLost)} de suite : ${names}.`);
}

// ---- Report -------------------------------------------------------------------------------------

/** What to work on first. Problems that can end the game come before those that only delay winning. */
function nextStep(state: GameState, cfg: GameConfig, met: Record<GoalId, boolean>, reserve: Reserve): string {
  if (!met.money) return state.money.cashUSD < 0 ? tr('Get cash back above zero: pause a costly station or cancel a project.', 'Remontez au-dessus de zéro : mettez en pause une centrale coûteuse ou annulez un projet.') : tr('Lower your running costs: pause or close stations you do not need.', 'Réduisez vos dépenses : mettez en pause ou fermez les centrales inutiles.');
  if (!met.reliable) return tr('End the shortages: add supply that works when demand is highest, or restart a paused station.', 'Mettez fin aux pénuries : ajoutez une centrale qui produit quand la demande est la plus forte, ou redémarrez une centrale en pause.');
  if (!met.clean) {
    const [top] = state.assets
      .filter((asset) => asset.status === 'operating' && asset.limitMW > 0)
      .map((asset) => ({ asset, averageMW: averageMW(state, asset, 2) ?? asset.outputMW, perMWh: cfg.technologies[asset.technologyId].co2TonnesPerMWh }))
      .filter((item) => item.perMWh > 0)
      .sort((a, b) => b.averageMW * b.perMWh - a.averageMW * a.perMWh);
    if (top && top.averageMW >= NOTICEABLE_MW) {
      const name = inSentence(top.asset);
      // The same two-year forecast as on the station's own screen. A backup that only saves water would otherwise block the win.
      const isNeeded = forecastMonths(state, cfg, { withoutAssetId: top.asset.id }).some((month) => month.shortMW >= NOTICEABLE_MW);
      if (!isNeeded) return tr(`Your other stations can manage without ${name} (estimate). Tap it on the map, then pause it or close it.`, `Vos autres centrales suffisent sans ${name} (estimation). Touchez-la sur la carte, puis choisissez la pause ou la fermeture.`);
      return tr(`Replace the ${mw(top.averageMW)} that ${name} makes on average with cleaner supply.`, `Remplacez par une production plus propre les ${mw(top.averageMW)} que produit en moyenne ${name}.`);
    }
    return tr('Keep stations that burn fuel switched off for a whole month.', "N'utilisez aucune centrale à combustible pendant un mois entier.");
  }
  if (!met.ready && reserve.worstHour !== null) return tr(`Add about ${mw(Math.ceil(reserve.worstShortMW))} of supply you can count on before ${monthName(reserve.worstHour)}.`, `Ajoutez environ ${mw(Math.ceil(reserve.worstShortMW))} de production fiable avant ${monthName(reserve.worstHour)}.`);
  const left = cfg.rules.victory.monthsInARow - state.goals.monthsInARow;
  if (left <= 0) return tr('Every goal was met for long enough. You have won.', 'Tous les objectifs ont été atteints assez longtemps. Vous avez gagné.');
  return tr(`Every goal is met now. Keep it up for ${left === 1 ? 'one more month' : `${left} more months`}.`, `Tous les objectifs sont atteints. Continuez ainsi encore ${left} mois.`);
}

export function goalsReport(state: GameState, cfg: GameConfig): GoalsReport {
  const facts = currentFacts(state);
  const reserve = reserveTest(forecastMonths(state, cfg, { months: 12 }));
  const met = check(state, cfg, facts, reserve);
  const { fundingUSD, runningUSD } = lastYearMoney(state);
  const when = { month: tr('last month', 'le mois dernier'), 'so far': tr('this month so far', "ce mois-ci jusqu'à présent"), now: tr('right now', 'en ce moment') }[facts.period];
  const { rules, difficulty } = cfg;
  const details: Record<GoalId, { status: string; target: string }> = {
    reliable: { status: tr(`${percent(facts.served, 1)} of demand met ${when}`, `${percent(facts.served, 1)} de la demande couverte ${when}`), target: tr(`At least ${percent(difficulty.reliabilityTarget, 2)} in a month`, `Au moins ${percent(difficulty.reliabilityTarget, 2)} sur un mois`) },
    clean: { status: tr(`${number(facts.tonnesPerMWh, facts.tonnesPerMWh < 0.1 ? 4 : 2)} tonnes of carbon per MWh ${when}`, `${number(facts.tonnesPerMWh, facts.tonnesPerMWh < 0.1 ? 4 : 2)} tonne de carbone par MWh ${when}`), target: tr(`At most ${number(rules.victory.maximumTonnesPerMWh, 3)}`, `Au plus ${number(rules.victory.maximumTonnesPerMWh, 3)}`) },
    carbon: { status: tr(`${percent(Math.max(0, 1 - state.carbon.usedTonnes / cfg.carbonBudgetTonnes))} left`, `Il en reste ${percent(Math.max(0, 1 - state.carbon.usedTonnes / cfg.carbonBudgetTonnes))}`), target: tr('Some left', "Qu'il en reste") },
    money: {
      status: state.money.cashUSD < 0 ? tr(`Cash is ${money(state.money.cashUSD)}, below zero`, `Argent : ${money(state.money.cashUSD)}, sous zéro`)
        : fundingUSD >= runningUSD ? tr('Funding covers running costs', 'Le financement couvre les dépenses courantes') : tr(`Running costs were ${money(runningUSD - fundingUSD)} more than funding in the last year`, `Les dépenses courantes ont dépassé le financement de ${money(runningUSD - fundingUSD)} sur un an`),
      target: tr('Funding covers running costs, cash not below zero', 'Financement au moins égal aux dépenses courantes, argent jamais sous zéro'),
    },
    ready: {
      status: reserve.worstHour === null ? tr('No shortage expected in the next 12 months (estimate)', 'Aucune pénurie prévue dans les 12 prochains mois (estimation)') : tr(`Up to ${mw(reserve.worstShortMW)} short in ${monthName(reserve.worstHour)} (estimate)`, `Il pourrait manquer ${mw(reserve.worstShortMW)} en ${monthName(reserve.worstHour)} (estimation)`),
      target: tr('No shortage expected', 'Aucune pénurie prévue'),
    },
  };
  const goals: GoalReport[] = GOAL_IDS.map((id) => ({ id, title: GOAL_TITLES[id], met: met[id], ...details[id] }));
  const { lastReset, monthsInARow } = state.goals;
  // An old setback is no longer news once the player has got further than before.
  const showReset = lastReset !== null && monthsInARow <= lastReset.monthsLost;
  return { goals, monthsInARow, monthsNeeded: rules.victory.monthsInARow, reset: showReset ? resetText(state) : null, nextStep: nextStep(state, cfg, met, reserve) };
}
