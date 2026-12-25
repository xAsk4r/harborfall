import { describe, expect, it } from 'vitest';
import {
  applyAction,
  checkInvariants,
  getLegalActions,
  topologyFor,
  victoryPoints,
  type Action,
  type Fix,
  type GameState,
  type PlayerId,
} from '../../../src/engine';
import { X, knight, level, xpatch } from '../expansion/xhelpers';
import { errorCode, must } from '../helpers';
import { corners, ofType, put, started, table } from './helpers';

const fix = (s: GameState, player: PlayerId, f: Fix) =>
  must(s, { type: 'correct', player, fix: f });
const refused = (s: GameState, player: PlayerId, f: unknown) =>
  errorCode(s, { type: 'correct', player, fix: f });
const own = (s: GameState, p: PlayerId, kind: 'settlement' | 'city') =>
  s.vertices.findIndex((b) => b?.owner === p && b.kind === kind);
/** A corner far from everything. */
const free = (s: GameState): number => {
  const topo = topologyFor(s.board);
  return s.vertices.findIndex(
    (b, v) => b === null && (topo.vertexNeighbors[v] ?? []).every((w) => s.vertices[w] === null),
  );
};
/** `n` roads in a row on empty edges, not touching a building. */
function trail(s: GameState, n: number): number[] {
  const topo = topologyFor(s.board);
  const walk = (v: number, seen: number[], edges: number[]): number[] | null => {
    if (edges.length === n) return edges;
    for (const e of topo.vertexEdges[v] ?? []) {
      const w = (topo.edgeVertices[e] ?? []).find((x) => x !== v) as number;
      if (s.edges[e] !== null || s.vertices[w] !== null || seen.includes(w)) continue;
      const found = walk(w, [...seen, w], [...edges, e]);
      if (found) return found;
    }
    return null;
  };
  for (let v = 0; v < s.vertices.length; v++) {
    const found = s.vertices[v] === null ? walk(v, [v], []) : null;
    if (found) return found;
  }
  throw new Error('no trail');
}

