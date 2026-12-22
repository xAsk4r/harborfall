import { AXIAL_DIRECTIONS, buildHexList, hexCorner, type Axial } from './hex';
import { LAYOUTS } from './layouts';

export interface Topology {
  readonly hexes: readonly Axial[];
  readonly hexNeighbors: readonly (readonly number[])[];
  /** Vertex lattice positions (x, y), indexed by vertex id. */
  readonly vertexPos: readonly (readonly [number, number])[];
  readonly hexVertices: readonly (readonly number[])[];
  readonly vertexHexes: readonly (readonly number[])[];
  readonly vertexEdges: readonly (readonly number[])[];
  readonly vertexNeighbors: readonly (readonly number[])[];
  readonly edgeVertices: readonly (readonly [number, number])[];
  readonly edgeHexes: readonly (readonly number[])[];
  readonly edgeNeighbors: readonly (readonly number[])[];
  /** Outer edges of the layout in walking order (30 around the base island). */
  readonly coastRing: readonly number[];
}

/** Every id and adjacency table of a board, derived from its list of hexes (one connected shape). */
export function buildTopology(hexes: readonly Axial[]): Topology {
  const key = (p: readonly [number, number]): string => `${p[0]},${p[1]}`;

  // Vertices: dedupe lattice points, rank by (y, x).
  const seen: Record<string, readonly [number, number]> = {};
  for (const h of hexes) {
    for (let k = 0; k < 6; k++) {
      const p = hexCorner(h, k);
      seen[key(p)] = p;
    }
  }
  const vertexPos = Object.values(seen).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const vertexId: Record<string, number> = {};
  vertexPos.forEach((p, i) => {
    vertexId[key(p)] = i;
  });

  const hexVertices = hexes.map((h) =>
    [0, 1, 2, 3, 4, 5].map((k) => vertexId[key(hexCorner(h, k))] as number),
  );

  // Edges: unordered vertex pairs, ranked by (min, max).
  const pairSeen: Record<string, [number, number]> = {};
  for (const vs of hexVertices) {
    for (let k = 0; k < 6; k++) {
      const a = vs[k] as number;
      const b = vs[(k + 1) % 6] as number;
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      pairSeen[`${lo},${hi}`] = [lo, hi];
    }
  }
  const edgeVertices = Object.values(pairSeen).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const edgeId: Record<string, number> = {};
  edgeVertices.forEach(([a, b], i) => {
    edgeId[`${a},${b}`] = i;
  });

  const vertexHexes: number[][] = vertexPos.map(() => []);
  hexVertices.forEach((vs, h) => vs.forEach((v) => (vertexHexes[v] as number[]).push(h)));

  const vertexEdges: number[][] = vertexPos.map(() => []);
  const vertexNeighbors: number[][] = vertexPos.map(() => []);
  edgeVertices.forEach(([a, b], e) => {
    (vertexEdges[a] as number[]).push(e);
    (vertexEdges[b] as number[]).push(e);
    (vertexNeighbors[a] as number[]).push(b);
    (vertexNeighbors[b] as number[]).push(a);
  });

  const edgeHexes: number[][] = edgeVertices.map(() => []);
  hexVertices.forEach((vs, h) => {
    for (let k = 0; k < 6; k++) {
      const a = vs[k] as number;
      const b = vs[(k + 1) % 6] as number;
      (edgeHexes[edgeId[`${Math.min(a, b)},${Math.max(a, b)}`] as number] as number[]).push(h);
    }
  });

  const edgeNeighbors = edgeVertices.map(([a, b], e) => {
    const set = [...(vertexEdges[a] as number[]), ...(vertexEdges[b] as number[])].filter(
      (x) => x !== e,
    );
    return set.sort((x, y) => x - y);
  });

  const hexIndex: Record<string, number> = {};
  hexes.forEach((h, i) => {
    hexIndex[`${h.q},${h.r}`] = i;
  });
  const hexNeighbors = hexes.map((h) =>
    AXIAL_DIRECTIONS.map((d) => hexIndex[`${h.q + d.q},${h.r + d.r}`]).filter(
      (x): x is number => x !== undefined,
    ),
  );

  // Coast ring: walk coast edges, always leaving through the vertex we did not enter by.
  const coastEdges = edgeHexes.map((hs, e) => (hs.length === 1 ? e : -1)).filter((e) => e >= 0);
  const coastSet = new Set(coastEdges);
  const ring: number[] = [];
  const start = coastEdges[0] as number;
  let edge = start;
  let exit = (edgeVertices[start] as readonly [number, number])[1];
  do {
    ring.push(edge);
    const next = (vertexEdges[exit] as number[]).find(
      (e) => e !== edge && coastSet.has(e),
    ) as number;
    const [a, b] = edgeVertices[next] as readonly [number, number];
    exit = a === exit ? b : a;
    edge = next;
  } while (edge !== start);

  return {
    hexes,
    hexNeighbors,
    vertexPos,
    hexVertices,
    vertexHexes,
    vertexEdges,
    vertexNeighbors,
    edgeVertices,
    edgeHexes,
    edgeNeighbors,
    coastRing: ring,
  };
}

/** The base board: computed once at module load; shared by every base game. */
export const TOPOLOGY: Topology = buildTopology(buildHexList());
export const VERTEX_COUNT = TOPOLOGY.vertexPos.length;
export const EDGE_COUNT = TOPOLOGY.edgeVertices.length;
export const HEX_COUNT = TOPOLOGY.hexes.length;

const cache: Record<string, Topology> = {};

/** The topology of the board a state or view is played on: cached per map id, never stored in state. */
export function topologyFor(board: { readonly map?: string }): Topology {
  const id = board.map;
  if (id === undefined) return TOPOLOGY;
  const known = cache[id];
  if (known !== undefined) return known;
  const hexes = LAYOUTS[id];
  if (hexes === undefined) throw new Error(`unknown map ${id}`);
  return (cache[id] = buildTopology(hexes));
}
