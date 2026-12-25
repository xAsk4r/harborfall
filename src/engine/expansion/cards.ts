import { updateLongestRoad } from '../awards';
import { anyFreeSpot, anyRoadSpot } from '../build';
import {
  isHidden,
  isSeaHex,
  pirateTargets,
  shipVictims,
  shipsLeft,
  touchesRoute,
  withSea,
} from '../sea/rules';
import { changePhase, stealVictims, type StepResult } from '../core';
import { topologyFor } from '../topology';
import { TERRAIN_RESOURCE, setAt, turnOrder, victoryPoints } from '../state';
import {
  RESOURCES,
  type Action,
  type BoonPlay,
  type ErrorCode,
  type GameEvent,
  type GameState,
  type Hand,
  type PlayerId,
  type Resource,
  type Terrain,
} from '../types';
import { rollExpansion } from './dice';
import { boonsOf, removeFromHand, toBottom } from './deck';
import { displace, promoteFree } from './knights';
import { BOONS, type BoonId } from './progressCards';
import { isHandCard } from '../table/types';
import { COMMODITIES, MAX_RAMPARTS, type Card, type Choice, type CommodityHand } from './types';
import {
  X,
  allCards,
  cardCount,
  commodityTotal,
  countCard,
  knightAt,
  knightsOf,
  moveCard,
  rampartsOf,
  stealOne,
  withExp,
} from './util';

type Play = Extract<Action, { type: 'play_boon' }>;
type Err = { readonly error: { readonly code: ErrorCode; readonly message: string } };
type Eff = GameState | Err;

const no = (message: string, code: ErrorCode = 'EXPANSION_RULE'): Err => ({
  error: { code, message },
});
const isErr = (r: Eff): r is Err => 'error' in r;

/** Number tokens Star Chart may never move. */
const FIXED_TOKENS: readonly number[] = [2, 12, 6, 8];

const others = (s: GameState, p: PlayerId): PlayerId[] => turnOrder(s, p).filter((o) => o !== p);

export const touchesMine = (s: GameState, p: PlayerId, hex: number): boolean =>
  (topologyFor(s.board).hexVertices[hex] as readonly number[]).some(
    (v) => s.vertices[v]?.owner === p,
  );

/** Moves `n` cards of one kind straight from one player to another. */
const transfer = (s: GameState, from: PlayerId, to: PlayerId, card: Card, n: number): GameState =>
  moveCard(moveCard(s, from, card, -n), to, card, n);

/** Canal Works / Deep Shaft: 2 of the resource per matching hex next to the player's buildings. */
function harvest(s: GameState, p: PlayerId, terrain: Terrain, events: GameEvent[]): Eff {
  const res = TERRAIN_RESOURCE[terrain] as Resource;
  const hexes = s.board.hexes.filter((h, i) => h.terrain === terrain && touchesMine(s, p, i));
  const amount = Math.min(2 * hexes.length, s.bank[res]);
  if (amount === 0) return no('no matching hex next to your buildings, or the bank is empty');
  const resources: Hand = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0, [res]: amount };
  events.push({ type: 'resources_gained', player: p, resources });
  return moveCard(s, p, res, amount);
}

/** Tax Collector: one card from every victim, by hand at a table. */
function takeFromEach(
  s: GameState,
  p: PlayerId,
  victims: readonly PlayerId[],
  events: GameEvent[],
): GameState {
  if (s.table === undefined) return victims.reduce((n, v) => stealOne(n, p, v, events), s);
  if (victims.length > 0) events.push({ type: 'rob_due', player: p, victims, each: true });
  return s;
}

/** Opens a prompt that others answer before play returns to the main phase. */
const prompt = (s: GameState, choice: Choice, ev: GameEvent[]): GameState =>
  changePhase(withExp(s, { choice, resume: 'main' }), 'exp_choice', ev);

