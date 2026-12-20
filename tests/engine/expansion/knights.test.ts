import { describe, expect, it } from 'vitest';
import {
  checkInvariants,
  getLegalActions,
  longestRoadLength,
  TOPOLOGY,
  type GameState,
} from '../../../src/engine';
import { give } from '../helpers';
import {
  X,
  act,
  build,
  code,
  comm,
  knight,
  level,
  path,
  road,
  xmain,
  xpatch,
  edgeBetween,
} from './xhelpers';

const W = { wool: 1, ore: 1 };
/** Player 0 with a 3-road path v0-v1-v2-v3 and the given extra hand. */
function scene(hand: Parameters<typeof give>[2] = {}): {
  s: GameState;
  vs: number[];
  es: number[];
} {
  const p = path(xmain(), 0, 20, 3);
  return { ...p, s: give(p.s, 0, { wool: 0, ...hand }) };
}

describe('building, activating, promoting', () => {
  it('builds a basic knight next to an own road for wool + ore', () => {
    const { s, vs } = scene(W);
    const n = act(s, { type: 'build_knight', player: 0, vertex: vs[1] as number });
    expect(X(n).knights).toEqual([
      { vertex: vs[1], owner: 0, level: 1, active: false, locked: false, promoted: false },
    ]);
    expect(n.players[0]?.hand.wool).toBe(0);
  });

  it('rejects: not connected, occupied, poor, too many basic knights', () => {
    const { s, vs } = scene(W);
    expect(code(s, { type: 'build_knight', player: 0, vertex: 53 })).toBe('NOT_CONNECTED');
    expect(code(give(s, 0, {}), { type: 'build_knight', player: 0, vertex: vs[1] })).toBe(
      'CANNOT_AFFORD',
    );
    const k = knight(s, vs[1] as number, 1);
    expect(code(k, { type: 'build_knight', player: 0, vertex: vs[1] })).toBe('OCCUPIED');
    let two = knight(knight(s, 90, 0), 91, 0);
    two = give(two, 0, { wool: 1, ore: 1 });
    expect(code(two, { type: 'build_knight', player: 0, vertex: vs[2] })).toBe('NO_PIECES');
  });

  it('activating costs 1 grain; the knight is active and locked until next turn', () => {
    const { s, vs } = scene({ grain: 1 });
    const k = knight(s, vs[1] as number, 0);
    const n = act(k, { type: 'activate_knight', player: 0, vertex: vs[1] as number });
    expect(X(n).knights[0]).toMatchObject({ active: true, locked: true });
    expect(code(n, { type: 'activate_knight', player: 0, vertex: vs[1] })).toBe('EXPANSION_RULE');
    // a fresh activation cannot act this turn, but can after end of turn
    expect(code(n, { type: 'move_knight', player: 0, from: vs[1], to: vs[2] })).toBe(
      'EXPANSION_RULE',
    );
    const next = act(act(n, { type: 'end_turn', player: 0 }), { type: 'roll_dice', player: 1 });
    expect(X(next).knights[0]?.locked).toBe(false);
  });

  it('promotes once per turn; level 3 needs council level 3; level counts are capped', () => {
    const { s, vs } = scene({ wool: 2, ore: 2 });
    const k = knight(s, vs[1] as number, 0, 2);
    expect(code(k, { type: 'promote_knight', player: 0, vertex: vs[1] })).toBe('EXPANSION_RULE');
    const lv = level(k, 0, 'council', 3);
    const p = act(lv, { type: 'promote_knight', player: 0, vertex: vs[1] as number });
    expect(X(p).knights[0]?.level).toBe(3);
    expect(code(p, { type: 'promote_knight', player: 0, vertex: vs[1] })).toBe('EXPANSION_RULE');
    const basic = knight(lv, vs[2] as number, 0, 1);
    const pr = act(basic, { type: 'promote_knight', player: 0, vertex: vs[2] as number });
    expect(code(pr, { type: 'promote_knight', player: 0, vertex: vs[2] })).toBe('EXPANSION_RULE');
    const full = knight(knight(lv, 90, 0, 2), 91, 0, 2);
    expect(
      code(knight(full, vs[2] as number, 0, 1), {
        type: 'promote_knight',
        player: 0,
        vertex: vs[2],
      }),
    ).toBe('NO_PIECES');
  });

  it('promotion keeps the active state', () => {
    const { s, vs } = scene(W);
    const k = knight(s, vs[1] as number, 0, 1, true);
    expect(
      X(act(k, { type: 'promote_knight', player: 0, vertex: vs[1] as number })).knights[0]?.active,
    ).toBe(true);
  });
});

