import { nextInt } from '../engine';
import type { BotRng } from './types';

export function createBotRng(seed: number): BotRng {
  let state = seed >>> 0;
  return {
    int(n) {
      let v: number;
      [v, state] = nextInt(state, n);
      return v;
    },
  };
}
