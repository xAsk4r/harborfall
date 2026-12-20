import { describe, expect, it } from 'vitest';
import { TOPOLOGY, type GameState } from '../../src/engine';
import { build, chain, errorCode, give, hand, mainState, must, road } from './helpers';

const rich = { wood: 5, brick: 5, wool: 5, grain: 5, ore: 5 };

describe('build_road', () => {
  const c = chain(20, 3);
  const base = (): GameState =>
    give(road(build(mainState(), 20, 0), 0, c.es[0] as number), 0, rich);

  it('extends the own network, pays the bank, counts pieces', () => {
    const r = must(base(), { type: 'build_road', player: 0, edge: c.es[1] as number });
    expect(r.state.edges[c.es[1] as number]).toBe(0);
    expect(r.state.players[0]?.hand).toEqual(
      hand({ wood: 4, brick: 4, wool: 5, grain: 5, ore: 5 }),
    );
    expect(r.state.bank.wood).toBe(20);
    expect(r.state.players[0]?.piecesLeft.road).toBe(13);
  });

  it('may start from an own settlement', () => {
    const s = give(build(mainState(), 20, 0), 0, rich);
    const e = TOPOLOGY.vertexEdges[20]?.[0] as number;
    expect(must(s, { type: 'build_road', player: 0, edge: e }).state.edges[e]).toBe(0);
  });

  it('rejects a road that touches nothing of the player', () => {
    expect(
      errorCode(base(), { type: 'build_road', player: 0, edge: TOPOLOGY.vertexEdges[50]?.[0] }),
    ).toBe('NOT_CONNECTED');
  });

  it('cannot pass through an opponent settlement', () => {
    const s = build(base(), c.vs[1] as number, 1); // opponent settles at the road end
    expect(errorCode(s, { type: 'build_road', player: 0, edge: c.es[1] })).toBe('NOT_CONNECTED');
  });

  it('does not connect through an opponent settlement but still connects from the near side', () => {
    const s = build(base(), c.vs[1] as number, 1);
    const back = (TOPOLOGY.vertexEdges[20] as readonly number[]).find(
      (e) => e !== c.es[0] && s.edges[e] === null,
    ) as number;
    expect(must(s, { type: 'build_road', player: 0, edge: back }).state.edges[back]).toBe(0);
  });

  it('checks cost, occupancy, phase, turn and piece limit', () => {
    expect(
      errorCode(give(base(), 0, { wood: 1 }), { type: 'build_road', player: 0, edge: c.es[1] }),
    ).toBe('CANNOT_AFFORD');
    expect(errorCode(base(), { type: 'build_road', player: 0, edge: c.es[0] })).toBe('OCCUPIED');
    expect(
      errorCode({ ...base(), phase: 'roll' }, { type: 'build_road', player: 0, edge: c.es[1] }),
    ).toBe('WRONG_PHASE');
    expect(errorCode(base(), { type: 'build_road', player: 1, edge: c.es[1] })).toBe(
      'NOT_YOUR_TURN',
    );
    const none = {
      ...base(),
      players: base().players.map((p, i) =>
        i === 0 ? { ...p, piecesLeft: { ...p.piecesLeft, road: 0 } } : p,
      ),
    };
    expect(errorCode(none, { type: 'build_road', player: 0, edge: c.es[1] })).toBe('NO_PIECES');
  });
});

describe('build_settlement', () => {
  const c = chain(20, 2); // road reaches c.vs[2]
  const base = (): GameState =>
    give(
      road(road(build(mainState(), 20, 0), 0, c.es[0] as number), 0, c.es[1] as number),
      0,
      rich,
    );
  const target = c.vs[2] as number;

  it('needs a connected road, the distance rule, and pays the full cost', () => {
    const r = must(base(), { type: 'build_settlement', player: 0, vertex: target });
    expect(r.state.vertices[target]).toEqual({ owner: 0, kind: 'settlement' });
    expect(r.state.players[0]?.hand).toEqual(
      hand({ wood: 4, brick: 4, wool: 4, grain: 4, ore: 5 }),
    );
    expect(r.state.players[0]?.piecesLeft.settlement).toBe(4);
    expect(errorCode(base(), { type: 'build_settlement', player: 0, vertex: c.vs[1] })).toBe(
      'DISTANCE_RULE',
    );
    expect(errorCode(base(), { type: 'build_settlement', player: 0, vertex: 50 })).toBe(
      'NOT_CONNECTED',
    );
    expect(errorCode(base(), { type: 'build_settlement', player: 0, vertex: 20 })).toBe('OCCUPIED');
  });

  it('is rejected without resources or pieces', () => {
    expect(
      errorCode(give(base(), 0, { wood: 1, brick: 1 }), {
        type: 'build_settlement',
        player: 0,
        vertex: target,
      }),
    ).toBe('CANNOT_AFFORD');
    const none = {
      ...base(),
      players: base().players.map((p, i) =>
        i === 0 ? { ...p, piecesLeft: { ...p.piecesLeft, settlement: 0 } } : p,
      ),
    };
    expect(errorCode(none, { type: 'build_settlement', player: 0, vertex: target })).toBe(
      'NO_PIECES',
    );
  });
});

describe('build_city', () => {
  const base = (): GameState => give(build(mainState(), 20, 0), 0, rich);

  it('upgrades the own settlement, returns the settlement piece', () => {
    const r = must(base(), { type: 'build_city', player: 0, vertex: 20 });
    expect(r.state.vertices[20]).toEqual({ owner: 0, kind: 'city' });
    expect(r.state.players[0]?.hand).toEqual(
      hand({ wood: 5, brick: 5, wool: 5, grain: 3, ore: 2 }),
    );
    expect(r.state.players[0]?.piecesLeft).toEqual({ settlement: 6, city: 3, road: 15 });
  });

  it("rejects empty vertices, opponents' settlements, cities, missing cards, no pieces", () => {
    expect(errorCode(base(), { type: 'build_city', player: 0, vertex: 30 })).toBe('NOT_CONNECTED');
    expect(errorCode(build(base(), 30, 1), { type: 'build_city', player: 0, vertex: 30 })).toBe(
      'NOT_CONNECTED',
    );
    expect(
      errorCode(build(base(), 30, 0, 'city'), { type: 'build_city', player: 0, vertex: 30 }),
    ).toBe('NOT_CONNECTED');
    expect(
      errorCode(give(base(), 0, { grain: 2, ore: 2 }), {
        type: 'build_city',
        player: 0,
        vertex: 20,
      }),
    ).toBe('CANNOT_AFFORD');
    const none = {
      ...base(),
      players: base().players.map((p, i) =>
        i === 0 ? { ...p, piecesLeft: { ...p.piecesLeft, city: 0 } } : p,
      ),
    };
    expect(errorCode(none, { type: 'build_city', player: 0, vertex: 20 })).toBe('NO_PIECES');
  });
});
