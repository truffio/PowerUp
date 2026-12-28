/** The game in French, its default language, and what the language must never change. */
import { afterEach, describe, expect, it } from 'vitest';
import difficultyJson from '../config/difficulty-levels.json';
import { loadGameConfig } from '../src/contract/config';
import { DEFAULT_LANGUAGE, inLanguage, setLanguage, type Language } from '../src/contract/language';
import { FRENCH_LEVELS, FRENCH_PLOTS, FRENCH_SCENARIOS } from '../src/contract/names';
import type { GameState } from '../src/contract/state';
import { ENTRIES } from '../src/ui/learn/entries';
import { TIPS } from '../src/ui/learn/tipList';
import { longDate, money, monthName, percent, SOURCE_NAMES, tonnes } from '../src/ui/common';
import { setUp } from './runtime/helpers';
import * as real from '../src/sim/engine';

const { advance, createGame, runCommand } = real;
const cfg = loadGameConfig();
const snapshot = (state: GameState) => real.snapshotOf(state, cfg, 0, 'game');
afterEach(() => setLanguage('en'));

function played(language: Language) {
  return inLanguage(language, () => {
    const state = createGame(cfg, 1);
    for (const command of [
      { type: 'build', plotId: 'south-meadow', technologyId: 'solar', units: 1 },
      { type: 'setLimit', assetId: 'coal-plant', limitMW: 20 },
    ] as const) expect(runCommand(state, cfg, command).ok).toBe(true);
    advance(state, cfg, 24 * 30);
    while (state.alerts.active.length === 0 && state.hour < 24 * 600) advance(state, cfg, 24);
    snapshot(state);
    return state;
  });
}

describe('the French version', () => {
  it('is the default', () => expect(DEFAULT_LANGUAGE).toBe('fr'));

  it('never changes what happens or what is saved', () => {
    const french = played('fr');
    expect(french.alerts.active.length).toBeGreaterThan(0);
    expect(french).toEqual(played('en'));
  });

  it('shows the same alert in either language, and keeps the old text of an old save', () => {
    const state = played('en');
    expect(state.alerts.active.length).toBeGreaterThan(0);
    const english = inLanguage('en', () => snapshot(state).alerts);
    const french = inLanguage('fr', () => snapshot(state).alerts);
    expect(french.map((alert) => alert.id)).toEqual(english.map((alert) => alert.id));
    french.forEach((alert, index) => expect(alert.title).not.toBe(english[index].title));
    for (const alert of state.alerts.active) delete alert.fr;
    expect(inLanguage('fr', () => snapshot(state).alerts.map((alert) => alert.title))).toEqual(english.map((alert) => alert.title));
  });

  it('has a French name for every place, scenario and level', () => {
    expect(Object.keys(FRENCH_PLOTS).sort()).toEqual(cfg.plots.map((plot) => plot.id).sort());
    expect(FRENCH_SCENARIOS[cfg.scenarioId]).toBeTruthy();
    for (const mode of difficultyJson.modes) expect(FRENCH_LEVELS[mode.id], mode.id).toBeTruthy();
  });

  it('has every glossary entry and tip in French, with as many paragraphs', () => {
    const read = (language: Language) => inLanguage(language, () => ENTRIES.map((entry) => ({ title: entry.title, text: [...entry.text] })));
    const [en, fr] = [read('en'), read('fr')];
    fr.forEach((entry, index) => {
      expect(entry.text.length).toBe(en[index].text.length);
      entry.text.forEach((line, at) => { expect(line).toBeTruthy(); expect(line).not.toBe(en[index].text[at]); });
    });
    const tips = (language: Language) => inLanguage(language, () => TIPS.map((tip) => tip.text));
    tips('fr').forEach((tip, index) => expect(tip).not.toBe(tips('en')[index]));
  });

  it('writes numbers, money and dates the French way', () => {
    setLanguage('fr');
    const plain = (text: string) => text.replace(/[\u00A0\u202F]/g, ' ');
    expect(plain(money(1_400_000))).toBe('1,4 M$');
    expect(plain(money(250_000))).toBe('250 000 $');
    expect(plain(percent(0.5))).toBe('50 %');
    expect(plain(tonnes(4_800_000))).toMatch(/^4,8 /);
    expect(plain(longDate(0))).toBe('1er janvier, an 1');
    expect(monthName(0)).toMatch(/janvier/);
    expect(SOURCE_NAMES.solar).toBe('Solaire');
  });

  it('shows the running game in the other language at once, without changing it', async () => {
    const run = setUp({ engine: real });
    await run.session.handle({ op: 'newGame' });
    const before = await run.state();
    await run.session.handle({ op: 'setLanguage', language: 'fr' });
    expect(run.latest()?.plots[0].name).toBe(FRENCH_PLOTS[cfg.plots[0].id].name);
    await run.session.handle({ op: 'setLanguage', language: 'en' });
    expect(run.latest()?.plots[0].name).toBe(cfg.plots[0].name);
    expect(await run.state()).toEqual(before);
  });
});
