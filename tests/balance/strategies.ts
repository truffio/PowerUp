/** Scripted players. Each looks at the screens once a month and presses the same buttons as a real player. */
import type { BuildableId } from '../../src/contract/config';
import type { Player, Strategy, Turn } from './player';

export interface Step { plotId: string; technologyId: BuildableId; units: number }
/** `advice`: does nothing about coal until the goals screen says to pause it. */
export type CoalPolicy = 'keep' | 'limit' | 'close' | 'advice';
const step = (plotId: string, technologyId: BuildableId, units: number): Step => ({ plotId, technologyId, units });

const COAL = 'coal-plant';
/** Cash a careful player leaves for running costs until the next funding. */
const CUSHION_USD = 5_000_000;

const coalOf = (player: Player) => player.see().stations.find((station) => station.id === COAL && station.status !== 'retired');

/** Buys the step if the quote says it is possible and a little cash is left. */
function buy(player: Player, item: Step): boolean {
  const quote = player.ask({ type: 'quote', ...item });
  if (quote.blocked || quote.priceUSD + CUSHION_USD > player.see().cashUSD) return false;
  return player.do({ type: 'build', ...item }).ok;
}

/** What the player does about coal, going only by the forecast on the screens. */
function manageCoal(player: Player, policy: CoalPolicy): void {
  const coal = coalOf(player);
  if (!coal || policy === 'keep') return;
  if (policy === 'advice') {
    if (coal.status === 'operating' && player.ask({ type: 'goals' }).nextStep.includes('pause it or close it')) player.do({ type: 'mothball', assetId: COAL });
    return;
  }
  if (policy === 'close') {
    const { closing } = player.ask({ type: 'station', assetId: COAL });
    if (closing.worstShortMW > 0 || closing.costUSD + CUSHION_USD > player.see().cashUSD) return;
    player.do({ type: 'retire', assetId: COAL, atHour: null });
    return;
  }
  // Move the limit down as far as the forecast stays free of shortages.
  for (const limitMW of [0, 25, 50, 75, 100]) {
    player.do({ type: 'setLimit', assetId: COAL, limitMW });
    if (player.ask({ type: 'forecast' }).months.every((month) => month.shortMW < 0.5)) return;
  }
}

/**
 * Works through `plan` as money allows. After that, buys from `extras` only when the goals screen says that
 * supply is not clean enough or not enough for next year, one project at a time.
 */
export function planned(name: string, plan: Step[], extras: Step[], coal: CoalPolicy): Strategy {
  return {
    name: `${name}${coal === 'keep' ? '' : `, ${coal} coal`}`,
    create: () => {
      const toDo = [...plan];
      const spare = [...extras];
      return (player) => {
        while (toDo.length > 0 && buy(player, toDo[0])) toDo.shift();
        if (toDo.length === 0 && spare.length > 0 && player.see().projects.length === 0) {
          const { goals } = player.ask({ type: 'goals' });
          if (goals.some((goal) => (goal.id === 'clean' || goal.id === 'ready') && !goal.met) && buy(player, spare[0])) spare.shift();
        }
        manageCoal(player, coal);
      };
    },
  };
}

const NORTH_WIND = step('north-ridge', 'onshore_wind', 3);
const EAST_WIND = step('east-ridge', 'onshore_wind', 3);
const DAM = step('river-gorge', 'hydro', 1);
const MEADOW_SUN = step('south-meadow', 'solar', 4);
const QUARRY_BATTERY = step('old-quarry', 'battery', 1);
const TOWN_BATTERY = step('town-edge', 'battery', 2);

export const windThenDam = (coal: CoalPolicy = 'keep') => planned('Wind, then second dam', [NORTH_WIND, DAM], [EAST_WIND, QUARRY_BATTERY, TOWN_BATTERY], coal);
export const damThenWind = (coal: CoalPolicy = 'keep') => planned('Dam, then wind and battery', [DAM, NORTH_WIND, QUARRY_BATTERY], [EAST_WIND, TOWN_BATTERY], coal);
export const mixed = (coal: CoalPolicy = 'keep') => planned('Mixed', [step('north-ridge', 'onshore_wind', 2), step('south-meadow', 'solar', 2), DAM, QUARRY_BATTERY], [EAST_WIND, TOWN_BATTERY], coal);
export const noNewDam = (coal: CoalPolicy = 'keep') => planned('Wind, solar and batteries, no new dam', [NORTH_WIND, EAST_WIND, QUARRY_BATTERY, step('south-meadow', 'solar', 2)], [TOWN_BATTERY], coal);
/** The same plans with every battery left out, to see what batteries add. */
export const withoutBatteries = [
  planned('Dam, then wind', [DAM, NORTH_WIND], [EAST_WIND], 'close'),
  planned('Mixed without battery', [step('north-ridge', 'onshore_wind', 2), step('south-meadow', 'solar', 2), DAM], [EAST_WIND], 'close'),
  planned('Wind and solar, no new dam, no battery', [NORTH_WIND, EAST_WIND, step('south-meadow', 'solar', 2)], [step('old-quarry', 'solar', 3)], 'close'),
];
export const WINNERS = [windThenDam, damThenWind, mixed, noNewDam];

