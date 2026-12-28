/** Looks at the state every hour and keeps the alerts up to date. */
import type { GameConfig } from '../../contract/config';
import type { GameState, HistoryRecord } from '../../contract/state';
import { HOURS_PER_DAY, HOURS_PER_YEAR, hourOfMonth } from '../calendar';
import { announce, clearAlert, firstTime, forgetFirstTime, isActive, raiseAlert, tidyAlerts } from './alerts';
import { negativeHoursLeft, nextFunding, recentCarbonPerHour } from './books';
import { NOTICEABLE_MW, recentService } from './goals';
import { shortageReasons } from './shortage';
import { clock, days, duration, inSentence, longDate, money, monthName, monthOnly, mw, mwh, nameOf, percent, tonnes } from './words';
import { tr } from '../../contract/language';

/** One shortage alert covers all shortages until this many days pass without any. */
const QUIET_DAYS = 7;
/** A repeated, stronger warning comes when this little is left. */
const LAST_CASH_DAYS = 10;
const LAST_CARBON_DAYS = 120;
/** Alerts about a level go away only when it is clearly better, so they do not flicker. */
const CLEAR_CASH = 1.5;
const CLEAR_RESERVOIR = 0.05;
const CLEAR_SERVICE = 0.01;

const sum = (records: HistoryRecord[], key: 'demandMWh' | 'shortMWh'): number => records.reduce((total, record) => total + record[key], 0);

function watchShortage(state: GameState, cfg: GameConfig): void {
  const { last, reliability, history } = state;
  const since = reliability.shortSinceHour;
  if (since !== null && last.shortMW > 0 && (last.shortMW >= NOTICEABLE_MW || isActive(state, 'shortage'))) {
    const worst = history.hours.filter((record) => record.startHour >= since).reduce((most, record) => Math.max(most, record.shortMWh), last.shortMW);
    raiseAlert(state, () => {
      const from = last.hour - since >= HOURS_PER_DAY ? tr(`${clock(since)} on ${longDate(since)}`, `${clock(since)} le ${longDate(since)}`) : clock(since);
      const { why, suggestion, destination } = shortageReasons(state, cfg);
      return {
        kind: 'shortage', severity: 'danger', title: tr('Not enough electricity', "Pas assez d'électricité"),
        text: tr(`Up to ${mw(Math.max(1, worst))} short since ${from}. Part of the valley is dark. Why: ${why}.`, `Il manque jusqu'à ${mw(Math.max(1, worst))} depuis ${from}. Une partie de la vallée est dans le noir. Pourquoi : ${why}.`),
        suggestion, destination,
      };
    });
    return;
  }
  const recent = history.days.slice(-QUIET_DAYS - 1);
  const missingMWh = sum(recent, 'shortMWh');
  if (missingMWh < NOTICEABLE_MW) {
    clearAlert(state, 'shortage');
    // Solved: a new shortage is a new problem, even if the last one was dismissed.
    delete state.alerts.silenced.shortage;
    return;
  }
  const active = state.alerts.active.find((alert) => alert.kind === 'shortage');
  if (!active) return;
  raiseAlert(state, () => ({
    kind: active.kind, destination: active.destination, suggestion: tr(active.suggestion, active.fr?.suggestion ?? active.suggestion),
    severity: 'warning', title: tr('The lights are back on', 'La lumière est revenue'),
    text: tr(`Demand is met again, but ${mwh(missingMWh)} was not delivered in the last ${QUIET_DAYS} days. It could happen again.`, `La demande est de nouveau couverte, mais ${mwh(missingMWh)} ont manqué au cours des ${QUIET_DAYS} derniers jours. Cela pourrait se reproduire.`),
  }));
}

