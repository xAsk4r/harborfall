import { describe, expect, it } from 'vitest';
import {
  buildBoard,
  buyDev,
  canDropBoon,
  toggleDev,
  eligible,
  endTable,
  newTable,
  nextTurn,
  parseTable,
  resumeTable,
  roll,
  setSeat,
  standings,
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
    let t = roll(newTable(names, 'base', rng(5)), rng(1));
    t = { ...t, current: 2 };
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

describe('tabletop wrong moves', () => {
  const started = () => roll(newTable(names.slice(0, 3), 'base', rng(7)), rng(8));

  it('sells a card only to the player on turn, after the roll', () => {
    const t = newTable(names.slice(0, 3), 'base', rng(7));
    expect(buyDev(t, 0)).toBe(t);
    expect(buyDev(started(), 1).seats[1]?.dev).toEqual([]);
    expect(buyDev(started(), 0).seats[0]?.dev).toHaveLength(1);
  });

  it('plays one card a turn, never a fresh one, and lets that play be undone', () => {
    let t = started();
    const dev = [
      { card: 'knight' as const, used: false, bought: 0 },
      { card: 'monopoly' as const, used: false, bought: 0 },
      { card: 'knight' as const, used: false, bought: t.turn },
    ];
    t = { ...t, seats: t.seats.map((s, i) => (i === 0 ? { ...s, dev } : s)) };
    expect(toggleDev(t, 0, 2)).toBe(t);
    const played = toggleDev(t, 0, 0);
    expect(played.seats[0]?.dev[0]?.used).toBe(true);
    expect(toggleDev(played, 0, 1)).toBe(played);
    expect(toggleDev(played, 0, 0).seats[0]?.dev[0]?.used).toBe(false);
  });

  it('lets others shed a progress card only above the limit', () => {
    const t = newTable(names.slice(0, 3), 'expansion', rng(2));
    expect(canDropBoon(t, 0)).toBe(true);
    expect(canDropBoon(t, 1)).toBe(false);
  });
});

describe('tabletop special building phase', () => {
  // seat 0 has just finished, so seat 1 is on turn and has not rolled
  const between = (players: number) =>
    nextTurn(roll(newTable(names.slice(0, players), 'base', rng(7)), rng(8)));

  it.each([5, 6])('sells to all but the player who just finished (%i players)', (players) => {
    const t = between(players);
    expect(buyDev(t, 0)).toBe(t);
    for (let i = 1; i < players; i++) expect(buyDev(t, i).seats[i]?.dev).toHaveLength(1);
  });

  it('lets the next player use on their turn what they bought before it', () => {
    let t = between(5);
    t = buyDev({ ...t, devDeck: ['knight'] }, 1);
    expect(toggleDev(t, 1, 0).seats[1]?.dev[0]?.used).toBe(true);
  });

  it('closes once the dice are rolled', () => {
    const t = roll(between(5), rng(9));
    expect(buyDev(t, 2)).toBe(t);
    const own = buyDev({ ...t, devDeck: ['knight'] }, 1);
    expect(own.seats[1]?.dev).toHaveLength(1);
    expect(toggleDev(own, 1, 0)).toBe(own);
  });

  it('is not there before the first roll or with four players', () => {
    const first = newTable(names.slice(0, 5), 'base', rng(7));
    expect(buyDev(first, 2)).toBe(first);
    const small = between(4);
    for (let i = 0; i < 4; i++) expect(buyDev(small, i)).toBe(small);
  });
});

describe('tabletop last roll', () => {
  it('stays beside the player who rolled it after the turn passes', () => {
    const first = roll(newTable(names.slice(0, 3), 'base', rng(4)), rng(6));
    const total = (first.dice?.a ?? 0) + (first.dice?.b ?? 0);
    const next = nextTurn(first);
    expect(next.seats[0]?.last).toBe(total);
    expect(next.seats[1]?.last).toBeUndefined();
  });
});

describe('closing the session', () => {
  const played = () => {
    let t = newTable(['a', 'b', 'c', 'd'], 'base', rng(3));
    [7, 10, 7, 4].forEach((vp, i) => (t = setSeat(t, i, { vp })));
    return t;
  };

  it('ranks by the points players entered, and equal points share a place', () => {
    expect(standings(played())).toEqual([
      { seat: 1, place: 1 },
      { seat: 0, place: 2 },
      { seat: 2, place: 2 },
      { seat: 3, place: 4 },
    ]);
  });

  it('puts the player who declared the win first, whatever the entered points say', () => {
    const t = endTable(played(), 2);
    expect(t.closing).toEqual({ winner: 2 });
    expect(standings(t).map((s) => [s.seat, s.place])).toEqual([
      [2, 1],
      [1, 2],
      [0, 3],
      [3, 4],
    ]);
  });

  it('ends without a winner on request, and play can go on from there', () => {
    const t = played();
    expect(endTable(t, null).closing).toEqual({ winner: null });
    expect(resumeTable(endTable(t, null))).toEqual(t);
  });

  it('survives a reload', () => {
    const t = { ...endTable(played(), 1), around: true };
    expect(parseTable(JSON.stringify(t))).toEqual(t);
  });
});

describe('cards from a gate', () => {
  it('remembers who received one until the next turn', () => {
    let t = newTable(['a', 'b', 'c'], 'expansion', rng(5));
    t = setSeat(t, 1, { levels: { commerce: 5, council: 5, academy: 5 } });
    for (let i = 0; i < 60; i++) {
      t = roll(t, rng(i + 1));
      const gate = t.dice?.event !== 'sail';
      expect(t.got ?? []).toEqual(gate && (t.dice?.a ?? 9) <= 6 ? [1] : []);
      t = nextTurn(t);
      expect(t.got).toBeUndefined();
    }
  });
});

describe('stored tables', () => {
  const stored = (change: object): string =>
    JSON.stringify({ ...newTable(['a', 'b'], 'base', rng(1)), ...change });

  it('still opens a table saved before the closing screen existed', () => {
    const old = newTable(['a', 'b', 'c'], 'expansion', rng(1));
    expect(parseTable(JSON.stringify(old))).toEqual(old);
  });

  it('drops a damaged extra instead of losing the whole session', () => {
    for (const bad of [
      { closing: 5 },
      { closing: { winner: 9 } },
      { closing: { winner: 'a' } },
      { around: 'yes' },
      { got: 'x' },
      { got: [7] },
    ]) {
      const t = parseTable(stored(bad));
      expect(t, JSON.stringify(bad)).toEqual(JSON.parse(stored({})));
    }
  });

  it('refuses a table whose current player does not exist', () => {
    expect(parseTable(stored({ current: 5 }))).toBeNull();
  });
});
