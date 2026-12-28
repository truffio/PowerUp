/** The end of a game, explained from what really happened in it. No technology is called the right answer. */
import type { GameConfig, TechnologyId } from '../../contract/config';
import type { ResultsReport } from '../../contract/queries';
import type { GameState, HistoryRecord } from '../../contract/state';
import { HOURS_PER_DAY, dateOf, hourOfMonth, monthStart } from '../calendar';
import { capital, inSentence, list, money, monthName, months, mwh, nameOf, percent, sourceWord, tonnes } from './words';
import { challengeResult } from './watch';
import { tr } from '../../contract/language';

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
  if (first && first.openedAtHour < f.dryStart) why.push({ title: tr('You started early.', 'Vous avez commencé tôt.'), text: tr(`Your first new station opened in ${monthName(first.openedAtHour)}, before the dry season.`, `Votre première centrale a ouvert en ${monthName(first.openedAtHour)}, avant la saison sèche.`) });
  else if (first) why.push({ title: tr('You built new supply.', 'Vous avez construit de nouvelles centrales.'), text: tr(`Your first new station opened in ${monthName(first.openedAtHour)}.`, `Votre première centrale a ouvert en ${monthName(first.openedAtHour)}.`) });
  const main = f.sources.filter((source) => source.share >= 0.1);
  if (main.length > 1) why.push({ title: tr('You mixed your sources.', 'Vous avez varié vos sources.'), text: tr(`In the last year, ${list(main.map((source) => `${percent(source.share)} came from ${source.word}`))}. When one gave less, another could help.`,
    `La dernière année, ${list(main.map((source) => `${percent(source.share)} venaient ${source.word}`))}. Quand une source donnait moins, une autre pouvait aider.`) });
  else if (main.length === 1) why.push({ title: tr('You found a source you could rely on.', 'Vous avez trouvé une source fiable.'), text: tr(`In the last year, ${percent(main[0].share)} came from ${main[0].word}.`, `La dernière année, ${percent(main[0].share)} venaient ${main[0].word}.`) });
  if (f.shortMWh < 1) why.push({ title: tr('The lights never went out.', "La lumière ne s'est jamais éteinte."), text: tr('You always had enough supply, even while you changed it.', 'Vous avez toujours produit assez, même pendant les changements.') });
  else if (f.challenge && f.challenge.shortMWh < f.challenge.demandMWh * 0.01) why.push({ title: tr('You were ready for the hard times.', 'Vous étiez prêt pour les moments difficiles.'), text: tr('The dry season and the cold winter caused almost no shortages.', "La saison sèche et l'hiver froid n'ont presque pas causé de pénurie.") });
  if (why.length < 3) why.push({ title: tr('You saved carbon.', 'Vous avez économisé du carbone.'), text: tr(`${percent(f.carbonLeftShare)} of the budget is still there.`, `Il reste encore ${percent(f.carbonLeftShare)} du budget.`) });
  return why.slice(0, 3);
}

