/**
 * Seafaring knowledge of the heuristic bot: where ships and roads can lead, what an island or an
 * unexplored corner is worth, the longest-route race, gold and the pirate. Everything here reads
 * only public data (the redacted view and the map file), and only runs when the module is on.
 */
import {
  SEA_MAPS,
  SHIPS_PER_PLAYER,
  longestRoadLength,
  topologyFor,
  type Action,
  type Board,
  type GameState,
  type Hand,
  type PlayerId,
  type PlayerView,
  type Resource,
} from '../../engine';
import { PIPS, isFree, publicVp, verts, vertexScore } from './board';
import type { Ctx, Goal } from './goal';
import type { Weights } from './weights';

export type Piece = 'road' | 'ship';
export interface PieceStep {
  readonly edge: number;
  readonly piece: Piece;
}
/** What a plan needs next. Road and ship join only at a building, so that may have to come first. */
export type Step = PieceStep | { readonly vertex: number; readonly piece: 'settlement' };

/** What route planning needs to know, from one player's point of view. */
export interface Net {
  readonly board: Board;
  readonly vertices: GameState['vertices'];
  readonly edges: GameState['edges'];
  readonly ships: readonly (PlayerId | null)[];
  readonly pirate: number;
  readonly knights: readonly { readonly vertex: number; readonly owner: PlayerId }[];
  readonly me: PlayerId;
  readonly roadsLeft: number;
  readonly shipsLeft: number;
  readonly settlementsLeft: number;
  /** Islands that will not pay the bonus again: home islands and those already paid. */
  readonly done: readonly string[];
  /** No island bonus has been paid to the player yet. */
  readonly landlocked: boolean;
  readonly expansion: boolean;
  /** Public odds that a hidden hex is land, while their island can still pay the bonus. */
  readonly unexplored: number;
}

/** Share of land in the public pool; 0 once the hidden island has paid this player. */
function unexploredPrize(view: PlayerView): number {
  const sea = view.sea as NonNullable<PlayerView['sea']>;
  const pool = sea.hiddenPool.terrains;
  const zone = SEA_MAPS[view.board.map as string]?.tiles[sea.hidden[0] ?? -1]?.island;
  if (pool.length === 0 || zone === null || zone === undefined) return 0;
  if ((sea.bonus[view.viewer] ?? []).includes(zone)) return 0;
  return pool.filter((t) => t !== 'sea').length / pool.length;
}

export function netOf(view: PlayerView): Net {
  const sea = view.sea as NonNullable<PlayerView['sea']>;
  const me = view.viewer;
  return {
    board: view.board,
    vertices: view.vertices,
    edges: view.edges,
    ships: sea.ships,
    pirate: sea.pirate,
    knights: view.exp?.knights ?? [],
    me,
    roadsLeft: view.me.piecesLeft.road,
    settlementsLeft: view.me.piecesLeft.settlement,
    shipsLeft: SHIPS_PER_PLAYER - sea.ships.filter((o) => o === me).length,
    done: [...(sea.home[me] ?? []), ...(sea.bonus[me] ?? [])],
    landlocked: (sea.bonus[me]?.length ?? 0) === 0,
    expansion: view.exp !== undefined,
    unexplored: unexploredPrize(view),
  };
}

const isKnownLand = (board: Board, h: number): boolean => {
  const t = board.hexes[h]?.terrain;
  return t !== 'sea' && t !== 'unknown';
};

/** The island a corner belongs to, or null when no charted land touches it. */
export function islandAt(board: Board, v: number): string | null {
  const tiles = SEA_MAPS[board.map as string]?.tiles;
  for (const h of topologyFor(board).vertexHexes[v] as readonly number[]) {
    const id = tiles?.[h]?.island;
    if (id !== null && id !== undefined && isKnownLand(board, h)) return id;
  }
  return null;
}

