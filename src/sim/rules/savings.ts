/** The savings target. It never buys anything by itself. */
import type { GameConfig } from '../../contract/config';
import type { GameState } from '../../contract/state';
import { quarterStart } from '../calendar';
import { announce, clearAlert } from './alerts';
import { fullFundingUSD, nextFunding, runningCostPerHour } from './books';
import { findPlot, savingsPrice, targetName } from './quotes';
import { capital, money, plotName } from './words';
import { tr } from '../../contract/language';

const LONGEST_QUARTERS = 80;

export function updateSavings(state: GameState, cfg: GameConfig, isNewTarget = false): void {
  const target = state.savingsTarget;
  if (isNewTarget || !target) clearAlert(state, 'savings');
  const plot = target && findPlot(cfg, target.plotId);
  if (!target || !plot) return;
  const priceUSD = savingsPrice(state, cfg);
  const canPay = state.money.cashUSD >= priceUSD;
  if (canPay && !target.reached) {
    announce(state, () => ({
      kind: 'savings', severity: 'good', title: tr('You have saved enough!', 'Vous avez assez économisé !'), text: tr(`${capital(targetName(plot, target.technologyId))} costs ${money(priceUSD)}. Nothing is bought until you decide.`, `${capital(targetName(plot, target.technologyId))} : ${money(priceUSD)}. Rien n'est acheté sans votre décision.`),
      suggestion: tr(`Open ${plot.name} to build it, or keep saving`, `Ouvrez ${plotName(plot)} pour construire, ou continuez à économiser`), destination: { panel: 'build', plotId: plot.id },
    }));
  } else if (!canPay && target.reached) clearAlert(state, 'savings');
  target.reached = canPay;
}

/** When cash should reach the price, if funding stays full and running costs stay as they are. null when it never does. */
export function estimatedSavingsHour(state: GameState, cfg: GameConfig, priceUSD: number): number | null {
  if (state.money.cashUSD >= priceUSD) return state.hour;
  const costPerHour = runningCostPerHour(state, cfg);
  const next = nextFunding(state, cfg);
  let cash = state.money.cashUSD;
  let from = state.hour;
  let { hour, amountUSD } = next;
  for (let i = 0; i < LONGEST_QUARTERS; i += 1) {
    cash += amountUSD - costPerHour * (hour - from);
    if (cash >= priceUSD) return hour;
    from = hour;
    hour = quarterStart(hour, 1);
    amountUSD = fullFundingUSD(cfg, hour);
  }
  return null;
}
