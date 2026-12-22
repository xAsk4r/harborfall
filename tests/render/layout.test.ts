import { describe, expect, it } from 'vitest';
import { createGame, MAP_IDS, topologyFor, TOPOLOGY } from '../../src/engine';
import { createLayout } from '../../src/render/layout';

const R = 100;
const L = createLayout(R);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

describe('flat-top layout', () => {
  it('has hex corners due east and west, and flat top and bottom edges', () => {
    const c = L.hexCorners();
    const pts = Array.from({ length: 6 }, (_, i) => [c[2 * i] as number, c[2 * i + 1] as number]);
    expect(pts.some(([x, y]) => near(x as number, R) && near(y as number, 0))).toBe(true);
    expect(pts.filter(([, y]) => near(y as number, (-R * Math.sqrt(3)) / 2))).toHaveLength(2);
  });

  it('puts every hex vertex on a corner of that hex', () => {
    const c = L.hexCorners();
    TOPOLOGY.hexVertices.forEach((vs, h) => {
      const o = L.hex(h);
      for (const v of vs) {
        const p = L.vertex(v);
        const hit = [0, 1, 2, 3, 4, 5].some(
          (i) => near(o.x + (c[2 * i] as number), p.x) && near(o.y + (c[2 * i + 1] as number), p.y),
        );
        expect(hit, `hex ${h} vertex ${v}`).toBe(true);
      }
    });
  });

  it('gives all 19 hexes, 54 vertices and 72 edges distinct spots', () => {
    const spots = [
      TOPOLOGY.hexes.map((_, i) => L.hex(i)),
      TOPOLOGY.vertexPos.map((_, i) => L.vertex(i)),
      TOPOLOGY.edgeVertices.map((_, i) => L.edge(i)),
    ];
    expect(spots.map((s) => s.length)).toEqual([19, 54, 72]);
    for (const list of spots)
      list.forEach((a, i) =>
        list
          .slice(i + 1)
          .forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(R / 2)),
      );
  });

  it('rotates the board and does not mirror it', () => {
    // hex 0, its east neighbour and a hex in the last row keep their winding
    const cross = (
      p: { x: number; y: number },
      q: { x: number; y: number },
      r: { x: number; y: number },
    ) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const lattice = (i: number) => {
      const { q, r } = TOPOLOGY.hexes[i] as { q: number; r: number };
      return { x: (2 * q + r) * Math.sqrt(3), y: 3 * r };
    };
    expect(Math.sign(cross(L.hex(0), L.hex(1), L.hex(18)))).toBe(
      Math.sign(cross(lattice(0), lattice(1), lattice(18))),
    );
  });
});

describe('layout of the sea maps', () => {
  it.each(MAP_IDS)('%s: every spot lies inside the bounds, which touch the outer corners', (id) => {
    const topo = topologyFor({ map: id });
    const S = createLayout(R, topo);
    const b = S.bounds;
    const pts = topo.vertexPos.map((_, v) => S.vertex(v));
    expect(Math.min(...pts.map((p) => p.x))).toBeCloseTo(b.x);
    expect(Math.max(...pts.map((p) => p.x))).toBeCloseTo(b.x + b.width);
    expect(Math.min(...pts.map((p) => p.y))).toBeCloseTo(b.y);
    expect(Math.max(...pts.map((p) => p.y))).toBeCloseTo(b.y + b.height);
    // portrait after the quarter turn, which is what a phone needs
    expect(b.height).toBeGreaterThan(b.width);
  });

  it('centres the base island on the origin', () => {
    expect(L.bounds.x + L.bounds.width / 2).toBeCloseTo(0);
    expect(L.bounds.y + L.bounds.height / 2).toBeCloseTo(0);
  });

  it('points a harbor away from the land it belongs to', () => {
    for (const id of MAP_IDS) {
      const g = createGame({ seed: 1, map: id });
      const topo = topologyFor(g.board);
      const S = createLayout(R, topo);
      for (const hb of g.board.harbors) {
        const land = (topo.edgeHexes[hb.edge] as readonly number[]).filter(
          (h) => g.board.hexes[h]?.terrain !== 'sea',
        );
        const n = S.outward(hb.edge, land[0] as number);
        const e = S.edge(hb.edge);
        const sea = (topo.edgeHexes[hb.edge] as readonly number[]).find((h) => h !== land[0]);
        const c = S.hex(sea as number);
        expect(e.x + (n.x * R * Math.sqrt(3)) / 2).toBeCloseTo(c.x);
        expect(e.y + (n.y * R * Math.sqrt(3)) / 2).toBeCloseTo(c.y);
      }
    }
  });
});
