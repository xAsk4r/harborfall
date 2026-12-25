import { affords } from '../core';
import { pirateTargets, robberTargets } from '../sea/rules';
import { topologyFor } from '../topology';
import { RESOURCES, type Action, type GameState, type Hand, type PlayerId } from '../types';
import { choiceActor } from './choices';
import { exchangeRatio, improveBlock } from './improvements';
import { boonPlays } from './cards';
import { boonsOf } from './deck';
import { BOON_HAND_LIMIT } from './progressCards';
import { pillageable } from './raiders';
import {
  ACTIVATE_COST,
  COMMODITIES,
  KNIGHTS_PER_LEVEL,
  KNIGHT_COST,
  MAX_RAMPARTS,
  RAMPART_COST,
  TRACKS,
  type BoonTask,
  type Card,
  type CommodityHand,
  type GiveTask,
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
  knightSpot,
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

/** Everything cities and knights add to the main phase, progress cards apart. */
export function mainExtras(s: GameState, p: PlayerId): Action[] {
  const out: Action[] = [];
  const x = X(s);

  for (const track of TRACKS)
    if (improveBlock(s, p, track) === null) out.push({ type: 'improve', player: p, track });

  const mine = knightsOf(s, p);
  if (affords(s, p, KNIGHT_COST) && mine.filter((k) => k.level === 1).length < KNIGHTS_PER_LEVEL) {
    for (let v = 0; v < s.vertices.length; v++) {
      if (vertexEmpty(s, v) && knightSpot(s, p, v))
        out.push({ type: 'build_knight', player: p, vertex: v });
    }
  }
  for (const k of mine) {
    if (!k.active && affords(s, p, ACTIVATE_COST))
      out.push({ type: 'activate_knight', player: p, vertex: k.vertex });
    const next = k.level + 1;
    if (
      k.level < 3 &&
      !k.promoted &&
      affords(s, p, KNIGHT_COST) &&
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
      if (
        x.attacked &&
        (topologyFor(s.board).vertexHexes[k.vertex] as readonly number[]).includes(s.robber)
      ) {
        for (const hex of robberTargets(s))
          out.push({ type: 'chase_robber', player: p, from: k.vertex, hex });
      }
      if (
        x.attacked &&
        s.sea !== undefined &&
        (topologyFor(s.board).hexVertices[s.sea.pirate] as readonly number[]).includes(k.vertex)
      ) {
        for (const hex of pirateTargets(s))
          out.push({ type: 'chase_pirate', player: p, from: k.vertex, hex });
      }
    }
  }

  if (affords(s, p, RAMPART_COST) && rampartsOf(s, p) < MAX_RAMPARTS) {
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

const selections = (
  hand: Hand,
  comm: CommodityHand,
  count: number,
): { cards: Hand; commodities: CommodityHand }[] => discardChoices(hand, comm, count);

const NO_HAND: Hand = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };

function choiceActions(s: GameState, p: PlayerId): Action[] {
  const c = X(s).choice;
  if (c === null || choiceActor(s) !== p) return [];
  const handOf = (q: PlayerId): Hand => (s.players[q] as GameState['players'][number]).hand;
  const commOf = (q: PlayerId): CommodityHand => X(s).commodities[q] as CommodityHand;
  switch (c.kind) {
    case 'pillage':
      return pillageable(s, p).map((vertex) => ({
        type: 'pillage_city' as const,
        player: p,
        vertex,
      }));
    case 'academy':
      return RESOURCES.filter((r) => s.bank[r] > 0).map((resource) => ({
        type: 'academy_pick' as const,
        player: p,
        resource,
      }));
    case 'relocate':
      return c.options.map((vertex) => ({ type: 'relocate_knight' as const, player: p, vertex }));
    case 'capital':
      return c.options.map((vertex) => ({ type: 'place_capital' as const, player: p, vertex }));
    case 'surrender':
      return knightsOf(s, p).map((k) => ({
        type: 'surrender_knight' as const,
        player: p,
        vertex: k.vertex,
      }));
    case 'spy':
      return [...new Set(boonsOf(s, c.from))].map((card) => ({
        type: 'take_boon' as const,
        player: p,
        card,
      }));
    case 'take':
      return selections(handOf(c.from), commOf(c.from), c.count).map((sel) => ({
        type: 'take_cards' as const,
        player: p,
        ...sel,
      }));
    case 'give': {
      const t = c.queue[0] as GiveTask;
      return selections(t.commodityOnly ? NO_HAND : handOf(p), commOf(p), t.count).map((sel) => ({
        type: 'give_cards' as const,
        player: p,
        ...sel,
      }));
    }
    case 'boon': {
      const t = c.queue[0] as BoonTask;
      if (t.task === 'discard') return discardBoons(s, p);
      return TRACKS.filter((track) => X(s).decks[track].length > 0).map((track) => ({
        type: 'draw_boon' as const,
        player: p,
        track,
      }));
    }
  }
}

const discardBoons = (s: GameState, p: PlayerId): Action[] =>
  [...new Set(boonsOf(s, p))].map((card) => ({ type: 'discard_boon' as const, player: p, card }));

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
  if (s.phase === 'exp_choice') return choiceActions(s, p);
  if (s.phase === 'roll' && p === s.current) return [...base, ...boonPlays(s, p)];
  if (s.phase === 'main' && p === s.current) {
    const all = [...base, ...mainExtras(s, p), ...boonPlays(s, p)];
    // over the progress-card limit: play or discard before the turn may end
    if (boonsOf(s, p).length <= BOON_HAND_LIMIT) return all;
    return [...all.filter((a) => a.type !== 'end_turn'), ...discardBoons(s, p)];
  }
  return base;
}
