import type { Snapshot } from '../../contract/snapshot';
import { tr } from '../../contract/language';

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
  { id: 'dry-season', entryId: 'dry-season', get text() { return tr('A dry season is coming. The dam will get less water, so it helps to get ready early.', "Une saison sèche arrive. Le barrage recevra moins d'eau : mieux vaut se préparer tôt."); },
    applies: (s) => s.weather.dry || s.alerts.some((alert) => alert.kind === 'dry-season') },
  { id: 'carbon-half', entryId: 'carbon-budget', get text() { return tr('Half of your carbon budget is used. It never comes back.', 'La moitié de votre budget carbone est utilisée. Elle ne revient jamais.'); },
    applies: (s) => s.carbon.leftTonnes <= s.carbon.budgetTonnes / 2 },
  { id: 'reservoir', entryId: 'reservoir', get text() { return tr('The water behind the dam is going down. The dam is using more than the river brings.', "L'eau derrière le barrage baisse. Le barrage en utilise plus que la rivière n'en apporte."); },
    applies: (s) => s.stations.some((item) => item.reservoir?.trend === 'falling') },
  { id: 'night-solar', entryId: 'solar', get text() { return tr('It is night, so your solar panels make nothing. Something else must power the town.', "C'est la nuit, donc vos panneaux solaires ne produisent rien. Autre chose doit alimenter la ville."); },
    applies: (s) => s.weather.daylight < 0.1 && owns(s, 'solar') },
  { id: 'battery', entryId: 'power-energy', get text() { return tr('Your battery has two sizes: how fast it can give power (MW) and how much it holds (MWh).', "Votre batterie a deux tailles : la vitesse à laquelle elle donne l'électricité (MW) et la quantité qu'elle contient (MWh)."); },
    applies: (s) => owns(s, 'battery') },
  { id: 'surplus', entryId: 'surplus', get text() { return tr('You are making more power than the town can use. A battery could save some.', "Vous produisez plus d'électricité que la ville ne peut en utiliser. Une batterie pourrait en garder."); },
    applies: (s) => s.balance.surplusMW >= 1 },
  { id: 'building', entryId: 'building-time', get text() { return tr('Building takes time. Your project helps only once it has opened.', "Construire prend du temps. Votre projet aide seulement après sa mise en service."); },
    applies: (s) => s.projects.length > 0 },
  { id: 'funding', entryId: 'funding', get text() { return tr('Government money has arrived. It comes every three months.', "L'argent de l'État est arrivé. Il arrive tous les trois mois."); },
    applies: (_s, funded) => funded },
];
