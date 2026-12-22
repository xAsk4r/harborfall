import {
  createGame,
  topologyFor,
  type GameState,
  type PlayerId,
  type Topology,
} from '../../../src/engine';
import {
  edgeByPirate,
  edgeHidden,
  edgeTouchesLand,
  edgeTouchesSea,
} from '../../../src/engine/sea/rules';

export const smain = (
  map = 'great_isle',
  mode: 'base' | 'expansion' = 'base',
  current: PlayerId = 0,
): GameState => ({ ...createGame({ seed: 1, mode, map }), phase: 'main', current });

export const topo = (s: GameState): Topology => topologyFor(s.board);
export const sea = (s: GameState) => s.sea as NonNullable<GameState['sea']>;
export const ends = (s: GameState, e: number) =>
  topo(s).edgeVertices[e] as readonly [number, number];
export const edgesAt = (s: GameState, v: number) => topo(s).vertexEdges[v] as readonly number[];
export const hexesAt = (s: GameState, v: number) => topo(s).vertexHexes[v] as readonly number[];
export const cornersOf = (s: GameState, h: number) => topo(s).hexVertices[h] as readonly number[];
export const terrainOf = (s: GameState, h: number) => s.board.hexes[h]?.terrain;

export const onLand = (s: GameState, v: number): boolean =>
  hexesAt(s, v).some((h) => terrainOf(s, h) !== 'sea');
export const onSea = (s: GameState, v: number): boolean =>
  hexesAt(s, v).some((h) => terrainOf(s, h) === 'sea');
export const isCoast = (s: GameState, v: number): boolean => onLand(s, v) && onSea(s, v);

export const forShip = (s: GameState) => (e: number) =>
  edgeTouchesSea(s, e) && !edgeHidden(s, e) && !edgeByPirate(s, e);
export const forRoad = (s: GameState) => (e: number) => edgeTouchesLand(s, e) && !edgeHidden(s, e);

export interface Path {
  readonly vs: number[];
  readonly es: number[];
}

/** First self-avoiding path of `n` edges from `start` that satisfies both predicates. */
export function path(
  s: GameState,
  start: number,
  n: number,
  edgeOk: (e: number) => boolean,
  vertexOk: (v: number, i: number) => boolean = () => true,
): Path | null {
  const vs = [start];
  const es: number[] = [];
  const walk = (): boolean => {
    if (es.length === n) return true;
    const v = vs[vs.length - 1] as number;
    for (const e of edgesAt(s, v)) {
      const [a, b] = ends(s, e);
      const w = a === v ? b : a;
      if (!edgeOk(e) || vs.includes(w) || !vertexOk(w, vs.length)) continue;
      vs.push(w);
      es.push(e);
      if (walk()) return true;
      vs.pop();
      es.pop();
    }
    return false;
  };
  return walk() ? { vs, es } : null;
}

/** The first vertex for which `find` returns something. */
export function search<T>(s: GameState, find: (v: number) => T | null): T {
  for (let v = 0; v < topo(s).vertexPos.length; v++) {
    const got = find(v);
    if (got !== null) return got;
  }
  throw new Error('nothing matches');
}

/** A path of `n` ship edges starting on the coast (where a building may stand). */
export const coastPath = (
  s: GameState,
  n: number,
  vertexOk?: (v: number, i: number) => boolean,
): Path => search(s, (v) => (isCoast(s, v) ? path(s, v, n, forShip(s), vertexOk) : null));

export const ships = (s: GameState, p: PlayerId, es: readonly number[]): GameState => ({
  ...s,
  sea: { ...sea(s), ships: sea(s).ships.map((o, e) => (es.includes(e) ? p : o)) },
});

export const seaPatch = (
  s: GameState,
  patch: Partial<NonNullable<GameState['sea']>>,
): GameState => ({
  ...s,
  sea: { ...sea(s), ...patch },
});

/** A sea hex whose six edges are all open water or coast, away from the pirate. */
export const freeSeaHex = (s: GameState): number =>
  s.board.hexes.findIndex(
    (h, i) =>
      h.terrain === 'sea' &&
      i !== sea(s).pirate &&
      cornersOf(s, i).every((v) => hexesAt(s, v).length === 3 && !onLand(s, v)),
  );