function watchDefeatByShortage(state: GameState, cfg: GameConfig): void {
  const kind = 'defeat-shortage';
  const { defeat, warnings } = cfg.rules;
  const { servedShare, spareMWh } = recentService(state, cfg);
  if (servedShare >= warnings.servedShareBelow + CLEAR_SERVICE) {
    clearAlert(state, kind);
    forgetFirstTime(state, `${kind}:last`);
    return;
  }
  if (servedShare >= warnings.servedShareBelow && !isActive(state, kind)) return;
  const missingPerDay = sum(state.history.hours.slice(-HOURS_PER_DAY), 'shortMWh');
  const graceLeft = defeat.graceDays - state.hour / HOURS_PER_DAY;
  const daysLeft = missingPerDay > 0 ? Math.max(spareMWh / missingPerDay, graceLeft, 0) : null;
  if (servedShare < (warnings.servedShareBelow + defeat.servedShareBelow) / 2 && firstTime(state, `${kind}:last`)) {
    clearAlert(state, kind);
    delete state.alerts.silenced[kind];
  }
  raiseAlert(state, () => {
    const { suggestion, destination } = shortageReasons(state, cfg);
    const wholeDays = Math.floor((daysLeft ?? 0) + 1e-6);
    return {
      kind, severity: 'danger', title: tr('Too many shortages: you could lose the game', 'Trop de pénuries : vous pourriez perdre la partie'),
      text: tr(`Over the last ${defeat.rollingDays} days, ${percent(servedShare, 1)} of demand was met. The game ends if it falls below ${percent(defeat.servedShareBelow)}.`, `Au cours des ${defeat.rollingDays} derniers jours, ${percent(servedShare, 1)} de la demande a été couverte. La partie se termine si ce chiffre passe sous ${percent(defeat.servedShareBelow)}.`)
        + (daysLeft === null ? '' : tr(` If every day is like the last one, that is ${daysLeft < 1 ? 'less than a day' : `about ${days(wholeDays)}`} away.`, ` Si chaque jour ressemble au dernier, cela arrivera dans ${daysLeft < 1 ? "moins d'un jour" : `environ ${days(wholeDays)}`}.`)),
      suggestion, destination,
    };
  });
}

function watchCash(state: GameState, cfg: GameConfig): void {
  const { cashUSD } = state.money;
  const { lowCashUSD } = cfg.rules.warnings;
  const hoursLeft = negativeHoursLeft(state, cfg);
  if (hoursLeft !== null) {
    clearAlert(state, 'low-cash');
    const daysLeft = Math.ceil(hoursLeft / HOURS_PER_DAY);
    if (daysLeft <= LAST_CASH_DAYS && firstTime(state, 'negative-cash:last')) {
      clearAlert(state, 'negative-cash');
      delete state.alerts.silenced['negative-cash'];
    }
    const project = state.projects.at(-1);
    raiseAlert(state, () => ({
      kind: 'negative-cash', severity: 'danger', title: tr(`Cash is below zero: ${days(daysLeft)} left`, `Argent sous zéro : il reste ${days(daysLeft)}`),
      text: tr(`If cash is still below zero in ${days(daysLeft)}, the game ends.`, `Si l'argent est encore sous zéro dans ${days(daysLeft)}, la partie se termine.`),
      suggestion: project ? tr(`Cancel ${project.name} for a partial refund, or pause a costly station`, `Annulez « ${nameOf(project)} » pour un remboursement partiel, ou mettez en pause une centrale coûteuse`) : tr('Pause a station that costs a lot to run', 'Mettez en pause une centrale qui coûte cher à faire tourner'),
      destination: project ? { panel: 'project', projectId: project.id } : { panel: 'money' },
    }));
    return;
  }
  clearAlert(state, 'negative-cash');
  forgetFirstTime(state, 'negative-cash:last');
  if (cashUSD < lowCashUSD || (cashUSD < lowCashUSD * CLEAR_CASH && isActive(state, 'low-cash'))) {
    raiseAlert(state, () => ({
      kind: 'low-cash', severity: 'warning', title: tr('Cash is running low', "Il reste peu d'argent"),
      text: tr(`Less than ${money(lowCashUSD * CLEAR_CASH)} is left. The next government funding arrives on ${longDate(nextFunding(state, cfg).hour)}.`, `Il reste moins de ${money(lowCashUSD * CLEAR_CASH)}. Le prochain financement public arrive le ${longDate(nextFunding(state, cfg).hour)}.`),
      suggestion: tr('Wait for the funding before you build more, or use costly stations less', 'Attendez le financement avant de construire, ou utilisez moins les centrales coûteuses'), destination: { panel: 'money' },
    }));
  } else clearAlert(state, 'low-cash');
}

