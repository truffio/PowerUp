import type { Snapshot } from '../../contract/snapshot';

export interface Tip {
  id: string;
  entryId: string;
  text: string;
  /** `funded` is true once a funding payment has arrived while we were watching. */
  applies(snapshot: Snapshot, funded: boolean): boolean;
}

const owns = (snapshot: Snapshot, technologyId: string): boolean => snapshot.stations.some((item) => item.technologyId === technologyId && item.status === 'operating');

/** Most urgent first. */
export const TIPS: readonly Tip[] = [
  { id: 'dry-season', entryId: 'dry-season', text: 'A dry season is coming. The dam will get less water, so it helps to get ready early.',
    applies: (s) => s.weather.dry || s.alerts.some((alert) => alert.kind === 'dry-season') },
  { id: 'carbon-half', entryId: 'carbon-budget', text: 'Half of your carbon budget is used. It never comes back.',
    applies: (s) => s.carbon.leftTonnes <= s.carbon.budgetTonnes / 2 },
  { id: 'reservoir', entryId: 'reservoir', text: 'The water behind the dam is going down. The dam is using more than the river brings.',
    applies: (s) => s.stations.some((item) => item.reservoir?.trend === 'falling') },
  { id: 'night-solar', entryId: 'solar', text: 'It is night, so your solar panels make nothing. Something else must power the town.',
    applies: (s) => s.weather.daylight < 0.1 && owns(s, 'solar') },
  { id: 'battery', entryId: 'power-energy', text: 'Your battery has two sizes: how fast it can give power (MW) and how much it holds (MWh).',
    applies: (s) => owns(s, 'battery') },
  { id: 'surplus', entryId: 'surplus', text: 'You are making more power than the town can use. A battery could save some.',
    applies: (s) => s.balance.surplusMW >= 1 },
  { id: 'building', entryId: 'building-time', text: 'Building takes time. Your project helps only once it has opened.',
    applies: (s) => s.projects.length > 0 },
  { id: 'funding', entryId: 'funding', text: 'Government money has arrived. It comes every three months.',
    applies: (_s, funded) => funded },
];
