import type { BuildQuote } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import type { Destination } from '../../contract/state';
import { duration, longDate, megatonnes, money, mw, mwh, SOURCE_NAMES } from '../common';
import type { Progress } from './store';

export const STEP_COUNT = 8;

export interface StepContext {
  snapshot: Snapshot;
  progress: Progress;
  open: Destination | null;
  /** What was open when the step began, so that an old panel does not count as a new tap. */
  openAtStart: Destination | null;
  /** The player has chosen the technology in the build screen. */
  picked: boolean;
  solar: BuildQuote | null;
  battery: BuildQuote | null;
}

export interface StepView { title: string; body: string[]; highlight: string | null }

type Built = 'solar' | 'battery';

const has = (snapshot: Snapshot, technologyId: string): boolean =>
  snapshot.stations.some((item) => item.technologyId === technologyId && item.status !== 'retired')
  || snapshot.projects.some((item) => item.technologyId === technologyId);

const freePlot = (snapshot: Snapshot, preferred: string): { id: string; name: string } => {
  const plot = snapshot.plots.find((item) => item.id === preferred && !item.occupant)
    ?? snapshot.plots.find((item) => !item.occupant) ?? snapshot.plots[0];
  return { id: plot.id, name: plot.name };
};
export const solarPlot = (snapshot: Snapshot) => freePlot(snapshot, 'south-meadow');
export const batteryPlot = (snapshot: Snapshot) => freePlot(snapshot, 'town-edge');

const tooExpensive = (snapshot: Snapshot, quote: BuildQuote | null): boolean => quote !== null && quote.priceUSD > snapshot.cashUSD;

/** Plots that take a long time to fill, such as wind or a dam. */
const LONG = ['onshore_wind', 'hydro', 'nuclear_smr', 'gas_cc', 'coal'];
const longProject = (snapshot: Snapshot): boolean =>
  snapshot.projects.some((item) => LONG.includes(item.technologyId))
  || snapshot.stations.some((item) => item.plotId !== null && LONG.includes(item.technologyId));

function powerNow(snapshot: Snapshot): string {
  const parts = snapshot.sources.filter((item) => Math.round(item.outputMW) > 0).map((item) => `${SOURCE_NAMES[item.technologyId]} ${mw(item.outputMW)}`);
  return parts.length ? `Making power right now: ${parts.join(', ')}.` : 'Nothing is making power right now.';
}

function buildView(context: StepContext, technology: Built, plot: { id: string; name: string }): { highlight: string; how: string } {
  const { open, picked } = context;
  const name = technology === 'solar' ? 'Solar' : 'Battery';
  if (open?.panel === 'build' && open.plotId === plot.id) {
    return picked
      ? { highlight: 'build-confirm', how: 'Now press the button that builds it.' }
      : { highlight: `option-${technology}`, how: `Choose ${name} in the list.` };
  }
  return { highlight: plot.id, how: `Tap ${plot.name}.` };
}

const saveFor = (quote: BuildQuote, snapshot: Snapshot): string =>
  `It costs ${money(quote.priceUSD)} and you have ${money(snapshot.cashUSD)}. That is fine: set it as your savings target instead.`;