/** An open road: at one of its ends its owner has no other road, building or knight. */
function openRoad(s: GameState, e: number): boolean {
  const owner = s.edges[e];
  if (owner === null || owner === undefined) return false;
  return (topologyFor(s.board).edgeVertices[e] as readonly number[]).some(
    (v) =>
      s.vertices[v]?.owner !== owner &&
      knightAt(s, v)?.owner !== owner &&
      !(topologyFor(s.board).vertexEdges[v] as readonly number[]).some(
        (f) => f !== e && s.edges[f] === owner,
      ),
  );
}

function effect(s: GameState, a: Play, events: GameEvent[]): Eff {
  const p = a.player;
  const x = X(s);
  const me = s.players[p] as GameState['players'][number];
  switch (a.card) {
    case 'fate_weaver': {
      const r = rollExpansion(s, { type: 'roll_dice', player: p }, a.dice);
      if ('error' in r) return r;
      events.push(...r.events);
      return r.state;
    }
    case 'scaffold':
      if (x.turnFx.discount) return no('a Scaffolding is already in use this turn');
      return withExp(s, { turnFx: { ...x.turnFx, discount: true } });
    case 'mason_guild': {
      const b = s.vertices[a.vertex];
      if (b === null || b === undefined || b.owner !== p || b.kind !== 'city')
        return no('a rampart goes under one of your cities');
      if (x.ramparts.includes(a.vertex)) return no('this city has a rampart', 'OCCUPIED');
      if (rampartsOf(s, p) >= MAX_RAMPARTS) return no('no ramparts left', 'NO_PIECES');
      events.push({ type: 'rampart_built', player: p, vertex: a.vertex });
      return withExp(s, { ramparts: [...x.ramparts, a.vertex] });
    }
    case 'star_chart': {
      const [h1, h2] = a.hexes;
      const t1 = s.board.hexes[h1]?.token ?? null;
      const t2 = s.board.hexes[h2]?.token ?? null;
      if (
        h1 === h2 ||
        t1 === null ||
        t2 === null ||
        t1 === t2 ||
        isHidden(s, h1) ||
        isHidden(s, h2)
      )
        return no('choose two numbered hexes with different numbers');
      if (FIXED_TOKENS.includes(t1) || FIXED_TOKENS.includes(t2))
        return no('2, 12, 6 and 8 cannot be moved');
      const hexes = s.board.hexes.map((h, i) =>
        i === h1 ? { ...h, token: t2 } : i === h2 ? { ...h, token: t1 } : h,
      );
      events.push({ type: 'tokens_swapped', player: p, hexes: [h1, h2] });
      return { ...s, board: { ...s.board, hexes } };
    }
    case 'canal_works':
      return harvest(s, p, 'fields', events);
    case 'deep_shaft':
      return harvest(s, p, 'mountains', events);
    case 'healers_hall': {
      const b = s.vertices[a.vertex];
      if (b === null || b === undefined || b.owner !== p || b.kind !== 'settlement')
        return no('choose one of your settlements');
      if (me.piecesLeft.city <= 0) return no('no cities left', 'NO_PIECES');
      if (s.table === undefined && (me.hand.ore < 2 || me.hand.grain < 1))
        return no('need 2 ore + 1 grain', 'CANNOT_AFFORD');
      let next = moveCard(moveCard(s, p, 'ore', -2), p, 'grain', -1);
      const pl = next.players[p] as GameState['players'][number];
      next = {
        ...next,
        vertices: setAt(next.vertices, a.vertex, { owner: p, kind: 'city' as const }),
        players: setAt(next.players, p, {
          ...pl,
          piecesLeft: {
            ...pl.piecesLeft,
            city: pl.piecesLeft.city - 1,
            settlement: pl.piecesLeft.settlement + 1,
          },
        }),
      };
      events.push({ type: 'built', player: p, piece: 'city', at: a.vertex });
      return next;
    }
    case 'paved_way':
      if ((me.piecesLeft.road <= 0 && s.sea === undefined) || !anyFreeSpot(s, p))
        return no('nowhere to build a road');
      return changePhase(
        {
          ...s,
          freeRoads: s.sea === undefined ? 2 : Math.min(2, me.piecesLeft.road + shipsLeft(s, p)),
        },
        'road_building',
        events,
      );
    case 'forge_master': {
      const vs = a.vertices;
      if (vs.length < 1 || vs.length > 2 || new Set(vs).size !== vs.length)
        return no('choose one or two of your knights');
      let next: GameState = s;
      for (const v of vs) {
        const up = promoteFree(next, p, v);
        if (up === null) return no('that knight cannot be promoted');
        next = up;
        events.push({
          type: 'knight_promoted',
          player: p,
          vertex: v,
          level: (knightAt(next, v) as { level: number }).level,
        });
      }
      return next;
    }
    case 'dock_levy': {
      // refusals may use public facts only, or the legal list would reveal hidden hands
      if (!a.offers.some((r) => me.hand[r] > 0))
        return no('you have none of the offered resources', 'CANNOT_AFFORD');
      let next = s;
      const queue: { player: PlayerId; count: number; commodityOnly: boolean }[] = [];
      // each opponent is offered the resource chosen for them; one with no commodity keeps it unspent
      others(s, p).forEach((o, i) => {
        const r = a.offers[i] as Resource;
        const mine = next.players[p] as GameState['players'][number];
        if (mine.hand[r] === 0 || commodityTotal(X(s).commodities[o] as CommodityHand) === 0)
          return;
        next = transfer(next, p, o, r, 1);
        queue.push({ player: o, count: 1, commodityOnly: true });
      });
      if (queue.length === 0) return s; // nobody holds a commodity: the card is spent
      return prompt(next, { kind: 'give', to: p, queue }, events);
    }
    case 'harvest_claim':
    case 'guild_claim': {
      const card: Card = 'resource' in a ? a.resource : a.commodity;
      const cap = a.card === 'harvest_claim' ? 2 : 1;
      let next = s;
      let amount = 0;
      for (const o of others(s, p)) {
        const n = Math.min(cap, countCard(next, o, card));
        if (n > 0) next = transfer(next, o, p, card, n);
        amount += n;
      }
      // allowed with nothing to collect: who holds what is hidden from the player
      events.push({ type: 'cards_claimed', player: p, card, amount });
      return next;
    }
    case 'trade_winds':
      // the chosen card trades 2:1 with the bank for the rest of the turn
      if (x.turnFx.winds.includes(a.kind)) return no('that card already trades 2:1 this turn');
      return withExp(s, { turnFx: { ...x.turnFx, winds: [...x.turnFx.winds, a.kind] } });
    case 'caravan': {
      const hex = s.board.hexes[a.hex];
      if (
        hex === undefined ||
        TERRAIN_RESOURCE[hex.terrain] === null ||
        isHidden(s, a.hex) ||
        !touchesMine(s, p, a.hex)
      )
        return no('the caravan goes on a producing hex next to your settlement or city');
      if (x.caravan?.owner === p && x.caravan.hex === a.hex)
        return no('your caravan is already there');
      events.push({ type: 'caravan_placed', player: p, hex: a.hex });
      return withExp(s, { caravan: { owner: p, hex: a.hex } });
    }
    case 'tax_collector': {
      if (!x.attacked) return no('the robber is locked until the first attack');
      // hidden first: the refusal must not depend on what the hex is
      if (s.sea !== undefined && isHidden(s, a.hex))
        return no('the robber stays on known land', 'BAD_ROBBER_MOVE');
      if (s.sea !== undefined && isSeaHex(s, a.hex)) {
        // a sea hex sends the pirate instead: a card from every ship owner beside it
        if (!pirateTargets(s).includes(a.hex))
          return no('the pirate must sail to another sea hex', 'BAD_ROBBER_MOVE');
        events.push({ type: 'pirate_moved', player: p, hex: a.hex });
        const next: GameState = withSea(s, { pirate: a.hex, robbed: 'pirate' });
        return takeFromEach(next, p, shipVictims(next, a.hex, p), events);
      }
      if (a.hex === s.robber || a.hex < 0 || a.hex >= s.board.hexes.length)
        return no('robber must move to a different hex', 'BAD_ROBBER_MOVE');
      events.push({ type: 'robber_moved', player: p, hex: a.hex });
      let next: GameState = { ...s, robber: a.hex };
      if (next.sea !== undefined) next = withSea(next, { robbed: 'robber' });
      return takeFromEach(next, p, stealVictims(next, a.hex, p), events);
    }
    case 'grand_broker': {
      if (a.target === p || victoryPoints(s, a.target) <= victoryPoints(s, p))
        return no('choose an opponent with more points than you', 'BAD_VICTIM');
      const n = Math.min(2, cardCount(s, a.target));
      if (n === 0) return no('that player has no cards', 'BAD_VICTIM');
      return prompt(s, { kind: 'take', by: p, from: a.target, count: n }, events);
    }
    case 'informant':
      if (a.target === p || boonsOf(s, a.target).length === 0)
        return no('that player has no progress cards', 'BAD_VICTIM');
      return prompt(s, { kind: 'spy', by: p, from: a.target }, events);
    case 'turncoat':
      if (a.target === p || knightsOf(s, a.target).length === 0)
        return no('that player has no knights', 'BAD_VICTIM');
      return prompt(s, { kind: 'surrender', owner: a.target, by: p }, events);
    case 'royal_feast':
    case 'agitator': {
      const mine = victoryPoints(s, p);
      const feast = a.card === 'royal_feast';
      const queue = others(s, p).flatMap((player) => {
        const vp = victoryPoints(s, player);
        const cc = cardCount(s, player);
        const count = feast ? Math.min(2, cc) : Math.floor(cc / 2);
        const hit = feast ? vp > mine : vp >= mine;
        return hit && count > 0 ? [{ player, count, commodityOnly: false }] : [];
      });
      if (queue.length === 0) return no('no player is affected');
      return prompt(s, { kind: 'give', to: feast ? p : null, queue }, events);
    }
    case 'palace_plot': {
      const foe = knightAt(s, a.vertex);
      if (foe === null || foe.owner === p) return no('choose an opponent knight');
      if (!touchesRoute(s, p, a.vertex))
        return no('the knight must stand next to one of your roads', 'NOT_CONNECTED');
      const off = withExp(s, { knights: x.knights.filter((k) => k.vertex !== a.vertex) });
      return updateLongestRoad(displace(off, p, foe, a.vertex, events), events);
    }
    case 'envoy': {
      const owner = s.edges[a.edge];
      if (owner === null || owner === undefined || !openRoad(s, a.edge))
        return no('choose an open road');
      events.push({ type: 'road_removed', player: p, owner, edge: a.edge });
      const pl = s.players[owner] as GameState['players'][number];
      let next: GameState = {
        ...s,
        edges: setAt(s.edges, a.edge, null),
        players: setAt(s.players, owner, {
          ...pl,
          piecesLeft: { ...pl.piecesLeft, road: pl.piecesLeft.road + 1 },
        }),
      };
      next = updateLongestRoad(next, events);
      // your own road may be rebuilt for free (the spot it left counts)
      if (owner === p && anyRoadSpot(next, p)) {
        if (next.sea !== undefined) next = withSea(next, { roadsOnly: true });
        next = changePhase({ ...next, freeRoads: 1 }, 'road_building', events);
      }
      return next;
    }
    case 'rally': {
      if (!knightsOf(s, p).some((k) => !k.active)) return no('all your knights are active');
      for (const k of knightsOf(s, p))
        if (!k.active) events.push({ type: 'knight_activated', player: p, vertex: k.vertex });
      return withExp(s, {
        knights: x.knights.map((k) =>
          k.owner === p && !k.active ? { ...k, active: true, locked: true } : k,
        ),
      });
    }
  }
}