/** Hidden hexes touching a corner: a road or ship arriving there turns them up. */
export const hiddenAt = (board: Board, v: number): number =>
  (topologyFor(board).vertexHexes[v] as readonly number[]).filter(
    (h) => board.hexes[h]?.terrain === 'unknown',
  ).length;

/** Pips a settlement on `v` would get from gold hexes (any resource the owner likes). */
export function goldPips(board: Board, v: number): number {
  let n = 0;
  for (const h of topologyFor(board).vertexHexes[v] as readonly number[]) {
    const hex = board.hexes[h];
    if (hex?.terrain === 'gold') n += PIPS[hex.token ?? 0] ?? 0;
  }
  return n;
}

/** vertexScore plus what only this module has: gold. */
export function spotScore(view: PlayerView, v: number, c: Ctx): number {
  return (
    vertexScore(view, v, c.w, c.mine, c.pips) +
    goldPips(view.board, v) * c.w.sea.gold * c.w.resource.grain
  );
}

export interface Reach {
  /** Cost of the pieces still to be placed before the corner is on the player's network. */
  readonly dist: readonly number[];
  /** What has to be built first on the way (null when already connected). */
  readonly first: readonly (Step | null)[];
}

// how the network arrives at a corner: from a building (either piece may leave), by road, by ship
const HUB = 0;
const ROAD = 1;
const SHIP = 2;

/** Cheapest way to every corner, where road and ship join only at an own (or future) building. */
export function reach(net: Net, w: Weights): Reach {
  const topo = topologyFor(net.board);
  const n = net.vertices.length;
  const cost = new Array<number>(n * 3).fill(Infinity);
  const first = new Array<Step | null>(n * 3).fill(null);
  const buckets: number[][] = [];
  const push = (state: number, c: number, step: Step | null): void => {
    if (c >= (cost[state] as number)) return;
    cost[state] = c;
    first[state] = step;
    (buckets[c] ??= []).push(state);
  };
  const barred = (v: number): boolean => {
    const b = net.vertices[v];
    return (
      (b !== null && b !== undefined && b.owner !== net.me) ||
      net.knights.some((k) => k.vertex === v && k.owner !== net.me)
    );
  };
  net.vertices.forEach((b, v) => {
    if (b !== null && b.owner === net.me) push(v * 3 + HUB, 0, null);
  });
  net.edges.forEach((owner, e) => {
    const kind = owner === net.me ? ROAD : net.ships[e] === net.me ? SHIP : null;
    if (kind !== null)
      for (const v of topo.edgeVertices[e] as readonly number[]) push(v * 3 + kind, 0, null);
  });

  // per edge: may a new road / ship go there
  const land: boolean[] = [];
  const water: boolean[] = [];
  const pirate: boolean[] = [];
  topo.edgeHexes.forEach((hs, e) => {
    const terrain = hs.map((h) => net.board.hexes[h]?.terrain);
    const open = net.edges[e] === null && net.ships[e] === null && !terrain.includes('unknown');
    land[e] = open && net.roadsLeft > 0 && terrain.some((t) => t !== 'sea');
    water[e] = open && net.shipsLeft > 0 && terrain.includes('sea');
    pirate[e] = hs.includes(net.pirate);
  });

  for (let c = 0; c < buckets.length; c++) {
    for (const state of buckets[c] ?? []) {
      if (cost[state] !== c) continue;
      const v = Math.floor(state / 3);
      const kind = state % 3;
      if (barred(v)) continue;
      // a settlement built on the way would let the other kind of piece continue
      if (
        kind !== HUB &&
        net.settlementsLeft > 0 &&
        net.vertices[v] === null &&
        (topo.vertexNeighbors[v] as readonly number[]).every((u) => net.vertices[u] === null) &&
        (topo.vertexHexes[v] as readonly number[]).some((h) => isKnownLand(net.board, h))
      )
        push(v * 3 + HUB, c + w.sea.switchCost, first[state] ?? { vertex: v, piece: 'settlement' });
      for (const e of topo.vertexEdges[v] as readonly number[]) {
        const [a, b] = topo.edgeVertices[e] as readonly [number, number];
        const u = a === v ? b : a;
        // a piece leaves by its own kind, or either kind from a building
        if (kind !== SHIP) {
          if (net.edges[e] === net.me) push(u * 3 + ROAD, c, first[state] as Step | null);
          else if (land[e]) push(u * 3 + ROAD, c + 1, first[state] ?? { edge: e, piece: 'road' });
        }
        if (kind !== ROAD) {
          if (net.ships[e] === net.me) push(u * 3 + SHIP, c, first[state] as Step | null);
          else if (water[e]) {
            const extra = pirate[e] ? w.sea.pirateCost : 0;
            push(u * 3 + SHIP, c + 1 + extra, first[state] ?? { edge: e, piece: 'ship' });
          }
        }
      }
    }
  }

  const dist: number[] = [];
  const step: (Step | null)[] = [];
  for (let v = 0; v < n; v++) {
    let best = v * 3;
    for (const s of [v * 3 + ROAD, v * 3 + SHIP])
      if ((cost[s] as number) < (cost[best] as number)) best = s;
    dist[v] = cost[best] as number;
    step[v] = first[best] as Step | null;
  }
  return { dist, first: step };
}