describe('correcting the map', () => {
  it('puts any piece anywhere it fits, for any seat, and counts the box again', () => {
    const s = started({ seats: 3 });
    const v = free(s);
    const r = fix(s, 2, { what: 'building', vertex: v, kind: 'city' });
    expect(r.events[0]).toEqual({
      type: 'corrected',
      player: 2,
      fix: { what: 'building', vertex: v, kind: 'city' },
    });
    expect(ofType(r.events, 'payment_due')).toEqual([]);
    expect(r.state.players[2]?.piecesLeft.city).toBe(3);
    const down = fix(r.state, 2, { what: 'building', vertex: v, kind: 'settlement' }).state;
    expect(down.players[2]?.piecesLeft).toMatchObject({ city: 4, settlement: 2 });
    expect(fix(down, 2, { what: 'building', vertex: v, kind: null }).state).toEqual(s);
  });

  it('refuses what no table could show', () => {
    const s = started({ seats: 2 });
    const mine = own(s, 0, 'settlement');
    const next = topologyFor(s.board).vertexNeighbors[mine]?.[0] as number;
    const road = s.edges.findIndex((e) => e === 0);
    expect(refused(s, 1, { what: 'building', vertex: mine, kind: 'city' })).toBe('OCCUPIED');
    expect(refused(s, 1, { what: 'building', vertex: next, kind: 'city' })).toBe('DISTANCE_RULE');
    expect(refused(s, 1, { what: 'road', edge: road, on: true })).toBe('OCCUPIED');
    expect(refused(s, 1, { what: 'road', edge: road, on: false })).toBe('BAD_CHOICE');
    expect(refused(s, 0, { what: 'building', vertex: mine, kind: 'settlement' })).toBe(
      'BAD_CHOICE',
    );
    const none = { settlement: 5, city: 4, road: 0 };
    const roads = s.edges.flatMap((e, i) => (e === null ? [i] : [])).slice(0, 13);
    const out = put(s, 0, { roads });
    expect(out.players[0]?.piecesLeft.road).toBe(none.road);
    const last = out.edges.findIndex((e) => e === null);
    expect(refused(out, 0, { what: 'road', edge: last, on: true })).toBe('NO_PIECES');
    for (const f of [
      { what: 'medals', count: 1 },
      { what: 'ship', edge: 0, on: true },
      { what: 'pirate', hex: 0 },
      { what: 'level', track: 'council', level: 2 },
    ])
      expect(refused(s, 0, f)).toBe('BAD_CHOICE'); // not in this game
  });

  it('reads its input strictly', () => {
    const s = started({ seats: 2 }, 'expansion');
    for (const f of [
      null,
      {},
      { what: 'road', edge: 999, on: true },
      { what: 'road', edge: 1, on: 1 },
      { what: 'building', vertex: 0, kind: 'tower' },
      { what: 'knight', vertex: 0, level: 4, active: true },
      { what: 'token', hex: 0, token: 7 },
      { what: 'level', track: 'war', level: 1 },
      { what: 'level', track: 'council', level: 6 },
      { what: 'raiders', step: 7 },
      { what: 'medals', count: -1 },
      { what: 'robber', hex: 99 },
      { what: 'award', award: 'best', on: true },
    ])
      expect(refused(s, 0, f)).toBe('INVALID_ACTION');
    expect(
      errorCode({ ...s, table: undefined } as never, {
        type: 'correct',
        player: 0,
        fix: { what: 'medals', count: 1 },
      }),
    ).toBe('WRONG_PHASE');
  });

  it('gives the longest road back, and settles a tie by hand', () => {
    const full = started({ seats: 2 });
    let s: GameState = {
      ...full, // without the first roads, so five means five
      edges: full.edges.map(() => null),
      players: full.players.map((p) => ({ ...p, piecesLeft: { ...p.piecesLeft, road: 15 } })),
    };
    const five = trail(s, 5);
    s = put(s, 1, { roads: five.slice(1) });
    const long = fix(s, 1, { what: 'road', edge: five[0] as number, on: true }).state;
    expect(long.awards.longestRoad).toBe(1);
    const other = trail(long, 5);
    const both = put(long, 0, { roads: other });
    expect(refused(both, 1, { what: 'award', award: 'longestRoad', on: true })).toBe('BAD_CHOICE');
    const given = fix(both, 0, { what: 'award', award: 'longestRoad', on: true }).state;
    expect(given.awards.longestRoad).toBe(0);
    const cut = fix(given, 0, { what: 'road', edge: other[0] as number, on: false });
    expect(cut.state.awards.longestRoad).toBe(1);
    expect(refused(cut.state, 0, { what: 'award', award: 'longestRoad', on: true })).toBe(
      'BAD_CHOICE',
    );
  });

  it('moves the largest army up and down with the knights played', () => {
    let s = started({ seats: 3 });
    s = fix(s, 1, { what: 'army', count: 3 }).state;
    expect(s.awards.largestArmy).toBe(1);
    s = fix(s, 2, { what: 'army', count: 4 }).state;
    expect([s.awards.largestArmy, victoryPoints(s, 2)]).toEqual([2, 4]);
    s = fix(s, 2, { what: 'army', count: 0 }).state;
    expect(s.awards.largestArmy).toBe(1);
    expect(fix(s, 1, { what: 'army', count: 2 }).state.awards.largestArmy).toBeNull();
  });

  it('corrects a number, the robber and the pirate', () => {
    const s = started({ seats: 2, islands: true });
    const hex = s.board.hexes.findIndex((h) => h.token === 4);
    expect(fix(s, 0, { what: 'token', hex, token: 9 }).state.board.hexes[hex]?.token).toBe(9);
    expect(refused(s, 0, { what: 'token', hex: s.sea?.pirate, token: 9 })).toBe('BAD_CHOICE');
    const gold = s.board.hexes.findIndex((h) => h.terrain === 'gold');
    expect(refused(s, 0, { what: 'token', hex: gold, token: 6 })).toBe('BAD_CHOICE');
    const moved = fix(s, 1, { what: 'robber', hex });
    expect([moved.state.robber, moved.state.phase]).toEqual([hex, 'main']);
    expect(ofType(moved.events, 'rob_due')).toEqual([]);
    expect(refused(s, 1, { what: 'robber', hex: s.sea?.pirate })).toBe('BAD_CHOICE');
    const sea = s.board.hexes.findIndex((h, i) => h.terrain === 'sea' && i !== s.sea?.pirate);
    expect(fix(s, 1, { what: 'pirate', hex: sea }).state.sea?.pirate).toBe(sea);
  });

  it('grants and takes back the island points and puts ships on water only', () => {
    const s = started({ seats: 2, islands: true });
    const isle = s.board.hexes.findIndex((h) => h.terrain === 'gold');
    const v = corners(s, isle)[0] as number;
    const on = fix(s, 1, { what: 'building', vertex: v, kind: 'settlement' }).state;
    expect(victoryPoints(on, 1)).toBe(victoryPoints(s, 1) + 3);
    expect(fix(on, 1, { what: 'building', vertex: v, kind: null }).state).toEqual(s);
    const topo = topologyFor(s.board);
    const water = topo.edgeHexes.findIndex((hs) =>
      hs.every((h) => s.board.hexes[h]?.terrain === 'sea'),
    );
    const ship = fix(s, 0, { what: 'ship', edge: water, on: true }).state;
    expect(ship.sea?.ships[water]).toBe(0);
    expect(fix(ship, 0, { what: 'ship', edge: water, on: false }).state).toEqual(s);
    expect(refused(s, 0, { what: 'road', edge: water, on: true })).toBe('BAD_CHOICE');
  });
});

