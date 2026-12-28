import type { BuildQuote } from '../../contract/queries';
import type { Snapshot } from '../../contract/snapshot';
import type { Destination } from '../../contract/state';
import { duration, longDate, megatonnes, money, mw, mwh, SOURCE_NAMES } from '../common';
import type { Progress } from './store';
import { tr } from '../../contract/language';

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
  return parts.length ? tr(`Making power right now: ${parts.join(', ')}.`, `Production en ce moment : ${parts.join(', ')}.`) : tr('Nothing is making power right now.', 'Rien ne produit en ce moment.');
}

function buildView(context: StepContext, technology: Built, plot: { id: string; name: string }): { highlight: string; how: string } {
  const { open, picked } = context;
  const name = SOURCE_NAMES[technology];
  if (open?.panel === 'build' && open.plotId === plot.id) {
    return picked
      ? { highlight: 'build-confirm', how: tr('Now press the button that builds it.', 'Appuyez maintenant sur le bouton pour construire.') }
      : { highlight: `option-${technology}`, how: tr(`Choose ${name} in the list.`, `Choisissez ${name} dans la liste.`) };
  }
  return { highlight: plot.id, how: tr(`Tap ${plot.name}.`, `Touchez ${plot.name}.`) };
}

const saveFor = (quote: BuildQuote, snapshot: Snapshot): string =>
  tr(`It costs ${money(quote.priceUSD)} and you have ${money(snapshot.cashUSD)}. That is fine: set it as your savings target instead.`, `Cela coûte ${money(quote.priceUSD)} et vous avez ${money(snapshot.cashUSD)}. Ce n'est pas grave : choisissez-le comme objectif d'épargne.`);

export function viewStep(context: StepContext): StepView {
  const { snapshot, progress, open } = context;
  switch (progress.step) {
    case 0: return {
      title: tr('Look around your valley', 'Découvrez votre vallée'),
      body: [tr('The town needs electricity all day and all night.', "La ville a besoin d'électricité jour et nuit."), tr('Tap the dam to see what it is doing.', "Touchez le barrage pour voir ce qu'il fait.")],
      highlight: 'dam',
    };
    case 1: {
      const plot = solarPlot(snapshot);
      const { highlight, how } = buildView(context, 'solar', plot);
      return {
        title: tr('Build your first solar farm', 'Construisez votre premier parc solaire'),
        body: [
          `${how}${plot.id === 'south-meadow' ? tr(' It gets the most sun.', " C'est l'endroit le plus ensoleillé.") : ''}`,
          ...(tooExpensive(snapshot, context.solar) ? [saveFor(context.solar!, snapshot)] : [tr('Later, watch what happens at night.', 'Plus tard, regardez ce qui se passe la nuit.')]),
        ],
        highlight,
      };
    }
    case 2: return {
      title: tr('Start time and watch evening come', 'Lancez le temps et regardez le soir tomber'),
      body: snapshot.speed === 0
        ? [tr('The clock is stopped. Press 1× to start it.', 'Le temps est arrêté. Appuyez sur 1× pour le lancer.'), tr('Then watch the sky get dark.', "Regardez ensuite le ciel s'assombrir.")]
        : [tr('Time is passing. Watch the sky until it gets dark.', "Le temps passe. Regardez le ciel jusqu'à la nuit."), tr('You can pause at any time.', 'Vous pouvez mettre en pause à tout moment.')],
      highlight: snapshot.speed === 0 ? 'speed-1' : null,
    };
    case 3: return {
      title: tr('Who powers the town at night?', 'Qui alimente la ville la nuit ?'),
      body: [tr('Solar panels make nothing in the dark.', 'Les panneaux solaires ne produisent rien dans le noir.'), powerNow(snapshot), tr('Tap the coal plant to look at it. Pause first if you like.', "Touchez la centrale au charbon pour la regarder. Mettez d'abord en pause si vous voulez.")],
      highlight: 'coal-plant',
    };
    case 4: {
      const plot = batteryPlot(snapshot);
      const { highlight, how } = buildView(context, 'battery', plot);
      return {
        title: tr('Save some power for later', "Gardez de l'électricité pour plus tard"),
        body: [
          tr('A shortage is when the town needs more than you can make. The top bar says so and part of the town goes dark. You have enough today.', "Il y a pénurie quand la ville a besoin de plus que ce que vous produisez. La barre du haut l'indique et une partie de la ville est dans le noir. Aujourd'hui, vous en avez assez."),
          tr('A battery fills up when there is spare power and gives it back later.', "Une batterie se remplit quand il y a de l'électricité en trop et la rend plus tard."),
          how,
          ...(tooExpensive(snapshot, context.battery) ? [saveFor(context.battery!, snapshot)] : []),
        ],
        highlight,
      };
    }
    case 5: return {
      title: tr('Plan something that takes longer', 'Prévoyez un projet plus long'),
      body: [
        tr('Wind farms and dams take longer to build than solar.', 'Les parcs éoliens et les barrages prennent plus de temps à construire que le solaire.'),
        open?.panel === 'build' ? tr('Choose one and build it, or set it as your savings target.', "Choisissez-en un et construisez-le, ou faites-en votre objectif d'épargne.") : tr('Tap North Ridge. Build wind there, or set it as your savings target.', "Touchez Crête Nord. Construisez-y de l'éolien, ou faites-en votre objectif d'épargne."),
      ],
      highlight: open?.panel === 'build' ? null : snapshot.plots.some((item) => item.id === 'north-ridge' && !item.occupant) ? 'north-ridge' : null,
    };
    case 6: return {
      title: tr('Watch your carbon and your money', 'Surveillez votre carbone et votre argent'),
      body: [
        tr(`Burning coal adds carbon dioxide (CO₂). You have ${megatonnes(snapshot.carbon.leftTonnes)} of your carbon budget left (Mt means million tonnes).`, `Brûler du charbon ajoute du dioxyde de carbone (CO₂). Il vous reste ${megatonnes(snapshot.carbon.leftTonnes)} de votre budget carbone (Mt veut dire million de tonnes).`),
        tr(`The government pays you again on ${longDate(snapshot.nextFunding.hour)}: about ${money(snapshot.nextFunding.amountUSD)}.`, `L'État vous paiera de nouveau le ${longDate(snapshot.nextFunding.hour)} : environ ${money(snapshot.nextFunding.amountUSD)}.`),
        tr('Open Money and carbon.', 'Ouvrez Argent et carbone.'),
      ],
      highlight: open?.panel === 'money' ? null : 'nav-money',
    };
    default: return progress.finished
      ? {
        title: tr('You are ready', 'Vous êtes prêt'),
        body: [tr('These are your goals. Meet them all for 12 months in a row to win.', 'Voici vos objectifs. Atteignez-les tous pendant 12 mois de suite pour gagner.'), tr('There is more than one good way. You can play the tutorial again from the Glossary.', 'Il y a plusieurs bonnes façons de réussir. Vous pouvez refaire le tutoriel depuis le Lexique.')],
        highlight: null,
      }
      : { title: tr('See what you are aiming for', 'Voyez ce que vous devez atteindre'), body: [tr('Open Goals to see how to win.', 'Ouvrez Objectifs pour voir comment gagner.')], highlight: 'nav-goals' };
  }
}

