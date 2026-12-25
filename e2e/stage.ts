// Builds exact game situations in Node with the real engine, so the browser tests can load them
// through the ?dev=1 hook and then drive them with real clicks. Nothing here changes the rules.
import { createBotRng, createHeuristicBot, decideSync, nextActor } from '../src/bots';
import {
  TOPOLOGY,
  applyAction,
  createGame,
  getLegalActions,
  victoryPoints,
  viewFor,
  type DevCard,
  type GameState,
  type Hand,
  type PlayerId,
} from '../src/engine';

type Mut<T> = { -readonly [K in keyof T]: T[K] };
const clone = (s: GameState): Mut<GameState> => JSON.parse(JSON.stringify(s)) as Mut<GameState>;

/**
 * Plays bot games without their clock. A bot thinks for a few milliseconds and then takes what it
 * has, so on a busy computer the same seed would lead to another game and miss the situation.
 */
export function unhurried<T>(play: () => T): T {
  const now = performance.now;
  performance.now = () => 0;
  try {
    return play();
  } finally {
    performance.now = now;
  }
}

export const hand = (o: Partial<Hand>): Hand => ({
  wood: 0,
  brick: 0,
  wool: 0,
  grain: 0,
  ore: 0,
  ...o,
});

/** A real game, played by bots through the setup phase, stopped at the human's first roll. */
export function afterSetup(seed: number): GameState {
  let s = createGame({ seed });
  const bots = [0, 1, 2, 3].map(() => createHeuristicBot());
  const rngs = [0, 1, 2, 3].map((p) => createBotRng(seed + p));
  while (s.phase !== 'roll') {
    const a = nextActor(s);
    const legal = getLegalActions(s, a);
    const bot = bots[a];
    const rng = rngs[a];
    if (!bot || !rng) throw new Error('no bot');
    const d = decideSync(bot, viewFor(s, a), legal, rng);
    const r = applyAction(s, d.action);
    if (!r.ok) throw new Error(r.error.message);
    s = r.state;
  }
  return s;
}

export function inMain(
  s: GameState,
  patch: (m: Mut<GameState>) => void = () => undefined,
): GameState {
  const m = clone(s);
  m.phase = 'main';
  m.current = 0;
  m.lastRoll = [3, 4];
  m.trade = null;
  patch(m);
  return m;
}

export const giveHand = (m: Mut<GameState>, p: PlayerId, h: Hand): void => {
  (m.players[p] as { hand: Hand }).hand = h;
};
export const giveDev = (m: Mut<GameState>, p: PlayerId, cards: DevCard[]): void => {
  (m.players[p] as { devCards: DevCard[] }).devCards = cards;
};

/** The human rolls a 7 with 9 cards in hand: found by trying RNG values until the dice sum to 7. */
export function rollsSeven(s: GameState): GameState {
  const base = clone(s);
  giveHand(base, 0, hand({ wood: 3, brick: 2, wool: 2, grain: 1, ore: 1 }));
  for (let i = 0; i < 20000; i++) {
    const cand: GameState = { ...base, rng: (base.rng + i) >>> 0 };
    const r = applyAction(cand, { type: 'roll_dice', player: 0 });
    if (r.ok && r.state.lastRoll && r.state.lastRoll[0] + r.state.lastRoll[1] === 7) return cand;
  }
  throw new Error('no 7 found');
}

/** A simple (non self-crossing) path of `len` edges on an empty board. */
function pathEdges(len: number): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  const walk = (v: number): boolean => {
    if (out.length === len) return true;
    seen.add(v);
    for (const e of TOPOLOGY.vertexEdges[v] as readonly number[]) {
      const [a, b] = TOPOLOGY.edgeVertices[e] as readonly [number, number];
      const w = a === v ? b : a;
      if (seen.has(w)) continue;
      out.push(e);
      if (walk(w)) return true;
      out.pop();
    }
    seen.delete(v);
    return false;
  };
  for (let v = 0; v < TOPOLOGY.vertexEdges.length; v++) if (walk(v)) return out;
  throw new Error('no path');
}

/** Seat 1 holds Longest Road with 5; the human has 5 too and can build a sixth (edge `next`). */
export function longestRoadDuel(s: GameState): { state: GameState; next: number } {
  const p = pathEdges(12);
  const m = inMain(s, (x) => {
    x.edges = x.edges.map(() => null);
    x.vertices = x.vertices.map(() => null);
    p.slice(0, 5).forEach((e) => (x.edges[e] = 0));
    p.slice(7, 12).forEach((e) => (x.edges[e] = 1));
    x.awards = { longestRoad: 1, largestArmy: null };
    giveHand(x, 0, hand({ wood: 1, brick: 1 }));
  });
  return { state: m, next: p[5] as number };
}

/** Seat 1 holds Largest Army with 3 knights; the human has 3 played and a knight in hand. */
export function largestArmyDuel(s: GameState): GameState {
  return inMain(s, (x) => {
    (x.players[0] as { knightsPlayed: number }).knightsPlayed = 3;
    (x.players[1] as { knightsPlayed: number }).knightsPlayed = 3;
    x.awards = { longestRoad: null, largestArmy: 1 };
    giveDev(x, 0, ['knight']);
  });
}

/** The human has 9 points and the means to upgrade a settlement to a city for the tenth. */
export function onePointFromWin(s: GameState): GameState {
  return inMain(s, (x) => {
    giveHand(x, 0, hand({ grain: 2, ore: 3 }));
    giveDev(x, 0, []);
    let vp = victoryPoints(x, 0);
    const cards: DevCard[] = [];
    while (vp < 9) {
      cards.push('victory_point');
      giveDev(x, 0, cards);
      vp = victoryPoints(x, 0);
    }
  });
}
