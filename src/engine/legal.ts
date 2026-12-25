import { anyFreeSpot, checkCity, checkRoad, checkSettlement } from './build';
import { seaLegal } from './sea/legal';
import { edgeTouchesLand, isStartVertex, robberTargets } from './sea/rules';
import {
  COST,
  bankRatio,
  affords,
  canPay,
  player as pstate,
  stealTargets,
  vertexFreeForSettlement,
} from './core';
import { emptyHand, seatsOf } from './state';
import { tableLegal } from './table/legal';
import { topologyFor } from './topology';
import { expansionLegal } from './expansion/legal';
import { holds, validTerms } from './trade';
import {
  RESOURCES,
  type Action,
  type DevCard,
  type GameState,
  type Hand,
  type PlayerId,
  type Resource,
} from './types';

/** All hands of exactly `count` cards that `hand` can pay. */
function discardChoices(hand: Hand, count: number): Hand[] {
  const out: Hand[] = [];
  const cur = emptyHand();
  const rec = (i: number, left: number): void => {
    const res = RESOURCES[i];
    if (res === undefined) {
      if (left === 0) out.push({ ...cur });
      return;
    }
    for (let n = Math.min(hand[res], left); n >= 0; n--) {
      cur[res] = n;
      rec(i + 1, left - n);
    }
    cur[res] = 0;
  };
  rec(0, count);
  return out;
}

/** Every action `player` may legally take right now. */
export function getLegalActions(state: GameState, player: PlayerId): Action[] {
  const base = baseLegalActions(state, player);
  const all = state.mode === 'expansion' ? expansionLegal(state, player, base) : base;
  if (state.phase === 'game_over') return all;
  const withShips = state.sea === undefined ? all : seaLegal(state, player, all);
  return state.table === undefined ? withShips : [...withShips, ...tableLegal(state, player)];
}

function baseLegalActions(state: GameState, player: PlayerId): Action[] {
  const out: Action[] = [];
  if (state.phase === 'game_over') return out;

  if (state.phase === 'discard') {
    const owes = state.discardsOwed[player] ?? 0;
    if (owes > 0) {
      const hand = state.players[player]?.hand;
      if (hand)
        for (const cards of discardChoices(hand, owes))
          out.push({ type: 'discard', player, cards });
    }
    return out;
  }
  if (state.phase === 'main' && state.trade !== null && player !== state.current) {
    return responses(state, player);
  }
  if (player !== state.current) return out;

  switch (state.phase) {
    case 'setup_forward':
    case 'setup_backward': {
      const from = state.setup.pendingRoadFrom;
      if (from === null) {
        for (let v = 0; v < state.vertices.length; v++) {
          if (
            vertexFreeForSettlement(state, v) &&
            (state.sea === undefined || isStartVertex(state, v))
          )
            out.push({ type: 'place_setup_settlement', player, vertex: v });
        }
      } else {
        for (const edge of topologyFor(state.board).vertexEdges[from] as readonly number[]) {
          if (
            state.edges[edge] === null &&
            (state.sea === undefined ||
              (state.sea.ships[edge] === null && edgeTouchesLand(state, edge)))
          )
            out.push({ type: 'place_setup_road', player, edge });
        }
      }
      return out;
    }
    case 'roll':
      return [{ type: 'roll_dice', player }, ...devPlays(state, player, ['knight'])];
    case 'road_building':
      for (let edge = 0; edge < state.edges.length; edge++) {
        if (checkRoad(state, player, edge) === null) out.push({ type: 'build_road', player, edge });
      }
      return out;
    case 'move_robber':
      for (const hex of robberTargets(state)) out.push({ type: 'move_robber', player, hex });
      return out;
    case 'steal':
      return stealTargets(state, player).map((victim) => ({
        type: 'steal' as const,
        player,
        victim,
      }));
    case 'main':
      return mainActions(state, player);
    default:
      return out;
  }
}

const one = (r: Resource): Hand => ({ ...emptyHand(), [r]: 1 });

/** 1-for-1 swaps between two different resources: the only offers we enumerate (see SPEC 7.4). */
function simpleOffers(has: Hand, wantsFrom: Hand | null): [Hand, Hand][] {
  const out: [Hand, Hand][] = [];
  for (const a of RESOURCES) {
    for (const b of RESOURCES) {
      if (a !== b && has[a] >= 1 && (wantsFrom === null || wantsFrom[b] >= 1))
        out.push([one(a), one(b)]);
    }
  }
  return out;
}

