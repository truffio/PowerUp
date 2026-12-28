/** The player's commands. Each one is checked completely before anything changes. */
import type { Command, CommandResult, RefusalCode } from '../../contract/commands';
import type { GameConfig } from '../../contract/config';
import type { Asset, GameState, Project } from '../../contract/state';
import { HOURS_PER_DAY } from '../calendar';
import { dismissAlert } from './alerts';
import { closingCostUSD, noteNegativeCash, post } from './books';
import { closeStation } from './lifecycle';
import { findPlot, isFree, maxUnits, quoteFor } from './quotes';
import { updateSavings } from './savings';
import { capital, inSentence, money, number, plotName, stationName } from './words';
import { updateAlerts } from './watch';
import { inLanguage, tr } from '../../contract/language';

const DONE: CommandResult = { ok: true };
const refuse = (code: RefusalCode, message: string): CommandResult => ({ ok: false, code, message });

export function refundUSD(state: GameState, cfg: GameConfig, project: Project): number {
  const left = (project.opensAtHour - state.hour) / (project.opensAtHour - project.startedAtHour);
  return Math.round(project.paidUSD * cfg.rules.cancel.refundShareOfRemainingWork * Math.min(1, Math.max(0, left)));
}

function build(state: GameState, cfg: GameConfig, command: Extract<Command, { type: 'build' }>): CommandResult {
  const { plotId, technologyId, units } = command;
  const plot = findPlot(cfg, plotId);
  if (!plot) return refuse('unknown', tr('This plot does not exist.', "Ce terrain n'existe pas."));
  if (!Number.isInteger(units) || units < 1) return refuse('unknown', tr('Choose how many to build.', 'Choisissez combien en construire.'));
  const quote = quoteFor(state, cfg, plot, technologyId, units);
  if (quote.blocked) return refuse(quote.blocked.code, quote.blocked.message);

  state.projects.push({
    id: `p${state.nextId}`, technologyId, plotId, name: inLanguage('en', () => stationName(plot.name, technologyId)), units, ratedMW: quote.ratedMW,
    startedAtHour: state.hour, opensAtHour: quote.opensAtHour,
    fullPriceUSD: quote.fullPriceUSD, subsidyUSD: quote.subsidyUSD, paidUSD: quote.priceUSD,
  });
  state.nextId += 1;
  post(state, 'building', -quote.priceUSD);
  // Whether it was what the player saved for or something else, the plot is now taken.
  if (state.savingsTarget?.plotId === plotId) state.savingsTarget = null;
  return DONE;
}

function cancelProject(state: GameState, cfg: GameConfig, projectId: string): CommandResult {
  const project = state.projects.find((item) => item.id === projectId);
  if (!project) return refuse('unknown', tr('This project is finished or no longer exists. A finished station can only be closed.', "Ce projet est terminé ou n'existe plus. Une centrale terminée peut seulement être fermée."));
  post(state, 'refund', refundUSD(state, cfg, project));
  state.projects = state.projects.filter((item) => item !== project);
  return DONE;
}

function changeStation(state: GameState, cfg: GameConfig, asset: Asset, command: Extract<Command, { assetId: string }>): CommandResult {
  const name = capital(inSentence(asset));
  if (asset.status === 'retired') return refuse('wrong_state', tr(`${name} is closed for good.`, `${name} a fermé définitivement.`));
  switch (command.type) {
    case 'setLimit':
      if (!(command.limitMW >= 0)) return refuse('wrong_state', tr('The limit cannot be below zero.', 'La limite ne peut pas être inférieure à zéro.'));
      asset.limitMW = Math.min(command.limitMW, asset.ratedMW);
      return DONE;
    case 'mothball':
      if (asset.status === 'mothballed') return refuse('wrong_state', tr(`${name} is already paused.`, `${name} est déjà en pause.`));
      Object.assign(asset, { status: 'mothballed', reactivatesAtHour: null, outputMW: 0, chargingMW: 0 } satisfies Partial<Asset>);
      return DONE;
    case 'reactivate':
      if (asset.status === 'operating') return refuse('wrong_state', tr(`${name} is already running.`, `${name} est déjà en marche.`));
      if (asset.status === 'reactivating') return refuse('wrong_state', tr(`${name} is already restarting.`, `${name} est déjà en train de redémarrer.`));
      asset.status = 'reactivating';
      asset.reactivatesAtHour = state.hour + cfg.rules.mothball.reactivationDays * HOURS_PER_DAY;
      return DONE;
    case 'retire': {
      if (command.atHour !== null) {
        if (command.atHour <= state.hour) return refuse('wrong_state', tr('Choose a closing date in the future.', 'Choisissez une date de fermeture dans le futur.'));
        asset.retiresAtHour = command.atHour;
        return DONE;
      }
      const costUSD = closingCostUSD(cfg, asset);
      if (costUSD > state.money.cashUSD) return refuse('too_expensive', tr(`Closing it costs ${money(costUSD)}, more than you have. You can pause it for free.`, `La fermeture coûte ${money(costUSD)}, plus que ce que vous avez. La pause est gratuite.`));
      closeStation(state, cfg, asset);
      return DONE;
    }
    case 'keepOpen':
      if (asset.retiresAtHour === null) return refuse('wrong_state', tr(`${name} has no closing date.`, `${name} n'a pas de date de fermeture.`));
      asset.retiresAtHour = null;
      return DONE;
  }
}

function setSavingsTarget(state: GameState, cfg: GameConfig, target: Extract<Command, { type: 'setSavingsTarget' }>['target']): CommandResult {
  if (!target) {
    state.savingsTarget = null;
    return DONE;
  }
  const plot = findPlot(cfg, target.plotId);
  if (!plot) return refuse('unknown', tr('This plot does not exist.', "Ce terrain n'existe pas."));
  if (!isFree(state, plot.id)) return refuse('occupied', tr(`${plot.name} is already in use.`, `${plotName(plot)} est déjà occupé.`));
  const most = maxUnits(cfg, plot, target.technologyId);
  if (!Number.isInteger(target.units) || target.units < 1 || target.units > most) {
    return refuse('too_big', most === 0 ? tr(`It does not fit on ${plot.name}.`, `Pas assez de place à ${plotName(plot)}.`)
      : tr(`${plot.name} has space for at most ${number(most)}.`, `Nombre maximum à ${plotName(plot)} : ${number(most)}.`));
  }
  state.savingsTarget = { ...target, reached: false };
  return DONE;
}

function run(state: GameState, cfg: GameConfig, command: Command): CommandResult {
  switch (command.type) {
    case 'build': return build(state, cfg, command);
    case 'cancelProject': return cancelProject(state, cfg, command.projectId);
    case 'setSavingsTarget': return setSavingsTarget(state, cfg, command.target);
    case 'dismissAlert': return dismissAlert(state, command.alertId) ? DONE : refuse('unknown', tr('This message is already gone.', 'Ce message a déjà disparu.'));
    default: {
      const asset = state.assets.find((item) => item.id === command.assetId);
      return asset ? changeStation(state, cfg, asset, command) : refuse('unknown', tr('This station does not exist.', "Cette centrale n'existe pas."));
    }
  }
}

/** Changes `state` only when accepted. Does not write the command log. */
export function applyCommand(state: GameState, cfg: GameConfig, command: Command): CommandResult {
  const targetBefore = state.savingsTarget;
  const result = run(state, cfg, command);
  if (result.ok) {
    noteNegativeCash(state);
    updateSavings(state, cfg, state.savingsTarget !== targetBefore);
    // So that messages are right even while the game is paused.
    updateAlerts(state, cfg);
  }
  return result;
}
