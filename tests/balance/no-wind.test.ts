import { describeWinner } from './claims';
import { noWind } from './strategies';

describeWinner(noWind('close'), ['onshore_wind', 'gas_cc', 'gas_peaker', 'coal', 'nuclear_smr']);