export interface Target {
  readonly v: number;
  readonly d: number;
  readonly value: number;
  readonly step: Step | null;
}

/** The island bonus a settlement on `v` would pay. */
export const bonusAt = (net: Net, v: number): boolean => {
  const island = islandAt(net.board, v);
  return island !== null && !net.done.includes(island);
};

/** What a paying island adds to a spot; expansion games have their own numbers. */
function islandValue(net: Net, w: Weights, first: boolean): number {
  const extra = net.expansion ? w.sea.firstIslandExp : w.sea.firstIsland;
  return (net.expansion ? w.sea.islandExp : w.sea.island) + (first ? extra : 0);
}

/** Best settlement spot reachable from the network, or null. */
export function bestSpot(view: PlayerView, net: Net, r: Reach, c: Ctx): Target | null {
  const { w } = c;
  let best: Target | null = null;
  for (let v = 0; v < net.vertices.length; v++) {
    const d = r.dist[v] as number;
    if (d > w.sea.maxDist || !isFree(view, v) || islandAt(net.board, v) === null) continue;
    const value =
      spotScore(view, v, c) * w.settleScore +
      (bonusAt(net, v) ? islandValue(net, w, net.landlocked) : 0) -
      d * w.sea.dist;
    if (best === null || value > best.value)
      best = { v, d, value, step: r.first[v] as Step | null };
  }
  return best;
}

/** Best corner to sail or build to in order to turn up hidden hexes, or null. */
export function bestFrontier(net: Net, r: Reach, w: Weights): Target | null {
  let best: Target | null = null;
  // beyond the free card, the unexplored land is an island of its own that pays the bonus
  const prize = net.unexplored * w.sea.prize * islandValue(net, w, net.landlocked);
  for (let v = 0; v < net.vertices.length; v++) {
    const d = r.dist[v] as number;
    if (d < 1 || d > w.sea.maxDist) continue;
    const hidden = hiddenAt(net.board, v);
    if (hidden === 0) continue;
    const value = hidden * w.sea.explore + prize - d * w.sea.dist;
    if (best === null || value > best.value)
      best = { v, d, value, step: r.first[v] as Step | null };
  }
  return best;
}

const asState = (view: PlayerView): GameState => view as unknown as GameState;

/** The view with one more own piece on the board (a copy; for comparing placements). */
export function withPiece(view: PlayerView, step: PieceStep, lifted?: number): PlayerView {
  const sea = view.sea as NonNullable<PlayerView['sea']>;
  const ships = [...sea.ships];
  if (lifted !== undefined) ships[lifted] = null;
  let edges = view.edges;
  if (step.piece === 'ship') ships[step.edge] = view.viewer;
  else edges = edges.map((o, e) => (e === step.edge ? view.viewer : o));
  return { ...view, edges, sea: { ...sea, ships } };
}

