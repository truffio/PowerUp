/** Example data and a stand-in client, matching the wireframes. For building and testing screens only. */
import type { GameClient, SaveInfo } from './client';
import type { Command } from './commands';
import { BUILDABLE, loadGameConfig, type BuildableId } from './config';
import type { Answers, BuildQuote, Forecast, Query, StationReport } from './queries';
import type { PlotView, Snapshot, StationView } from './snapshot';
import type { Alert, HistoryRecord } from './state';

const YEAR = 8760;
/** 12 October, Year 2, 18:00. */
export const EXAMPLE_HOUR = YEAR + 284 * 24 + 18;

const station = (view: Partial<StationView> & Pick<StationView, 'id' | 'technologyId' | 'name' | 'ratedMW' | 'outputMW'>): StationView => ({
  plotId: null, units: 1, limitMW: view.ratedMW, status: 'operating', reactivatesAtHour: null, retiresAtHour: null, battery: null, reservoir: null, ...view,
});

const DAM = station({ id: 'dam', technologyId: 'hydro', name: 'Dam', ratedMW: 100, outputMW: 40, reservoir: { levelMWh: 81_600, capacityMWh: 120_000, share: 0.68, trend: 'falling' } });
const COAL = station({ id: 'coal-plant', technologyId: 'legacy_coal', name: 'Coal plant', ratedMW: 100, outputMW: 30 });
const WIND = station({ id: 'a1', technologyId: 'onshore_wind', name: 'North Ridge wind farm', plotId: 'north-ridge', ratedMW: 30, outputMW: 12 });
const BATTERY = station({ id: 'a2', technologyId: 'battery', name: 'Town Edge battery', plotId: 'town-edge', ratedMW: 50, outputMW: 0, battery: { storedMWh: 120, capacityMWh: 200, mode: 'charging', chargingMW: 8 } });

function plots(stations: StationView[], projects: Snapshot['projects']): PlotView[] {
  return loadGameConfig().plots.map((plot) => {
    const used = stations.find((item) => item.plotId === plot.id && item.status !== 'retired');
    const project = projects.find((item) => item.plotId === plot.id);
    return {
      id: plot.id, name: plot.name, terrain: plot.terrain, note: plot.note, maxRatedMW: plot.maxRatedMW,
      sun: plot.solarPotentialCF >= 0.18 ? 'good' : plot.solarPotentialCF >= 0.17 ? 'fair' : 'poor',
      wind: plot.windPotentialCF >= 0.32 ? 'good' : plot.windPotentialCF >= 0.26 ? 'fair' : 'poor',
      river: plot.hydro !== null,
      occupant: used ? { kind: 'station', id: used.id } : project ? { kind: 'project', id: project.id } : null,
    };
  });
}

const DRY_ALERT: Alert = {
  id: 'n1', kind: 'dry-season', severity: 'info', title: 'Dry season expected next June', text: 'Rivers will bring 40% less water until November.',
  suggestion: 'See how to prepare', destination: { panel: 'plan' }, sinceHour: EXAMPLE_HOUR - 200,
};
const SHORT_ALERT: Alert = {
  id: 'n2', kind: 'shortage', severity: 'danger', title: 'Not enough electricity',
  text: '14 MW short since 17:00. Part of the town is dark. Why: the coal plant is closed and the wind is weak.',
  suggestion: 'Reopen the coal plant or build more supply', destination: { panel: 'station', assetId: 'coal-plant' }, sinceHour: EXAMPLE_HOUR - 1,
};

const PROJECT: Snapshot['projects'][number] = {
  id: 'p1', technologyId: 'solar', name: 'South Meadow solar farm', plotId: 'south-meadow', units: 2, ratedMW: 40,
  startedAtHour: EXAMPLE_HOUR - 4380, opensAtHour: EXAMPLE_HOUR + 4380, progress: 0.5,
};

