import { describe, expect, it } from 'vitest';
import {
  RESOURCES,
  TERRAIN_RESOURCE,
  TOPOLOGY,
  VERTEX_COUNT,
  createGame,
  type Hand,
} from '../../src/engine';
import { errorCode, finishSetup, hand, must } from './helpers';

const total = (h: Hand) => RESOURCES.reduce((n, r) => n + h[r], 0);

describe('createGame', () => {
  const s = createGame({ seed: 42 });
  it('has the specified components', () => {
    expect(s.phase).toBe('setup_forward');
    expect(s.bank).toEqual({ wood: 19, brick: 19, wool: 19, grain: 19, ore: 19 });
    expect(s.players).toHaveLength(4);
    expect(s.players[0]?.piecesLeft).toEqual({ settlement: 5, city: 4, road: 15 });
    expect(s.devDeck).toHaveLength(25);
    const n = (c: string) => s.devDeck.filter((x) => x === c).length;
    expect([
      n('knight'),
      n('victory_point'),
      n('road_building'),
      n('year_of_plenty'),
      n('monopoly'),
    ]).toEqual([14, 5, 2, 2, 2]);
    expect(s.board.hexes[s.robber]?.terrain).toBe('desert');
    expect(s.vertices).toHaveLength(54);
    expect(s.edges).toHaveLength(72);
  });
  it('is plain JSON', () => {
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe('setup phase', () => {
  const s0 = createGame({ seed: 5 });

  it('follows snake order 0,1,2,3,3,2,1,0 and ends in roll for seat 0', () => {
    let s = s0;
    const seats: number[] = [];
    const phases: string[] = [];
    while (s.phase === 'setup_forward' || s.phase === 'setup_backward') {
      const v = [...Array(VERTEX_COUNT).keys()].find(
        (x) =>
          s.vertices[x] === null &&
          (TOPOLOGY.vertexNeighbors[x] as readonly number[]).every((n) => s.vertices[n] === null),
      ) as number;
      seats.push(s.current);
      phases.push(s.phase);
      s = must(s, { type: 'place_setup_settlement', player: s.current, vertex: v }).state;
      const edge = (TOPOLOGY.vertexEdges[v] as readonly number[])[0] as number;
      s = must(s, { type: 'place_setup_road', player: s.current, edge }).state;
    }
    expect(seats).toEqual([0, 1, 2, 3, 3, 2, 1, 0]);
    expect(phases.slice(0, 4).every((p) => p === 'setup_forward')).toBe(true);
    expect(phases.slice(4).every((p) => p === 'setup_backward')).toBe(true);
    expect(s.phase).toBe('roll');
    expect(s.current).toBe(0);
    expect(s.turnNumber).toBe(1);
    s.players.forEach((p) => expect(p.piecesLeft).toEqual({ settlement: 3, city: 4, road: 13 }));
  });

  it('forward settlements grant nothing', () => {
    const { state, events } = must(s0, { type: 'place_setup_settlement', player: 0, vertex: 20 });
    expect(state.players[0]?.hand).toEqual(hand());
    expect(events.some((e) => e.type === 'setup_resources_granted')).toBe(false);
  });

  it('rejects settlements adjacent to any settlement (distance rule) but allows distance 2', () => {
    const a = must(s0, { type: 'place_setup_settlement', player: 0, vertex: 20 });
    const b = must(a.state, {
      type: 'place_setup_road',
      player: 0,
      edge: (TOPOLOGY.vertexEdges[20] as readonly number[])[0] as number,
    });
    for (const n of TOPOLOGY.vertexNeighbors[20] as readonly number[]) {
      expect(errorCode(b.state, { type: 'place_setup_settlement', player: 1, vertex: n })).toBe(
        'DISTANCE_RULE',
      );
    }
    expect(errorCode(b.state, { type: 'place_setup_settlement', player: 1, vertex: 20 })).toBe(
      'OCCUPIED',
    );
    const far = (
      TOPOLOGY.vertexNeighbors[
        (TOPOLOGY.vertexNeighbors[20] as readonly number[])[0] as number
      ] as readonly number[]
    ).find(
      (x) => x !== 20 && !(TOPOLOGY.vertexNeighbors[20] as readonly number[]).includes(x),
    ) as number;
    expect(
      must(b.state, { type: 'place_setup_settlement', player: 1, vertex: far }).state.vertices[far],
    ).toEqual({ owner: 1, kind: 'settlement' });
  });

  it('road must touch the settlement just placed', () => {
    const a = must(s0, { type: 'place_setup_settlement', player: 0, vertex: 20 }).state;
    const touching = TOPOLOGY.vertexEdges[20] as readonly number[];
    const elsewhere = TOPOLOGY.vertexEdges[40] as readonly number[];
    expect(
      errorCode(a, { type: 'place_setup_road', player: 0, edge: elsewhere[0] as number }),
    ).toBe('NOT_CONNECTED');
    const placed = must(a, {
      type: 'place_setup_road',
      player: 0,
      edge: touching[0] as number,
    }).state;
    expect(placed.edges[touching[0] as number]).toBe(0);
    expect(placed.current).toBe(1);
  });

  it('rejects wrong order, wrong player, repeated and malformed actions', () => {
    expect(errorCode(s0, { type: 'place_setup_road', player: 0, edge: 0 })).toBe('WRONG_PHASE');
    expect(errorCode(s0, { type: 'place_setup_settlement', player: 1, vertex: 0 })).toBe(
      'NOT_YOUR_TURN',
    );
    expect(errorCode(s0, { type: 'roll_dice', player: 0 })).toBe('WRONG_PHASE');
    const a = must(s0, { type: 'place_setup_settlement', player: 0, vertex: 0 }).state;
    expect(errorCode(a, { type: 'place_setup_settlement', player: 0, vertex: 30 })).toBe(
      'WRONG_PHASE',
    );
    expect(errorCode(a, { type: 'place_setup_road', player: 1, edge: 0 })).toBe('NOT_YOUR_TURN');
    const e0 = (TOPOLOGY.vertexEdges[0] as readonly number[])[0] as number;
    const b = must(a, { type: 'place_setup_road', player: 0, edge: e0 }).state;
    // occupied edge: player 1 settles next to the road's far end region, then tries the taken edge
    const other = (TOPOLOGY.edgeVertices[e0] as readonly number[])[1] as number;
    const c = {
      ...b,
      vertices: b.vertices.map((x, i) =>
        i === other ? { owner: 1 as const, kind: 'settlement' as const } : x,
      ),
    };
    const pending = { ...c, setup: { step: 1, pendingRoadFrom: other } };
    expect(errorCode(pending, { type: 'place_setup_road', player: 1, edge: e0 })).toBe('OCCUPIED');
    expect(errorCode(s0, { type: 'place_setup_settlement', player: 0, vertex: 99 })).toBe(
      'INVALID_ACTION',
    );
    expect(errorCode(s0, null)).toBe('INVALID_ACTION');
    expect(errorCode(s0, { type: 'bogus', player: 0 })).toBe('INVALID_ACTION');
    expect(errorCode(s0, { type: 'place_setup_road', player: 0, edge: -1 })).toBe('INVALID_ACTION');
    expect(errorCode(s0, { type: 'roll_dice', player: 7 })).toBe('INVALID_ACTION');
  });

  it('enforces piece limits', () => {
    const noS = {
      ...s0,
      players: s0.players.map((p) => ({ ...p, piecesLeft: { ...p.piecesLeft, settlement: 0 } })),
    };
    expect(errorCode(noS, { type: 'place_setup_settlement', player: 0, vertex: 0 })).toBe(
      'NO_PIECES',
    );
    const a = must(s0, { type: 'place_setup_settlement', player: 0, vertex: 0 }).state;
    const noR = {
      ...a,
      players: a.players.map((p) => ({ ...p, piecesLeft: { ...p.piecesLeft, road: 0 } })),
    };
    expect(
      errorCode(noR, {
        type: 'place_setup_road',
        player: 0,
        edge: (TOPOLOGY.vertexEdges[0] as readonly number[])[0],
      }),
    ).toBe('NO_PIECES');
  });

  it('second settlement grants one of each adjacent resource at EVERY vertex (corners, coast, 3-hex)', () => {
    const base = createGame({ seed: 9 });
    const back = {
      ...base,
      phase: 'setup_backward' as const,
      current: 3 as const,
      setup: { step: 4, pendingRoadFrom: null },
    };
    for (let v = 0; v < VERTEX_COUNT; v++) {
      const expected = hand();
      for (const h of TOPOLOGY.vertexHexes[v] as readonly number[]) {
        const r = TERRAIN_RESOURCE[base.board.hexes[h]?.terrain ?? 'desert'];
        if (r) expected[r] += 1;
      }
      const { state, events } = must(back, {
        type: 'place_setup_settlement',
        player: 3,
        vertex: v,
      });
      expect(state.players[3]?.hand).toEqual(expected);
      RESOURCES.forEach((r) => expect(state.bank[r]).toBe(19 - expected[r]));
      expect(events).toContainEqual({
        type: 'setup_resources_granted',
        player: 3,
        resources: expected,
      });
      expect(total(expected)).toBe(
        (TOPOLOGY.vertexHexes[v] as readonly number[]).filter(
          (h) => base.board.hexes[h]?.terrain !== 'desert',
        ).length,
      );
    }
  });

  it('completes via legal actions and does not mutate input', () => {
    const frozen = JSON.stringify(s0);
    finishSetup(s0);
    expect(JSON.stringify(s0)).toBe(frozen);
  });
});
