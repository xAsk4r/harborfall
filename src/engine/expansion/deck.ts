import type { GameEvent, GameState, PlayerId } from '../types';
import { BOONS, BOON_HAND_LIMIT, type BoonDef, type BoonId } from './progressCards';
import type { Track } from './types';
import { X, withExp } from './util';

const BY_ID = Object.fromEntries(BOONS.map((b) => [b.id, b])) as Record<BoonId, BoonDef>;

export const deckOf = (card: BoonId): Track => BY_ID[card].deck;
export const isVpBoon = (card: BoonId): boolean => BY_ID[card].vp === 1;
export const isBoonId = (x: unknown): x is BoonId => typeof x === 'string' && x in BY_ID;

export const boonsOf = (s: GameState, p: PlayerId): readonly BoonId[] => X(s).boons[p] ?? [];

/** Off-turn players must shed a 5th card at once; the active player may keep it until end_turn. */
export const mustShed = (s: GameState, p: PlayerId): boolean =>
  p !== s.current && boonsOf(s, p).length > BOON_HAND_LIMIT;

const setHand = (s: GameState, p: PlayerId, hand: readonly BoonId[]): GameState =>
  withExp(s, { boons: X(s).boons.map((h, i) => (i === p ? hand : h)) });

export function addToHand(s: GameState, p: PlayerId, card: BoonId): GameState {
  return setHand(s, p, [...boonsOf(s, p), card]);
}

export function removeFromHand(s: GameState, p: PlayerId, card: BoonId): GameState {
  const hand = boonsOf(s, p);
  const i = hand.indexOf(card);
  return setHand(
    s,
    p,
    hand.filter((_, k) => k !== i),
  );
}

/** Played and discarded cards go under their deck (the top is the last element). */
export function toBottom(s: GameState, card: BoonId): GameState {
  const x = X(s);
  const track = deckOf(card);
  return withExp(s, { decks: { ...x.decks, [track]: [card, ...x.decks[track]] } });
}

/** Draws the top card of `track` for `p`; a VP card is revealed and kept face up. */
export function drawBoon(s: GameState, p: PlayerId, track: Track, events: GameEvent[]): GameState {
  const deck = X(s).decks[track];
  const card = deck[deck.length - 1];
  if (card === undefined) return s;
  const next = withExp(s, { decks: { ...X(s).decks, [track]: deck.slice(0, -1) } });
  if (isVpBoon(card)) {
    events.push({ type: 'boon_revealed', player: p, card });
    return withExp(next, { boonVp: X(next).boonVp.map((h, i) => (i === p ? [...h, card] : h)) });
  }
  events.push({ type: 'boon_drawn', player: p, track, card });
  return addToHand(next, p, card);
}

export const anyDeck = (s: GameState): boolean =>
  Object.values(X(s).decks).some((d) => d.length > 0);
