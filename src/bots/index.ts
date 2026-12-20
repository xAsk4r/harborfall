import { nextInt, type Action, type PlayerView } from '../engine';

/** A bot sees only its redacted view plus the legal actions, and returns one of them. */
export interface Bot {
  choose(view: PlayerView, legal: readonly Action[]): Action;
}

/** Simulation-only bot: uniform over legal actions, seeded so runs reproduce. */
export function createRandomBot(seed: number): Bot {
  let rng = seed >>> 0;
  return {
    choose(_view, legal) {
      if (legal.length === 0) throw new Error('RandomBot: no legal actions');
      let i: number;
      [i, rng] = nextInt(rng, legal.length);
      return legal[i] as Action;
    },
  };
}