describe('correcting cities and knights', () => {
  const base = (seats = 2) => started({ seats }, 'expansion');

  it('drops what stood on a removed city', () => {
    let s = level(base(), 0, 'council', 4);
    const city = own(s, 0, 'city');
    s = fix(s, 0, { what: 'rampart', vertex: city, on: true }).state;
    expect(X(s).metropolis.council).toBe(city); // level 4 and one city: the capital is there
    expect(victoryPoints(s, 0)).toBe(5);
    const r = fix(s, 0, { what: 'building', vertex: city, kind: 'settlement' }).state;
    expect([X(r).ramparts, X(r).metropolis.council]).toEqual([[], null]);
    expect(fix(s, 0, { what: 'rampart', vertex: city, on: false }).state.exp?.ramparts).toEqual([]);
  });

  it('gives a capital with the level when only one city can hold it', () => {
    let s = fix(base(), 1, { what: 'level', track: 'academy', level: 4 }).state;
    expect(X(s).metropolis.academy).toBe(own(s, 1, 'city'));
    s = fix(s, 1, { what: 'level', track: 'academy', level: 3 }).state;
    expect(X(s).metropolis.academy).toBeNull();
    expect(refused(s, 1, { what: 'capital', track: 'academy', vertex: own(s, 1, 'city') })).toBe(
      'BAD_CHOICE',
    );
  });

  it('sets knights, medals, the raiders and the caravan', () => {
    let s = base();
    const v = free(s);
    s = fix(s, 1, { what: 'knight', vertex: v, level: 3, active: true }).state;
    expect(X(s).knights).toMatchObject([{ owner: 1, level: 3, active: true, locked: false }]);
    expect(refused(s, 0, { what: 'knight', vertex: v, level: 0, active: false })).toBe('OCCUPIED');
    expect(refused(s, 0, { what: 'building', vertex: v, kind: 'city' })).toBe('OCCUPIED');
    s = fix(s, 1, { what: 'knight', vertex: v, level: 0, active: false }).state;
    s = fix(s, 1, { what: 'medals', count: 2 }).state;
    s = fix(s, 0, { what: 'raiders', step: 5 }).state;
    const hex = s.board.hexes.findIndex((h) => h.terrain === 'forest');
    s = fix(s, 1, { what: 'caravan', hex }).state;
    expect([X(s).knights, X(s).medals, X(s).raiders]).toEqual([[], [0, 2], 5]);
    expect(victoryPoints(s, 1)).toBe(6);
    expect(fix(s, 1, { what: 'caravan', hex: null }).state.exp?.caravan).toBeNull();
    expect(refused(s, 1, { what: 'army', count: 3 })).toBe('BAD_CHOICE');
  });
});

