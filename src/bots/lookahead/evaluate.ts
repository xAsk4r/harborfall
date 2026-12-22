import {
  RESOURCES,
  TERRAIN_RESOURCE,
  topologyFor,
  TRACKS,
  longestRoadLength,
  victoryPoints,
  viewFor,
  type GameState,
  type Hand,
  type PlayerId,
} from '../../engine';
import { PIPS } from '../heuristic/board';
import { COSTS, makeCtx, missingCount } from '../heuristic/goal';
import { PIECE_COST, pirateScore, prospects } from '../heuristic/sea';
import { DEFAULT_WEIGHTS } from '../heuristic/weights';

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
  /** Read only when the sea module is on. */
  sea: {
    /** Value of a gold pip next to a pip of grain. */
    gold: number;
    /** Per point of the best spot or frontier the own network can reach next. */
    reach: number;
    /** Per point of the pirate's standing (see pirateScore). */
    pirate: number;
    /** Replaces the lookahead's bonus for the base bot's own choice. */
    prior: number;
    /** 0: setup placements are left to the base bot, which plans islands; 1: looked ahead too. */
    setup: number;
    /** The same switch for expansion games. */
    setupExpansion: number;
  };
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
  sea: { gold: 1.2, reach: 0.5, pirate: 0.3, prior: 4, setup: 1, setupExpansion: 0 },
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
      if (hex.terrain === 'gold')
        prod += (PIPS[hex.token] ?? 0) * mult * e.sea.gold * (e.resource['grain'] ?? 1);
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
    if (
      (topo.vertexEdges[v] as readonly number[]).some(
        (ed) => s.edges[ed] === p || s.sea?.ships[ed] === p,
      )
    )
      spots++;
  }
  score += e.spot * Math.min(spots, 3);

  // cards: a few of each kind are worth keeping, a big hand is a target
  // a gold pick still owed is as good as a card
  let cards = s.sea === undefined ? 0 : s.sea.gold.filter((x) => x === p).length;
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
  const piece =
    s.sea === undefined ? ready(COSTS.road) : Math.max(ready(COSTS.road), ready(PIECE_COST.ship));
  score += e.goalReady * Math.max(ready(COSTS.city), ready(COSTS.settlement), 0.5 * piece);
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

/**
 * What one ply cannot see of a ship: where the network now leads, and what the pirate blocks. Only
 * worked out for the player choosing (route planning for all four would cost too much).
 */
function seaWorth(s: GameState, me: PlayerId, e: EvalWeights): number {
  const view = viewFor(s, me);
  const c = makeCtx(view, DEFAULT_WEIGHTS, Infinity);
  const pirate = pirateScore(view, (view.sea as NonNullable<typeof view.sea>).pirate, c.w);
  return e.sea.reach * prospects(view, c) + e.sea.pirate * pirate;
}

/** How good `s` is for `me`: own worth minus a share of the others'. */
export function evaluate(s: GameState, me: PlayerId, e: EvalWeights): number {
  let others = 0;
  for (const p of [0, 1, 2, 3] as const) if (p !== me) others += worth(s, p, e);
  const own = worth(s, me, e) + (s.sea === undefined ? 0 : seaWorth(s, me, e));
  return own - (e.opponents * others) / 3;
}
