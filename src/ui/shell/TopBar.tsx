import { useEffect, useRef } from 'react';
import { useClient } from '../../contract/client';
import { loadGameConfig } from '../../contract/config';
import type { Snapshot, Speed } from '../../contract/snapshot';
import { useUi } from '../../contract/uiState';
import { clock, longDate, megatonnes, money, percent, shortDate, useGuide } from '../common';
import { Icon, type IconName } from './Icons';

const SEASONS = { winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' };
const WINDS = { calm: 'no wind', light: 'light wind', strong: 'strong wind' };

function skyOf({ weather }: Snapshot): { icon: IconName; words: string } {
  if (weather.sky === 'overcast') return { icon: 'overcast', words: 'grey sky' };
  if (weather.sky === 'cloudy') return { icon: 'cloud', words: 'cloudy' };
  return weather.daylight > 0 ? { icon: 'sun', words: 'sunny' } : { icon: 'moon', words: 'clear night' };
}

function When({ snapshot }: { snapshot: Snapshot }) {
  const sky = skyOf(snapshot);
  const { weather, hour, date } = snapshot;
  const extra = [weather.dry ? 'dry season' : '', weather.cold ? 'cold spell' : ''].filter(Boolean);
  return (
    <div className="shell-when">
      <p className="shell-strong">{longDate(hour)}</p>
      <p className="shell-small">
        {clock(hour)} · <Icon name={sky.icon} /> {[SEASONS[date.season], sky.words, WINDS[weather.wind], ...extra].join(', ')}
      </p>
      <p className="shell-small muted">{snapshot.difficultyLabel} level</p>
    </div>
  );
}

function Speeds({ speed }: { speed: Speed }) {
  const client = useClient();
  const guide = useGuide();
  // The menu holds time still; its own screen says so.
  const locked = useUi((ui) => ui.open?.panel === 'menu');
  return (
    <div className="shell-speeds" role="group" aria-label="Speed of time">
      {([0, 1, 2, 3] as const).map((value) => (
        <button
          key={value} type="button" className="button" {...guide(value === 0 ? 'pause' : `speed-${value}`)}
          disabled={locked} aria-pressed={speed === value} aria-label={value === 0 ? 'Pause' : `${value}× speed`} onClick={() => client.setSpeed(value)}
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
  const amount = balance.shortMW < 0.5 ? 'less than 1' : String(Math.round(balance.shortMW));
  const spare = Math.round(balance.surplusMW);
  return (
    <div className={`shell-balance ${short ? 'short' : 'met'}`} {...guide('balance')}>
      <p className="shell-strong">
        <Icon name={short ? 'short' : 'met'} /> {short ? `Short by ${amount} MW` : spare >= 1 ? `Demand met, ${spare} MW spare` : 'Demand met'}
      </p>
      <p className="shell-small">Needs {Math.round(balance.demandMW)} · supplied {Math.round(balance.suppliedMW)} MW</p>
    </div>
  );
}

function Cash({ snapshot }: { snapshot: Snapshot }) {
  const go = useUi((ui) => ui.go);
  const guide = useGuide();
  const { cashUSD, nextFunding } = snapshot;
  const state = cashUSD < 0 ? 'below zero' : cashUSD < loadGameConfig().rules.warnings.lowCashUSD ? 'low' : null;
  const reduced = nextFunding.amountUSD < nextFunding.fullAmountUSD;
  return (
    <button type="button" className={`shell-stat shell-cash${state ? ' warn' : ''}`} {...guide('cash')} onClick={() => go({ panel: 'money' })}>
      <span className="shell-strong">{state && <Icon name="short" />} Cash {money(cashUSD)}{state && `, ${state}`}</span>
      <span className="shell-small">Next: about {money(nextFunding.amountUSD)}, {shortDate(nextFunding.hour)}{reduced && ' (reduced)'}</span>
      <span className="visually-hidden">. Open money and carbon</span>
    </button>
  );
}

function Carbon({ carbon }: { carbon: Snapshot['carbon'] }) {
  const go = useUi((ui) => ui.go);
  const guide = useGuide();
  const share = Math.max(0, Math.min(1, carbon.leftTonnes / carbon.budgetTonnes));
  // The simulation's own warning steps; the lowest two count as "low" here.
  const lowShare = [...loadGameConfig().rules.warnings.carbonLeftShares].sort((a, b) => b - a)[1] ?? 0;
  const state = share === 0 ? 'none left' : share <= lowShare ? 'low' : null;
  return (
    <button type="button" className={`shell-stat shell-carbon${state ? ' warn' : ''}`} {...guide('carbon')} onClick={() => go({ panel: 'money' })}>
      <span className="shell-strong">{state && <Icon name="short" />} Carbon left {megatonnes(Math.max(0, carbon.leftTonnes))}{state && `, ${state}`}</span>
      <span className="shell-meter" aria-hidden="true"><span style={{ width: `${share * 100}%` }} /></span>
      <span className="visually-hidden">, {percent(share)} of the budget. Open money and carbon</span>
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