describe('moving and displacing', () => {
  it('an active knight moves along own roads, ends inactive; needs to be active', () => {
    const { s, vs } = scene();
    const k = knight(s, vs[0] as number, 0, 1, true);
    const n = act(k, {
      type: 'move_knight',
      player: 0,
      from: vs[0] as number,
      to: vs[3] as number,
    });
    expect(X(n).knights[0]).toMatchObject({ vertex: vs[3], active: false });
    const idle = knight(s, vs[0] as number, 0, 1, false);
    expect(code(idle, { type: 'move_knight', player: 0, from: vs[0], to: vs[1] })).toBe(
      'EXPANSION_RULE',
    );
    expect(code(k, { type: 'move_knight', player: 0, from: vs[0], to: 53 })).toBe('NOT_CONNECTED');
  });

  it('may pass through own pieces but is stopped by an enemy knight', () => {
    const { s, vs } = scene();
    const own = knight(knight(s, vs[0] as number, 0, 2, true), vs[1] as number, 0, 1);
    expect(getLegalActions(own, 0).some((a) => a.type === 'move_knight' && a.to === vs[3])).toBe(
      true,
    );
    const foe = knight(knight(s, vs[0] as number, 0, 2, true), vs[1] as number, 1, 3);
    const moves = getLegalActions(foe, 0).filter((a) => a.type === 'move_knight');
    expect(moves.some((a) => a.type === 'move_knight' && a.to === vs[2])).toBe(false);
    expect(code(foe, { type: 'move_knight', player: 0, from: vs[0], to: vs[1] })).toBe(
      'EXPANSION_RULE',
    );
  });

  it('displaces a strictly weaker enemy; the victim picks a new spot, or is removed', () => {
    const c = TOPOLOGY.vertexNeighbors.findIndex((n) => n.length === 3);
    const [n0, n1, n2] = TOPOLOGY.vertexNeighbors[c] as readonly number[] as [
      number,
      number,
      number,
    ];
    const base = road(
      road(road(xmain(), 0, edgeBetween(n0, c)), 1, edgeBetween(c, n1)),
      1,
      edgeBetween(c, n2),
    );
    const setup = (s: GameState) => knight(knight(s, n0, 0, 2, true), c, 1, 1, true);
    const go = { type: 'move_knight', player: 0, from: n0, to: c } as const;

    // two ways out: the owner chooses
    const n = act(setup(base), go);
    expect(n.phase).toBe('exp_choice');
    expect(getLegalActions(n, 0)).toEqual([]);
    const opts = getLegalActions(n, 1);
    expect(opts.map((a) => (a.type === 'relocate_knight' ? a.vertex : -1)).sort()).toEqual(
      [n1, n2].sort(),
    );
    const done = act(n, opts[0] as never);
    expect(X(done).knights.find((k) => k.owner === 1)).toMatchObject({ active: true, level: 1 });
    expect(done.phase).toBe('main');
    expect(checkInvariants(done)).toEqual([]);

    // exactly one way out: moved automatically
    const one = road(road(xmain(), 0, edgeBetween(n0, c)), 1, edgeBetween(c, n1));
    const auto = act(setup(one), go);
    expect(auto.phase).toBe('main');
    expect(X(auto).knights.find((k) => k.owner === 1)?.vertex).toBe(n1);

    // no road to flee along: removed from the board
    const gone = act(setup(road(xmain(), 0, edgeBetween(n0, c))), go);
    expect(gone.phase).toBe('main');
    expect(X(gone).knights.filter((k) => k.owner === 1)).toHaveLength(0);
  });

  it('cannot displace an equal or stronger knight, or a building', () => {
    const { s, vs } = scene();
    const eq = knight(knight(s, vs[0] as number, 0, 2, true), vs[1] as number, 1, 2);
    expect(code(eq, { type: 'move_knight', player: 0, from: vs[0], to: vs[1] })).toBe(
      'EXPANSION_RULE',
    );
    const b = build(knight(s, vs[0] as number, 0, 3, true), vs[1] as number, 1);
    expect(code(b, { type: 'move_knight', player: 0, from: vs[0], to: vs[1] })).toBe('OCCUPIED');
  });
});

