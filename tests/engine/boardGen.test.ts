import { describe, expect, it } from 'vitest';
import { TOPOLOGY, generateBoard, validateBoard, type Board } from '../../src/engine';

describe('board generation', () => {
  it('10,000 boards are all valid and average under 5 ms', () => {
    let rng = 12345;
    const t0 = performance.now();
    const boards: Board[] = [];
    for (let i = 0; i < 10000; i++) {
      const [b, next] = generateBoard(rng);
      boards.push(b);
      rng = next;
    }
    const avg = (performance.now() - t0) / 10000;
    for (const b of boards) expect(validateBoard(b)).toEqual([]);
    console.log(`avg board generation: ${avg.toFixed(3)} ms`);
    expect(avg).toBeLessThan(5);
  });

  it('is deterministic and varies with the seed', () => {
    expect(generateBoard(7)).toEqual(generateBoard(7));
    expect(generateBoard(7)[0]).not.toEqual(generateBoard(8)[0]);
  });

  it('validateBoard detects broken boards', () => {
    const [b] = generateBoard(1);
    const hot = b.hexes.map((h) => h.token);
    const swap = (hexes: Board['hexes']) => ({ ...b, hexes });
    expect(validateBoard(swap(b.hexes.slice(1)))).toContain('hex count');
    expect(validateBoard({ ...b, harbors: b.harbors.slice(1) })).toContain('harbor count');
    expect(
      validateBoard(swap(b.hexes.map((h) => ({ ...h, terrain: 'forest' as const })))),
    ).toContain('terrain count desert');
    expect(validateBoard(swap(b.hexes.map((h) => ({ ...h, token: 6 }))))).toContain('adjacent 6/8');
    expect(validateBoard(swap(b.hexes.map((h) => ({ ...h, token: 6 }))))).toContain(
      'token multiset',
    );
    expect(
      validateBoard({
        ...b,
        harbors: b.harbors.map((h) => ({
          ...h,
          edge: TOPOLOGY.edgeHexes.findIndex((x) => x.length === 2),
        })),
      }),
    ).toContain('harbor not on coast');
    expect(
      validateBoard({ ...b, harbors: b.harbors.map((h) => ({ ...h, vertices: [0, 1] as const })) }),
    ).toContain('harbors share a vertex');
    expect(
      validateBoard({ ...b, harbors: b.harbors.map((h) => ({ ...h, type: 'generic' as const })) }),
    ).toContain('harbor wood');
    expect(hot).toHaveLength(19);
  });
});
