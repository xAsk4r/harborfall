import { describe, expect, it } from 'vitest';
import { EDGE_COUNT, HEX_COUNT, TOPOLOGY as T, VERTEX_COUNT } from '../../src/engine';

describe('topology', () => {
  it('has 19 hexes, 54 vertices, 72 edges, 30 coast edges', () => {
    expect(HEX_COUNT).toBe(19);
    expect(VERTEX_COUNT).toBe(54);
    expect(EDGE_COUNT).toBe(72);
    expect(T.coastRing).toHaveLength(30);
    expect(T.edgeHexes.filter((h) => h.length === 1)).toHaveLength(30);
    expect(T.edgeHexes.filter((h) => h.length === 2)).toHaveLength(42);
  });

  it('vertex degrees match the island shape', () => {
    const byHexes = (n: number) => T.vertexHexes.filter((h) => h.length === n).length;
    expect([byHexes(1), byHexes(2), byHexes(3)]).toEqual([18, 12, 24]);
    expect(T.vertexEdges.filter((e) => e.length === 2)).toHaveLength(18);
    expect(T.vertexEdges.filter((e) => e.length === 3)).toHaveLength(36);
    T.vertexEdges.forEach((e, v) => expect(T.vertexNeighbors[v]).toHaveLength(e.length));
  });

  it('adjacency tables are symmetric', () => {
    T.hexVertices.forEach((vs, h) => {
      expect(vs).toHaveLength(6);
      vs.forEach((v) => expect(T.vertexHexes[v]).toContain(h));
    });
    T.vertexNeighbors.forEach((ns, v) =>
      ns.forEach((n) => expect(T.vertexNeighbors[n]).toContain(v)),
    );
    T.edgeNeighbors.forEach((ns, e) => ns.forEach((n) => expect(T.edgeNeighbors[n]).toContain(e)));
    T.hexNeighbors.forEach((ns, h) => ns.forEach((n) => expect(T.hexNeighbors[n]).toContain(h)));
    T.edgeVertices.forEach(([a, b], e) => {
      expect(a).toBeLessThan(b);
      expect(T.vertexEdges[a]).toContain(e);
      expect(T.vertexEdges[b]).toContain(e);
    });
  });

  it('hex neighbor counts: centre 6, ring 6 hexes of 4.. corners 3', () => {
    const counts = T.hexNeighbors.map((n) => n.length);
    expect(counts.filter((c) => c === 6)).toHaveLength(7);
    expect(counts.filter((c) => c === 4)).toHaveLength(6);
    expect(counts.filter((c) => c === 3)).toHaveLength(6);
  });

  it('coast ring is a closed walk of distinct coast edges', () => {
    expect(new Set(T.coastRing).size).toBe(30);
    T.coastRing.forEach((e, i) => {
      const next = T.coastRing[(i + 1) % 30] as number;
      const shared = (T.edgeVertices[e] as readonly number[]).filter((v) =>
        (T.edgeVertices[next] as readonly number[]).includes(v),
      );
      expect(shared).toHaveLength(1);
    });
  });
});
