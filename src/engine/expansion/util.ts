import { topologyFor } from '../topology';
import { nextInt } from '../rng';
import { handTotal } from '../state';
import { touchesRoute } from '../sea/rules';
import {
  RESOURCES,
  type GameEvent,
  type GameMode,
  type GameState,
  type Hand,
  type PlayerId,
  type Resource,
} from '../types';
import {
  COMMODITIES,
  HAND_LIMIT,
  RAMPART_BONUS,
  type Card,
  type Commodity,
  type CommodityHand,
  type ExpansionState,
  type Knight,
} from './types';

export const modeOf = (s: GameState): GameMode => s.mode ?? 'base';
export const isExpansion = (s: GameState): boolean => modeOf(s) === 'expansion' && !!s.exp;

/** The expansion state; throws when called on a base game (a programming error). */
export function X(s: GameState): ExpansionState {
  if (s.mode !== 'expansion' || !s.exp) throw new Error('not an expansion game');
  return s.exp;
}

export function withExp(s: GameState, patch: Partial<ExpansionState>): GameState {
  return { ...s, exp: { ...X(s), ...patch } };
}

export const isCommodity = (c: Card): c is Commodity =>
  (COMMODITIES as readonly string[]).includes(c);
export const isResource = (c: Card): c is Resource => !isCommodity(c);

export const emptyCommodities = (): CommodityHand => ({ fabric: 0, ingot: 0, scroll: 0 });
export const commodityTotal = (h: CommodityHand): number =>
  COMMODITIES.reduce((n, c) => n + h[c], 0);

/** Resource plus commodity cards held (what counts toward the hand limit). */
export function cardCount(s: GameState, p: PlayerId): number {
  const own = handTotal((s.players[p] as GameState['players'][number]).hand);
  return isExpansion(s) ? own + commodityTotal(X(s).commodities[p] as CommodityHand) : own;
}

export const knightAt = (s: GameState, v: number): Knight | null =>
  isExpansion(s) ? (X(s).knights.find((k) => k.vertex === v) ?? null) : null;

export const knightsOf = (s: GameState, p: PlayerId): Knight[] =>
  X(s).knights.filter((k) => k.owner === p);

export const rampartsOf = (s: GameState, p: PlayerId): number =>
  X(s).ramparts.filter((v) => s.vertices[v]?.owner === p).length;

/** Cards a player may hold when a 7 is rolled before they must discard. */
export const handLimit = (s: GameState, p: PlayerId): number =>
  HAND_LIMIT + RAMPART_BONUS * rampartsOf(s, p);

/** No building and no knight on the intersection. */
export const vertexEmpty = (s: GameState, v: number): boolean =>
  s.vertices[v] === null && knightAt(s, v) === null;

const foreignPiece = (s: GameState, v: number, p: PlayerId): boolean => {
  const b = s.vertices[v];
  if (b !== null && b !== undefined && b.owner !== p) return true;
  const k = knightAt(s, v);
  return k !== null && k.owner !== p;
};

/**
 * Intersections reachable from `from` along `owner`'s roads. A walk may pass through empty
 * intersections and the owner's own pieces, but stops at (and may end on) a foreign piece.
 */
export function reachable(s: GameState, owner: PlayerId, from: number): Set<number> {
  const seen = new Set<number>([from]);
  // with the sea module ships carry knights too; `last` keeps roads and ships apart
  const walked = new Set<string>();
  const queue: { v: number; last: 'road' | 'ship' | null }[] = [{ v: from, last: null }];
  while (queue.length > 0) {
    const { v, last } = queue.shift() as (typeof queue)[number];
    for (const e of topologyFor(s.board).vertexEdges[v] as readonly number[]) {
      const type = s.edges[e] === owner ? 'road' : s.sea?.ships[e] === owner ? 'ship' : null;
      if (type === null) continue;
      if (last !== null && type !== last && s.vertices[v]?.owner !== owner) continue;
      const [a, b] = topologyFor(s.board).edgeVertices[e] as readonly [number, number];
      const w = a === v ? b : a;
      if (walked.has(`${w},${type}`)) continue;
      walked.add(`${w},${type}`);
      seen.add(w);
      if (!foreignPiece(s, w, owner)) queue.push({ v: w, last: type });
    }
  }
  seen.delete(from);
  return seen;
}

/** A knight may be recruited here: next to an own road or ship, on a corner with land. */
export const knightSpot = (s: GameState, p: PlayerId, v: number): boolean =>
  touchesRoute(s, p, v) &&
  (s.sea === undefined ||
    (topologyFor(s.board).vertexHexes[v] as readonly number[]).some(
      (h) => s.board.hexes[h]?.terrain !== 'sea',
    ));

/** Every empty intersection where a new knight of the player may stand. */
export const knightSpots = (s: GameState, p: PlayerId): number[] =>
  s.vertices.flatMap((_, v) => (vertexEmpty(s, v) && knightSpot(s, p, v) ? [v] : []));

export const handOf = (s: GameState, p: PlayerId): Hand =>
  (s.players[p] as GameState['players'][number]).hand;
export const countCard = (s: GameState, p: PlayerId, c: Card): number =>
  isCommodity(c) ? (X(s).commodities[p] as CommodityHand)[c] : handOf(s, p)[c];
export const allCards: readonly Card[] = [...RESOURCES, ...COMMODITIES];

/**
 * Moves `n` cards of one kind from the bank to a player (negative: from the player to the bank).
 * At a table the players do.
 */
export function moveCard(s: GameState, p: PlayerId, card: Card, n: number): GameState {
  if (s.table !== undefined) return s;
  if (isCommodity(card)) {
    const x = X(s);
    return {
      ...s,
      exp: {
        ...x,
        commodities: x.commodities.map((h, i) => (i === p ? { ...h, [card]: h[card] + n } : h)),
        commodityBank: { ...x.commodityBank, [card]: x.commodityBank[card] - n },
      },
    };
  }
  return {
    ...s,
    bank: { ...s.bank, [card]: s.bank[card] - n },
    players: s.players.map((pl, i) =>
      i === p ? { ...pl, hand: { ...pl.hand, [card]: pl.hand[card] + n } } : pl,
    ),
  };
}

export const bankCount = (s: GameState, c: Card): number =>
  isCommodity(c) ? X(s).commodityBank[c] : s.bank[c];

/** Takes one random card (resource or commodity) from `victim` and gives it to `thief`. */
export function stealOne(
  s: GameState,
  thief: PlayerId,
  victim: PlayerId,
  events: GameEvent[],
): GameState {
  const [pick, rng] = nextInt(s.rng, cardCount(s, victim));
  const hand = handOf(s, victim);
  const comm = X(s).commodities[victim] as CommodityHand;
  const pool: Card[] = [];
  for (const r of RESOURCES) pool.push(...Array<Card>(hand[r]).fill(r));
  for (const c of COMMODITIES) pool.push(...Array<Card>(comm[c]).fill(c));
  const taken = pool[pick] as Card;
  // the card goes from the victim to the thief, not through the bank
  const next = moveCard(moveCard({ ...s, rng }, victim, taken, -1), thief, taken, 1);
  events.push(
    isCommodity(taken)
      ? { type: 'commodity_stolen', thief, victim, commodity: taken }
      : { type: 'card_stolen', thief, victim, resource: taken },
  );
  return next;
}