describe('correcting while the game waits', () => {
  it('refreshes a pending question, and carries on when nothing is left to ask', () => {
    const s = started({ seats: 2 }, 'expansion');
    const city = own(s, 1, 'city');
    const far = free(s);
    const two = put(s, 1, { cities: [far] });
    const asked: GameState = xpatch(
      { ...two, phase: 'exp_choice' },
      { choice: { kind: 'pillage', queue: [1] }, resume: 'main' },
    );
    const one = fix(asked, 1, { what: 'building', vertex: far, kind: null }).state;
    expect(getLegalActions(one, 1)).toEqual([{ type: 'pillage_city', player: 1, vertex: city }]);
    const none = fix(one, 1, { what: 'building', vertex: city, kind: 'settlement' }).state;
    expect([none.phase, X(none).choice]).toEqual(['main', null]);
  });

  it('drops the other questions once their pieces are gone', () => {
    const s = knight(
      started({ seats: 2 }, 'expansion'),
      free(started({ seats: 2 }, 'expansion')),
      1,
    );
    const at = X(s).knights[0]?.vertex as number;
    const wait = (choice: NonNullable<ReturnType<typeof X>['choice']>, from = s): GameState =>
      xpatch({ ...from, phase: 'exp_choice' }, { choice, resume: 'main' });
    const off: Fix = { what: 'knight', vertex: at, level: 0, active: false };
    expect(fix(wait({ kind: 'surrender', owner: 1, by: 0 }), 1, off).state.phase).toBe('main');
    const bare = xpatch(s, { knights: [] });
    const held = {
      vertex: at,
      owner: 1 as const,
      level: 1 as const,
      active: false,
      locked: false,
      promoted: false,
    };
    const moving = wait(
      { kind: 'relocate', owner: 1, from: at, knight: held, options: [at] },
      bare,
    );
    const taken = fix(moving, 0, { what: 'knight', vertex: at, level: 1, active: false });
    expect(taken.state.phase).toBe('main');
    expect(taken.events).toContainEqual({
      type: 'knight_relocated',
      player: 1,
      from: at,
      to: null,
    });
    const city = own(s, 0, 'city');
    const far = topologyFor(s.board).vertexPos.length - 1;
    const four = put(level(s, 0, 'commerce', 4), 0, { cities: [far] });
    const capital = wait(
      { kind: 'capital', owner: 0, track: 'commerce', options: [city, far] },
      { ...four, lastRoll: null },
    );
    const back = fix(capital, 0, { what: 'level', track: 'commerce', level: 3 }).state;
    expect([back.phase, X(back).choice]).toEqual(['roll', null]);
    const placed = fix(capital, 0, { what: 'capital', track: 'commerce', vertex: far }).state;
    expect([placed.phase, X(placed).metropolis.commerce]).toEqual(['roll', far]);
  });

  it('never strands setup or free roads', () => {
    let s = table({ seats: 2 });
    s = must(s, getLegalActions(s, 0)[0] as Action).state;
    const v = s.setup.pendingRoadFrom as number;
    expect(refused(s, 0, { what: 'building', vertex: v, kind: null })).toBe('BAD_CHOICE');
    const free3 = topologyFor(s.board).vertexEdges[v] as readonly number[];
    let blocked = s;
    for (const e of free3.slice(1))
      blocked = fix(blocked, 1, { what: 'road', edge: e, on: true }).state;
    expect(refused(blocked, 1, { what: 'road', edge: free3[0], on: true })).toBe('BAD_CHOICE');

    const roads = started({ seats: 2 });
    const spare = roads.edges.flatMap((e, i) => (e === null ? [i] : [])).slice(0, 12);
    const nearly = put(roads, 0, { roads: spare });
    const building = must(nearly, { type: 'play_road_building', player: 0 }).state;
    const last = building.edges.findIndex((e) => e === null);
    const done = fix(building, 0, { what: 'road', edge: last, on: true }).state;
    expect([done.phase, done.freeRoads]).toEqual(['main', 0]);
  });

  it('works in every phase before the end, and stays out of the legal list', () => {
    const s = started({ seats: 2 });
    const v = free(s);
    for (const phase of ['roll', 'main', 'move_robber'] as const) {
      const r = fix({ ...s, phase }, 1, { what: 'building', vertex: v, kind: 'settlement' });
      expect(r.state.phase).toBe(phase);
      expect(checkInvariants(r.state)).toEqual([]);
    }
    expect(getLegalActions(s, 0).some((a) => a.type === 'correct')).toBe(false);
    const over = { ...s, phase: 'game_over' as const, winner: 0 as const };
    expect(
      applyAction(over, { type: 'correct', player: 0, fix: { what: 'army', count: 1 } }),
    ).toMatchObject({ error: { code: 'GAME_OVER' } });
  });
});