export const routeLength = (view: PlayerView, p: PlayerId = view.viewer): number =>
  longestRoadLength(asState(view), p);

/** Pieces still needed to take the longest route, or (holding it) how close the nearest rival is. */
function race(view: PlayerView, w: Weights): { urgent: boolean; mine: number } {
  const me = view.viewer;
  const mine = routeLength(view);
  const rivals = Math.max(...view.others.map((o) => routeLength(view, o.id)));
  const holder = view.awards.longestRoad;
  const urgent =
    holder === me ? rivals >= mine - 1 : Math.max(5, rivals + 1) - mine <= w.sea.routeReach;
  return { urgent, mine };
}

/** The buildable edge that lengthens the own route the most, or null if none does. */
export function routeStep(view: PlayerView, w: Weights): { step: PieceStep; gain: number } | null {
  const net = netOf(view);
  const topo = topologyFor(view.board);
  const mine = routeLength(view);
  const own = (v: number): boolean =>
    view.vertices[v]?.owner === view.viewer ||
    (topo.vertexEdges[v] as readonly number[]).some(
      (e) => view.edges[e] === view.viewer || net.ships[e] === view.viewer,
    );
  let best: { step: PieceStep; gain: number; score: number } | null = null;
  for (let e = 0; e < view.edges.length; e++) {
    if (view.edges[e] !== null || net.ships[e] !== null) continue;
    if (!(topo.edgeVertices[e] as readonly number[]).some(own)) continue;
    const hs = topo.edgeHexes[e] as readonly number[];
    const terrain = hs.map((h) => view.board.hexes[h]?.terrain);
    if (terrain.includes('unknown')) continue;
    const pieces: Piece[] = [];
    if (net.roadsLeft > 0 && terrain.some((t) => t !== 'sea')) pieces.push('road');
    if (net.shipsLeft > 0 && terrain.includes('sea') && !hs.includes(net.pirate))
      pieces.push('ship');
    for (const piece of pieces) {
      const step = { edge: e, piece };
      const gain = routeLength(withPiece(view, step)) - mine;
      if (gain <= 0) continue;
      const hidden = (topo.edgeVertices[e] as readonly number[]).reduce(
        (n, v) => n + hiddenAt(view.board, v),
        0,
      );
      const score = gain + 0.1 * hidden * w.sea.explore;
      if (best === null || score > best.score) best = { step, gain, score };
    }
  }
  return best;
}

export interface GoalOption {
  readonly goal: Goal;
  readonly value: number;
}

const h = (o: Partial<Hand>): Hand => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0, ...o });
export const PIECE_COST: Readonly<Record<Piece, Hand>> = {
  road: h({ wood: 1, brick: 1 }),
  ship: h({ wood: 1, wool: 1 }),
};
const SETTLEMENT = h({ wood: 1, brick: 1, wool: 1, grain: 1 });

/** Settlement, road, ship and exploration goals (city and development card stay with the caller). */
export function seaGoals(c: Ctx): GoalOption[] {
  const { view, w } = c;
  const out: GoalOption[] = [];
  const net = netOf(view);
  const r = reach(net, w);
  const toward = (t: Target, step: Step, value: number): GoalOption =>
    step.piece === 'settlement'
      ? { goal: { kind: 'settlement', cost: SETTLEMENT, target: step.vertex, roadsLeft: 0 }, value }
      : {
          goal: {
            kind: step.piece,
            cost: PIECE_COST[step.piece],
            target: t.v,
            roadsLeft: t.d,
            edge: step.edge,
          },
          value,
        };

  const spot = view.me.piecesLeft.settlement > 0 ? bestSpot(view, net, r, c) : null;
  if (spot !== null) {
    if (spot.d === 0)
      out.push({
        goal: { kind: 'settlement', cost: SETTLEMENT, target: spot.v, roadsLeft: 0 },
        value: w.goalSettlement + spot.value,
      });
    else if (spot.step !== null) out.push(toward(spot, spot.step, w.goalRoad + spot.value));
  }
  const frontier = bestFrontier(net, r, w);
  if (frontier !== null && frontier.step !== null)
    out.push(toward(frontier, frontier.step, w.sea.frontier + frontier.value));

  if (race(view, w).urgent) {
    const next = routeStep(view, w);
    if (next !== null) {
      const goal: Goal = {
        kind: next.step.piece,
        cost: PIECE_COST[next.step.piece],
        target: null,
        roadsLeft: 1,
        edge: next.step.edge,
      };
      out.push({ goal, value: w.sea.route });
    }
  }
  return out;
}