export const solarOnly = (coal: CoalPolicy = 'keep') => planned('Solar only', [MEADOW_SUN, step('old-quarry', 'solar', 3), step('town-edge', 'solar', 2), step('riverside-flats', 'solar', 3), step('north-ridge', 'solar', 3), step('east-ridge', 'solar', 3)], [], coal);

export const gasForCoal: Strategy = {
  name: 'Gas replaces coal',
  create: () => {
    const base = planned('', [step('riverside-flats', 'gas_cc', 1)], [step('old-quarry', 'gas_cc', 1)], 'close').create();
    return base;
  },
};
export const doNothing: Strategy = { name: 'Do nothing', create: () => () => {} };
export const closeOnDayOne: Strategy = {
  name: 'Close coal on day one',
  create: () => {
    const rest = windThenDam().create();
    return (player, month) => { if (month === 0) player.do({ type: 'retire', assetId: COAL, atHour: null }); rest(player, month); };
  },
};
/** Closes coal as soon as a whole month was clean, and does not look at the forecast. */
export const closeTooSoon: Strategy = {
  name: 'Wind only, closes coal without looking ahead',
  create: () => {
    let isBuilt = false;
    return (player) => {
      if (!isBuilt) isBuilt = buy(player, NORTH_WIND);
      if (isBuilt && player.see().projects.length === 0 && coalOf(player)) player.do({ type: 'retire', assetId: COAL, atHour: null });
    };
  },
};

/** No wind at all: the second dam, all the good places for solar, and batteries. */
export const noWind = (coal: CoalPolicy = 'keep') => planned('Dam and solar, no wind', [DAM, MEADOW_SUN, step('old-quarry', 'solar', 3)], [step('riverside-flats', 'solar', 3), TOWN_BATTERY, step('north-ridge', 'solar', 3), step('east-ridge', 'solar', 3)], coal);
/** Only wind, on every plot that has some. */
export const windOnly = (coal: CoalPolicy = 'keep') => planned('Wind only', [NORTH_WIND, EAST_WIND], [step('south-meadow', 'onshore_wind', 2), step('forest-slope', 'onshore_wind', 2), step('riverside-flats', 'onshore_wind', 3)], coal);

/** Every month buys the dearest thing it can pay for, down to the last dollar. */
export const spendthrift: Strategy = {
  name: 'Spends every dollar',
  create: () => (player) => {
    for (const plot of player.see().plots.filter((item) => item.occupant === null)) {
      const { options } = player.ask({ type: 'plotOptions', plotId: plot.id });
      const best = options.filter((quote) => !quote.blocked).sort((a, b) => b.priceUSD - a.priceUSD)[0];
      if (best) player.do({ type: 'build', plotId: plot.id, technologyId: best.technologyId, units: 1 });
    }
  },
};

/** Waits two years, then buys small, one project at a time, checks every three months and never touches coal. */
export const slowChild: Strategy = {
  name: 'Slow child',
  create: () => {
    const wishes = [
      step('south-meadow', 'solar', 1), step('north-ridge', 'onshore_wind', 1), step('town-edge', 'battery', 1), step('east-ridge', 'onshore_wind', 1),
      DAM, step('old-quarry', 'solar', 2), step('riverside-flats', 'onshore_wind', 2), step('forest-slope', 'onshore_wind', 2),
    ];
    return (player, month) => {
      if (month < 24 || month % 3 !== 0 || wishes.length === 0 || player.see().projects.length > 0) return;
      if (buy(player, wishes[0])) wishes.shift();
    };
  },
};

/** Every three months, picks any free plot and anything it can pay for there. The choices differ per game. */
export const randomChild: Strategy = {
  name: 'Child who picks at random',
  create: () => {
    let dice = 0;
    const roll = (sides: number): number => {
      dice = (Math.imul(dice, 1_103_515_245) + 12_345) >>> 0;
      return Math.floor((dice >>> 8) / 0x1_000_000 * sides);
    };
    const turn: Turn = (player, month) => {
      const seen = player.see();
      if (month === 0) { dice = Math.imul(seen.seed, 7919) >>> 0; return; }
      if (month % 3 !== 0) return;
      const free = seen.plots.filter((plot) => plot.occupant === null);
      if (free.length === 0) return;
      const plot = free[roll(free.length)];
      const options = player.ask({ type: 'plotOptions', plotId: plot.id }).options.filter((quote) => !quote.blocked);
      if (options.length === 0) return;
      const { technologyId } = options[roll(options.length)];
      buy(player, step(plot.id, technologyId, 1));
    };
    return turn;
  },
};