function devPlays(state: GameState, player: PlayerId, kinds: readonly DevCard[]): Action[] {
  const me = pstate(state, player);
  // cities and knights has no development cards
  if (state.devPlayed || state.exp !== undefined) return [];
  const out: Action[] = [];
  for (const kind of kinds) {
    if (state.table === undefined && !me.devCards.includes(kind)) continue;
    if (kind === 'knight') out.push({ type: 'play_knight', player });
    if (kind === 'road_building' && anyFreeSpot(state, player))
      out.push({ type: 'play_road_building', player });
    if (kind === 'monopoly')
      for (const resource of RESOURCES) out.push({ type: 'play_monopoly', player, resource });
    if (kind === 'year_of_plenty') {
      RESOURCES.forEach((x, i) =>
        RESOURCES.slice(i).forEach((y) => {
          const need = { ...emptyHand(), [x]: 1 };
          need[y] += 1;
          if (canPay(state.bank, need))
            out.push({ type: 'play_year_of_plenty', player, resources: [x, y] });
        }),
      );
    }
  }
  return out;
}

function responses(state: GameState, player: PlayerId): Action[] {
  const t = state.trade;
  if (t === null || t.responses[player] !== null) return [];
  const out: Action[] = [];
  if (holds(state, player, t.want, t.wantCom)) out.push({ type: 'accept_trade', player });
  out.push({ type: 'reject_trade', player });
  if (!t.countered) {
    const mine = pstate(state, player).hand;
    for (const [give, want] of simpleOffers(pstate(state, t.from).hand, mine)) {
      const same =
        t.giveCom === undefined &&
        t.wantCom === undefined &&
        RESOURCES.every((r) => give[r] === t.give[r] && want[r] === t.want[r]);
      if (!same && validTerms(give, want)) out.push({ type: 'counter_trade', player, give, want });
    }
  }
  return out;
}

/** Roads, settlements and cities the player can pay for. */
export function builds(state: GameState, player: PlayerId): Action[] {
  const out: Action[] = [];
  if (affords(state, player, COST.road)) {
    for (let edge = 0; edge < state.edges.length; edge++) {
      if (checkRoad(state, player, edge) === null) out.push({ type: 'build_road', player, edge });
    }
  }
  if (affords(state, player, COST.settlement)) {
    for (let vertex = 0; vertex < state.vertices.length; vertex++) {
      if (checkSettlement(state, player, vertex) === null)
        out.push({ type: 'build_settlement', player, vertex });
    }
  }
  if (affords(state, player, COST.city)) {
    for (let vertex = 0; vertex < state.vertices.length; vertex++) {
      if (checkCity(state, player, vertex) === null)
        out.push({ type: 'build_city', player, vertex });
    }
  }
  return out;
}

function mainActions(state: GameState, player: PlayerId): Action[] {
  const me = pstate(state, player);
  const out: Action[] = [{ type: 'end_turn', player }, ...builds(state, player)];
  // buying cards and trading happen in the hands
  if (state.table !== undefined)
    return [...out, ...devPlays(state, player, ['knight', 'road_building'])];
  if (canPay(me.hand, COST.dev) && state.devDeck.length > 0)
    out.push({ type: 'buy_dev_card', player });
  for (const give of RESOURCES) {
    if (me.hand[give] < bankRatio(state, player, give)) continue;
    for (const receive of RESOURCES) {
      if (receive !== give && state.bank[receive] >= 1)
        out.push({ type: 'bank_trade', player, give, receive });
    }
  }
  out.push(...devPlays(state, player, ['knight', 'road_building', 'year_of_plenty', 'monopoly']));
  const t = state.trade;
  if (t === null) {
    for (const [give, want] of simpleOffers(me.hand, null))
      out.push({ type: 'propose_trade', player, give, want });
  } else {
    out.push({ type: 'cancel_trade', player });
    for (const partner of seatsOf(state)) {
      if (
        t.responses[partner] === 'accept' &&
        holds(state, player, t.give, t.giveCom) &&
        holds(state, partner, t.want, t.wantCom)
      )
        out.push({ type: 'confirm_trade', player, partner });
    }
  }
  return out;
}
