import { RESOURCES, type Action, type Hand } from '../engine';
import type { Bot } from './types';

const empty = (): Hand => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 });

/** Uniform over legal actions. Used as a weak baseline and for simulation. */
export function createRandomBot(): Bot {
  return {
    chooseAction(_view, legal, rng) {
      if (legal.length === 0) throw new Error('RandomBot: no legal actions');
      return legal[rng.int(legal.length)] as Action;
    },
    respondToTrade(view, offer, rng) {
      const can = RESOURCES.every((r) => view.me.hand[r] >= offer.want[r]);
      return can && rng.int(2) === 0 ? 'accept' : 'reject';
    },
    chooseDiscard(view, count, rng) {
      const out = empty();
      const left: Hand = { ...view.me.hand };
      for (let i = 0; i < count; i++) {
        const pool = RESOURCES.filter((r) => left[r] > 0);
        const r = pool[rng.int(pool.length)] as (typeof RESOURCES)[number];
        left[r]--;
        out[r]++;
      }
      return out;
    },
    chooseVictim(_view, victims, rng) {
      return victims[rng.int(victims.length)] as (typeof victims)[number];
    },
  };
}
