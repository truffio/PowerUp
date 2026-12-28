import { describeWinner } from './claims';
import { damThenWind } from './strategies';

describeWinner(damThenWind('close'), ['solar', 'gas_cc', 'gas_peaker', 'coal', 'nuclear_smr']);
