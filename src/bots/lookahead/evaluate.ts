import {
  RESOURCES,
  TERRAIN_RESOURCE,
  topologyFor,
  TRACKS,
  longestRoadLength,
  victoryPoints,
  type GameState,
  type Hand,
  type PlayerId,
} from '../../engine';
import { PIPS } from '../heuristic/board';
import { COSTS, missingCount } from '../heuristic/goal';

/** Every number of the state evaluation: Hard tunes by editing this data. */
export interface EvalWeights {
  vp: number;
  /** Per weighted pip of production (cities count double, plus commodity pips in expansion). */
  production: number;
  /** Per card in hand (diminishing: only up to `handCap` of each kind). */
  card: number;
  handCap: number;
  /** Per card above 7 (the robber takes half). */
  overLimit: number;
  /** Value of being fully ready for the nearest goal (city, settlement, road). */
  goalReady: number;
  road: number;
  /** Per development card held, per knight played (army race), per free settlement spot on own roads. */
  devCard: number;
  armyPlayed: number;
  spot: number;
  /** Per distinct resource the player produces. */
  diversity: number;
  /** Expansion: per improvement level (squared-ish), per unit of active knight strength, per progress card. */
  improvement: number;
  knight: number;
  boon: number;
  /** Share of the opponents' score subtracted. */
  opponents: number;
  resource: Record<string, number>;
}

export const DEFAULT_EVAL: EvalWeights = {
  vp: 10,
  production: 0.35,
  card: 0.35,
  handCap: 4,
  overLimit: 0.6,
  goalReady: 3,
  road: 0.25,
  devCard: 2.2,
  armyPlayed: 0.9,
  spot: 1.1,
  diversity: 1.4,
  improvement: 1.2,
  knight: 0.9,
  boon: 0.8,
  opponents: 0.5,
  resource: { wood: 1, brick: 1, wool: 0.7, grain: 1.1, ore: 1.1 },
};

const COM_RES = { forest: 'scroll', pasture: 'fabric', mountains: 'ingot' } as const;

function worth(s: GameState, p: PlayerId, e: EvalWeights): number {
  const pl = s.players[p];
  if (pl === undefined) return 0;
  const topo = topologyFor(s.board);
  let score = e.vp * victoryPoints(s, p);

  // production: pips under the player's pieces
  let prod = 0;
  s.vertices.forEach((b, v) => {
    if (b === null || b.owner !== p) return;
    const mult = b.kind === 'city' ? 2 : 1;
    for (const h of topo.vertexHexes[v] as readonly number[]) {
      const hex = s.board.hexes[h];
      if (hex === undefined || hex.token === null || h === s.robber) continue;
      const res = TERRAIN_RESOURCE[hex.terrain];
      if (res === null) continue;
      prod += (PIPS[hex.token] ?? 0) * mult * (e.resource[res] ?? 1);
      if (s.exp !== undefined && b.kind === 'city' && hex.terrain in COM_RES)
        prod += (PIPS[hex.token] ?? 0) * 0.6;
    }
  });
  score += e.production * prod;
  const kinds = new Set<string>();
  s.vertices.forEach((b, v) => {
    if (b === null || b.owner !== p) return;
    for (const h of topo.vertexHexes[v] as readonly number[]) {
      const hex = s.board.hexes[h];
      const r = hex === undefined ? null : TERRAIN_RESOURCE[hex.terrain];
      if (r !== null && hex?.token !== null) kinds.add(r);
    }
  });
  score += e.diversity * kinds.size;
  score += e.devCard * (pl.devCards.length + pl.newDevCards.length);
  score += e.armyPlayed * Math.min(pl.knightsPlayed, 3);
  // free settlement spots on the player's roads (what a new road is for)
  let spots = 0;
  for (let v = 0; v < s.vertices.length; v++) {
    if (s.vertices[v] !== null) continue;
    const nb = topo.vertexNeighbors[v] as readonly number[];
    if (nb.some((n) => s.vertices[n] !== null)) continue;
    if ((topo.vertexEdges[v] as readonly number[]).some((ed) => s.edges[ed] === p)) spots++;
  }
  score += e.spot * Math.min(spots, 3);

  // cards: a few of each kind are worth keeping, a big hand is a target
  let cards = 0;
  for (const r of RESOURCES) {
    cards += Math.min(pl.hand[r], e.handCap) * (e.resource[r] ?? 1);
  }
  const comm = s.exp?.commodities[p];
  let total = RESOURCES.reduce((n, r) => n + pl.hand[r], 0);
  if (comm !== undefined) {
    const c = comm.fabric + comm.ingot + comm.scroll;
    cards += 0.6 * Math.min(c, 6);
    total += c;
  }
  score += e.card * cards - e.overLimit * Math.max(0, total - 7);

  // how close the nearest goal is
  const ready = (cost: Hand): number =>
    1 - missingCount(cost, pl.hand) / RESOURCES.reduce((n, r) => n + cost[r], 0);
  score +=
    e.goalReady * Math.max(ready(COSTS.city), ready(COSTS.settlement), 0.5 * ready(COSTS.road));
  score += e.road * longestRoadLength(s, p);

  const x = s.exp;
  if (x !== undefined) {
    let lv = 0;
    for (const t of TRACKS) lv += (x.improvements[p]?.[t] ?? 0) ** 1.3;
    score += e.improvement * lv;
    const cities = s.vertices.filter((b) => b !== null && b.kind === 'city').length;
    const mine = x.knights.reduce(
      (n, k) => n + (k.owner === p ? k.level * (k.active ? 1 : 0.3) : 0),
      0,
    );
    score += e.knight * Math.min(mine, Math.max(2, cities / 2));
    score += e.boon * Math.min(x.boons[p]?.length ?? 0, 4);
  }
  return score;
}

/** How good `s` is for `me`: own worth minus a share of the others'. */
export function evaluate(s: GameState, me: PlayerId, e: EvalWeights): number {
  let others = 0;
  for (const p of [0, 1, 2, 3] as const) if (p !== me) others += worth(s, p, e);
  return worth(s, me, e) - (e.opponents * others) / 3;
}
