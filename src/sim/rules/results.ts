/** The end of a game, explained from what really happened in it. No technology is called the right answer. */
import type { GameConfig, TechnologyId } from '../../contract/config';
import type { ResultsReport } from '../../contract/queries';
import type { GameState, HistoryRecord } from '../../contract/state';
import { HOURS_PER_DAY, dateOf, hourOfMonth, monthStart } from '../calendar';
import { inSentence, list, money, monthName, months, mwh, percent, sourceWord, tonnes } from './words';
import { challengeResult } from './watch';

type Reason = ResultsReport['why'][number];
/** A first project started before this was started early. */
const EARLY_HOURS = 180 * HOURS_PER_DAY;
type Mix = Partial<Record<TechnologyId, number>>;

function mixOf(records: HistoryRecord[]): Mix {
  const mix: Mix = {};
  for (const record of records) for (const [id, energy] of Object.entries(record.bySource)) mix[id as TechnologyId] = (mix[id as TechnologyId] ?? 0) + energy;
  return mix;
}
/** Shares by kind of energy, largest first. Batteries only pass on what others made. */
function mainSources(mix: Mix): { word: string; share: number }[] {
  const byWord = new Map<string, number>();
  let total = 0;
  for (const [id, energy] of Object.entries(mix) as [TechnologyId, number][]) {
    if (id === 'battery') continue;
    byWord.set(sourceWord(id), (byWord.get(sourceWord(id)) ?? 0) + energy);
    total += energy;
  }
  return [...byWord].map(([word, energy]) => ({ word, share: total > 0 ? energy / total : 0 })).sort((a, b) => b.share - a.share);
}

/** Everything the explanations are based on. */
function facts(state: GameState, cfg: GameConfig) {
  const records = state.history.months;
  const demandMWh = records.reduce((sum, month) => sum + month.demandMWh, 0);
  const shortMWh = state.reliability.totalUnservedMWh;
  let builtUSD = 0;
  for (const month of state.money.ledger) builtUSD -= (month.lines.building ?? 0) + (month.lines.refund ?? 0);
  const built = state.assets.filter((asset) => asset.plotId !== null).sort((a, b) => a.openedAtHour - b.openedAtHour);
  const emitters = state.assets.map((asset) => ({ asset, tonnes: state.carbon.byAsset[asset.id] ?? 0 })).filter((item) => item.tonnes > 0).sort((a, b) => b.tonnes - a.tonnes);
  const worstMonth = records.reduce<HistoryRecord | null>((most, month) => (month.shortMWh > (most?.shortMWh ?? 0) ? month : most), null);
  /** Stations closed or paused for good within three months before a month with shortages. */
  const closedTooEarly = state.assets.find((asset) => asset.retiredAtHour !== null && records.some((month) =>
    month.shortMWh > month.demandMWh * 0.01 && month.startHour >= monthStart(asset.retiredAtHour ?? 0) && month.startHour < monthStart(asset.retiredAtHour ?? 0, 4)));
  const event = cfg.stressEvent;
  const dryStart = hourOfMonth(event.dryStart.year, event.dryStart.month);
  const challenge = challengeResult(state, dryStart, hourOfMonth(event.coldEnd.year, event.coldEnd.month + 1));
  return {
    demandMWh, shortMWh, servedShare: demandMWh > 0 ? 1 - shortMWh / demandMWh : 1, builtUSD, built, emitters, worstMonth, closedTooEarly, dryStart, challenge,
    sources: mainSources(mixOf(records.slice(-12))), carbonLeftShare: Math.max(0, 1 - state.carbon.usedTonnes / cfg.carbonBudgetTonnes),
  };
}
type Facts = ReturnType<typeof facts>;

function whyWon(f: Facts): Reason[] {
  const why: Reason[] = [];
  const [first] = f.built;
  if (first && first.openedAtHour < f.dryStart) why.push({ title: 'You started early.', text: `Your first new station opened in ${monthName(first.openedAtHour)}, before the dry season.` });
  else if (first) why.push({ title: 'You built new supply.', text: `Your first new station opened in ${monthName(first.openedAtHour)}.` });
  const main = f.sources.filter((source) => source.share >= 0.1);
  if (main.length > 1) why.push({ title: 'You mixed your sources.', text: `In the last year, ${list(main.map((source) => `${percent(source.share)} came from ${source.word}`))}. When one gave less, another could help.` });
  else if (main.length === 1) why.push({ title: 'You found a source you could rely on.', text: `In the last year, ${percent(main[0].share)} came from ${main[0].word}.` });
  if (f.shortMWh < 1) why.push({ title: 'The lights never went out.', text: 'You always had enough supply, even while you changed it.' });
  else if (f.challenge && f.challenge.shortMWh < f.challenge.demandMWh * 0.01) why.push({ title: 'You were ready for the hard times.', text: 'The dry season and the cold winter caused almost no shortages.' });
  if (why.length < 3) why.push({ title: 'You saved carbon.', text: `${percent(f.carbonLeftShare)} of the budget is still there.` });
  return why.slice(0, 3);
}

