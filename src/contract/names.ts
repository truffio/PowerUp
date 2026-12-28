/** Names of places and stations in the current language. The files in `config/` and saved games hold the English ones. */
import type { PlotConfig, TechnologyId } from './config';
import { currentLanguage, tr, wordTable } from './language';

/** Every place and level in `config/` needs an entry; a test checks it. */
export const FRENCH_PLOTS: Record<string, { name: string; note: string }> = {
  'north-ridge': { name: 'Crête Nord', note: 'Le meilleur vent de la vallée' },
  'east-ridge': { name: 'Crête Est', note: 'Bon vent, visible depuis la ville' },
  'river-gorge': { name: 'Gorge du Torrent', note: 'Le seul autre bon endroit pour un barrage' },
  'south-meadow': { name: 'Pré du Sud', note: 'Le meilleur ensoleillement' },
  'old-quarry': { name: 'Vieille Carrière', note: 'Sol ferme, déjà dégagé' },
  'riverside-flats': { name: 'Plaine Inondable', note: "De l'eau pour refroidir, mais des inondations" },
  'town-edge': { name: 'Bord de Ville', note: 'Près des maisons et du réseau électrique' },
  'forest-slope': { name: 'Versant Boisé', note: "En pente, boisé et difficile d'accès" },
};
export const FRENCH_SCENARIOS: Record<string, string> = { 'alpine-river-valley': 'La vallée alpine' };
export const FRENCH_LEVELS: Record<string, string> = { elementary: 'Primaire', secondary: 'Secondaire', college: 'Supérieur', university: 'Université' };

type Named = { id: string; name: string };
export const plotName = (plot: Named): string => tr(plot.name, FRENCH_PLOTS[plot.id]?.name ?? plot.name);
export const plotNote = (plot: Pick<PlotConfig, 'id' | 'note'>): string => tr(plot.note, FRENCH_PLOTS[plot.id]?.note ?? plot.note);
export const scenarioName = (id: string, name: string): string => tr(name, FRENCH_SCENARIOS[id] ?? name);
export const levelName = (level: { id: string; label: string }): string => tr(level.label, FRENCH_LEVELS[level.id] ?? level.label);

const FRENCH_LABELS: Record<TechnologyId, string> = {
  solar: 'Solaire photovoltaïque', onshore_wind: 'Éolien terrestre', offshore_wind: 'Éolien en mer', hydro: 'Barrage avec réservoir', gas_cc: 'Gaz à cycle combiné',
  gas_peaker: 'Gaz de pointe', nuclear_smr: 'Petit réacteur nucléaire', battery: 'Batterie', coal: 'Charbon neuf', legacy_coal: 'Ancien charbon',
};
export const technologyLabel = (tech: { id: TechnologyId; label: string }): string => tr(tech.label, FRENCH_LABELS[tech.id]);

const STATION_WORDS: Record<TechnologyId, string> = wordTable({
  solar: 'solar farm', onshore_wind: 'wind farm', offshore_wind: 'sea wind farm', hydro: 'dam', gas_cc: 'gas plant',
  gas_peaker: 'quick gas plant', nuclear_smr: 'nuclear plant', battery: 'battery', coal: 'coal plant', legacy_coal: 'coal plant',
}, {
  solar: 'parc solaire', onshore_wind: 'parc éolien', offshore_wind: 'parc éolien en mer', hydro: 'barrage', gas_cc: 'centrale au gaz',
  gas_peaker: 'centrale au gaz rapide', nuclear_smr: 'centrale nucléaire', battery: 'batterie', coal: 'centrale au charbon', legacy_coal: 'centrale au charbon',
});
/** What one station of this kind is called: `solar farm`, `parc solaire`. */
export const stationWord = (id: TechnologyId): string => STATION_WORDS[id];
/** `South Meadow solar farm`, `Parc solaire Pré du Sud`. */
export const stationName = (place: string, id: TechnologyId): string => tr(`${place} ${STATION_WORDS[id]}`, `${capital(STATION_WORDS[id])} ${place}`);
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

interface Station { name: string; plotId: string | null; technologyId: TechnologyId }
/** The name of a station or project. The saved name is in English; the French one follows from its kind and place. */
export function nameOf({ name, plotId, technologyId }: Station): string {
  if (currentLanguage() === 'en') return name;
  if (plotId === null) return capital(STATION_WORDS[technologyId]);
  const place = FRENCH_PLOTS[plotId]?.name;
  return place ? stationName(place, technologyId) : name;
}
const isFeminine = (id: TechnologyId): boolean => /^(centrale|batterie)/.test(STATION_WORDS[id]);
/** The name inside a sentence: `the coal plant`, `South Meadow solar farm`, `le parc solaire Pré du Sud`. */
export function inSentence(station: Station): string {
  const name = nameOf(station);
  if (currentLanguage() === 'en') return station.plotId === null ? `the ${name.toLowerCase()}` : name;
  return `${isFeminine(station.technologyId) ? 'la' : 'le'} ${name.charAt(0).toLowerCase()}${name.slice(1)}`;
}