const MAIN: Snapshot = {
  gameId: 'example', scenarioName: 'Alpine River Valley', difficultyLabel: 'Elementary', seed: 1, speed: 1, hour: EXAMPLE_HOUR,
  date: { year: 2, month: 10, day: 12, hour: 18, season: 'autumn' },
  weather: { sky: 'cloudy', wind: 'light', daylight: 0.2, dry: false, cold: false },
  balance: { demandMW: 82, suppliedMW: 82, shortMW: 0, surplusMW: 0, shortSinceHour: null },
  sources: [{ technologyId: 'hydro', outputMW: 40 }, { technologyId: 'legacy_coal', outputMW: 30 }, { technologyId: 'onshore_wind', outputMW: 12 }],
  stations: [DAM, COAL, WIND], projects: [], plots: plots([DAM, COAL, WIND], []),
  cashUSD: 38_000_000, nextFunding: { hour: 2 * YEAR, amountUSD: 18_000_000, fullAmountUSD: 18_000_000 },
  carbon: { budgetTonnes: 2_100_000, leftTonnes: 1_800_000, tonnesPerHour: 28.8 }, goalsMonths: 0, savingsTarget: null,
  alerts: [DRY_ALERT], problem: null, outcome: null,
};

const busyStations = [DAM, COAL, WIND, BATTERY];
const shortStations = [{ ...DAM, outputMW: 70 }, { ...COAL, outputMW: 0, status: 'mothballed' as const }, WIND];

export const EXAMPLES = {
  /** The main wireframe. */
  main: MAIN,
  /** A battery, a project under construction, night. */
  busy: {
    ...MAIN, stations: busyStations, projects: [PROJECT], plots: plots(busyStations, [PROJECT]), goalsMonths: 4,
    date: { ...MAIN.date, hour: 23 }, hour: EXAMPLE_HOUR + 5, weather: { ...MAIN.weather, sky: 'clear', wind: 'strong', daylight: 0 },
    savingsTarget: { plotId: 'river-gorge', technologyId: 'hydro', units: 1, name: 'Dam at River Gorge', priceUSD: 107_000_000, reached: false },
  },
  /** The shortage wireframe. */
  shortage: {
    ...MAIN, stations: shortStations, plots: plots(shortStations, []), alerts: [SHORT_ALERT, DRY_ALERT],
    balance: { demandMW: 96, suppliedMW: 82, shortMW: 14, surplusMW: 0, shortSinceHour: EXAMPLE_HOUR - 1 },
    sources: [{ technologyId: 'hydro', outputMW: 70 }, { technologyId: 'onshore_wind', outputMW: 12 }],
    nextFunding: { hour: 2 * YEAR, amountUSD: 17_400_000, fullAmountUSD: 18_000_000 }, carbon: { ...MAIN.carbon, tonnesPerHour: 0 },
  },
  won: { ...MAIN, hour: 5 * YEAR + 1500, date: { year: 6, month: 3, day: 4, hour: 12, season: 'spring' }, goalsMonths: 12, outcome: { kind: 'won', hour: 5 * YEAR + 1500 } },
  lost: { ...MAIN, outcome: { kind: 'lost', reason: 'carbon', hour: EXAMPLE_HOUR } },
} satisfies Record<string, Snapshot>;
export type ExampleName = keyof typeof EXAMPLES | 'start';
export const isExampleName = (name: string): name is ExampleName => name === 'start' || name in EXAMPLES;