function watchCarbon(state: GameState, cfg: GameConfig): void {
  const leftTonnes = cfg.carbonBudgetTonnes - state.carbon.usedTonnes;
  const left = leftTonnes / cfg.carbonBudgetTonnes;
  const crossed = cfg.rules.warnings.carbonLeftShares.filter((share) => left <= share);
  if (crossed.length === 0) return;
  const perHour = recentCarbonPerHour(state, 30);
  const { hours } = state.history;
  if (hours.length > HOURS_PER_DAY && hours[0].carbonUsedTonnes === state.carbon.usedTonnes) {
    // Nothing has been emitted for two days, so the danger has passed for now.
    clearAlert(state, 'carbon');
    return;
  }
  const lastDays = perHour > 0 && leftTonnes / perHour < LAST_CARBON_DAYS * HOURS_PER_DAY;
  const news = [...crossed.map((share) => `carbon:${share}`), ...(lastDays ? ['carbon:last'] : [])].filter((key) => firstTime(state, key));
  if (news.length > 0) {
    clearAlert(state, 'carbon');
    delete state.alerts.silenced.carbon;
  } else if (!isActive(state, 'carbon') && !lastDays && left > Math.min(...cfg.rules.warnings.carbonLeftShares)) return;

  const lowest = Math.min(...crossed);
  const isLowest = lowest === Math.min(...cfg.rules.warnings.carbonLeftShares) || lastDays;
  const [top] = state.assets
    .filter((asset) => asset.status !== 'retired' && (state.carbon.monthly.at(-1)?.byAsset[asset.id] ?? 0) > 0)
    .sort((a, b) => (state.carbon.byAsset[b.id] ?? 0) - (state.carbon.byAsset[a.id] ?? 0));
  raiseAlert(state, () => ({
    kind: 'carbon', severity: isLowest ? 'danger' : 'warning',
    title: isLowest ? tr('The carbon budget is almost used up', 'Le budget carbone est presque épuisé') : tr(`Less than ${percent(lowest)} of the carbon budget is left`, `Il reste moins de ${percent(lowest)} du budget carbone`),
    text: tr(`${tonnes(Math.floor(leftTonnes / 1000) * 1000)} left.${perHour > 0 ? ` At the present rate that lasts about ${duration(leftTonnes / perHour)}.` : ''} When it is gone, the game ends.`,
      `Il reste ${tonnes(Math.floor(leftTonnes / 1000) * 1000)}.${perHour > 0 ? ` Au rythme actuel, cela dure environ ${duration(leftTonnes / perHour)}.` : ''} Quand il n'y en a plus, la partie se termine.`),
    suggestion: top ? tr(`Use ${inSentence(top)} less, and build supply that makes no carbon`, `Utilisez moins ${inSentence(top)} et construisez des centrales qui n'émettent pas de carbone`) : tr('Build supply that makes no carbon', "Construisez des centrales qui n'émettent pas de carbone"),
    destination: { panel: 'money' },
  }));
}

