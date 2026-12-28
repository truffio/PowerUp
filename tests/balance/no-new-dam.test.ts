import { describeWinner } from './claims';
import { noNewDam } from './strategies';

describeWinner(noNewDam(), ['hydro', 'gas_cc', 'gas_peaker', 'coal', 'nuclear_smr']);
