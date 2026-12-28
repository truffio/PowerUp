/** Projects that open, stations that close or restart, and the reservoir of a new dam. */
import type { GameConfig, PlotConfig } from '../../contract/config';
import type { Asset, GameState, Project } from '../../contract/state';
import { announce, clearAlert } from './alerts';
import { closingCostUSD, noteNegativeCash, post } from './books';
import { findPlot } from './quotes';
import { capital, inSentence, money, nameOf, number } from './words';
import { tr } from '../../contract/language';

/** A new dam's lake fills while it is being built, so it opens half full (game assumption). */
export const NEW_RESERVOIR_LEVEL = 0.5;

/** One lake for each plot, however many units share it. Without a river it can hold nothing. */
function addReservoir(state: GameState, plot: PlotConfig, assetId: string): string {
  const id = `reservoir-${assetId}`;
  const capacityMWh = plot.hydro?.capacityMWh ?? 0;
  state.reservoirs.push({
    id, name: `${plot.name} reservoir`, capacityMWh, levelMWh: capacityMWh * NEW_RESERVOIR_LEVEL,
    annualInflowMWh: plot.hydro?.annualInflowMWh ?? 0, recentLevelsMWh: [],
  });
  return id;
}

/** What a new station brings: `It adds up to 40 MW when the sun shines.` */
export function supplyText(cfg: GameConfig, project: Project): string {
  const size = `${number(project.ratedMW)} MW`;
  switch (project.technologyId) {
    case 'solar': return tr(`It adds up to ${size} when the sun shines.`, `Il ajoute jusqu'à ${size} quand le soleil brille.`);
    case 'onshore_wind': return tr(`It adds up to ${size} when the wind blows.`, `Il ajoute jusqu'à ${size} quand le vent souffle.`);
    case 'battery': return tr(`It starts empty. It charges when there is clean electricity to spare, then supplies up to ${size} for a few hours.`, `Elle commence vide. Elle se charge quand il y a de l'électricité propre en trop, puis fournit jusqu'à ${size} pendant quelques heures.`);
    case 'hydro': return findPlot(cfg, project.plotId)?.hydro ? tr(`It adds up to ${size} while its reservoir has water.`, `Il ajoute jusqu'à ${size} tant que son réservoir contient de l'eau.`) : tr('There is no river here, so it makes no electricity.', "Il n'y a pas de rivière ici, donc il ne produit pas d'électricité.");
    default: return tr(`It can supply up to ${size}.`, `Cette centrale peut fournir jusqu'à ${size}.`);
  }
}

function openProject(state: GameState, cfg: GameConfig, project: Project): void {
  const tech = cfg.technologies[project.technologyId];
  const plot = findPlot(cfg, project.plotId);
  const id = `a${state.nextId}`;
  state.nextId += 1;
  const asset: Asset = {
    id, technologyId: project.technologyId, name: project.name, plotId: project.plotId, units: project.units,
    ratedMW: project.ratedMW, limitMW: project.ratedMW, status: 'operating', openedAtHour: state.hour,
    reactivatesAtHour: null, retiresAtHour: null, retiredAtHour: null, fullPriceUSD: project.fullPriceUSD,
    energyCapacityMWh: tech.energyMWhPerUnit * project.units, storedMWh: 0,
    reservoirId: project.technologyId === 'hydro' && plot ? addReservoir(state, plot, id) : null,
    outputMW: 0, chargingMW: 0, monthlyMWh: [],
  };
  state.assets.push(asset);
  announce(state, () => ({
    kind: `opened:${id}`, severity: 'good', title: tr(`${project.name} is open`, `Mise en service : ${nameOf(project)}`), text: supplyText(cfg, project),
    suggestion: tr('See what it is doing', "Voir ce qui s'y passe"), destination: { panel: 'station', assetId: id },
  }));
}

/** Closes for good. The station stays in the list for statistics; its plot becomes free. */
export function closeStation(state: GameState, cfg: GameConfig, asset: Asset): void {
  post(state, 'closing', -closingCostUSD(cfg, asset));
  noteNegativeCash(state);
  Object.assign(asset, { status: 'retired', retiredAtHour: state.hour, retiresAtHour: null, reactivatesAtHour: null, outputMW: 0, chargingMW: 0, storedMWh: 0 } satisfies Partial<Asset>);
  if (asset.plotId !== null && asset.reservoirId !== null) {
    // The lake of a built dam goes with it. The valley's own reservoir stays.
    state.reservoirs = state.reservoirs.filter((item) => item.id !== asset.reservoirId);
    asset.reservoirId = null;
  }
  clearAlert(state, `opened:${asset.id}`);
  clearAlert(state, `restarted:${asset.id}`);
}

/** Spec §4.1 steps 1 and 2. */
export function updateLifecycle(state: GameState, cfg: GameConfig): void {
  for (const asset of state.assets) {
    if (asset.status === 'retired') continue;
    if (asset.retiresAtHour !== null && asset.retiresAtHour <= state.hour) {
      const costUSD = closingCostUSD(cfg, asset);
      closeStation(state, cfg, asset);
      announce(state, () => ({
        kind: `closed:${asset.id}`, severity: 'info', title: tr(`${nameOf(asset)} has closed`, `Fermeture : ${nameOf(asset)}`),
        text: tr(`As you planned, ${inSentence(asset)} closed for good. It cost ${money(costUSD)}.`, `Comme prévu, ${inSentence(asset)} a fermé définitivement. Cela a coûté ${money(costUSD)}.`),
        suggestion: tr('Check that the valley has enough supply for the next months', 'Vérifiez que la vallée produira assez dans les prochains mois'), destination: { panel: 'plan' },
      }));
    } else if (asset.status === 'reactivating' && asset.reactivatesAtHour !== null && asset.reactivatesAtHour <= state.hour) {
      asset.status = 'operating';
      asset.reactivatesAtHour = null;
      announce(state, () => ({
        kind: `restarted:${asset.id}`, severity: 'good', title: tr(`${nameOf(asset)} is running again`, `De nouveau en marche : ${nameOf(asset)}`),
        text: tr(`${capital(inSentence(asset))} can supply up to ${number(Math.min(asset.ratedMW, asset.limitMW))} MW.`, `${capital(inSentence(asset))} peut fournir jusqu'à ${number(Math.min(asset.ratedMW, asset.limitMW))} MW.`),
        suggestion: tr('See what it is doing', "Voir ce qui s'y passe"), destination: { panel: 'station', assetId: asset.id },
      }));
    }
  }
  const ready = state.projects.filter((project) => project.opensAtHour <= state.hour);
  if (ready.length === 0) return;
  state.projects = state.projects.filter((project) => !ready.includes(project));
  for (const project of ready) openProject(state, cfg, project);
}