function quote(snapshot: Snapshot, plotId: string, technologyId: BuildableId, units: number): BuildQuote {
  const cfg = loadGameConfig();
  const plot = cfg.plots.find((item) => item.id === plotId) ?? cfg.plots[0];
  const tech = cfg.technologies[technologyId];
  const site = plot.siteRating[technologyId];
  const extra = site === 'good' ? 0 : cfg.siting[site].extraCost * cfg.difficulty.sitingSeverity;
  const ratedMW = tech.unitMW * units;
  const base = (tech.overnightUSDPerKW ?? 0) * ratedMW * 1000;
  const fullPriceUSD = base * (1 + extra);
  const priceUSD = fullPriceUSD * (1 - cfg.difficulty.capitalSubsidy);
  const buildHours = Math.round((tech.leadYears ?? 0) * cfg.difficulty.leadTimeMultiplier * (1 + extra) * YEAR);
  const maxUnits = Math.min(plot.maxUnits, Math.floor(plot.maxRatedMW / tech.unitMW));
  const shortfallUSD = Math.max(0, priceUSD - snapshot.cashUSD);
  return {
    technologyId, label: tech.label, units, maxUnits, unitMW: tech.unitMW, ratedMW, energyMWh: tech.energyMWhPerUnit * units, site,
    fullPriceUSD, siteExtraUSD: fullPriceUSD - base, subsidyUSD: fullPriceUSD - priceUSD, priceUSD, buildHours, opensAtHour: snapshot.hour + buildHours,
    fixedCostUSDPerYear: tech.fixedUSDPerMWYear * ratedMW, variableUSDPerMWh: tech.variableUSDPerMWh,
    expectedMWhPerYear: technologyId === 'solar' ? ratedMW * plot.solarPotentialCF * YEAR : technologyId === 'onshore_wind' ? ratedMW * plot.windPotentialCF * YEAR : technologyId === 'hydro' ? plot.hydro?.annualInflowMWh ?? 0 : null,
    co2TonnesPerMWh: tech.co2TonnesPerMWh, co2Level: tech.co2TonnesPerMWh === 0 ? 'none' : tech.co2TonnesPerMWh < 0.6 ? 'medium' : 'high',
    blocked: units > maxUnits
      ? { code: 'too_big', message: `Needs room for ${ratedMW} MW. ${plot.name} has room for ${plot.maxRatedMW} MW.`, shortfallUSD: 0 }
      : shortfallUSD > 0 ? { code: 'too_expensive', message: `You need $${Math.ceil(shortfallUSD / 1e6)}M more.`, shortfallUSD } : null,
    siteText: site === 'good' ? 'Good match for this place.' : site === 'fair' ? 'It works here, but other places suit it better.' : 'This is a poor place for it.',
    consequences: site === 'good' ? [] : [
      { kind: 'price', title: 'Price', text: `$${Math.round(priceUSD / 1e6)}M instead of $${Math.round(base * (1 - cfg.difficulty.capitalSubsidy) / 1e6)}M` },
      ...(plot.nearHomes ? [{ kind: 'neighbours' as const, title: 'Neighbours', text: 'Residents will complain about noise and smoke.' }] : []),
    ],
    betterPlot: site === 'poor' ? { plotId: 'riverside-flats', name: 'Riverside Flats', reason: 'It has cooling water and is away from homes, but it can flood.' } : null,
  };
}

function forecast(hour: number): Forecast {
  const months = Array.from({ length: 24 }, (_, index) => {
    const winter = [0, 1, 2, 3, 4].includes(index % 12);
    const peakDemandMW = (winter ? 118 : 88) + index * 0.3;
    const dependableMW = index >= 2 && index <= 4 ? 112 : 140;
    return { startHour: YEAR + (273 + index * 30.4) * 24, peakDemandMW, dependableMW, shortMW: Math.max(0, peakDemandMW - dependableMW) };
  }).map((month) => ({ ...month, startHour: Math.round(month.startHour) }));
  return {
    months,
    events: [
      { hour: 2 * YEAR + 151 * 24, kind: 'dry', title: 'Dry season begins', text: 'Rivers bring 40% less water until November.' },
      { hour: 2 * YEAR + 334 * 24, kind: 'cold', title: 'Cold winter', text: 'Demand is about 8% higher than usual.' },
      { hour: hour + 4380, kind: 'opens', title: 'South Meadow solar farm opens', text: 'Adds 40 MW when the sun shines.' },
    ],
    reserve: { passed: false, worstShortMW: 6, worstHour: months[2].startHour },
  };
}

function record(startHour: number, hours: number, index: number): HistoryRecord {
  const demand = (82 + 14 * ((index % 6) - 2) / 3) * hours;
  const shortMWh = index === 7 ? 9 * hours : 0;
  return {
    startHour, hours, demandMWh: demand, servedMWh: demand - shortMWh, shortMWh, peakDemandMW: demand / hours + 12,
    bySource: { hydro: demand * 0.5, onshore_wind: demand * 0.15, legacy_coal: demand * 0.35 - shortMWh },
    batteryMWh: 60 + index % 5 * 20, reservoirMWh: 82_000 - index * 300, carbonUsedTonnes: 280_000 + index * hours * 25,
  };
}

