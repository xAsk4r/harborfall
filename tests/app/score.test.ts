import { describe, expect, it } from 'vitest';
import { createGame, victoryPoints, type GameState } from '../../src/engine';
import { scoreParts } from '../../src/app/score';
import { buildStats } from '../../src/app/stats';

const at = (s: GameState, patch: Partial<GameState>): GameState => ({ ...s, ...patch });
const sum = (s: GameState, p: 0 | 1 | 2 | 3) => scoreParts(s, p).reduce((n, x) => n + x.points, 0);

describe('score breakdown', () => {
  const base = createGame({ seed: 2, map: 'great_isle' });
  const vertices = base.vertices.map((_, v) =>
    v === 10
      ? ({ kind: 'city', owner: 0 } as const)
      : v === 20 || v === 30
        ? ({ kind: 'settlement', owner: 0 } as const)
        : null,
  );
  const sea = base.sea as NonNullable<GameState['sea']>;
  const s = at(base, {
    vertices,
    awards: { ...base.awards, longestRoad: 0 },
    sea: {
      ...sea,
      bonus: [['B', 'C'], [], ['B'], []],
      ships: sea.ships.map((_, e) => (e < 3 ? 0 : null)),
    },
  });

  it('lists island bonuses on their own line and adds up to the engine score', () => {
    expect(scoreParts(s, 0)).toEqual([
      { key: 'settlements', points: 2 },
      { key: 'cities', points: 2 },
      { key: 'islands', points: 4 },
      { key: 'longest', points: 2 },
    ]);
    for (const p of [0, 1, 2, 3] as const) expect(sum(s, p)).toBe(victoryPoints(s, p));
  });

  it('counts victory cards and army in a base game, medals and capitals in the expansion', () => {
    const b = createGame({ seed: 2 });
    const me = b.players[0] as GameState['players'][number];
    const withCards = at(b, {
      awards: { ...b.awards, largestArmy: 0 },
      players: [{ ...me, devCards: ['victory_point'] }, ...b.players.slice(1)],
    });
    expect(scoreParts(withCards, 0)).toEqual([
      { key: 'army', points: 2 },
      { key: 'cards', points: 1 },
    ]);
    const x = createGame({ seed: 2, mode: 'expansion', map: 'fog_reach' });
    const exp = x.exp as NonNullable<GameState['exp']>;
    const rich = at(x, {
      vertices,
      exp: { ...exp, medals: [1, 0, 0, 0], metropolis: { ...exp.metropolis, council: 10 } },
    });
    expect(sum(rich, 0)).toBe(victoryPoints(rich, 0));
    expect(scoreParts(rich, 0)).toContainEqual({ key: 'capitals', points: 2 });
  });

  it('adds ships and island points to the end table only at sea', () => {
    expect(buildStats(s, [], 0).rows[0]).toMatchObject({ ships: 3, islands: 4 });
    expect(buildStats(createGame({ seed: 2 }), [], 0).rows[0]).not.toHaveProperty('ships');
  });
});