/** Buildable step of a plan among the legal actions. */
export function findBuild(legal: readonly Action[], goal: Goal): Action | undefined {
  const type = goal.kind === 'ship' ? 'build_ship' : 'build_road';
  return legal.find((a) => a.type === type && a.edge === goal.edge);
}

/** A free road or ship (Road Building, Paved Way). */
export function freePiece(c: Ctx, legal: readonly Action[], goal: Goal | null): Action {
  const { view, w } = c;
  if (goal !== null && (goal.kind === 'road' || goal.kind === 'ship')) {
    const a = findBuild(legal, goal);
    if (a !== undefined) return a;
  }
  // the goal is not a piece (a city, say): still head for the best spot or lengthen the route
  const net = netOf(view);
  const spot = bestSpot(view, net, reach(net, w), c);
  for (const step of [spot?.step, routeStep(view, w)?.step]) {
    if (step === null || step === undefined || step.piece === 'settlement') continue;
    const type = step.piece === 'ship' ? 'build_ship' : 'build_road';
    const a = legal.find((x) => x.type === type && x.edge === step.edge);
    if (a !== undefined) return a;
  }
  return legal[0] as Action;
}

/** What the player's network is worth: the best thing it can reach next. */
export function prospects(view: PlayerView, c: Ctx): number {
  const net = netOf(view);
  const r = reach(net, c.w);
  const spot = view.me.piecesLeft.settlement > 0 ? bestSpot(view, net, r, c) : null;
  const frontier = bestFrontier(net, r, c.w);
  return Math.max(0, spot?.value ?? 0, 0.5 * (frontier?.value ?? 0));
}

/**
 * Sail a ship only when it clearly helps: it turns up hidden hexes, brings a better spot closer, or
 * (in a route race) lengthens the route. Each move must raise the score, so ships do not shuffle.
 */
export function shipMove(c: Ctx, legal: readonly Action[]): Action | undefined {
  const { view, w } = c;
  const moves = legal.filter(
    (a): a is Extract<Action, { type: 'move_ship' }> => a.type === 'move_ship',
  );
  if (moves.length === 0) return undefined;
  const topo = topologyFor(view.board);
  const { urgent } = race(view, w);
  const score = (v: PlayerView): number =>
    prospects(v, c) + (urgent ? w.sea.moveRoute * routeLength(v) : 0);
  const now = score(view);
  let best: Action | undefined;
  let top = w.sea.moveGain;
  for (const a of moves) {
    const reveals = (topo.edgeVertices[a.to] as readonly number[]).reduce(
      (n, v) => n + hiddenAt(view.board, v),
      0,
    );
    const gain =
      score(withPiece(view, { edge: a.to, piece: 'ship' }, a.from)) - now + reveals * w.sea.explore;
    if (gain > top) {
      top = gain;
      best = a;
    }
  }
  return best;
}

