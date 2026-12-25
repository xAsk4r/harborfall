/** Cases found by reviewing the table rules: mostly what a correction leaves behind. */
import { describe, expect, it } from 'vitest';
import {
  applyAction,
  capitalsDue,
  checkInvariants,
  parseTableSession,
  startTable,
  stepTable,
  tableSessionToText,
  topologyFor,
  type Action,
  type Fix,
  type GameState,
  type PlayerId,
} from '../../../src/engine';
import { pillageCity } from '../../../src/engine/expansion/raiders';
import { X, knight, level, path, xpatch } from '../expansion/xhelpers';
import { errorCode, must } from '../helpers';
import { ofType, put, started, table } from './helpers';

const fix = (s: GameState, player: PlayerId, f: Fix) =>
  must(s, { type: 'correct', player, fix: f });
const refused = (s: GameState, player: PlayerId, f: unknown) =>
  errorCode(s, { type: 'correct', player, fix: f });
const city = (s: GameState, p: PlayerId) =>
  s.vertices.findIndex((b) => b?.owner === p && b.kind === 'city');
/** Corners with no building on them or beside them, far apart from each other. */
function frees(s: GameState, n: number): number[] {
  const topo = topologyFor(s.board);
  const out: number[] = [];
  s.vertices.forEach((_, v) => {
    const near = [v, ...(topo.vertexNeighbors[v] ?? [])];
    if (out.length < n && near.every((w) => s.vertices[w] === null && !out.includes(w)))
      out.push(v);
  });
  return out;
}
const cities = (seats = 3) => started({ seats }, 'expansion');
const setLevel = (s: GameState, p: PlayerId, n: number) =>
  fix(s, p, { what: 'level', track: 'academy', level: n });

describe('awards after a correction', () => {
  it('gives an army nobody holds only to a seat with the most knights', () => {
    let s = started({ seats: 4 });
    s = fix(s, 3, { what: 'army', count: 5 }).state;
    for (const p of [1, 2] as const) s = fix(s, p, { what: 'army', count: 4 }).state;
    s = fix(s, 0, { what: 'army', count: 2 }).state;
    s = fix(s, 3, { what: 'army', count: 1 }).state;
    expect(s.awards.largestArmy).toBeNull();
    s = must(s, { type: 'play_knight', player: 0 }).state;
    expect(s.awards.largestArmy).toBeNull();
    expect(checkInvariants(s)).toEqual([]);
  });

  it('takes an award away only when it is tied', () => {
    let s = fix(started({ seats: 3 }), 1, { what: 'army', count: 3 }).state;
    const off: Fix = { what: 'award', award: 'largestArmy', on: false };
    expect(refused(s, 1, off)).toBe('BAD_CHOICE');
    s = fix(s, 2, { what: 'army', count: 3 }).state;
    expect(fix(s, 1, off).state.awards.largestArmy).toBeNull();
  });

  it('counts the longest road again when the raiders remove a city', () => {
    const base = cities();
    const bare: GameState = {
      ...base,
      vertices: base.vertices.map(() => null),
      edges: base.edges.map(() => null),
    };
    const long = path(bare, 0, 0, 6);
    const other = path(long.s, 2, 53, 5, long.vs);
    const cut: GameState = {
      ...put(other.s, 1, { cities: [long.vs[3] as number] }),
      awards: { longestRoad: 2, largestArmy: null },
    };
    const none = {
      ...cut,
      players: cut.players.map((p) => ({ ...p, piecesLeft: { ...p.piecesLeft, settlement: 0 } })),
    };
    expect(pillageCity(none, 1, long.vs[3] as number, []).awards.longestRoad).toBe(0);
  });
});

