import {
  ISLAND_BONUS_VP,
  RESOURCES,
  TERRAIN_RESOURCE,
  topologyFor,
  type Hand,
  type PlayerId,
  type PlayerView,
  type Resource,
} from '../../engine';
import type { Weights } from './weights';

/** Dots under each number token: the chance (out of 36) that it is rolled. */
export const PIPS: Readonly<Record<number, number>> = {
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  8: 5,
  9: 4,
  10: 3,
  11: 2,
  12: 1,
};

export const zero = (): Hand => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 });
export const total = (h: Hand): number => RESOURCES.reduce((n, r) => n + h[r], 0);
type Boarded = Pick<PlayerView, 'board'>;

export const verts = (view: Boarded, h: number): readonly number[] =>
  topologyFor(view.board).hexVertices[h] as readonly number[];
export const nbrs = (view: Boarded, v: number): readonly number[] =>
  topologyFor(view.board).vertexNeighbors[v] as readonly number[];
export const vEdges = (view: Boarded, v: number): readonly number[] =>
  topologyFor(view.board).vertexEdges[v] as readonly number[];
export const ends = (view: Boarded, e: number): readonly [number, number] =>
  topologyFor(view.board).edgeVertices[e] as readonly [number, number];

/** Pips each resource would give a settlement on vertex `v`. */
export function vertexPips(view: PlayerView, v: number): Hand {
  const out = zero();
  for (const h of topologyFor(view.board).vertexHexes[v] as readonly number[]) {
    const hex = view.board.hexes[h];
    const r = hex ? TERRAIN_RESOURCE[hex.terrain] : null;
    if (r !== null && hex?.token) out[r] += PIPS[hex.token] ?? 0;
  }
  return out;
}

export function boardPips(view: PlayerView): Hand {
  const out = zero();
  for (let v = 0; v < view.vertices.length; v++) {
    const p = vertexPips(view, v);
    for (const r of RESOURCES) out[r] += p[r];
  }
  return out;
}

/** Pips per resource produced by a player's buildings (cities count double). */
export function production(view: PlayerView, p: PlayerId): Hand {
  const out = zero();
  view.vertices.forEach((b, v) => {
    if (b === null || b.owner !== p) return;
    const pp = vertexPips(view, v);
    for (const r of RESOURCES) out[r] += pp[r] * (b.kind === 'city' ? 2 : 1);
  });
  return out;
}

/** Score everyone can see: buildings and awards (hidden victory-point cards excluded). */
export function publicVp(view: PlayerView, p: PlayerId): number {
  let vp = 0;
  for (const b of view.vertices) if (b !== null && b.owner === p) vp += b.kind === 'city' ? 2 : 1;
  if (view.awards.longestRoad === p) vp += 2;
  if (view.awards.largestArmy === p) vp += 2;
  const x = view.exp;
  if (x !== undefined) {
    vp += (x.medals[p] ?? 0) + (x.boonVp[p]?.length ?? 0) + (x.caravan?.owner === p ? 1 : 0);
    for (const v of Object.values(x.metropolis))
      if (v !== null && view.vertices[v]?.owner === p) vp += 2;
  }
  if (view.sea !== undefined) vp += ISLAND_BONUS_VP * (view.sea.bonus[p]?.length ?? 0);
  return vp;
}

/** How good moving the robber onto `hex` is for the viewer (higher is better). */
export function robberScore(view: PlayerView, hex: number, w: Weights): number {
  const tok = view.board.hexes[hex]?.token;
  const pip = tok ? (PIPS[tok] ?? 0) : 0;
  let s = 0;
  for (const v of verts(view, hex)) {
    const b = view.vertices[v];
    if (b === null || b === undefined) continue;
    const mult = b.kind === 'city' ? 2 : 1;
    if (b.owner === view.viewer) s -= w.robberSelf * pip * mult;
    else {
      const cards = view.others.find((o) => o.id === b.owner)?.handCount ?? 0;
      s +=
        w.robberPips * pip * mult * (1 + w.robberLeader * publicVp(view, b.owner)) +
        (cards > 0 ? 1 : 0);
    }
  }
  return s;
}

export const myVp = (view: PlayerView): number =>
  publicVp(view, view.viewer) +
  view.me.devCards.concat(view.me.newDevCards).filter((c) => c === 'victory_point').length;

/** Bank ratio the viewer gets when giving `give`. */
export function ratioFor(view: PlayerView, give: Resource): number {
  let ratio = 4;
  for (const h of view.board.harbors) {
    if (!h.vertices.some((v) => view.vertices[v]?.owner === view.viewer)) continue;
    if (h.type === 'generic') ratio = Math.min(ratio, 3);
    else if (h.type === give) ratio = Math.min(ratio, 2);
  }
  return ratio;
}

export const isFree = (view: PlayerView, v: number): boolean =>
  view.vertices[v] === null &&
  nbrs(view, v).every((n) => view.vertices[n] === null) &&
  // a knight standing there blocks building until it moves
  !view.exp?.knights.some((k) => k.vertex === v);

/** Weighted quality of a settlement spot (see Weights). */
export function vertexScore(
  view: PlayerView,
  v: number,
  w: Weights,
  mine: Hand,
  pips: Hand,
): number {
  const here = vertexPips(view, v);
  const avg = RESOURCES.reduce((n, r) => n + pips[r], 0) / RESOURCES.length;
  let score = 0;
  let kinds = 0;
  for (const r of RESOURCES) {
    if (here[r] === 0) continue;
    kinds++;
    const scarcity = Math.min(1.6, Math.max(0.7, avg / Math.max(1, pips[r]))) ** w.scarcityExp;
    score += here[r] * w.resource[r] * scarcity;
    if (mine[r] === 0) score += w.newResource;
  }
  score += kinds * w.diversity;
  // expansion: a city turns forest, pasture and mountains into commodities as well
  if (view.exp !== undefined) score += w.exp.commodityPips * (here.wood + here.wool + here.ore);
  for (const h of view.board.harbors) {
    if (!h.vertices.includes(v)) continue;
    if (h.type === 'generic') score += w.harborGeneric;
    else score += w.harborSpecific * (here[h.type] + mine[h.type]);
  }
  return score;
}

/**
 * Roads still to build before the player could reach each vertex: own roads cost 0, empty edges 1,
 * opponent roads and opponent-occupied vertices are walls.
 */
export function roadDistances(view: PlayerView, starts: readonly number[]): number[] {
  const me = view.viewer;
  const dist = view.vertices.map(() => Infinity);
  for (const s of starts) dist[s] = 0;
  for (let changed = true; changed;) {
    changed = false;
    topologyFor(view.board).edgeVertices.forEach(([a, b], e) => {
      const owner = view.edges[e];
      if (owner !== null && owner !== me) return;
      const cost = owner === me ? 0 : 1;
      for (const [x, y] of [
        [a, b],
        [b, a],
      ] as const) {
        const bx = view.vertices[x];
        if (bx !== null && bx !== undefined && bx.owner !== me && (dist[x] as number) !== 0)
          continue;
        if ((dist[x] as number) + cost < (dist[y] as number)) {
          dist[y] = (dist[x] as number) + cost;
          changed = true;
        }
      }
    });
  }
  return dist;
}

/** Vertices where the viewer already has a building or a road end. */
export function myNetwork(view: PlayerView): number[] {
  const me = view.viewer;
  const out: number[] = [];
  view.vertices.forEach((b, v) => {
    const blocked = b !== null && b.owner !== me;
    if (blocked) return;
    if (b !== null || vEdges(view, v).some((e) => view.edges[e] === me)) out.push(v);
  });
  return out;
}