function whyLost(state: GameState, cfg: GameConfig, f: Facts): Reason[] {
  const outcome = state.outcome;
  const reason = outcome?.kind === 'lost' ? outcome.reason : null;
  const why: Reason[] = [];
  const [top] = f.emitters;
  if (reason === 'carbon' && top) why.push({ title: 'Most of the carbon came from one place.', text: `${top.asset.name}: ${tonnes(top.tonnes)}, which is ${percent(top.tonnes / state.carbon.usedTonnes)} of everything used.` });
  if (reason === 'shortage') {
    if (f.closedTooEarly?.retiredAtHour != null) why.push({ title: 'A station closed before others could replace it.', text: `Shortages followed soon after ${inSentence(f.closedTooEarly)} closed in ${monthName(f.closedTooEarly.retiredAtHour)}.` });
    const paused = state.assets.filter((asset) => asset.status === 'mothballed');
    if (paused.length > 0) why.push({ title: 'Useful stations were paused.', text: `${list(paused.map((asset) => asset.name))} could have supplied more electricity.` });
    if (f.worstMonth) why.push({ title: 'Demand was higher than supply.', text: `${monthName(f.worstMonth.startHour)} was the hardest month: ${mwh(f.worstMonth.shortMWh)} was not delivered.` });
  }
  if (reason === 'cash') {
    if (f.builtUSD > 0) why.push({ title: 'Building used up the savings.', text: `You spent ${money(f.builtUSD)} on building, and little was left for running costs.` });
    const running = state.assets.map((asset) => ({ asset, usd: -state.money.ledger.slice(-12).reduce((sum, month) => sum + (month.lines[`run:${asset.id}`] ?? 0), 0) })).sort((a, b) => b.usd - a.usd)[0];
    if (running && running.usd > 0) why.push({ title: 'Running costs kept coming.', text: `${running.asset.name} cost the most: ${money(running.usd)} in the last year.` });
    if (state.money.lastFunding && state.money.lastFunding.reliabilityFactor < 1) why.push({ title: 'Shortages reduced your funding.', text: `The last payment was ${percent(1 - state.money.lastFunding.reliabilityFactor)} smaller.` });
  }
  if (f.built.length === 0) why.push({ title: 'No new station opened.', text: state.projects.length > 0 ? 'Your projects were still being built when the game ended.' : 'The old stations had to do all the work.' });
  else if (reason === 'carbon') {
    const burning = f.emitters.reduce((sum, item) => sum + state.carbon.monthly.slice(-12).reduce((total, month) => total + (month.byAsset[item.asset.id] ?? 0), 0), 0);
    if (burning > 0) why.push({ title: 'Clean supply came too late, or was too small.', text: `Your first new station opened in ${monthName(f.built[0].openedAtHour)}. In the last year, burning fuel still made ${tonnes(burning)} of carbon.` });
  }
  if (why.length < 3 && reason !== 'shortage' && f.shortMWh < f.demandMWh * (1 - cfg.difficulty.reliabilityTarget)) why.push({ title: 'You kept the lights on.', text: `${percent(f.servedShare, 1)} of demand was met. That part worked.` });
  return why.slice(0, 3);
}

function tryNext(state: GameState, f: Facts): string[] {
  const { outcome } = state;
  if (outcome?.kind === 'lost') {
    const tips = {
      carbon: ['Start building clean supply sooner. Every year of burning fuel uses budget that never comes back.', 'Look at "If nothing changes" under Money and carbon to see how long the budget lasts.'],
      shortage: ['Before you close or pause a station, look at what the forecast says without it.', 'Plan ahead: new supply can take years to build. The plan screen shows the risky months.'],
      cash: ['Keep some cash back for running costs until the next funding payment.', 'If cash runs low, pause a costly station or cancel a project early. The refund gets smaller over time.'],
    }[outcome.reason];
    if (f.built.length === 0) return ['Choose a savings target in the first year, and build as soon as you can.', ...tips].slice(0, 3);
    return tips;
  }
  const tips: string[] = [];
  const firstSpent = state.money.ledger.find((month) => (month.lines.building ?? 0) < 0);
  if (firstSpent && firstSpent.startHour >= EARLY_HOURS) tips.push('Start your first project sooner and save even more carbon.');
  else tips.push('Can you win sooner, and save even more carbon?');
  if (f.shortMWh >= 1) tips.push('Try to get through without a single shortage.');
  const main = f.sources[0];
  if (main) tips.push(`Most of your electricity came from ${main.word}. Try a different mix. There is more than one way to win.`);
  return tips.slice(0, 3);
}

export function resultsReport(state: GameState, cfg: GameConfig): ResultsReport {
  const { outcome } = state;
  if (!outcome) throw new Error('The game has not ended yet.');
  const f = facts(state, cfg);
  const { defeat, victory } = cfg.rules;
  const topFuel = f.emitters[0] ? sourceWord(f.emitters[0].asset.technologyId) : 'fuel';
  const [headline, reason] = outcome.kind === 'won'
    ? ['You did it! The valley runs clean.', `${months(victory.monthsInARow)} in a row with every goal met.`]
    : {
      carbon: ['The carbon budget is used up.', `Burning ${topFuel} used the last of the ${tonnes(cfg.carbonBudgetTonnes)}.`],
      shortage: ['The valley was without electricity for too long.', `Over the last ${defeat.rollingDays} days, less than ${percent(defeat.servedShareBelow)} of demand was met.`],
      cash: ['The money ran out.', `Cash stayed below zero for ${defeat.negativeCashDays} days.`],
    }[outcome.reason];

  const mixByYear: ResultsReport['mixByYear'] = [];
  for (const month of state.history.months) {
    const { year } = dateOf(month.startHour);
    if (mixByYear.at(-1)?.year !== year) mixByYear.push({ year, bySource: mixOf(state.history.months.filter((item) => dateOf(item.startHour).year === year)) });
  }
  return {
    outcome, headline, reason, carbonLeftShare: f.carbonLeftShare, servedShare: f.servedShare, unservedMWh: f.shortMWh, buildingUSD: f.builtUSD, hours: outcome.hour, mixByYear,
    why: outcome.kind === 'won' ? whyWon(f) : whyLost(state, cfg, f), tryNext: tryNext(state, f), seed: state.seed,
  };
}