describe('blocking roads and settlements', () => {
  it('an enemy knight blocks road building through its intersection', () => {
    const p = path(xmain(), 0, 20, 1);
    const [v0, v1] = p.vs as [number, number];
    const next = (TOPOLOGY.vertexNeighbors[v1] as readonly number[]).find(
      (w) => w !== v0,
    ) as number;
    const e = edgeBetween(v1, next);
    let s = give(p.s, 0, { wood: 1, brick: 1 });
    expect(act(s, { type: 'build_road', player: 0, edge: e }).edges[e]).toBe(0);
    // enemy knight at the end of the own road: it no longer connects
    s = knight(s, v1, 1, 1);
    expect(code(s, { type: 'build_road', player: 0, edge: e })).toBe('NOT_CONNECTED');
    // an own knight there does not block
    const own = knight(give(p.s, 0, { wood: 1, brick: 1 }), v1, 0, 1);
    expect(act(own, { type: 'build_road', player: 0, edge: e }).edges[e]).toBe(0);
  });

  it('a knight on an intersection stops a settlement there until it moves', () => {
    const p = path(xmain(), 0, 20, 2);
    const v = p.vs[2] as number;
    const s = knight(give(p.s, 0, { wood: 1, brick: 1, wool: 1, grain: 1 }), v, 0, 1);
    expect(code(s, { type: 'build_settlement', player: 0, vertex: v })).toBe('OCCUPIED');
  });

  it('knights ignore the distance rule', () => {
    const p = path(xmain(), 0, 20, 2);
    const v = p.vs[2] as number;
    const near = (TOPOLOGY.vertexNeighbors[v] as readonly number[])[0] as number;
    const s = build(give(p.s, 0, W), near, 1);
    expect(act(s, { type: 'build_knight', player: 0, vertex: v }).phase).toBe('main');
  });

  it('an enemy knight breaks a longest road', () => {
    let p = path(xmain(), 0, 20, 5);
    expect(longestRoadLength(p.s, 0)).toBe(5);
    const mid = p.vs[2] as number;
    const s = knight(p.s, mid, 1, 1);
    expect(longestRoadLength(s, 0)).toBeLessThan(5);
    p = path(xmain(), 0, 20, 5);
    // building the knight through the action updates the award holder
    let q: GameState = { ...p.s, awards: { ...p.s.awards, longestRoad: 0 as const } };
    q = give(q, 1, W);
    q = road(
      q,
      1,
      edgeBetween(
        mid,
        (TOPOLOGY.vertexNeighbors[mid] as readonly number[]).find(
          (w) => !p.vs.includes(w),
        ) as number,
      ),
    );
    const built = act({ ...q, current: 1 }, { type: 'build_knight', player: 1, vertex: mid });
    expect(built.awards.longestRoad).toBeNull();
  });
});

describe('chasing the robber', () => {
  it('is locked until the first attack', () => {
    const { s, vs } = scene();
    const hexOf = (TOPOLOGY.vertexHexes[vs[1] as number] as readonly number[])[0] as number;
    const k = knight({ ...s, robber: hexOf }, vs[1] as number, 0, 1, true);
    expect(
      code(k, { type: 'chase_robber', player: 0, from: vs[1], hex: hexOf === 0 ? 1 : 0 }),
    ).toBe('EXPANSION_RULE');
  });

  it('after an attack an active adjacent knight chases it, ends inactive, and a steal follows', () => {
    const { s, vs } = scene();
    const hexes = TOPOLOGY.vertexHexes[vs[1] as number] as readonly number[];
    const target = 3;
    let k = knight({ ...s, robber: hexes[0] as number }, vs[1] as number, 0, 1, true);
    k = xpatch(k, { attacked: true });
    k = build(k, (TOPOLOGY.hexVertices[target] as readonly number[])[0] as number, 1);
    k = give(k, 1, { wood: 1 });
    expect(code(k, { type: 'chase_robber', player: 0, from: vs[1], hex: hexes[0] })).toBe(
      'BAD_ROBBER_MOVE',
    );
    const n = act(k, { type: 'chase_robber', player: 0, from: vs[1] as number, hex: target });
    expect(n.robber).toBe(target);
    expect(X(n).knights[0]?.active).toBe(false);
    expect(n.phase).toBe('steal');
    expect(act(n, { type: 'steal', player: 0, victim: 1 }).phase).toBe('main');
    // not adjacent to the robber
    const far = xpatch({ ...k, robber: 0 }, { attacked: true });
    if (!(hexes as readonly number[]).includes(0))
      expect(code(far, { type: 'chase_robber', player: 0, from: vs[1], hex: 5 })).toBe(
        'EXPANSION_RULE',
      );
  });

  it('a victim holding only commodities can be robbed', () => {
    const { s, vs } = scene();
    const hexes = TOPOLOGY.vertexHexes[vs[1] as number] as readonly number[];
    let k = knight({ ...s, robber: hexes[0] as number }, vs[1] as number, 0, 1, true);
    k = comm(xpatch(k, { attacked: true }), 1, { ingot: 1 });
    k = build(k, (TOPOLOGY.hexVertices[3] as readonly number[])[0] as number, 1);
    const n = act(k, { type: 'chase_robber', player: 0, from: vs[1] as number, hex: 3 });
    const done = act(n, { type: 'steal', player: 0, victim: 1 });
    expect(X(done).commodities[0]?.ingot).toBe(1);
    expect(X(done).commodities[1]?.ingot).toBe(0);
  });
});