function stationReport(snapshot: Snapshot, assetId: string): StationReport {
  const view = snapshot.stations.find((item) => item.id === assetId) ?? snapshot.stations[0];
  const tech = loadGameConfig().technologies[view.technologyId];
  return {
    station: view, fixedCostUSDPerYear: tech.fixedUSDPerMWYear * view.ratedMW, lastMonthCostUSD: 1_400_000, variableUSDPerMWh: tech.variableUSDPerMWh,
    co2TonnesPerHour: view.outputMW * tech.co2TonnesPerMWh, highestEmitter: tech.co2TonnesPerMWh > 0, yearShare: 0.25,
    closing: { costUSD: 5_000_000, worstShortMW: 45, worstHour: 2 * YEAR + 24, text: 'Winter evenings would be up to 45 MW short. Build about 45 MW of dependable supply first.' },
    mothball: { savesUSDPerYear: 4_300_000, restartDays: 30, worstShortMW: 45 },
  };
}

function answer(snapshot: Snapshot, query: Query): Answers[Query['type']] {
  const cfg = loadGameConfig();
  const { hour } = snapshot;
  switch (query.type) {
    case 'plotOptions': return { plot: snapshot.plots.find((plot) => plot.id === query.plotId) ?? snapshot.plots[0], options: BUILDABLE.map((id) => quote(snapshot, query.plotId, id, 1)) };
    case 'quote': return quote(snapshot, query.plotId, query.technologyId, query.units);
    case 'station': return stationReport(snapshot, query.assetId);
    case 'project': {
      const project = snapshot.projects.find((item) => item.id === query.projectId) ?? PROJECT;
      return { ...project, plotName: cfg.plots.find((plot) => plot.id === project.plotId)?.name ?? '', paidUSD: 38_600_000, refundUSD: 15_400_000 };
    }
    case 'forecast': return forecast(hour);
    case 'history': {
      const [count, hours, unit] = ({ day: [24, 1, 'hour'], month: [30, 24, 'day'], year: [12, 730, 'month'], all: [21, 730, 'month'] } as const)[query.range];
      return { range: query.range, unit, records: Array.from({ length: count }, (_, index) => record(hour - (count - index) * hours, hours, index)), totalUnservedMWh: 216, carbonBudgetTonnes: 2_100_000 };
    }
    case 'money': return {
      cashUSD: snapshot.cashUSD,
      nextFunding: { ...snapshot.nextFunding, reliabilityFactor: snapshot.nextFunding.amountUSD / snapshot.nextFunding.fullAmountUSD, text: snapshot.balance.shortMW > 0 ? 'Reduced by 3%, because 3% of demand was not met this quarter.' : 'Full amount: no shortages so far this quarter.' },
      period: {
        fromHour: hour - 90 * 24, toHour: hour, openingUSD: 29_100_000, closingUSD: 38_000_000,
        lines: [
          { key: 'funding', label: 'Government funding', amountUSD: 14_000_000, assetId: null },
          { key: 'run:coal-plant', label: 'Coal plant: fuel and upkeep', amountUSD: -3_400_000, assetId: 'coal-plant' },
          { key: 'run:dam', label: 'Dam: upkeep', amountUSD: -1_400_000, assetId: 'dam' },
          { key: 'run:a1', label: 'North Ridge wind farm: upkeep', amountUSD: -300_000, assetId: 'a1' },
          { key: 'building', label: 'Building', amountUSD: 0, assetId: null },
        ],
      },
      negative: null,
      savings: snapshot.savingsTarget ? { ...snapshot.savingsTarget, toGoUSD: 69_000_000, progress: 0.355, estimatedHour: hour + 16_800 } : null,
    };
    case 'carbon': return {
      budgetTonnes: 2_100_000, usedTonnes: 300_000, leftTonnes: 1_800_000, yearsLeft: 9,
      lastYear: [{ assetId: 'coal-plant', name: 'Coal plant', tonnes: 200_000 }, { assetId: 'dam', name: 'Dam', tonnes: 0 }, { assetId: 'a1', name: 'North Ridge wind farm', tonnes: 0 }],
      soFar: [0, 0.25, 0.5, 0.75, 1].map((part) => ({ hour: Math.round(hour * part), leftTonnes: 2_100_000 - 300_000 * part })),
      ifNothingChanges: [{ hour, leftTonnes: 1_800_000 }, { hour: hour + 9 * YEAR, leftTonnes: 0 }],
      advice: 'Cheapest way to cut it now: run coal less when wind and water can cover demand.',
    };
    case 'goals': return {
      goals: [
        { id: 'reliable', title: 'Keep the lights on', met: true, status: '100% of demand met', target: 'At least 99%' },
        { id: 'clean', title: 'Run clean', met: false, status: '0.31 tonnes of carbon per MWh', target: 'At most 0.01' },
        { id: 'carbon', title: 'Stay within the carbon budget', met: true, status: '86% left', target: 'Some left' },
        { id: 'money', title: 'Live within your means', met: true, status: 'Funding covers running costs', target: 'Funding covers running costs, cash not below zero' },
        { id: 'ready', title: 'Be ready for next year', met: false, status: 'Up to 10 MW short next December', target: 'No shortage expected' },
      ],
      monthsInARow: snapshot.goalsMonths, monthsNeeded: 12, reset: null, nextStep: "Replace the coal plant's 30 MW with cleaner supply.",
    };
    case 'results': {
      const won = snapshot.outcome?.kind !== 'lost';
      return {
        outcome: snapshot.outcome ?? { kind: 'won', hour }, headline: won ? 'You did it! The valley runs clean.' : 'The carbon budget is used up.',
        reason: won ? '12 months in a row with every goal met.' : 'Burning coal used the last of the 2.1 million tonnes.',
        carbonLeftShare: won ? 0.67 : 0, servedShare: 1, unservedMWh: 0, buildingUSD: 398_000_000, hours: hour,
        mixByYear: [1, 2, 3, 4, 5, 6].map((year) => ({ year, bySource: { onshore_wind: year * 60_000, hydro: 330_000, legacy_coal: Math.max(0, 260_000 - year * 50_000) } })),
        why: [{ title: 'You started early.', text: 'Your first wind farm opened before the dry season.' }, { title: 'You mixed your sources.', text: 'Wind helped in winter, water in summer.' }],
        tryNext: ['Start the dam sooner and save even more carbon.', 'Or win without a new dam. It can be done.'], seed: snapshot.seed,
      };
    }
  }
}

