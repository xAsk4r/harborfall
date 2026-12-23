import { describe, expect, it } from 'vitest';
import {
  buildBoard,
  buyDev,
  eligible,
  newTable,
  nextTurn,
  parseTable,
  roll,
} from '../../src/ui/table/model';

const rng = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const names = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('tabletop board', () => {
  it.each([
    [4, 19, 9, 1],
    [6, 30, 11, 2],
  ])('for %i players has %i hexes, %i harbors, %i deserts', (players, hexes, harbors, desert) => {
    for (let seed = 1; seed <= 50; seed++) {
      const b = buildBoard(players, rng(seed));
      expect(b.hexes).toHaveLength(hexes);
      expect(b.harbors).toHaveLength(harbors);
      expect(b.hexes.filter((h) => h.terrain === 'desert')).toHaveLength(desert);
      expect(b.hexes.filter((h) => h.token !== 0)).toHaveLength(hexes - desert);
      const red = b.hexes.filter((h) => h.token === 6 || h.token === 8);
      for (const x of red)
        for (const y of red)
          if (x !== y) expect(Math.hypot(x.x - y.x, x.y - y.y)).toBeGreaterThan(1.1);
    }
  });
});

describe('tabletop turn', () => {
  it('rolls once per turn and passes on', () => {
    const r = rng(3);
    const t = newTable(names, 'base', r);
    const rolled = roll(t, r);
    expect(rolled.dice).not.toBeNull();
    expect(roll(rolled, r)).toBe(rolled);
    const next = nextTurn(rolled);
    expect(next.current).toBe(1);
    expect(next.dice).toBeNull();
  });

  it('deals the large dev deck for six players, privately, until it is empty', () => {
    let t = newTable(names, 'base', rng(5));
    expect(t.devDeck).toHaveLength(34);
    for (let i = 0; i < 34; i++) t = buyDev(t, 2);
    expect(t.seats[2]?.dev).toHaveLength(34);
    expect(buyDev(t, 2)).toBe(t);
  });

  it('gives a progress card only to levels that cover the red die', () => {
    const t = newTable(names.slice(0, 3), 'expansion', rng(1));
    const seats = t.seats.map((s, i) => ({ ...s, levels: { ...s.levels, council: i } }));
    // level n reaches red die n+1; level 0 reaches nothing; order starts with the current player
    expect(eligible({ ...t, seats, current: 2 }, 'council', 3)).toEqual([2]);
    expect(eligible({ ...t, seats }, 'council', 2)).toEqual([1, 2]);
  });

  it('refuses a broken save', () => {
    expect(parseTable('{"seats":1}')).toBeNull();
    expect(parseTable('nope')).toBeNull();
    const t = newTable(names, 'expansion', rng(2));
    expect(parseTable(JSON.stringify(t))).toEqual(t);
  });
});

describe('tabletop islands', () => {
  it.each([4, 6])('surrounds the main island with sea and islands for %i players', (players) => {
    const b = buildBoard(players, rng(9), true);
    const land = b.hexes.filter((h) => h.terrain !== 'sea');
    expect(land.length).toBeGreaterThan((players > 4 ? 30 : 19) + 5);
    expect(b.hexes.some((h) => h.terrain === 'gold')).toBe(true);
    for (const h of b.hexes) if (h.terrain === 'sea') expect(h.token).toBe(0);
    const keys = new Set(b.hexes.map((h) => `${h.x.toFixed(1)},${h.y.toFixed(1)}`));
    expect(keys.size).toBe(b.hexes.length);
  });
});
