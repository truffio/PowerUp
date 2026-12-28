import { describeWinner } from './claims';
import { windThenDam } from './strategies';

describeWinner(windThenDam(), ['solar', 'battery', 'gas_cc', 'gas_peaker', 'coal', 'nuclear_smr']);
