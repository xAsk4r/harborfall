import { TOPOLOGY } from '../engine';

/** Converts the topology's integer lattice into world pixels for a hex radius R (pointy-top). */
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
  /** Corner points of a pointy-top hex centred at the origin, scaled by `k`. */
  hexCorners(k?: number): number[];
}

export function createLayout(R: number): Layout {
  const sx = (R * Math.sqrt(3)) / 2;
  const sy = R / 2;
  const fromLattice = (x: number, y: number) => ({ x: x * sx, y: y * sy });
  const vertex = (v: number) => {
    const [x, y] = TOPOLOGY.vertexPos[v] as readonly [number, number];
    return fromLattice(x, y);
  };
  return {
    R,
    hex(h) {
      const { q, r } = TOPOLOGY.hexes[h] as { q: number; r: number };
      return fromLattice(2 * q + r, 3 * r);
    },
    vertex,
    edge(e) {
      const [va, vb] = TOPOLOGY.edgeVertices[e] as readonly [number, number];
      const a = vertex(va);
      const b = vertex(vb);
      return {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        angle: Math.atan2(b.y - a.y, b.x - a.x),
        a,
        b,
      };
    },
    hexCorners(k = 1) {
      const pts: number[] = [];
      for (let i = 0; i < 6; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 3;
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
