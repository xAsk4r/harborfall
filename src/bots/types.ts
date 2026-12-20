import type { Action, Hand, PlayerId, PlayerView, TradeOffer } from '../engine';

/** Seeded randomness for bots: same seed, same sequence. */
export interface BotRng {
  /** Uniform integer in [0, n). */
  int(n: number): number;
}

export type TradeResponse =
  | 'accept'
  | 'reject'
  /** Counter terms are written from the proposer's view, like `counter_trade`. */
  | { readonly counter: { readonly give: Hand; readonly want: Hand } };

/**
 * A bot only ever sees its redacted view. Harder levels are new implementations
 * (or the same one with different weights); the engine never changes.
 */
export interface Bot {
  /** Any phase except discard, steal and answering an offer (those have their own methods). */
  chooseAction(view: PlayerView, legal: readonly Action[], rng: BotRng): Action;
  /** `offer.give` is what the proposer gives you; `offer.want` is what they ask from you. */
  respondToTrade(view: PlayerView, offer: TradeOffer, rng: BotRng): TradeResponse;
  /** Exactly `count` cards out of your hand. */
  chooseDiscard(view: PlayerView, count: number, rng: BotRng): Hand;
  chooseVictim(view: PlayerView, victims: readonly PlayerId[], rng: BotRng): PlayerId;
}
