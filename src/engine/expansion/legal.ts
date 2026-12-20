import { canPay } from '../core';
import { TOPOLOGY, VERTEX_COUNT } from '../topology';
import { RESOURCES, type Action, type GameState, type Hand, type PlayerId } from '../types';
import { choiceActor } from './choices';
import { cityCount, exchangeRatio } from './improvements';
import { pillageable } from './raiders';
import {
  ACTIVATE_COST,
  COMMODITIES,
  KNIGHTS_PER_LEVEL,
  KNIGHT_COST,
  MAX_IMPROVEMENT,
  MAX_RAMPARTS,
  RAMPART_COST,
  TRACKS,
  TRACK_COMMODITY,
  type Card,
  type CommodityHand,
} from './types';
import {
  X,
  bankCount,
  countCard,
  knightsOf,
  rampartsOf,
  reachable,
  vertexEmpty,
  knightAt,
} from './util';

/** All (resource, commodity) selections of exactly `count` cards the player could give up. */
function discardChoices(
  hand: Hand,
  comm: CommodityHand,
  count: number,
): { cards: Hand; commodities: CommodityHand }[] {
  const out: { cards: Hand; commodities: CommodityHand }[] = [];
  const kinds: Card[] = [...RESOURCES, ...COMMODITIES];
  const have = (c: Card): number =>
    COMMODITIES.includes(c as never) ? comm[c as keyof CommodityHand] : hand[c as keyof Hand];
  const cards: Hand = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
  const commodities: CommodityHand = { fabric: 0, ingot: 0, scroll: 0 };
  const rec = (i: number, left: number): void => {
    const kind = kinds[i];
    if (kind === undefined) {
      if (left === 0) out.push({ cards: { ...cards }, commodities: { ...commodities } });
      return;
    }
    const isCom = COMMODITIES.includes(kind as never);
    for (let n = Math.min(have(kind), left); n >= 0; n--) {
      if (isCom) commodities[kind as keyof CommodityHand] = n;
      else cards[kind as keyof Hand] = n;
      rec(i + 1, left - n);
    }
    if (isCom) commodities[kind as keyof CommodityHand] = 0;
    else cards[kind as keyof Hand] = 0;
  };
  rec(0, count);
  return out;
}

function mainExtras(s: GameState, p: PlayerId): Action[] {
  const out: Action[] = [];
  const me = s.players[p] as GameState['players'][number];
  const x = X(s);

  if (cityCount(s, p) > 0) {
    for (const track of TRACKS) {
      const level = x.improvements[p]?.[track] ?? 0;
      if (level < MAX_IMPROVEMENT && countCard(s, p, TRACK_COMMODITY[track]) >= level + 1)
        out.push({ type: 'improve', player: p, track });
    }
  }

  const mine = knightsOf(s, p);
  if (
    canPay(me.hand, KNIGHT_COST) &&
    mine.filter((k) => k.level === 1).length < KNIGHTS_PER_LEVEL
  ) {
    for (let v = 0; v < VERTEX_COUNT; v++) {
      if (
        vertexEmpty(s, v) &&
        (TOPOLOGY.vertexEdges[v] as readonly number[]).some((e) => s.edges[e] === p)
      )
        out.push({ type: 'build_knight', player: p, vertex: v });
    }
  }
  for (const k of mine) {
    if (!k.active && canPay(me.hand, ACTIVATE_COST))
      out.push({ type: 'activate_knight', player: p, vertex: k.vertex });
    const next = k.level + 1;
    if (
      k.level < 3 &&
      !k.promoted &&
      canPay(me.hand, KNIGHT_COST) &&
      mine.filter((o) => o.level === next).length < KNIGHTS_PER_LEVEL &&
      (next < 3 || (x.improvements[p]?.council ?? 0) >= 3)
    )
      out.push({ type: 'promote_knight', player: p, vertex: k.vertex });
    if (k.active && !k.locked) {
      for (const to of reachable(s, p, k.vertex)) {
        if (s.vertices[to] !== null) continue;
        const foe = knightAt(s, to);
        if (foe === null || (foe.owner !== p && foe.level < k.level))
          out.push({ type: 'move_knight', player: p, from: k.vertex, to });
      }
      if (x.attacked && (TOPOLOGY.vertexHexes[k.vertex] as readonly number[]).includes(s.robber)) {
        for (let hex = 0; hex < s.board.hexes.length; hex++)
          if (hex !== s.robber) out.push({ type: 'chase_robber', player: p, from: k.vertex, hex });
      }
    }
  }

  if (canPay(me.hand, RAMPART_COST) && rampartsOf(s, p) < MAX_RAMPARTS) {
    for (const [v, b] of s.vertices.entries()) {
      if (b !== null && b.owner === p && b.kind === 'city' && !x.ramparts.includes(v))
        out.push({ type: 'build_rampart', player: p, vertex: v });
    }
  }

  const cards: Card[] = [...RESOURCES, ...COMMODITIES];
  for (const give of cards) {
    const involvesCommodity = COMMODITIES.includes(give as never);
    if (countCard(s, p, give) < exchangeRatio(s, p, give)) continue;
    for (const receive of cards) {
      if (receive === give || bankCount(s, receive) < 1) continue;
      if (involvesCommodity || COMMODITIES.includes(receive as never))
        out.push({ type: 'exchange', player: p, give, receive });
    }
  }
  return out;
}

/** Expansion adjustments on top of the base legal list (never called for base games). */
export function expansionLegal(s: GameState, p: PlayerId, base: Action[]): Action[] {
  if (s.phase === 'game_over') return base;
  if (s.phase === 'discard') {
    const owes = s.discardsOwed[p] ?? 0;
    if (owes <= 0) return [];
    const hand = (s.players[p] as GameState['players'][number]).hand;
    const comm = X(s).commodities[p] as CommodityHand;
    return discardChoices(hand, comm, owes).map(({ cards, commodities }) => ({
      type: 'discard' as const,
      player: p,
      cards,
      commodities,
    }));
  }
  if (s.phase === 'exp_choice') {
    const c = X(s).choice;
    if (c === null || choiceActor(s) !== p) return [];
    if (c.kind === 'pillage')
      return pillageable(s, p).map((vertex) => ({
        type: 'pillage_city' as const,
        player: p,
        vertex,
      }));
    if (c.kind === 'academy')
      return RESOURCES.filter((r) => s.bank[r] > 0).map((resource) => ({
        type: 'academy_pick' as const,
        player: p,
        resource,
      }));
    return c.options.map((vertex) => ({ type: 'relocate_knight' as const, player: p, vertex }));
  }
  if (s.phase === 'main' && p === s.current) return [...base, ...mainExtras(s, p)];
  return base;
}
