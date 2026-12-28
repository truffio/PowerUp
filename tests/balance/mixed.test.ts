import { describeWinner } from './claims';
import { mixed } from './strategies';

describeWinner(mixed(), ['gas_cc', 'gas_peaker', 'coal', 'nuclear_smr']);