export function viewStep(context: StepContext): StepView {
  const { snapshot, progress, open } = context;
  switch (progress.step) {
    case 0: return {
      title: 'Look around your valley',
      body: ['The town needs electricity all day and all night.', 'Tap the dam to see what it is doing.'],
      highlight: 'dam',
    };
    case 1: {
      const plot = solarPlot(snapshot);
      const { highlight, how } = buildView(context, 'solar', plot);
      return {
        title: 'Build your first solar farm',
        body: [
          `${how}${plot.id === 'south-meadow' ? ' It gets the most sun.' : ''}`,
          ...(tooExpensive(snapshot, context.solar) ? [saveFor(context.solar!, snapshot)] : ['Later, watch what happens at night.']),
        ],
        highlight,
      };
    }
    case 2: return {
      title: 'Start time and watch evening come',
      body: snapshot.speed === 0
        ? ['The clock is stopped. Press 1× to start it.', 'Then watch the sky get dark.']
        : ['Time is passing. Watch the sky until it gets dark.', 'You can pause at any time.'],
      highlight: snapshot.speed === 0 ? 'speed-1' : null,
    };
    case 3: return {
      title: 'Who powers the town at night?',
      body: ['Solar panels make nothing in the dark.', powerNow(snapshot), 'Tap the coal plant to look at it. Pause first if you like.'],
      highlight: 'coal-plant',
    };
    case 4: {
      const plot = batteryPlot(snapshot);
      const { highlight, how } = buildView(context, 'battery', plot);
      return {
        title: 'Save some power for later',
        body: [
          'A shortage is when the town needs more than you can make. The top bar says so and part of the town goes dark. You have enough today.',
          'A battery fills up when there is spare power and gives it back later.',
          how,
          ...(tooExpensive(snapshot, context.battery) ? [saveFor(context.battery!, snapshot)] : []),
        ],
        highlight,
      };
    }
    case 5: return {
      title: 'Plan something that takes longer',
      body: [
        'Wind farms and dams take longer to build than solar.',
        open?.panel === 'build' ? 'Choose one and build it, or set it as your savings target.' : 'Tap North Ridge. Build wind there, or set it as your savings target.',
      ],
      highlight: open?.panel === 'build' ? null : snapshot.plots.some((item) => item.id === 'north-ridge' && !item.occupant) ? 'north-ridge' : null,
    };
    case 6: return {
      title: 'Watch your carbon and your money',
      body: [
        `Burning coal adds carbon dioxide (CO₂). You have ${megatonnes(snapshot.carbon.leftTonnes)} of your carbon budget left (Mt means million tonnes).`,
        `The government pays you again on ${longDate(snapshot.nextFunding.hour)}: about ${money(snapshot.nextFunding.amountUSD)}.`,
        'Open Money and carbon.',
      ],
      highlight: open?.panel === 'money' ? null : 'nav-money',
    };
    default: return progress.finished
      ? {
        title: 'You are ready',
        body: ['These are your goals. Meet them all for 12 months in a row to win.', 'There is more than one good way. You can play the tutorial again from the Glossary.'],
        highlight: null,
      }
      : { title: 'See what you are aiming for', body: ['Open Goals to see how to win.'], highlight: 'nav-goals' };
  }
}

/** What the step showed, once the player has really done it; otherwise null. */
export function stepResult(context: StepContext): string | null {
  const { snapshot, progress, open, openAtStart } = context;
  const tapped = open !== openAtStart;
  switch (progress.step) {
    case 0: return tapped && (open?.panel === 'station' || open?.panel === 'plan') ? 'You looked inside a power station. You can tap anything on the map.' : null;
    case 1: {
      const project = snapshot.projects.find((item) => item.technologyId === 'solar');
      if (project) return `Your solar farm is being built. It opens in about ${duration(project.opensAtHour - snapshot.hour)}.`;
      if (has(snapshot, 'solar')) return 'You have a solar farm. It makes power while the sun shines.';
      return snapshot.savingsTarget?.technologyId === 'solar' ? 'You are saving for solar. The game tells you when you have enough.' : null;
    }
    case 2: {
      const evening = snapshot.date.hour >= 16 && snapshot.weather.daylight < 0.1;
      // At the fastest speed an evening can pass between two pictures, so a whole day also counts.
      return progress.ran && (evening || snapshot.hour - progress.stepHour >= 24) ? 'Evening came. The sun went down, but the town still needs power.' : null;
    }
    case 3: return tapped && (open?.panel === 'plan' || (open?.panel === 'station' && (open.assetId === 'coal-plant' || open.assetId === 'dam')))
      ? 'At night the dam and the coal plant keep the lights on. Coal makes carbon dioxide.' : null;
    case 4: {
      const built = snapshot.stations.find((item) => item.technologyId === 'battery' && item.battery);
      const quote = context.battery;
      const size = built?.battery ? { mw: built.ratedMW, mwh: built.battery.capacityMWh } : quote ? { mw: quote.ratedMW, mwh: quote.energyMWh } : null;
      const runsOut = size && size.mw > 0
        ? `It holds ${mwh(size.mwh)} and gives up to ${mw(size.mw)}, so at full power it is empty after a bit under ${Math.round(size.mwh / size.mw)} hours. Then it must fill up again.`
        : 'It helps in the evening, but it runs out and must fill up again.';
      if (has(snapshot, 'battery')) return `A battery helps in the evening. ${runsOut}`;
      return snapshot.savingsTarget?.technologyId === 'battery' ? `You are saving for a battery. ${runsOut}` : null;
    }
    case 5: {
      if (snapshot.savingsTarget) return `You are saving for ${snapshot.savingsTarget.name}. Big things need planning early.`;
      return longProject(snapshot) ? 'Your bigger project is under way. Big things need planning early.' : null;
    }
    case 6: return open?.panel === 'money' ? 'Money comes every three months. Carbon never comes back.' : null;
    default: return open?.panel === 'goals' ? 'You found your goals.' : null;
  }
}
