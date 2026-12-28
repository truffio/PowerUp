import { describe, expect, it } from 'vitest';
import { moneyPair } from '../../../src/sim/rules/words';

describe('two amounts that differ', () => {
  it('never look the same', () => {
    expect(moneyPair(14_040_000, 14_400_000)).toEqual(['$14M', '$14.4M']);
    expect(moneyPair(14_010_000, 14_020_000)).toEqual(['$14.01M', '$14.02M']);
    expect(moneyPair(14_400_100, 14_400_200)).toEqual(['$14,400,100', '$14,400,200']);
    expect(moneyPair(10e6, 14e6)).toEqual(['$10M', '$14M']);
  });
});