function whyLost(state: GameState, cfg: GameConfig, f: Facts): Reason[] {
  const outcome = state.outcome;
  const reason = outcome?.kind === 'lost' ? outcome.reason : null;
  const why: Reason[] = [];
  const [top] = f.emitters;
  if (reason === 'carbon' && top) why.push({ title: tr('Most of the carbon came from one place.', "La plus grande partie du carbone venait d'un seul endroit."), text: tr(`${top.asset.name}: ${tonnes(top.tonnes)}, which is ${percent(top.tonnes / state.carbon.usedTonnes)} of everything used.`, `${nameOf(top.asset)} : ${tonnes(top.tonnes)}, soit ${percent(top.tonnes / state.carbon.usedTonnes)} du total.`) });
  if (reason === 'shortage') {
    if (f.closedTooEarly?.retiredAtHour != null) why.push({ title: tr('A station closed before others could replace it.', "Une centrale a fermé avant que d'autres puissent la remplacer."), text: tr(`Shortages followed soon after ${inSentence(f.closedTooEarly)} closed in ${monthName(f.closedTooEarly.retiredAtHour)}.`, `${capital(inSentence(f.closedTooEarly))} a fermé en ${monthName(f.closedTooEarly.retiredAtHour)}, et des pénuries ont vite suivi.`) });
    const paused = state.assets.filter((asset) => asset.status === 'mothballed');
    if (paused.length > 0) why.push({ title: tr('Useful stations were paused.', 'Des centrales utiles étaient en pause.'), text: tr(`${list(paused.map(nameOf))} could have supplied more electricity.`, `Plus d'électricité aurait pu venir d'ici : ${list(paused.map(nameOf))}.`) });
    if (f.worstMonth) why.push({ title: tr('Demand was higher than supply.', 'La demande dépassait la production.'), text: tr(`${monthName(f.worstMonth.startHour)} was the hardest month: ${mwh(f.worstMonth.shortMWh)} was not delivered.`, `Mois le plus difficile : ${monthName(f.worstMonth.startHour)}, avec ${mwh(f.worstMonth.shortMWh)} manquants.`) });
  }
  if (reason === 'cash') {
    if (f.builtUSD > 0) why.push({ title: tr('Building used up the savings.', 'La construction a épuisé les économies.'), text: tr(`You spent ${money(f.builtUSD)} on building, and little was left for running costs.`, `Vous avez dépensé ${money(f.builtUSD)} en construction, et il restait peu pour les dépenses courantes.`) });
    const running = state.assets.map((asset) => ({ asset, usd: -state.money.ledger.slice(-12).reduce((sum, month) => sum + (month.lines[`run:${asset.id}`] ?? 0), 0) })).sort((a, b) => b.usd - a.usd)[0];
    if (running && running.usd > 0) why.push({ title: tr('Running costs kept coming.', 'Les dépenses courantes ont continué.'), text: tr(`${running.asset.name} cost the most: ${money(running.usd)} in the last year.`, `${nameOf(running.asset)} a coûté le plus : ${money(running.usd)} la dernière année.`) });
    if (state.money.lastFunding && state.money.lastFunding.reliabilityFactor < 1) why.push({ title: tr('Shortages reduced your funding.', 'Les pénuries ont réduit votre financement.'), text: tr(`The last payment was ${percent(1 - state.money.lastFunding.reliabilityFactor)} smaller.`, `Le dernier versement a été réduit de ${percent(1 - state.money.lastFunding.reliabilityFactor)}.`) });
  }
  if (f.built.length === 0) why.push({ title: tr('No new station opened.', "Aucune nouvelle centrale n'a ouvert."), text: state.projects.length > 0 ? tr('Your projects were still being built when the game ended.', 'Vos projets étaient encore en construction à la fin de la partie.') : tr('The old stations had to do all the work.', 'Les anciennes centrales ont dû faire tout le travail.') });
  else if (reason === 'carbon') {
    const burning = f.emitters.reduce((sum, item) => sum + state.carbon.monthly.slice(-12).reduce((total, month) => total + (month.byAsset[item.asset.id] ?? 0), 0), 0);
    if (burning > 0) why.push({ title: tr('Clean supply came too late, or was too small.', 'La production propre est arrivée trop tard, ou était trop faible.'), text: tr(`Your first new station opened in ${monthName(f.built[0].openedAtHour)}. In the last year, burning fuel still made ${tonnes(burning)} of carbon.`, `Votre première centrale a ouvert en ${monthName(f.built[0].openedAtHour)}. La dernière année, brûler des combustibles a encore émis ${tonnes(burning)} de carbone.`) });
  }
  if (why.length < 3 && reason !== 'shortage' && f.shortMWh < f.demandMWh * (1 - cfg.difficulty.reliabilityTarget)) why.push({ title: tr('You kept the lights on.', 'Vous avez gardé la lumière allumée.'), text: tr(`${percent(f.servedShare, 1)} of demand was met. That part worked.`, `${percent(f.servedShare, 1)} de la demande a été couverte. Cette partie a fonctionné.`) });
  return why.slice(0, 3);
}

