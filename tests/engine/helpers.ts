import {
  applyAction,
  createGame,
  getLegalActions,
  TOPOLOGY,
  type Action,
  type GameEvent,
  type GameState,
  type Hand,
  type PlayerId,
  type Phase,
} from '../../src/engine';
import { nextInt, rollDie } from '../../src/engine/rng';

export const hand = (h: Partial<Hand> = {}): Hand => ({
  wood: 0,
  brick: 0,
  wool: 0,
  grain: 0,
  ore: 0,
  ...h,
});

export function must(
  state: GameState,
  action: Action,
): { state: GameState; events: readonly GameEvent[] } {
  const r = applyAction(state, action);
  if (!r.ok) throw new Error(`${action.type} failed: ${r.error.code} ${r.error.message}`);
  return { state: r.state, events: r.events };
}

export function errorCode(state: GameState, action: unknown): string {
  const r = applyAction(state, action);
  if (r.ok) throw new Error('expected an error');
  return r.error.code;
}

export function deepFreeze<T>(x: T): T {
  if (x !== null && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x)) deepFreeze(v);
  }
  return x;
}

export function actingPlayer(s: GameState): PlayerId {
  if (s.phase === 'discard') return s.discardsOwed.findIndex((n) => n > 0) as PlayerId;
  return s.current;
}

/** Plays `max` actions choosing uniformly among legal ones with a private PRNG. */
export function play(seed: number, max: number, freeze = false): GameState {
  let s = createGame({ seed });
  let pick = (seed * 7919 + 13) >>> 0;
  for (let i = 0; i < max && s.phase !== 'game_over'; i++) {
    if (freeze) deepFreeze(s);
    const legal = getLegalActions(s, actingPlayer(s));
    if (legal.length === 0) throw new Error(`no legal actions in ${s.phase}`);
    let k: number;
    [k, pick] = nextInt(pick, legal.length);
    s = must(s, legal[k] as Action).state;
  }
  return s;
}

/** Completes setup by always taking the first legal action. */
export function finishSetup(s: GameState): GameState {
  let cur = s;
  while (cur.phase === 'setup_forward' || cur.phase === 'setup_backward') {
    cur = must(cur, (getLegalActions(cur, cur.current) as Action[])[0] as Action).state;
  }
  return cur;
}

/** Returns a state whose next roll_dice by the current player totals `total`. */
export function rigRoll(s: GameState, total: number): GameState {
  for (let rng = 1; rng < 100000; rng++) {
    const [a, r1] = rollDie(rng);
    const [b] = rollDie(r1);
    if (a + b === total) return { ...s, rng };
  }
  throw new Error('no rng found');
}

export function inPhase(s: GameState, phase: Phase, current: PlayerId = 0): GameState {
  return { ...s, phase, current };
}

export function setHand(s: GameState, p: PlayerId, h: Hand): GameState {
  return { ...s, players: s.players.map((pl, i) => (i === p ? { ...pl, hand: h } : pl)) };
}

export function build(
  s: GameState,
  v: number,
  owner: PlayerId,
  kind: 'settlement' | 'city' = 'settlement',
): GameState {
  return { ...s, vertices: s.vertices.map((b, i) => (i === v ? { owner, kind } : b)) };
}

/** Board where hexes[0] and hexes[1] are forest/hills with token 8; robber parked on hex 18. */
export function productionBoard(seed = 1): GameState {
  const s = createGame({ seed });
  const hexes = s.board.hexes.map((h, i) =>
    i === 0
      ? { terrain: 'forest' as const, token: 8 }
      : i === 1
        ? { terrain: 'hills' as const, token: 8 }
        : i === 18
          ? { terrain: 'desert' as const, token: null }
          : h.token === 8
            ? { ...h, token: 5 }
            : h,
  );
  return { ...s, board: { ...s.board, hexes }, robber: 18, phase: 'roll', current: 0 };
}

export const hexVerts = (h: number): readonly number[] =>
  TOPOLOGY.hexVertices[h] as readonly number[];

// ---------- Phase 2 helpers ----------
import type { DevCard } from '../../src/engine';

/** Empty board in the main phase for `current`. */
export function mainState(seed = 1, current: PlayerId = 0): GameState {
  return { ...createGame({ seed }), phase: 'main', current };
}

export function road(s: GameState, p: PlayerId, e: number): GameState {
  return {
    ...s,
    edges: s.edges.map((x, i) => (i === e ? p : x)),
    players: s.players.map((pl, i) =>
      i === p ? { ...pl, piecesLeft: { ...pl.piecesLeft, road: pl.piecesLeft.road - 1 } } : pl,
    ),
  };
}

export function roads(s: GameState, p: PlayerId, es: readonly number[]): GameState {
  return es.reduce((acc, e) => road(acc, p, e), s);
}

export function withDev(
  s: GameState,
  p: PlayerId,
  cards: DevCard[],
  fresh: DevCard[] = [],
): GameState {
  return {
    ...s,
    players: s.players.map((pl, i) =>
      i === p ? { ...pl, devCards: cards, newDevCards: fresh } : pl,
    ),
  };
}

export function edgeBetween(a: number, b: number): number {
  return TOPOLOGY.edgeVertices.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

/** Self-avoiding vertex path of `n` edges starting at `start`, avoiding `banned` vertices. */
export function chain(
  start: number,
  n: number,
  banned: readonly number[] = [],
): { vs: number[]; es: number[] } {
  const vs = [start];
  const es: number[] = [];
  while (es.length < n) {
    const cur = vs[vs.length - 1] as number;
    const next = (TOPOLOGY.vertexNeighbors[cur] as readonly number[]).find(
      (v) => !vs.includes(v) && !banned.includes(v),
    );
    if (next === undefined) throw new Error('chain stuck');
    es.push(edgeBetween(cur, next));
    vs.push(next);
  }
  return { vs, es };
}

export const give = (s: GameState, p: PlayerId, h: Partial<Hand>): GameState =>
  setHand(s, p, hand(h));
