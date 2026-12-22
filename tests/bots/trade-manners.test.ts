import { describe, expect, it } from 'vitest';
import { keepOffer } from '../../src/app/intent';
import { LEVELS } from '../../src/bots/levels';

describe('bot trade manners', () => {
  it('asks once per turn', () => {
    expect(LEVELS.normal.weights.maxOffersPerTurn).toBe(1);
    expect(LEVELS.hard.weights.maxOffersPerTurn).toBe(1);
  });
  it('turns a counter to another bot into a refusal, so an accepted offer survives', () => {
    const counter = {
      type: 'counter_trade',
      player: 2,
      give: { wood: 1, brick: 0, wool: 0, grain: 0, ore: 0 },
      want: { wood: 0, brick: 1, wool: 0, grain: 0, ore: 0 },
    } as const;
    expect(keepOffer(counter, 1, 0)).toEqual({ type: 'reject_trade', player: 2 });
    expect(keepOffer(counter, 0, 0)).toBe(counter);
  });
});