/** What the step showed, once the player has really done it; otherwise null. */
export function stepResult(context: StepContext): string | null {
  const { snapshot, progress, open, openAtStart } = context;
  const tapped = open !== openAtStart;
  switch (progress.step) {
    case 0: return tapped && (open?.panel === 'station' || open?.panel === 'plan') ? tr('You looked inside a power station. You can tap anything on the map.', "Vous avez regardé l'intérieur d'une centrale. Vous pouvez toucher tout ce qui est sur la carte.") : null;
    case 1: {
      const project = snapshot.projects.find((item) => item.technologyId === 'solar');
      if (project) return tr(`Your solar farm is being built. It opens in about ${duration(project.opensAtHour - snapshot.hour)}.`, `Votre parc solaire est en construction. Mise en service dans environ ${duration(project.opensAtHour - snapshot.hour)}.`);
      if (has(snapshot, 'solar')) return tr('You have a solar farm. It makes power while the sun shines.', 'Vous avez un parc solaire. Il produit quand le soleil brille.');
      return snapshot.savingsTarget?.technologyId === 'solar' ? tr('You are saving for solar. The game tells you when you have enough.', 'Vous économisez pour du solaire. Le jeu vous prévient quand vous avez assez.') : null;
    }
    case 2: {
      const evening = snapshot.date.hour >= 16 && snapshot.weather.daylight < 0.1;
      // At the fastest speed an evening can pass between two pictures, so a whole day also counts.
      return progress.ran && (evening || snapshot.hour - progress.stepHour >= 24) ? tr('Evening came. The sun went down, but the town still needs power.', "Le soir est tombé. Le soleil s'est couché, mais la ville a encore besoin d'électricité.") : null;
    }
    case 3: return tapped && (open?.panel === 'plan' || (open?.panel === 'station' && (open.assetId === 'coal-plant' || open.assetId === 'dam')))
      ? tr('At night the dam and the coal plant keep the lights on. Coal makes carbon dioxide.', 'La nuit, le barrage et la centrale au charbon gardent la lumière allumée. Le charbon émet du dioxyde de carbone.') : null;
    case 4: {
      const built = snapshot.stations.find((item) => item.technologyId === 'battery' && item.battery);
      const quote = context.battery;
      const size = built?.battery ? { mw: built.ratedMW, mwh: built.battery.capacityMWh } : quote ? { mw: quote.ratedMW, mwh: quote.energyMWh } : null;
      const runsOut = size && size.mw > 0
        ? tr(`It holds ${mwh(size.mwh)} and gives up to ${mw(size.mw)}, so at full power it is empty after a bit under ${Math.round(size.mwh / size.mw)} hours. Then it must fill up again.`, `Elle contient ${mwh(size.mwh)} et donne jusqu'à ${mw(size.mw)} : à pleine puissance, elle est vide en un peu moins de ${Math.round(size.mwh / size.mw)} heures. Ensuite, il faut la remplir.`)
        : tr('It helps in the evening, but it runs out and must fill up again.', 'Elle aide le soir, mais elle se vide et il faut la remplir.');
      if (has(snapshot, 'battery')) return tr(`A battery helps in the evening. ${runsOut}`, `Une batterie aide le soir. ${runsOut}`);
      return snapshot.savingsTarget?.technologyId === 'battery' ? tr(`You are saving for a battery. ${runsOut}`, `Vous économisez pour une batterie. ${runsOut}`) : null;
    }
    case 5: {
      if (snapshot.savingsTarget) return tr(`You are saving for ${snapshot.savingsTarget.name}. Big things need planning early.`, `Vous économisez pour : ${snapshot.savingsTarget.name}. Les grands projets se préparent tôt.`);
      return longProject(snapshot) ? tr('Your bigger project is under way. Big things need planning early.', 'Votre grand projet est en route. Les grands projets se préparent tôt.') : null;
    }
    case 6: return open?.panel === 'money' ? tr('Money comes every three months. Carbon never comes back.', "L'argent arrive tous les trois mois. Le carbone ne revient jamais.") : null;
    default: return open?.panel === 'goals' ? tr('You found your goals.', 'Vous avez trouvé vos objectifs.') : null;
  }
}
