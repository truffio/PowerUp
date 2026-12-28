import { useEffect, useRef } from 'react';
import { useClient } from '../../contract/client';
import { loadGameConfig } from '../../contract/config';
import type { Snapshot, Speed } from '../../contract/snapshot';
import { useUi } from '../../contract/uiState';
import { clock, longDate, megatonnes, money, percent, shortDate, useGuide } from '../common';
import { Icon, type IconName } from './Icons';
import { tr, wordTable } from '../../contract/language';

const SEASONS = wordTable({ winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' }, { winter: 'Hiver', spring: 'Printemps', summer: 'Été', autumn: 'Automne' });
const WINDS = wordTable({ calm: 'no wind', light: 'light wind', strong: 'strong wind' }, { calm: 'pas de vent', light: 'vent léger', strong: 'vent fort' });

function skyOf({ weather }: Snapshot): { icon: IconName; words: string } {
  if (weather.sky === 'overcast') return { icon: 'overcast', words: tr('grey sky', 'ciel gris') };
  if (weather.sky === 'cloudy') return { icon: 'cloud', words: tr('cloudy', 'nuageux') };
  return weather.daylight > 0 ? { icon: 'sun', words: tr('sunny', 'ensoleillé') } : { icon: 'moon', words: tr('clear night', 'nuit claire') };
}

function When({ snapshot }: { snapshot: Snapshot }) {
  const sky = skyOf(snapshot);
  const { weather, hour, date } = snapshot;
  const extra = [weather.dry ? tr('dry season', 'saison sèche') : '', weather.cold ? tr('cold spell', 'grand froid') : ''].filter(Boolean);
  return (
    <div className="shell-when">
      <p className="shell-strong">{longDate(hour)}</p>
      <p className="shell-small">
        {clock(hour)} · <Icon name={sky.icon} /> {[SEASONS[date.season], sky.words, WINDS[weather.wind], ...extra].join(', ')}
      </p>
      <p className="shell-small muted">{tr(`${snapshot.difficultyLabel} level`, `Niveau ${snapshot.difficultyLabel}`)}</p>
    </div>
  );
}

function Speeds({ speed }: { speed: Speed }) {
  const client = useClient();
  const guide = useGuide();
  // The menu holds time still; its own screen says so.
  const locked = useUi((ui) => ui.open?.panel === 'menu');
  return (
    <div className="shell-speeds" role="group" aria-label={tr('Speed of time', 'Vitesse du temps')}>
      {([0, 1, 2, 3] as const).map((value) => (
        <button
          key={value} type="button" className="button" {...guide(value === 0 ? 'pause' : `speed-${value}`)}
          disabled={locked} aria-pressed={speed === value} aria-label={value === 0 ? 'Pause' : tr(`${value}× speed`, `Vitesse ${value}×`)} onClick={() => client.setSpeed(value)}
        >
          {value === 0 ? <Icon name="pause" /> : `${value}×`}
        </button>
      ))}
    </div>
  );
}

function Balance({ balance }: { balance: Snapshot['balance'] }) {
  const guide = useGuide();
  const short = balance.shortMW > 0.05;
  const amount = balance.shortMW < 0.5 ? tr('less than 1', 'moins de 1') : String(Math.round(balance.shortMW));
  const spare = Math.round(balance.surplusMW);
  return (
    <div className={`shell-balance ${short ? 'short' : 'met'}`} {...guide('balance')}>
      <p className="shell-strong">
        <Icon name={short ? 'short' : 'met'} /> {short ? tr(`Short by ${amount} MW`, `Il manque ${amount} MW`) : spare >= 1 ? tr(`Demand met, ${spare} MW spare`, `Demande couverte, ${spare} MW en trop`) : tr('Demand met', 'Demande couverte')}
      </p>
      <p className="shell-small">{tr(`Needs ${Math.round(balance.demandMW)} · supplied ${Math.round(balance.suppliedMW)} MW`, `Besoin ${Math.round(balance.demandMW)} · fourni ${Math.round(balance.suppliedMW)} MW`)}</p>
    </div>
  );
}

function Cash({ snapshot }: { snapshot: Snapshot }) {
  const go = useUi((ui) => ui.go);
  const guide = useGuide();
  const { cashUSD, nextFunding } = snapshot;
  const state = cashUSD < 0 ? tr('below zero', 'sous zéro') : cashUSD < loadGameConfig().rules.warnings.lowCashUSD ? tr('low', 'peu') : null;
  const reduced = nextFunding.amountUSD < nextFunding.fullAmountUSD;
  return (
    <button type="button" className={`shell-stat shell-cash${state ? ' warn' : ''}`} {...guide('cash')} onClick={() => go({ panel: 'money' })}>
      <span className="shell-strong">{state && <Icon name="short" />} {tr('Cash', 'Argent')} {money(cashUSD)}{state && `, ${state}`}</span>
      <span className="shell-small">{tr(`Next: about ${money(nextFunding.amountUSD)}, ${shortDate(nextFunding.hour)}`, `À venir : environ ${money(nextFunding.amountUSD)}, ${shortDate(nextFunding.hour)}`)}{reduced && tr(' (reduced)', ' (réduit)')}</span>
      <span className="visually-hidden">{tr('. Open money and carbon', '. Ouvrir Argent et carbone')}</span>
    </button>
  );
}

function Carbon({ carbon }: { carbon: Snapshot['carbon'] }) {
  const go = useUi((ui) => ui.go);
  const guide = useGuide();
  const share = Math.max(0, Math.min(1, carbon.leftTonnes / carbon.budgetTonnes));
  // The simulation's own warning steps; the lowest two count as "low" here.
  const lowShare = [...loadGameConfig().rules.warnings.carbonLeftShares].sort((a, b) => b - a)[1] ?? 0;
  const state = share === 0 ? tr('none left', 'plus rien') : share <= lowShare ? tr('low', 'peu') : null;
  return (
    <button type="button" className={`shell-stat shell-carbon${state ? ' warn' : ''}`} {...guide('carbon')} onClick={() => go({ panel: 'money' })}>
      <span className="shell-strong">{state && <Icon name="short" />} {tr('Carbon left', 'Carbone restant')} {megatonnes(Math.max(0, carbon.leftTonnes))}{state && `, ${state}`}</span>
      <span className="shell-meter" aria-hidden="true"><span style={{ width: `${share * 100}%` }} /></span>
      <span className="visually-hidden">{tr(`, ${percent(share)} of the budget. Open money and carbon`, `, ${percent(share)} du budget. Ouvrir Argent et carbone`)}</span>
    </button>
  );
}

export function TopBar({ snapshot }: { snapshot: Snapshot }) {
  const go = useUi((ui) => ui.go);
  const guide = useGuide();
  const bar = useRef<HTMLElement>(null);

  // Tells the panels and the map how tall the bar really is (it wraps on small screens and with bigger text).
  useEffect(() => {
    const element = bar.current;
    if (!element || typeof ResizeObserver !== 'function') return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty('--bar', `${element.offsetHeight}px`));
    observer.observe(element, { box: 'border-box' });
    return () => { observer.disconnect(); root.style.removeProperty('--bar'); };
  }, []);

  return (
    <header className="shell-bar" ref={bar}>
      <div className="shell-bar-grid">
        <When snapshot={snapshot} />
        <Speeds speed={snapshot.speed} />
        <Balance balance={snapshot.balance} />
        <Cash snapshot={snapshot} />
        <Carbon carbon={snapshot.carbon} />
        <button type="button" className="button shell-menu" {...guide('menu')} onClick={() => go({ panel: 'menu' })}>Menu</button>
      </div>
    </header>
  );
}
