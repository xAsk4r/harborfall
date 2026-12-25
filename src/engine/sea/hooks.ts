import { at } from './at';
/** What the module does around other rules: reveals, gold, island bonus, turn end. */
import { changePhase } from '../core';
import { topologyFor } from '../topology';
import { TERRAIN_RESOURCE, setAt, turnOrder } from '../state';
import {
  RESOURCES,
  type GameEvent,
  type GameState,
  type Phase,
  type PlayerId,
  type Resource,
} from '../types';
import { S, islandOf, withSea } from './rules';
import { ISLAND_BONUS_VP } from './types';

const bankHasAny = (s: GameState): boolean => RESOURCES.some((r) => s.bank[r] > 0);

/** One card from the bank to the player. */
function pay(s: GameState, p: PlayerId, res: Resource): GameState {
  const me = at(s.players, p);
  return {
    ...s,
    bank: { ...s.bank, [res]: s.bank[res] - 1 },
    players: setAt(s.players, p, { ...me, hand: { ...me.hand, [res]: me.hand[res] + 1 } }),
  };
}

/** Turns up every hidden hex a road or ship now reaches; producing land pays the player who acted. */
export function reveal(s: GameState, actor: PlayerId, events: GameEvent[]): GameState {
  const topo = topologyFor(s.board);
  const reached = (h: number): boolean =>
    at(topo.hexVertices, h).some((v) =>
      at(topo.vertexEdges, v).some((e) => s.edges[e] !== null || S(s).ships[e] !== null),
    );
  let next = s;
  for (const h of S(s).hidden) {
    if (!reached(h)) continue;
    const { terrain, token } = at(next.board.hexes, h);
    next = withSea(next, { hidden: S(next).hidden.filter((x) => x !== h) });
    events.push({ type: 'hex_revealed', player: actor, hex: h, terrain, token });
    const res = TERRAIN_RESOURCE[terrain];
    if (terrain === 'gold') {
      next = withSea(next, { gold: [...S(next).gold, actor] });
    } else if (res !== null && next.bank[res] > 0) {
      next = pay(next, actor, res);
      const resources = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0, [res]: 1 };
      events.push({ type: 'resources_gained', player: actor, resources });
    }
  }
  return next;
}

/** Gold picks each player is owed by a roll, in turn order from the current player. */
export function goldOwed(s: GameState, total: number): PlayerId[] {
  const topo = topologyFor(s.board);
  const owed = s.players.map(() => 0);
  s.board.hexes.forEach((hex, h) => {
    if (hex.terrain !== 'gold' || hex.token !== total || h === s.robber) return;
    for (const v of at(topo.hexVertices, h)) {
      const b = s.vertices[v];
      if (b !== null && b !== undefined)
        owed[b.owner] = at(owed, b.owner) + (b.kind === 'city' ? 2 : 1);
    }
  });
  return turnOrder(s, s.current).flatMap((p) => Array<PlayerId>(at(owed, p)).fill(p));
}

/** The same picks, told to a table instead of waited for. */
export const goldDue = (s: GameState, total: number): GameEvent[] => {
  if (s.sea === undefined) return [];
  const picks = goldOwed(s, total);
  return [...new Set(picks)].map((player) => ({
    type: 'gold_due',
    player,
    count: picks.filter((p) => p === player).length,
  }));
};

const GATED: readonly Phase[] = [
  'setup_forward',
  'setup_backward',
  'roll',
  'main',
  'road_building',
];

/** Holds play in the `gold` phase while picks are pending. */
export function goldGate(s: GameState, events: GameEvent[]): GameState {
  if (S(s).gold.length === 0 || !GATED.includes(s.phase)) return s;
  if (!bankHasAny(s)) return withSea(s, { gold: [], academy: [] });
  return changePhase(withSea(s, { resume: s.phase }), 'gold', events);
}

/** After a pick: the next one, then any academy bonus that waited, then back to where play was. */
export function afterPick(s: GameState, events: GameEvent[]): GameState {
  let next = withSea(s, { gold: bankHasAny(s) ? S(s).gold.slice(1) : [] });
  if (S(next).gold.length > 0) return next;
  const queue = S(next).academy;
  next = withSea(next, { academy: [] });
  if (queue.length > 0 && next.exp !== undefined && bankHasAny(next)) {
    next = {
      ...next,
      exp: { ...next.exp, choice: { kind: 'academy', queue }, resume: 'main' },
    };
    return changePhase(next, 'exp_choice', events);
  }
  return changePhase(next, S(next).resume, events);
}

/** Setup buildings mark their island as home: no bonus there. */
export function markHome(s: GameState, p: PlayerId, v: number): GameState {
  const island = islandOf(s, v);
  const mine = at(S(s).home, p);
  if (island === null || mine.includes(island)) return s;
  return withSea(s, { home: setAt(S(s).home, p, [...mine, island]) });
}

/** The first settlement on each island away from home scores, once. */
export function islandBonus(s: GameState, p: PlayerId, v: number, events: GameEvent[]): GameState {
  const island = islandOf(s, v);
  const got = at(S(s).bonus, p);
  if (island === null || got.includes(island) || at(S(s).home, p).includes(island)) return s;
  events.push({ type: 'island_bonus', player: p, island, points: ISLAND_BONUS_VP });
  return withSea(s, { bonus: setAt(S(s).bonus, p, [...got, island]) });
}

export const seaEndTurn = (s: GameState): GameState =>
  withSea(s, { built: [], moved: false, roadsOnly: false });
