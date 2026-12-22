import { describe, expect, it } from 'vitest';
import { TOPOLOGY } from '../../src/engine';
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
