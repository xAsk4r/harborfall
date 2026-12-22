import { TOPOLOGY, type Topology } from '../engine';

/**
 * Converts the topology's integer lattice into world pixels for a hex radius R. The engine lattice
 * is pointy-top; drawing turns it 90° clockwise, which gives a flat-top board without mirroring it.
 */
export interface Layout {
  readonly R: number;
  hex(h: number): { x: number; y: number };
  vertex(v: number): { x: number; y: number };
  /** Midpoint and angle (radians) of an edge. */
  edge(e: number): {
    x: number;
    y: number;
    angle: number;
    a: { x: number; y: number };
    b: { x: number; y: number };
  };
  /** Corner points of a flat-top hex centred at the origin, scaled by `k`. */
  hexCorners(k?: number): number[];
  /** Centre of any axial hex, on or off the island (for the surrounding sea). */
  axial(q: number, r: number): { x: number; y: number };
  /** Unit vector from the centre of `hex` through its edge `e`: straight out to sea for a harbor. */
  outward(e: number, hex: number): { x: number; y: number };
  /** Box around every vertex of the board. Sea maps are not centred on the origin. */
  readonly bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
}

type LayoutTopology = Pick<Topology, 'hexes' | 'vertexPos' | 'edgeVertices'>;

export function createLayout(R: number, topo: LayoutTopology = TOPOLOGY): Layout {
  const sx = (R * Math.sqrt(3)) / 2;
  const sy = R / 2;
  const fromLattice = (x: number, y: number) => ({ x: -y * sy, y: x * sx });
  const axial = (q: number, r: number) => fromLattice(2 * q + r, 3 * r);
  const vertex = (v: number) => {
    const [x, y] = topo.vertexPos[v] as readonly [number, number];
    return fromLattice(x, y);
  };
  const hex = (h: number) => {
    const { q, r } = topo.hexes[h] as { q: number; r: number };
    return axial(q, r);
  };
  const edge = (e: number) => {
    const [va, vb] = topo.edgeVertices[e] as readonly [number, number];
    const a = vertex(va);
    const b = vertex(vb);
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
      a,
      b,
    };
  };
  const all = topo.vertexPos.map((_, v) => vertex(v));
  const x = Math.min(...all.map((p) => p.x));
  const y = Math.min(...all.map((p) => p.y));
  const bounds = {
    x,
    y,
    width: Math.max(...all.map((p) => p.x)) - x,
    height: Math.max(...all.map((p) => p.y)) - y,
  };
  return {
    R,
    bounds,
    axial,
    hex,
    vertex,
    edge,
    outward(e, h) {
      const m = edge(e);
      const c = hex(h);
      const len = Math.hypot(m.x - c.x, m.y - c.y);
      return { x: (m.x - c.x) / len, y: (m.y - c.y) / len };
    },
    hexCorners(k = 1) {
      const pts: number[] = [];
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3;
        pts.push(Math.cos(ang) * R * k, Math.sin(ang) * R * k);
      }
      return pts;
    },
  };
}

/** Small seeded PRNG for art (stable look across runs). */
export function artRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