export type FakeClient = GameClient & { sent: Command[]; setSnapshot(next: Snapshot | null): void };

/** Always gives the same answers. Accepts every command and remembers it in `sent`, but does not act on it. */
export function createFakeClient(name: ExampleName = 'main'): FakeClient {
  let snapshot: Snapshot | null = name === 'start' ? null : EXAMPLES[name];
  const listeners = new Set<() => void>();
  const saves: SaveInfo[] = [
    { id: 'auto', name: 'Autosave', kind: 'auto', savedAt: Date.now() - 60_000, hour: EXAMPLE_HOUR, damaged: false },
    { id: 's1', name: 'Before the dam', kind: 'named', savedAt: Date.now() - 86_400_000, hour: YEAR + 183 * 24, damaged: false },
    { id: 's2', name: 'First try', kind: 'named', savedAt: Date.now() - 172_800_000, hour: 109 * 24, damaged: true },
  ];
  const set = (next: Snapshot | null) => { snapshot = next; listeners.forEach((listener) => listener()); };
  const client: FakeClient = {
    sent: [],
    setSnapshot: set,
    getSnapshot: () => snapshot,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    newGame: async () => set({ ...MAIN, speed: 0 }),
    send: async (command) => { client.sent.push(command); return { ok: true }; },
    ask: async (query) => answer(snapshot ?? MAIN, query) as never,
    setSpeed: (speed) => { if (snapshot) set({ ...snapshot, speed }); },
    // The example data is in English only.
    setLanguage: () => {},
    leave: async () => set(null),
    listSaves: async () => [...saves],
    save: async (label) => { saves.push({ id: `s${saves.length}`, name: label, kind: 'named', savedAt: Date.now(), hour: EXAMPLE_HOUR, damaged: false }); return { ok: true }; },
    load: async (id) => {
      if (saves.find((item) => item.id === id)?.damaged) return { ok: false, message: 'This saved game is damaged and cannot be opened. Your other games are not affected.' };
      set(MAIN);
      return { ok: true };
    },
    deleteSave: async (id) => { saves.splice(saves.findIndex((item) => item.id === id), 1); },
    exportGame: async () => ({ fileName: 'power-balance.json', text: '{}' }),
    importGame: async (text) => (text === '{}' ? { ok: true } : { ok: false, message: 'This file is not a Power Balance game.' }),
  };
  return client;
}