/** Setup: a corner is worth more when ships from it can reach a new island or hidden water. */
export function setupValue(view: PlayerView, v: number, c: Ctx): number {
  const { w } = c;
  const vertices = view.vertices.map((b, i) =>
    i === v ? { owner: view.viewer, kind: 'settlement' as const } : b,
  );
  const next: PlayerView = { ...view, vertices };
  const home = islandAt(view.board, v);
  const base = netOf(next);
  const net: Net = { ...base, done: home === null ? base.done : [...base.done, home] };
  const r = reach(net, w);
  let best = 0;
  for (let u = 0; u < vertices.length; u++) {
    const d = r.dist[u] as number;
    if (d > w.sea.maxDist) continue;
    const prize =
      (isFree(next, u) && bonusAt(net, u) ? islandValue(net, w, false) : 0) +
      hiddenAt(view.board, u) * w.sea.explore;
    if (prize > 0) best = Math.max(best, prize / (1 + d));
  }
  // a second home island is one less island that can ever pay the bonus
  const homes = view.sea?.home[view.viewer] ?? [];
  const spread = home !== null && homes.length > 0 && !homes.includes(home) ? w.sea.spread : 0;
  return spotScore(view, v, c) + w.sea.coast * best - spread;
}

/** Setup road or ship: whichever leads to the better spot or frontier. */
export function setupPiece(c: Ctx, legal: readonly Action[]): Action {
  const { view, w } = c;
  let best = legal[0] as Action;
  let top = -Infinity;
  for (const a of legal) {
    if (a.type !== 'place_setup_road' && a.type !== 'place_setup_ship') continue;
    const piece: Piece = a.type === 'place_setup_ship' ? 'ship' : 'road';
    const next = withPiece(view, { edge: a.edge, piece });
    const net = netOf(next);
    const r = reach(net, w);
    const spot = bestSpot(next, net, r, c);
    const frontier = bestFrontier(net, r, w);
    // spots right next to the start are never free; a piece that leads nowhere scores lowest
    const value = Math.max(spot?.value ?? -100, frontier?.value ?? -100);
    if (value > top) {
      top = value;
      best = a;
    }
  }
  return best;
}

/** Which resource to take from gold: what the goal lacks, else what the hand is short of. */
export function goldPick(c: Ctx, legal: readonly Action[], lack: Hand): Action {
  const { view, w } = c;
  const value = (r: Resource): number =>
    Math.min(lack[r], 1) * 10 + w.resource[r] / (1 + view.me.hand[r]);
  let best = legal[0] as Action;
  let top = -Infinity;
  for (const a of legal) {
    if (a.type !== 'pick_gold') continue;
    const v = value(a.resource);
    if (v > top) {
      top = v;
      best = a;
    }
  }
  return best;
}

/** How good parking the pirate beside `hex` is: it blocks ships there and lets the mover steal. */
export function pirateScore(view: PlayerView, hex: number, w: Weights): number {
  const sea = view.sea as NonNullable<PlayerView['sea']>;
  const topo = topologyFor(view.board);
  const count = [0, 0, 0, 0];
  sea.ships.forEach((o, e) => {
    if (o !== null && (topo.edgeHexes[e] as readonly number[]).includes(hex))
      count[o] = (count[o] as number) + 1;
  });
  let s = 0;
  let victim = 0;
  for (const o of view.others) {
    const n = count[o.id] as number;
    if (n === 0) continue;
    const lead = 1 + w.robberLeader * publicVp(view, o.id);
    s += w.sea.pirate * Math.min(n, 3) * lead;
    if (o.handCount > 0) victim = Math.max(victim, w.sea.steal * lead);
  }
  return s + victim - w.sea.pirateSelf * (count[view.viewer] as number);
}

/** What leaving the robber where it is costs the viewer (it would stay if the pirate moves). */
export function robberStays(view: PlayerView, w: Weights): number {
  const tok = view.board.hexes[view.robber]?.token ?? 0;
  let n = 0;
  for (const v of verts(view, view.robber)) {
    const b = view.vertices[v];
    if (b?.owner === view.viewer) n += (PIPS[tok] ?? 0) * (b.kind === 'city' ? 2 : 1);
  }
  return w.robberSelf * n;
}
