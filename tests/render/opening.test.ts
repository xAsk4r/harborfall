import { describe, expect, it } from 'vitest';
import { layIsland, type Laid } from '../../src/render/opening';
import { MOTION } from '../../src/render/motion';

const piece = (x: number, y: number): Laid => ({
  x,
  y,
  alpha: 1,
  scale: {
    x: 0.5,
    y: 0.5,
    set(a, b = a) {
      this.x = a;
      this.y = b;
    },
  },
});

describe('the opening of a computer game', () => {
  const { ms } = MOTION;

  it('lays land from the middle, then settles the numbers, and ends exactly as it was', () => {
    const land = [piece(300, 0), piece(0, 0), piece(-200, 0)];
    const numbers = [piece(300, 0), piece(0, 0)];
    const shore = [piece(0, 0)];
    const late = [piece(0, 0)];
    const before = JSON.stringify([land, numbers, shore, late]);
    const pose = layIsland({ land, numbers, shore, late }, MOTION);
    pose(0);
    for (const p of [...land, ...numbers, ...shore, ...late]) expect(p.alpha).toBe(0);
    pose(ms.tile / 2);
    // the middle comes first, the edge last
    expect(land[1]?.alpha).toBeGreaterThan(land[2]?.alpha ?? 1);
    expect(land[0]?.alpha).toBe(0);
    expect(numbers.every((p) => p.alpha === 0)).toBe(true);
    pose(ms.tiles + ms.tile);
    expect(land.every((p) => p.alpha === 1 && p.scale.x === 0.5)).toBe(true);
    pose(ms.open);
    expect(JSON.stringify([land, numbers, shore, late])).toBe(before);
  });

  it('has every number at rest before the interface has arrived', () => {
    expect(ms.numbersAt + ms.numbers + ms.number).toBeLessThanOrEqual(ms.open);
    expect(ms.barsAt + ms.fade).toBeLessThanOrEqual(ms.open);
  });
});