function watchReservoir(state: GameState, cfg: GameConfig): void {
  const lakes = state.assets.filter((asset) => asset.technologyId === 'hydro' && asset.status !== 'retired').flatMap((dam) => {
    const reservoir = state.reservoirs.find((item) => item.id === dam.reservoirId);
    return reservoir && reservoir.capacityMWh > 0 ? [{ dam, reservoir }] : [];
  });
  const capacityMWh = lakes.reduce((total, item) => total + item.reservoir.capacityMWh, 0);
  const level = capacityMWh > 0 ? lakes.reduce((total, item) => total + item.reservoir.levelMWh, 0) / capacityMWh : 1;
  const { lowReservoirShare } = cfg.rules.warnings;
  if (level >= lowReservoirShare + CLEAR_RESERVOIR) clearAlert(state, 'low-reservoir');
  else if (level < lowReservoirShare || isActive(state, 'low-reservoir')) {
    const biggest = lakes.reduce((most, item) => (item.reservoir.capacityMWh > most.reservoir.capacityMWh ? item : most));
    raiseAlert(state, () => ({
      kind: 'low-reservoir', severity: 'warning', title: tr('The reservoir is low', 'Le réservoir est bas'),
      text: tr(`It is ${percent(level)} full. When it is empty, ${lakes.length === 1 ? 'the dam' : 'your dams'} can only use the water the river brings.`,
        `Il est rempli à ${percent(level)}. Quand il est vide, ${lakes.length === 1 ? 'le barrage ne peut' : 'vos barrages ne peuvent'} utiliser que l'eau apportée par la rivière.`),
      suggestion: tr('Limit the dam to save water for later, and let other stations do more', "Limitez le barrage pour garder de l'eau, et laissez les autres centrales produire plus"), destination: { panel: 'station', assetId: biggest.dam.id },
    }));
  }
}

/** The valley's challenge: announced a year ahead, again when it starts, and summed up afterwards. */
function watchSeasons(state: GameState, cfg: GameConfig): void {
  const { hour } = state;
  const event = cfg.stressEvent;
  const dryStart = hourOfMonth(event.dryStart.year, event.dryStart.month);
  const dryEnd = hourOfMonth(event.dryEnd.year, event.dryEnd.month + 1);
  const coldStart = hourOfMonth(event.coldStart.year, event.coldStart.month);
  const coldEnd = hourOfMonth(event.coldEnd.year, event.coldEnd.month + 1);
  const dryWarning = hourOfMonth(event.dryStart.year, event.dryStart.month - event.warningMonths);
  const coldWarning = hourOfMonth(event.coldStart.year, event.coldStart.month - event.warningMonths);
  const lessWater = () => percent(1 - event.inflowFactor);
  const moreDemand = () => percent(event.demandFactor - 1);
  const plan = { destination: { panel: 'plan' } } as const;

  if (hour >= dryWarning && hour < dryStart && firstTime(state, 'dry:ahead')) {
    announce(state, () => ({
      kind: 'dry-season', severity: 'info', title: tr(`Dry season expected from ${monthName(dryStart)}`, `Saison sèche prévue dès ${monthName(dryStart)}`),
      text: tr(`Rivers will bring ${lessWater()} less water until the end of ${monthOnly(dryEnd - 1)}. A cold winter follows.`, `Les rivières apporteront ${lessWater()} d'eau en moins jusqu'à fin ${monthOnly(dryEnd - 1)}. Un hiver froid suivra.`),
      suggestion: tr('See how to prepare: new supply takes time to build', 'Voyez comment vous préparer : construire prend du temps'), ...plan,
    }));
  }
  if (hour >= dryStart && hour < dryEnd && firstTime(state, 'dry:start')) {
    announce(state, () => ({
      kind: 'dry-season', severity: 'warning', title: tr('The dry season has begun', 'La saison sèche a commencé'),
      text: tr(`Rivers bring ${lessWater()} less water until the end of ${monthOnly(dryEnd - 1)}.`, `Les rivières apportent ${lessWater()} d'eau en moins jusqu'à fin ${monthOnly(dryEnd - 1)}.`), suggestion: tr('Save water for the winter: let other stations do more', "Gardez de l'eau pour l'hiver : laissez les autres centrales produire plus"), ...plan,
    }));
  }
  if (hour >= dryEnd) clearAlert(state, 'dry-season');
  if (hour >= coldWarning && hour < coldStart && firstTime(state, 'cold:ahead')) {
    announce(state, () => ({
      kind: 'cold-winter', severity: 'info', title: tr(`Cold winter expected from ${monthName(coldStart)}`, `Hiver froid prévu dès ${monthName(coldStart)}`),
      text: tr(`People will need about ${moreDemand()} more electricity until the end of ${monthOnly(coldEnd - 1)}.`, `Les habitants auront besoin d'environ ${moreDemand()} d'électricité en plus jusqu'à fin ${monthOnly(coldEnd - 1)}.`), suggestion: tr('Check that you have enough supply for winter evenings', "Vérifiez que vous produisez assez pour les soirées d'hiver"), ...plan,
    }));
  }
  if (hour >= coldStart && hour < coldEnd && firstTime(state, 'cold:start')) {
    announce(state, () => ({
      kind: 'cold-winter', severity: 'warning', title: tr('The cold winter has begun', "L'hiver froid a commencé"),
      text: tr(`Demand is about ${moreDemand()} higher than usual until the end of ${monthOnly(coldEnd - 1)}.`, `La demande dépasse la normale d'environ ${moreDemand()} jusqu'à fin ${monthOnly(coldEnd - 1)}.`), suggestion: tr('Keep every station you may need ready to run', 'Gardez prêtes toutes les centrales dont vous pourriez avoir besoin'), ...plan,
    }));
  }
  if (hour >= coldEnd) {
    clearAlert(state, 'cold-winter');
    if (hour < coldEnd + HOURS_PER_YEAR && firstTime(state, 'challenge:over')) summariseChallenge(state, dryStart, coldEnd);
  }
}

