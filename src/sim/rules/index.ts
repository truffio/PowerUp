/** Building, money, carbon, goals, alerts and the answers to the screens' questions. */
import type { GameConfig } from '../../contract/config';
import type { Answers, Query } from '../../contract/queries';
import type { GameState } from '../../contract/state';
import { payFundingIfDue } from './books';
import { defeatReason, goalsReport, updateGoals } from './goals';
import { findPlot, plotOptions, quoteFor } from './quotes';
import { carbonReport, forecast, historyReport, moneyReport, projectReport, stationReport } from './reports';
import { resultsReport } from './results';
import { updateSavings } from './savings';
import { updateAlerts } from './watch';
import { tr } from '../../contract/language';

export { readableAlert } from './alerts';
export { applyMoneyAndCarbon, nextFunding } from './books';
export { applyCommand } from './commands';
export { recordHour } from './history';
export { updateLifecycle } from './lifecycle';
export { savingsPrice } from './quotes';

/** The first funding payment, on top of the starting cash. Called once by `createGame`. */
export function startRules(state: GameState, cfg: GameConfig): void {
  payFundingIfDue(state, cfg);
}

/** After `state.hour` has moved on. Losing is checked before winning. The alerts of the last hour stay as they were. */
export function updateProgress(state: GameState, cfg: GameConfig): void {
  const reason = defeatReason(state, cfg);
  if (reason) state.outcome = { kind: 'lost', reason, hour: state.hour };
  else updateGoals(state, cfg);
  if (state.outcome) return;
  updateSavings(state, cfg);
  updateAlerts(state, cfg);
}

function plotOf(cfg: GameConfig, plotId: string) {
  const plot = findPlot(cfg, plotId);
  if (!plot) throw new Error(tr('This plot does not exist.', "Ce terrain n'existe pas."));
  return plot;
}

function answerAny(state: GameState, cfg: GameConfig, query: Query): Answers[Query['type']] {
  switch (query.type) {
    case 'plotOptions': return plotOptions(state, cfg, plotOf(cfg, query.plotId));
    case 'quote': return quoteFor(state, cfg, plotOf(cfg, query.plotId), query.technologyId, query.units);
    case 'station': return stationReport(state, cfg, query.assetId);
    case 'project': return projectReport(state, cfg, query.projectId);
    case 'forecast': return forecast(state, cfg);
    case 'history': return historyReport(state, cfg, query.range);
    case 'money': return moneyReport(state, cfg);
    case 'carbon': return carbonReport(state, cfg);
    case 'goals': return goalsReport(state, cfg);
    case 'results': return resultsReport(state, cfg);
  }
}
/** Never changes `state`. Throws when the plot, station, project or result does not exist. */
export function answerQuery<Q extends Query>(state: GameState, cfg: GameConfig, query: Q): Answers[Q['type']] {
  return answerAny(state, cfg, query) as Answers[Q['type']];
}