describe('capitals after a correction', () => {
  it('says when a capital is due and only the player can say where', () => {
    const base = cities();
    const s = put(base, 1, { cities: [frees(base, 1)[0] as number] });
    const r = setLevel(s, 1, 4);
    expect(ofType(r.events, 'capital_due')).toEqual([
      { type: 'capital_due', track: 'academy', players: [1] },
    ]);
    expect(capitalsDue(r.state)).toEqual([{ track: 'academy', players: [1] }]);
    const placed = fix(r.state, 1, { what: 'capital', track: 'academy', vertex: city(s, 1) });
    expect(capitalsDue(placed.state)).toEqual([]);
    expect(ofType(placed.events, 'capital_due')).toEqual([]);
  });

  it('moves with level 5, and goes back when that was a mistake', () => {
    let s = setLevel(cities(), 1, 4).state;
    s = setLevel(s, 0, 4).state;
    expect(X(s).metropolis.academy).toBe(city(s, 1));
    s = setLevel(s, 0, 5).state;
    expect(X(s).metropolis.academy).toBe(city(s, 0));
    expect(refused(s, 1, { what: 'capital', track: 'academy', vertex: city(s, 1) })).toBe(
      'BAD_CHOICE',
    );
    // at 4 against 4 the map cannot tell who was first: it stays, and the table is asked
    const tie = setLevel(s, 0, 4);
    expect(X(tie.state).metropolis.academy).toBe(city(s, 0));
    expect(ofType(tie.events, 'capital_due')[0]?.players).toEqual([0, 1]);
    expect(X(setLevel(s, 0, 3).state).metropolis.academy).toBe(city(s, 1));
  });

  it('returns with the city it stood on', () => {
    let s = setLevel(cities(), 1, 4).state;
    const v = city(s, 1);
    const down = fix(s, 1, { what: 'building', vertex: v, kind: 'settlement' });
    expect(ofType(down.events, 'capital_due')).toHaveLength(1);
    s = fix(down.state, 1, { what: 'building', vertex: v, kind: 'city' }).state;
    expect(X(s).metropolis.academy).toBe(v);
  });

  it('gives it back while the wrong player is being asked where to put it', () => {
    const base = setLevel(cities(), 1, 4).state;
    const more = put(base, 0, { cities: [frees(base, 1)[0] as number] });
    const asked = must(level(more, 0, 'academy', 4), {
      type: 'improve',
      player: 0,
      track: 'academy',
    }).state;
    expect(asked.phase).toBe('exp_choice');
    for (const n of [4, 3]) {
      const r = setLevel(asked, 0, n).state;
      expect([r.phase, X(r).metropolis.academy]).toEqual(['main', city(r, 1)]);
    }
    // with two cities, the question goes to the rightful owner instead
    const two = put(asked, 1, { cities: [frees(asked, 1)[0] as number] });
    const r = setLevel(two, 0, 4).state;
    expect(X(r).choice).toMatchObject({ kind: 'capital', owner: 1 });
    expect(checkInvariants(r)).toEqual([]);
  });

  it('cannot be taken off the map by anyone', () => {
    const s = setLevel(cities(), 1, 4).state;
    expect(refused(s, 0, { what: 'capital', track: 'academy', vertex: null })).toBe(
      'INVALID_ACTION',
    );
  });
});

describe('knights, the merchant and the session', () => {
  it('has no knights during setup', () => {
    const s = table({ seats: 2 }, 'expansion');
    expect(refused(s, 1, { what: 'knight', vertex: 20, level: 1, active: false })).toBe(
      'BAD_CHOICE',
    );
  });

  it('works out again where a displaced knight may go', () => {
    const base = cities(2);
    const bare: GameState = {
      ...base,
      vertices: base.vertices.map(() => null),
      edges: base.edges.map(() => null),
    };
    const { s: roads, vs, es } = path(bare, 0, 0, 4);
    const [at, , , last, end] = vs as [number, number, number, number, number];
    const cut = { ...roads, edges: roads.edges.map((e, i) => (i === es[3] ? null : e)) };
    const counted: GameState = {
      ...cut,
      players: cut.players.map((p, i) => ({
        ...p,
        piecesLeft: { settlement: 5, city: 4, road: i === 0 ? 12 : 15 },
      })),
    };
    const held = {
      owner: 0 as const,
      level: 1 as const,
      active: false,
      locked: false,
      promoted: false,
    };
    const s = xpatch(
      { ...knight(counted, at, 1, 2), phase: 'exp_choice' },
      {
        choice: {
          kind: 'relocate',
          owner: 0,
          from: at,
          knight: { ...held, vertex: at },
          options: vs.slice(1, 4),
        },
        resume: 'main',
      },
    );
    const longer = fix(s, 0, { what: 'road', edge: es[3] as number, on: true }).state;
    expect(X(longer).choice).toMatchObject({
      options: [...vs.slice(1, 4), end].sort((a, b) => a - b),
    });
    const lost = fix(s, 0, { what: 'road', edge: es[0] as number, on: false }).state;
    expect([lost.phase, X(lost).knights.length]).toEqual(['main', 1]);
    expect(last).toBeDefined();
  });

  it('puts the merchant only on land that makes a card', () => {
    const s = started({ seats: 2, islands: true }, 'expansion');
    for (const terrain of ['sea', 'gold', 'desert'])
      expect(
        refused(s, 0, {
          what: 'caravan',
          hex: s.board.hexes.findIndex((h) => h.terrain === terrain),
        }),
      ).toBe('BAD_CHOICE');
  });

  it('keeps the action it understood, not the object it was given', () => {
    const t = startTable({ seed: 3, names: ['a', 'b'] });
    const given = { type: 'add_points', player: 1, amount: 1, note: undefined } as Action;
    const r = stepTable(t, given);
    if (!r.ok) throw new Error(r.error.message);
    expect(parseTableSession(tableSessionToText(r.session))).toMatchObject({ ok: true });
    expect(applyAction(t.state, given).ok).toBe(true);
  });
});
