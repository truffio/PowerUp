import { loadGameConfig } from '../../contract/config';
import { tr } from '../../contract/language';
import { mw, mwh, percent } from '../common';
import { frenchEntries } from './entriesFrench';

export interface Entry {
  id: string;
  title: string;
  /** Short paragraphs. The first says what it is; one of them compares it with everyday life. */
  text: string[];
  /** Places it can be shown, best first: a plot or station ID, or `town`. */
  places?: string[];
}

interface Words { id: string; title: string; text: string[]; places?: string[] }
const config = loadGameConfig();
const battery = config.technologies.battery;
const hours = Math.round(battery.energyMWhPerUnit / battery.unitMW);

const english = (): Words[] => [
  { id: 'power-energy', title: 'MW and MWh', places: ['town'], text: [
    'MW is how fast electricity flows, like water from a tap. MWh is how much you used, like water in a bucket.',
    `A ${mw(battery.unitMW)} battery holding ${mwh(battery.energyMWhPerUnit)} can run at full power for a bit under ${hours} hours.`,
  ] },
  { id: 'demand', title: 'Demand', places: ['town'], text: [
    'Demand is how much power the town wants right now. It changes with the time of day and the season.',
    'It is like a kitchen at dinner time: everyone wants something at once.',
  ] },
  { id: 'dependable', title: 'Dependable supply', places: ['coal-plant', 'dam'], text: [
    'Dependable supply is power you can count on when the town needs it most, even on a dark, still evening.',
    'It is like a friend who always turns up, not only on sunny days.',
  ] },
  { id: 'output', title: 'Installed and actual output', places: ['north-ridge'], text: [
    'Installed power is the most a station could make. Actual output is what it is making now.',
    'A bicycle can go fast, but how fast it goes right now depends on the hill and your legs.',
  ] },
  { id: 'carbon-budget', title: 'Carbon budget', places: ['coal-plant'], text: [
    'The carbon budget is all the carbon dioxide you may release in the whole game. If it runs out, the game is lost.',
    'It is like pocket money that is never topped up.',
  ] },
  { id: 'co2', title: 'CO₂ (carbon dioxide)', places: ['coal-plant'], text: [
    'CO₂ is a gas that comes from burning coal and gas. Too much of it warms the Earth.',
    'It builds up like water in a bath with the plug in: it does not drain away quickly.',
  ] },
  { id: 'funding', title: 'Government funding', text: [
    'The government pays you every three months. If the town went without power, you get less.',
    'It is like an allowance that depends on doing your job.',
  ] },
  { id: 'subsidy', title: 'Subsidy', text: [
    `A subsidy is help with a price. At this level the government pays ${percent(config.difficulty.capitalSubsidy)} of what a new station costs. This is a game simplification.`,
    'It is like a grown-up paying part of the price of a bike.',
  ] },
  { id: 'battery', title: 'Battery', places: ['town-edge'], text: [
    'A battery stores spare electricity and gives it back later. It does not make any new power, and a little is lost on the way.',
    'It is like a water bottle: handy, but it runs out and needs filling again.',
  ] },
  { id: 'reservoir', title: 'Reservoir', places: ['dam'], text: [
    'The reservoir is the lake behind the dam. The dam makes power by letting that water through. Rain and melting snow fill it again.',
    'It is like a savings jar of water. Spend it faster than it fills and it gets low.',
  ] },
  { id: 'dry-season', title: 'Dry season', places: ['dam'], text: [
    'In a dry season the rivers bring less water, so the dam has less to use.',
    'It is like a water butt in a summer without rain.',
  ] },
  { id: 'mothball', title: 'Mothball (pause)', places: ['coal-plant'], text: [
    `To mothball a station is to pause it. It costs less while paused and needs about ${config.rules.mothball.reactivationDays} days to start again.`,
    'It is like putting a bike in the shed for winter: you can get it out again, but not instantly.',
  ] },
  { id: 'closing', title: 'Closing', places: ['coal-plant'], text: [
    'Closing a station ends it for good. It costs money, and you cannot open it again.',
    'It is like knocking down a shed: to have one again you must build a new one.',
  ] },
  { id: 'shortage', title: 'Shortage', places: ['town'], text: [
    'A shortage is when the town wants more power than you can supply. Part of the town goes dark and the top bar says how much is missing.',
    'It is like having fewer slices of cake than guests.',
  ] },
  { id: 'forecast', title: 'Forecast', text: [
    'A forecast is a careful guess about the months ahead. It can tell you about a shortage before it happens.',
    'It is like a weather report: useful for planning, but not a promise.',
  ] },
  { id: 'surplus', title: 'Surplus', places: ['town'], text: [
    'Surplus is power you could make but nobody needs right now. A battery can save some. The rest is not used.',
    'It is like cooking more dinner than the family can eat.',
  ] },
  { id: 'site-rating', title: 'Site rating', places: ['south-meadow'], text: [
    'Each plot is rated Good (★★★), Fair (★★) or Poor (★) for each kind of station. A worse site costs more and takes longer.',
    'You can grow a sunflower in the shade, but it does much better in the sun.',
  ] },
  { id: 'building-time', title: 'Building time', text: [
    'New stations are not ready at once. They help only when they open, so start before you need them.',
    'It is like planting a tree: plant early to have shade later. The game makes building quicker than in real life.',
  ] },
  { id: 'solar', title: 'Solar', places: ['south-meadow'], text: [
    'Solar panels turn sunlight into electricity. They make nothing at night and less in winter. They release no CO₂ while working.',
    'Like a solar garden lamp, they need the sun.',
  ] },
  { id: 'onshore_wind', title: 'Wind', places: ['north-ridge'], text: [
    'Wind turbines turn moving air into electricity. They stop when it is calm. They release no CO₂ while working.',
    'Like a kite, they need a breeze.',
  ] },
  { id: 'hydro', title: 'Dam (water power)', places: ['dam', 'river-gorge'], text: [
    'A dam lets water through a turbine to make power when you need it, as long as there is water. It takes a long time to build.',
    'It is like a water wheel with a big tank above it.',
  ] },
  { id: 'gas_cc', title: 'Gas', places: ['riverside-flats'], text: [
    'A gas station burns gas to make power when you ask. It releases CO₂, less than coal, and you pay for fuel.',
    'It is like a gas cooker: on when you want it, as long as you pay for gas.',
  ] },
  { id: 'gas_peaker', title: 'Quick gas', places: ['old-quarry'], text: [
    'A smaller gas station that starts fast, for busy hours. Its fuel costs more for each MWh and it releases more CO₂ than the bigger gas station.',
    'It is like a taxi: quick to call, costly to use all day.',
  ] },
  { id: 'nuclear_smr', title: 'Nuclear', places: ['riverside-flats'], text: [
    'A nuclear station makes heat by splitting atoms. It makes steady power with no CO₂ while working, but costs a lot and takes a long time to build.',
    'It is like a very big, very steady stove that is slow to set up.',
  ] },
  { id: 'coal', title: 'New coal', places: ['old-quarry'], text: [
    'A new coal station burns coal for steady power. It releases a lot of CO₂.',
    'It is like a coal fire: steady and warm, but smoky.',
  ] },
  { id: 'legacy_coal', title: 'Old coal plant', places: ['coal-plant'], text: [
    'The coal plant was here when you arrived. It is dependable, but it releases the most CO₂ for each MWh.',
    'It is like an old car: it still goes, but it uses more fuel and smokes more.',
  ] },
];

/** Titles and texts are looked up each time, so they follow the language. */
export const ENTRIES: readonly Entry[] = english().map(({ id, places }) => {
  const own = () => english().find((entry) => entry.id === id)!;
  return {
    id, places,
    get title() { return tr(own().title, frenchEntries()[id][0]); },
    get text() { return own().text.map((line, index) => tr(line, frenchEntries()[id][index + 1])); },
  };
});
