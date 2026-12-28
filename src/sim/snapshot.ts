import type { GameConfig, PlotConfig, SiteRating } from '../contract/config';
import type { PlotView, ReservoirView, Snapshot, Speed, StationView } from '../contract/snapshot';
import { levelName, nameOf, plotName, plotNote, scenarioName, technologyLabel } from '../contract/names';
import type { Asset, GameState } from '../contract/state';
import { dateOf } from './calendar';
import { daylight, inColdSpell, inDrySeason } from './physical';
import { nextFunding, readableAlert, savingsPrice } from './rules';
import { tr } from '../contract/language';

/** Words for the map and plot panel: how sunny or windy a place is compared with the valley's range. */
const sunRating = (share: number): SiteRating => (share >= 0.18 ? 'good' : share >= 0.17 ? 'fair' : 'poor');
const windRating = (share: number): SiteRating => (share >= 0.32 ? 'good' : share >= 0.26 ? 'fair' : 'poor');

export function plotView(state: GameState, plot: PlotConfig): PlotView {
  const station = state.assets.find((asset) => asset.plotId === plot.id && asset.status !== 'retired');
  const project = state.projects.find((item) => item.plotId === plot.id);
  return {
    id: plot.id, name: plotName(plot), terrain: plot.terrain, note: plotNote(plot), maxRatedMW: plot.maxRatedMW,
    sun: sunRating(plot.solarPotentialCF), wind: windRating(plot.windPotentialCF), river: plot.hydro !== null,
    occupant: station ? { kind: 'station', id: station.id } : project ? { kind: 'project', id: project.id } : null,
  };
}

function reservoirView(state: GameState, asset: Asset): ReservoirView | null {
  const reservoir = state.reservoirs.find((item) => item.id === asset.reservoirId);
  if (!reservoir) return null;
  const change = reservoir.recentLevelsMWh.length > 0 ? reservoir.levelMWh - reservoir.recentLevelsMWh[0] : 0;
  const noticeable = reservoir.capacityMWh * 0.002;
  return {
    levelMWh: reservoir.levelMWh, capacityMWh: reservoir.capacityMWh,
    share: reservoir.capacityMWh > 0 ? reservoir.levelMWh / reservoir.capacityMWh : 0,
    trend: change > noticeable ? 'rising' : change < -noticeable ? 'falling' : 'steady',
  };
}

export function stationView(state: GameState, asset: Asset): StationView {
  return {
    id: asset.id, technologyId: asset.technologyId, name: nameOf(asset), plotId: asset.plotId, units: asset.units,
    ratedMW: asset.ratedMW, limitMW: asset.limitMW, outputMW: asset.outputMW, status: asset.status,
    reactivatesAtHour: asset.reactivatesAtHour, retiresAtHour: asset.retiresAtHour,
    battery: asset.energyCapacityMWh > 0
      ? { storedMWh: asset.storedMWh, capacityMWh: asset.energyCapacityMWh, chargingMW: asset.chargingMW, mode: asset.chargingMW > 0 ? 'charging' : asset.outputMW > 0 ? 'supplying' : 'idle' }
      : null,
    reservoir: reservoirView(state, asset),
  };
}

const targetTitle = (what: string, where: string): string => tr(`${what} at ${where}`, `${what} (${where})`);

export function snapshotOf(state: GameState, cfg: GameConfig, speed: Speed, gameId: string): Snapshot {
  const { last, weather } = state;
  const funding = nextFunding(state, cfg);
  const target = state.savingsTarget;
  const targetPlot = target && cfg.plots.find((plot) => plot.id === target.plotId);
  return {
    gameId, scenarioName: scenarioName(cfg.scenarioId, cfg.scenarioName), difficultyLabel: levelName(cfg.difficulty), seed: state.seed, speed,
    hour: state.hour, date: dateOf(state.hour),
    weather: {
      sky: weather.cloudiness < 0.35 ? 'clear' : weather.cloudiness < 0.7 ? 'cloudy' : 'overcast',
      wind: weather.windToday < 0.55 ? 'calm' : weather.windToday < 1.25 ? 'light' : 'strong',
      daylight: daylight(state.hour), dry: inDrySeason(cfg, state.hour), cold: inColdSpell(cfg, state.hour),
    },
    balance: { demandMW: last.demandMW, suppliedMW: last.servedMW, shortMW: last.shortMW, surplusMW: last.curtailedMW, shortSinceHour: state.reliability.shortSinceHour },
    sources: Object.entries(last.bySource).map(([technologyId, outputMW]) => ({ technologyId: technologyId as StationView['technologyId'], outputMW })),
    stations: state.assets.filter((asset) => asset.status !== 'retired' || asset.plotId === null).map((asset) => stationView(state, asset)),
    projects: state.projects.map((item) => ({
      id: item.id, technologyId: item.technologyId, name: nameOf(item), plotId: item.plotId, units: item.units, ratedMW: item.ratedMW,
      startedAtHour: item.startedAtHour, opensAtHour: item.opensAtHour, progress: (state.hour - item.startedAtHour) / (item.opensAtHour - item.startedAtHour),
    })),
    plots: cfg.plots.map((plot) => plotView(state, plot)),
    cashUSD: state.money.cashUSD,
    nextFunding: { hour: funding.hour, amountUSD: funding.amountUSD, fullAmountUSD: funding.fullAmountUSD },
    carbon: { budgetTonnes: cfg.carbonBudgetTonnes, leftTonnes: Math.max(0, cfg.carbonBudgetTonnes - state.carbon.usedTonnes), tonnesPerHour: last.co2Tonnes },
    goalsMonths: state.goals.monthsInARow,
    savingsTarget: target ? { plotId: target.plotId, technologyId: target.technologyId, units: target.units, reached: target.reached, priceUSD: savingsPrice(state, cfg), name: targetTitle(technologyLabel(cfg.technologies[target.technologyId]), targetPlot ? plotName(targetPlot) : target.plotId) } : null,
    alerts: state.alerts.active.map(readableAlert),
    problem: null,
    outcome: state.outcome,
  };
}