/** How the valley got through the dry season and the cold winter; null when it was not played. */
export function challengeResult(state: GameState, fromHour: number, toHour: number): { demandMWh: number; shortMWh: number } | null {
  const months = state.history.months.filter((month) => month.startHour >= fromHour && month.startHour < toHour);
  return months.length > 0 ? { demandMWh: sum(months, 'demandMWh'), shortMWh: sum(months, 'shortMWh') } : null;
}

function summariseChallenge(state: GameState, fromHour: number, toHour: number): void {
  const result = challengeResult(state, fromHour, toHour);
  if (!result) return;
  const served = () => percent(1 - result.shortMWh / result.demandMWh, 1);
  const played = state.history.days.filter((day) => day.startHour >= fromHour && day.startHour < toHour);
  const darkDays = played.filter((day) => day.shortMWh >= NOTICEABLE_MW).length;
  const capacityMWh = state.reservoirs.reduce((total, item) => total + item.capacityMWh, 0);
  const lowestMWh = Math.min(...played.map((day) => day.reservoirMWh));
  const water = () => {
    if (capacityMWh <= 0 || played.length === 0) return '';
    const lowest = percent(Math.min(1, lowestMWh / capacityMWh));
    return tr(` The lowest your water got was ${lowest} full.`, ` Au plus bas, vos réserves d'eau étaient remplies à ${lowest}.`);
  };
  const wentWell = darkDays === 0;
  announce(state, () => ({
    kind: 'challenge-over', severity: wentWell ? 'good' : 'info', title: wentWell ? tr('Well done! The dry season and cold winter are over', "Bravo ! La saison sèche et l'hiver froid sont terminés") : tr('The dry season and cold winter are over', "La saison sèche et l'hiver froid sont terminés"),
    text: wentWell ? tr('The lights stayed on all the way through.', "La lumière est restée allumée tout du long.") + water()
      : tr(`You met ${served()} of demand. Some homes went dark on ${days(darkDays)}, and ${mwh(result.shortMWh)} was not delivered.`, `Vous avez couvert ${served()} de la demande. Des maisons ont été dans le noir pendant ${days(darkDays)}, et ${mwh(result.shortMWh)} ont manqué.`) + water(),
    suggestion: wentWell ? tr('Demand keeps growing, so keep planning ahead', "La demande continue d'augmenter, alors continuez à prévoir") : tr('Look at the history to see when supply fell short', "Regardez l'historique pour voir quand la production a manqué"), destination: { panel: 'plan' },
  }));
}

export function updateAlerts(state: GameState, cfg: GameConfig): void {
  if (state.hour % HOURS_PER_DAY === 0) tidyAlerts(state);
  watchShortage(state, cfg);
  watchDefeatByShortage(state, cfg);
  watchCash(state, cfg);
  watchCarbon(state, cfg);
  watchReservoir(state, cfg);
  watchSeasons(state, cfg);
}
