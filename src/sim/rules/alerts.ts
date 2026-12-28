/** The list of alerts: at most one of each kind, and dismissed ones stay away for a while. */
import type { Alert, GameState } from '../../contract/state';
import { HOURS_PER_DAY } from '../calendar';

export type Notice = Omit<Alert, 'id' | 'sinceHour'>;

const RANK = { danger: 0, warning: 1, good: 2, info: 3 } as const;
/** How long a dismissed alert stays away while its cause lasts, in days. */
const SILENT_DAYS: Record<string, number> = { shortage: 3, 'negative-cash': 7, 'defeat-shortage': 7 };
const DEFAULT_SILENT_DAYS = 30;
/** News, as opposed to problems, goes away by itself after this many days. */
const NEWS_DAYS = 90;
const NEWS = ['opened:', 'closed:', 'restarted:', 'funding-reduced', 'goals-lost', 'challenge-over'];

export const isActive = (state: GameState, kind: string): boolean => state.alerts.active.some((alert) => alert.kind === kind);

export function clearAlert(state: GameState, kind: string): void {
  if (isActive(state, kind)) state.alerts.active = state.alerts.active.filter((alert) => alert.kind !== kind);
}

/** Shows an alert, or updates the one already shown. Does nothing while the player has silenced it. */
export function raiseAlert(state: GameState, notice: Notice): void {
  const { active, silenced } = state.alerts;
  const index = active.findIndex((alert) => alert.kind === notice.kind);
  if (index >= 0) {
    const old = active[index];
    const same = old.text === notice.text && old.title === notice.title && old.suggestion === notice.suggestion && old.severity === notice.severity;
    if (!same) state.alerts.active = active.map((alert) => (alert === old ? { ...old, ...notice } : alert));
    return;
  }
  if ((silenced[notice.kind] ?? 0) > state.hour) return;
  const alert: Alert = { id: `n${state.nextId}`, sinceHour: state.hour, ...notice };
  state.nextId += 1;
  state.alerts.active = [...active, alert].sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}

/** Shows fresh news as a new alert, even if an older one of this kind was dismissed. */
export function announce(state: GameState, notice: Notice): void {
  clearAlert(state, notice.kind);
  delete state.alerts.silenced[notice.kind];
  raiseAlert(state, notice);
}

/** True the first time it is called with this key. */
export function firstTime(state: GameState, key: string): boolean {
  if (state.alerts.announced.includes(key)) return false;
  state.alerts.announced.push(key);
  return true;
}
export function forgetFirstTime(state: GameState, key: string): void {
  if (state.alerts.announced.includes(key)) state.alerts.announced = state.alerts.announced.filter((item) => item !== key);
}

/** Returns false when there is no such alert. */
export function dismissAlert(state: GameState, alertId: string): boolean {
  const alert = state.alerts.active.find((item) => item.id === alertId);
  if (!alert) return false;
  clearAlert(state, alert.kind);
  state.alerts.silenced[alert.kind] = state.hour + (SILENT_DAYS[alert.kind] ?? DEFAULT_SILENT_DAYS) * HOURS_PER_DAY;
  return true;
}

/** Once a day: removes old news and silences that have run out. */
export function tidyAlerts(state: GameState): void {
  const { active, silenced } = state.alerts;
  const isOld = (alert: Alert) => NEWS.some((kind) => alert.kind.startsWith(kind)) && state.hour - alert.sinceHour >= NEWS_DAYS * HOURS_PER_DAY;
  if (active.some(isOld)) state.alerts.active = active.filter((alert) => !isOld(alert));
  for (const kind of Object.keys(silenced)) if (silenced[kind] <= state.hour) delete silenced[kind];
}