function tryNext(state: GameState, f: Facts): string[] {
  const { outcome } = state;
  if (outcome?.kind === 'lost') {
    const tips = {
      carbon: [tr('Start building clean supply sooner. Every year of burning fuel uses budget that never comes back.', 'Construisez plus tôt des centrales propres. Chaque année à brûler des combustibles use un budget qui ne revient jamais.'), tr('Look at "If nothing changes" under Money and carbon to see how long the budget lasts.', 'Regardez « Si rien ne change » dans Argent et carbone pour voir combien de temps le budget dure.')],
      shortage: [tr('Before you close or pause a station, look at what the forecast says without it.', 'Avant de fermer une centrale ou de la mettre en pause, regardez ce que les prévisions annoncent sans elle.'), tr('Plan ahead: new supply can take years to build. The plan screen shows the risky months.', "Prévoyez : une nouvelle centrale peut prendre des années à construire. L'écran du plan montre les mois à risque.")],
      cash: [tr('Keep some cash back for running costs until the next funding payment.', "Gardez de l'argent pour les dépenses courantes jusqu'au prochain versement."), tr('If cash runs low, pause a costly station or cancel a project early. The refund gets smaller over time.', "Si l'argent manque, mettez vite en pause une centrale coûteuse ou annulez un projet. Le remboursement diminue avec le temps.")],
    }[outcome.reason];
    if (f.built.length === 0) return [tr('Choose a savings target in the first year, and build as soon as you can.', "Choisissez un objectif d'épargne dès la première année, et construisez dès que possible."), ...tips].slice(0, 3);
    return tips;
  }
  const tips: string[] = [];
  const firstSpent = state.money.ledger.find((month) => (month.lines.building ?? 0) < 0);
  if (firstSpent && firstSpent.startHour >= EARLY_HOURS) tips.push(tr('Start your first project sooner and save even more carbon.', 'Commencez votre premier projet plus tôt et économisez encore plus de carbone.'));
  else tips.push(tr('Can you win sooner, and save even more carbon?', 'Pouvez-vous gagner plus vite et économiser encore plus de carbone ?'));
  if (f.shortMWh >= 1) tips.push(tr('Try to get through without a single shortage.', 'Essayez de réussir sans une seule pénurie.'));
  const main = f.sources[0];
  if (main) tips.push(tr(`Most of your electricity came from ${main.word}. Try a different mix. There is more than one way to win.`, `La plus grande partie de votre électricité venait ${main.word}. Essayez un autre mélange. Il y a plusieurs façons de gagner.`));
  return tips.slice(0, 3);
}

export function resultsReport(state: GameState, cfg: GameConfig): ResultsReport {
  const { outcome } = state;
  if (!outcome) throw new Error(tr('The game has not ended yet.', "La partie n'est pas encore terminée."));
  const f = facts(state, cfg);
  const { defeat, victory } = cfg.rules;
  const topFuel = f.emitters[0] ? sourceWord(f.emitters[0].asset.technologyId) : tr('fuel', "d'un combustible");
  const [headline, reason] = outcome.kind === 'won'
    ? [tr('You did it! The valley runs clean.', "C'est réussi ! La vallée produit proprement."), tr(`${months(victory.monthsInARow)} in a row with every goal met.`, `Tous les objectifs atteints pendant ${months(victory.monthsInARow)} de suite.`)]
    : {
      carbon: [tr('The carbon budget is used up.', 'Le budget carbone est épuisé.'), tr(`Burning ${topFuel} used the last of the ${tonnes(cfg.carbonBudgetTonnes)}.`, `La combustion ${topFuel} a utilisé le reste du budget de ${tonnes(cfg.carbonBudgetTonnes)}.`)],
      shortage: [tr('The valley was without electricity for too long.', "La vallée a manqué d'électricité trop longtemps."), tr(`Over the last ${defeat.rollingDays} days, less than ${percent(defeat.servedShareBelow)} of demand was met.`, `Au cours des ${defeat.rollingDays} derniers jours, moins de ${percent(defeat.servedShareBelow)} de la demande a été couverte.`)],
      cash: [tr('The money ran out.', "Il n'y a plus d'argent."), tr(`Cash stayed below zero for ${defeat.negativeCashDays} days.`, `Votre argent est resté sous zéro pendant ${defeat.negativeCashDays} jours.`)],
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
