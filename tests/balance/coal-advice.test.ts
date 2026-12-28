import { describeWinner } from './claims';
import { noWind } from './strategies';

// With coal kept as a backup, this plan wins only half of its games. Following the goals screen must be enough.
describeWinner(noWind('advice'), ['onshore_wind', 'gas_cc', 'gas_peaker', 'coal', 'nuclear_smr']);
