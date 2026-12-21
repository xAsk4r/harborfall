import {
  applyAction,
  createGame,
  TOPOLOGY,
  type Action,
  type GameEvent,
  type GameState,
  type PlayerId,
  type Terrain,
} from '../../../src/engine';
import type {
  CommodityHand,
  ExpansionState,
  Knight,
  Track,
} from '../../../src/engine/expansion/types';
import { BOONS, type BoonId } from '../../../src/engine/expansion/progressCards';
import { build, edgeBetween, road } from '../helpers';

export { build, road, edgeBetween };

export const xmain = (seed = 1, current: PlayerId = 0): GameState => ({
  ...createGame({ seed, mode: 'expansion' }),
  phase: 'main',
  current,
});

export const X = (s: GameState): ExpansionState => {
  if (!s.exp) throw new Error('not expansion');
  return s.exp;
};

export const xpatch = (s: GameState, patch: Partial<ExpansionState>): GameState => ({
  ...s,
  exp: { ...X(s), ...patch },
});

export function knight(
  s: GameState,
  vertex: number,
  owner: PlayerId,
  level: 1 | 2 | 3 = 1,
  active = false,
  locked = false,
): GameState {
  const k: Knight = { vertex, owner, level, active, locked, promoted: false };
  return xpatch(s, { knights: [...X(s).knights, k] });
}

/** Gives a player commodities and keeps the supply conserved. */
export function comm(s: GameState, p: PlayerId, h: Partial<CommodityHand>): GameState {
  const mine: CommodityHand = { fabric: 0, ingot: 0, scroll: 0, ...h };
  return xpatch(s, {
    commodities: X(s).commodities.map((x, i) => (i === p ? mine : x)),
    commodityBank: {
      fabric: 12 - mine.fabric,
      ingot: 12 - mine.ingot,
      scroll: 12 - mine.scroll,
    },
  });
}

export const level = (
  s: GameState,
  p: PlayerId,
  t: 'commerce' | 'council' | 'academy',
  n: number,
): GameState =>
  xpatch(s, {
    improvements: X(s).improvements.map((r, i) => (i === p ? { ...r, [t]: n } : r)),
  });

export function terrainAt(
  s: GameState,
  h: number,
  terrain: Terrain,
  token: number | null,
): GameState {
  return {
    ...s,
    board: {
      ...s.board,
      hexes: s.board.hexes.map((x, i) => (i === h ? { terrain, token } : x)),
    },
  };
}

/** Moves the robber to a desert-free corner so production tests are unaffected. */
export const robberTo = (s: GameState, hex: number): GameState => ({ ...s, robber: hex });

/** Tries rng seeds until roll_dice yields events matching `pred`; returns that result. */
export function rollWhere(
  s: GameState,
  pred: (events: readonly GameEvent[], after: GameState) => boolean,
): { state: GameState; events: readonly GameEvent[] } {
  const rolling: GameState = { ...s, phase: 'roll' };
  for (let rng = 1; rng < 50000; rng++) {
    const r = applyAction({ ...rolling, rng }, { type: 'roll_dice', player: s.current });
    if (r.ok && pred(r.events, r.state)) return { state: r.state, events: r.events };
  }
  throw new Error('no rng found');
}

export const dice = (ev: readonly GameEvent[]): number => {
  const d = ev.find((e) => e.type === 'dice_rolled');
  return d && d.type === 'dice_rolled' ? d.dice[0] + d.dice[1] : 0;
};
export const omen = (ev: readonly GameEvent[]): string | null => {
  const d = ev.find((e) => e.type === 'omen_rolled');
  return d && d.type === 'omen_rolled' ? d.face : null;
};

export const hexV = (h: number): readonly number[] => TOPOLOGY.hexVertices[h] as readonly number[];

/** A path of `n` roads for player p starting at `start`; returns state, vertices, edges. */
export function path(
  s: GameState,
  p: PlayerId,
  start: number,
  n: number,
  banned: readonly number[] = [],
): { s: GameState; vs: number[]; es: number[] } {
  const vs = [start];
  const es: number[] = [];
  let cur = s;
  while (es.length < n) {
    const v = vs[vs.length - 1] as number;
    const next = (TOPOLOGY.vertexNeighbors[v] as readonly number[]).find(
      (w) => !vs.includes(w) && !banned.includes(w),
    );
    if (next === undefined) throw new Error('path stuck');
    const e = edgeBetween(v, next);
    cur = road(cur, p, e);
    es.push(e);
    vs.push(next);
  }
  return { s: cur, vs, es };
}

export const act = (s: GameState, a: Action): GameState => {
  const r = applyAction(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
};
export const code = (s: GameState, a: unknown): string => {
  const r = applyAction(s, a);
  if (r.ok) throw new Error('expected an error');
  return r.error.code;
};

/** Moves `cards` from their decks into `p`'s progress hand (keeps every deck conserved). */
export function hold(s: GameState, p: PlayerId, cards: readonly BoonId[]): GameState {
  const decks = { ...X(s).decks } as Record<Track, BoonId[]>;
  for (const c of cards) {
    const t = (BOONS.find((b) => b.id === c) as { deck: Track }).deck;
    const d = [...decks[t]];
    d.splice(d.indexOf(c), 1);
    decks[t] = d;
  }
  return xpatch(s, {
    decks,
    boons: X(s).boons.map((h, i) => (i === p ? [...h, ...cards] : h)),
  });
}

/** Moves one copy of `card` to the top of its deck. */
export function onTop(s: GameState, track: Track, card: BoonId): GameState {
  const d = [...X(s).decks[track]];
  d.splice(d.indexOf(card), 1);
  return xpatch(s, { decks: { ...X(s).decks, [track]: [...d, card] } });
}