/** Plays a progress card: the card goes under its deck, then its effect resolves. */
export function playBoon(s: GameState, a: Play): StepResult {
  const phase = a.card === 'fate_weaver' ? 'roll' : 'main';
  if (s.phase !== phase) return no(`this card is played in the ${phase} phase`, 'WRONG_PHASE');
  if (a.player !== s.current) return no('not your turn', 'NOT_YOUR_TURN');
  if (s.table === undefined && !boonsOf(s, a.player).includes(a.card))
    return no('you do not hold that card');
  if (s.table !== undefined && isHandCard(a.card)) return no('play that card by hand');
  const events: GameEvent[] = [{ type: 'boon_played', player: a.player, card: a.card }];
  const from = s.table === undefined ? toBottom(removeFromHand(s, a.player, a.card), a.card) : s;
  const r = effect(from, a, events);
  return isErr(r) ? r : { state: r, events };
}

/** Parameter candidates for each card; the legal list keeps those `playBoon` accepts. */
function candidates(s: GameState, p: PlayerId, card: Play['card']): BoonPlay[] {
  const hexes = Array.from({ length: s.board.hexes.length }, (_, i) => i);
  const mine = s.vertices.flatMap((b, v) => (b !== null && b.owner === p ? [v] : []));
  switch (card) {
    case 'fate_weaver':
      return [1, 2, 3, 4, 5, 6].flatMap((d1) =>
        [1, 2, 3, 4, 5, 6].map((d2) => ({ card, dice: [d1, d2] as const })),
      );
    case 'scaffold':
    case 'canal_works':
    case 'deep_shaft':
    case 'paved_way':
    case 'rally':
    case 'royal_feast':
    case 'agitator':
      return [{ card }];
    case 'mason_guild':
    case 'healers_hall':
      return mine.map((vertex) => ({ card, vertex }));
    case 'palace_plot':
      return X(s)
        .knights.filter((k) => k.owner !== p)
        .map((k) => ({ card, vertex: k.vertex }));
    case 'star_chart': {
      const ok = hexes.filter((h) => {
        const t = s.board.hexes[h]?.token ?? null;
        return t !== null && !FIXED_TOKENS.includes(t);
      });
      return ok.flatMap((h1) =>
        ok.filter((h2) => h2 > h1).map((h2) => ({ card, hexes: [h1, h2] as const })),
      );
    }
    case 'forge_master': {
      const vs = knightsOf(s, p).map((k) => k.vertex);
      return [
        ...vs.map((v) => ({ card, vertices: [v] })),
        ...vs.flatMap((v) => vs.filter((w) => w !== v).map((w) => ({ card, vertices: [v, w] }))),
      ];
    }
    case 'dock_levy': {
      const n = others(s, p).length;
      let all: Resource[][] = [[]];
      for (let i = 0; i < n; i++) all = all.flatMap((o) => RESOURCES.map((r) => [...o, r]));
      return all.map((offers) => ({ card, offers }));
    }
    case 'harvest_claim':
      return RESOURCES.map((resource) => ({ card, resource }));
    case 'guild_claim':
      return COMMODITIES.map((commodity) => ({ card, commodity }));
    case 'trade_winds':
      return allCards.map((kind) => ({ card, kind }));
    case 'grand_broker':
    case 'informant':
    case 'turncoat':
      return others(s, p).map((target) => ({ card, target }));
    case 'caravan':
    case 'tax_collector':
      return hexes.map((hex) => ({ card, hex }));
    case 'envoy':
      return s.edges.flatMap((o, edge) => (o === null ? [] : [{ card, edge }]));
  }
}

/** Progress cards that touch the map: a table may play any of them, the device sees no hand. */
const MAP_CARDS: readonly BoonId[] = BOONS.filter((b) => !isHandCard(b.id)).map((b) => b.id);

/** The ways the active player could play `card` now (fate_weaver only before rolling). */
export function playsOf(s: GameState, p: PlayerId, card: Play['card']): Play[] {
  if ((card === 'fate_weaver') !== (s.phase === 'roll')) return [];
  return candidates(s, p, card)
    .map((c) => ({ type: 'play_boon', player: p, ...c }) as Play)
    .filter((a) => card === 'fate_weaver' || !('error' in playBoon(s, a))); // it always works
}

/** Every progress-card play the active player could make now. */
export function boonPlays(s: GameState, p: PlayerId): Action[] {
  const cards = s.table === undefined ? [...new Set(boonsOf(s, p))] : MAP_CARDS;
  return cards.flatMap((card) =>
    card === 'great_codex' || card === 'royal_charter' ? [] : playsOf(s, p, card),
  );
}
