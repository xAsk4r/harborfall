import { describe, expect, it } from 'vitest';
import { createGame, getLegalActions, type Action, type GameState } from '../../../src/engine';
import { build, errorCode, give, must, roads } from '../helpers';
import {
  coastPath,
  cornersOf,
  edgesAt,
  ends,
  forRoad,
  forShip,
  freeSeaHex,
  isCoast,
  path,
  sea,
  seaPatch,
  search,
  ships,
  smain,
  topo,
  onSea,
} from './helpers';

const rich = (s: GameState) => give(s, 0, { wood: 9, wool: 9, brick: 9 });
const buildable = (s: GameState): number[] =>
  getLegalActions(s, 0).flatMap((a) => (a.type === 'build_ship' ? [a.edge] : []));

/** Own settlement at the start of a coastal ship path, not yet occupied by ships. */
function harbour(n = 4) {
  const s = rich(smain());
  const p = coastPath(s, n);
  return { s: build(s, p.vs[0] as number, 0), ...p };
}

describe('the module setting', () => {
  it('adds no field to a game without a map', () => {
    const s = createGame({ seed: 3 });
    expect('sea' in s).toBe(false);
    expect('map' in s.board).toBe(false);
  });

  it('is independent of the mode and raises the target in expansion', () => {
    expect(sea(smain('great_isle')).target).toBe(12);
    expect(sea(smain('great_isle', 'expansion')).target).toBe(15);
  });
});

describe('ships', () => {
  it('costs one wood and one wool', () => {
    const h = harbour();
    const s = give(h.s, 0, { wood: 1, wool: 1 });
    const r = must(s, { type: 'build_ship', player: 0, edge: h.es[0] as number });
    expect(r.state.players[0]?.hand).toMatchObject({ wood: 0, wool: 0 });
    expect(r.events[0]).toEqual({ type: 'ship_built', player: 0, edge: h.es[0] });
    expect(
      errorCode(give(h.s, 0, { wood: 1 }), { type: 'build_ship', player: 0, edge: h.es[0] }),
    ).toBe('CANNOT_AFFORD');
  });

  it('gives each player fifteen', () => {
    const h = harbour();
    const water = sea(h.s).ships.flatMap((_, e) =>
      forShip(h.s)(e) && !h.es.includes(e) ? [e] : [],
    );
    const full = ships(h.s, 0, water.slice(0, 15));
    expect(errorCode(full, { type: 'build_ship', player: 0, edge: h.es[0] })).toBe('NO_PIECES');
    expect(buildable(full)).toEqual([]);
  });

  it('needs water', () => {
    const s = rich(smain());
    const inland = sea(s).ships.findIndex((_, e) => !forShip(s)(e));
    expect(errorCode(s, { type: 'build_ship', player: 0, edge: inland })).toBe('NOT_CONNECTED');
  });

  it('never shares an edge with a road', () => {
    const h = harbour();
    const s = rich(build(smain(), h.vs[0] as number, 0));
    const coast = edgesAt(s, h.vs[0] as number).find((e) => forShip(s)(e) && forRoad(s)(e));
    expect(coast).toBeDefined();
    const edge = coast as number;
    const shipped = must(s, { type: 'build_ship', player: 0, edge }).state;
    expect(errorCode(shipped, { type: 'build_road', player: 0, edge })).toBe('OCCUPIED');
    const roaded = must(s, { type: 'build_road', player: 0, edge }).state;
    expect(errorCode(roaded, { type: 'build_ship', player: 0, edge })).toBe('OCCUPIED');
  });

  it('extends own ships or starts at an own building', () => {
    const h = harbour();
    expect(buildable(h.s)).toContain(h.es[0]);
    expect(buildable(h.s)).not.toContain(h.es[2]);
    const one = must(h.s, { type: 'build_ship', player: 0, edge: h.es[0] as number }).state;
    expect(buildable(one)).toContain(h.es[1]);
    expect(errorCode(one, { type: 'build_ship', player: 0, edge: h.es[2] })).toBe('NOT_CONNECTED');
  });

  it('joins a road only at an own building', () => {
    const s = rich(smain());
    const found = search(s, (v) => {
      if (!isCoast(s, v)) return null;
      const road = path(s, v, 1, forRoad(s));
      const ship = road && path(s, v, 1, (e) => forShip(s)(e) && !road.es.includes(e));
      return road && ship ? { v, road: road.es[0] as number, ship: ship.es[0] as number } : null;
    });
    const roadOnly = roads(s, 0, [found.road]);
    expect(buildable(roadOnly)).not.toContain(found.ship);
    expect(buildable(build(roadOnly, found.v, 0))).toContain(found.ship);
    const shipOnly = ships(s, 0, [found.ship]);
    expect(errorCode(shipOnly, { type: 'build_road', player: 0, edge: found.road })).toBe(
      'NOT_CONNECTED',
    );
    must(build(shipOnly, found.v, 0), { type: 'build_road', player: 0, edge: found.road });
  });
});

describe('setup', () => {
  it('lets a coastal starting settlement place a ship instead of a road', () => {
    const s = createGame({ seed: 1, map: 'great_isle' });
    const spots = getLegalActions(s, 0).flatMap((a) =>
      a.type === 'place_setup_settlement' ? [a.vertex] : [],
    );
    const coast = spots.find((v) => onSea(s, v)) as number;
    const inland = spots.find((v) => !onSea(s, v)) as number;
    const at = (v: number) =>
      must(s, { type: 'place_setup_settlement', player: 0, vertex: v }).state;
    const second = getLegalActions(at(coast), 0);
    expect(second.some((a) => a.type === 'place_setup_road')).toBe(true);
    const ship = second.find((a) => a.type === 'place_setup_ship') as Action;
    const r = must(at(coast), ship);
    expect(r.events[0]?.type).toBe('setup_ship_placed');
    expect(r.state.current).toBe(1);
    expect(sea(r.state).home[0]?.length).toBe(1);
    expect(getLegalActions(at(inland), 0).some((a) => a.type === 'place_setup_ship')).toBe(false);
  });
});

describe('moving a ship', () => {
  const moves = (s: GameState) =>
    getLegalActions(s, 0).flatMap((a) => (a.type === 'move_ship' ? [a] : []));

  it('takes only the open end, once per turn', () => {
    const h = harbour();
    const s = ships(h.s, 0, h.es.slice(0, 3));
    expect([...new Set(moves(s).map((a) => a.from))]).toEqual([h.es[2]]);
    const move = moves(s)[0] as Action;
    const after = must(s, move).state;
    expect(moves(after)).toEqual([]);
    expect(errorCode(after, move)).toBe('NOT_CONNECTED');
    const ended = must(after, { type: 'end_turn', player: 0 }).state;
    expect(sea(ended).moved).toBe(false);
  });

  it('cannot move before the roll', () => {
    const h = harbour();
    const s = ships(h.s, 0, h.es.slice(0, 1));
    const move = moves(s)[0] as Action;
    expect(errorCode({ ...s, phase: 'roll' }, move)).toBe('WRONG_PHASE');
  });

  it('cannot move a ship built this turn', () => {
    const h = harbour();
    const s = must(h.s, { type: 'build_ship', player: 0, edge: h.es[0] as number }).state;
    expect(moves(s)).toEqual([]);
    const later = seaPatch(s, { built: [] });
    expect(moves(later).length).toBeGreaterThan(0);
  });

  it('keeps a route that links two own buildings', () => {
    const s0 = rich(smain());
    const p = coastPath(s0, 4, (v, i) => i < 4 || isCoast(s0, v));
    const s = ships(build(build(s0, p.vs[0] as number, 0), p.vs[4] as number, 0), 0, p.es);
    expect(moves(s)).toEqual([]);
  });

  it('needs a destination that stays legal once the ship is lifted', () => {
    const h = harbour();
    const s = ships(h.s, 0, h.es.slice(0, 2));
    const from = h.es[1] as number;
    const to = moves(s)
      .filter((a) => a.from === from)
      .map((a) => a.to);
    expect(to).not.toContain(from);
    // h.es[2] hangs off the lifted ship alone
    expect(to).not.toContain(h.es[2]);
    expect(errorCode(s, { type: 'move_ship', player: 0, from, to: h.es[2] })).toBe('NOT_CONNECTED');
    expect(errorCode(s, { type: 'move_ship', player: 0, from, to: from })).toBe('OCCUPIED');
  });
});

describe('the pirate', () => {
  const robberPhase = (s: GameState): GameState => ({ ...s, phase: 'move_robber' });
  const beside = (s: GameState, h: number) =>
    sea(s).ships.flatMap((_, e) => ((topo(s).edgeHexes[e] as number[]).includes(h) ? [e] : []));

  it('is offered beside the robber: land for one, sea for the other', () => {
    const legal = getLegalActions(robberPhase(smain()), 0);
    const hexes = smain().board.hexes;
    for (const a of legal) {
      if (a.type === 'move_robber') expect(hexes[a.hex]?.terrain).not.toBe('sea');
      if (a.type === 'move_pirate') expect(hexes[a.hex]?.terrain).toBe('sea');
    }
    expect(new Set(legal.map((a) => a.type))).toEqual(new Set(['move_robber', 'move_pirate']));
    const s = robberPhase(smain());
    const land = s.board.hexes.findIndex((h) => h.terrain !== 'sea');
    expect(errorCode(s, { type: 'move_pirate', player: 0, hex: land })).toBe('BAD_ROBBER_MOVE');
    expect(errorCode(s, { type: 'move_robber', player: 0, hex: freeSeaHex(s) })).toBe(
      'BAD_ROBBER_MOVE',
    );
  });

  it('steals one card from a ship owner on its edges', () => {
    let s = robberPhase(smain());
    const hex = freeSeaHex(s);
    s = give(ships(s, 1, beside(s, hex).slice(0, 1)), 1, { ore: 1 });
    const moved = must(s, { type: 'move_pirate', player: 0, hex });
    expect(moved.state.phase).toBe('steal');
    expect(getLegalActions(moved.state, 0)).toEqual([{ type: 'steal', player: 0, victim: 1 }]);
    const done = must(moved.state, { type: 'steal', player: 0, victim: 1 }).state;
    expect(done.players[0]?.hand.ore).toBe(1);
    expect(done.players[1]?.hand.ore).toBe(0);
  });

  it('blocks building, leaving and arriving on its edges', () => {
    const h = harbour();
    const water = (topo(h.s).edgeHexes[h.es[0] as number] as number[]).find(
      (x) => h.s.board.hexes[x]?.terrain === 'sea',
    ) as number;
    const s = seaPatch(h.s, { pirate: water });
    expect(errorCode(s, { type: 'build_ship', player: 0, edge: h.es[0] })).toBe('OCCUPIED');
    const held = ships(s, 0, [h.es[0] as number]);
    expect(errorCode(held, { type: 'move_ship', player: 0, from: h.es[0], to: h.es[1] })).toBe(
      'OCCUPIED',
    );
    for (const a of getLegalActions(held, 0))
      if (a.type === 'move_ship') expect(beside(held, water)).not.toContain(a.to);
    expect(cornersOf(held, water).length).toBe(6);
    expect(ends(held, h.es[0] as number).length).toBe(2);
  });
});

describe('road building', () => {
  it('places one road and one ship', () => {
    const h = harbour();
    const inland = edgesAt(h.s, h.vs[0] as number).find(
      (e) => forRoad(h.s)(e) && e !== h.es[0],
    ) as number;
    const s: GameState = { ...h.s, phase: 'road_building', freeRoads: 2 };
    const one = must(s, { type: 'build_road', player: 0, edge: inland }).state;
    expect(one.phase).toBe('road_building');
    const two = must(one, { type: 'build_ship', player: 0, edge: h.es[0] as number }).state;
    expect(two.phase).toBe('main');
    expect(two.players[0]?.hand).toEqual(s.players[0]?.hand);
  });

  it('places two ships', () => {
    const h = harbour();
    const s: GameState = { ...h.s, phase: 'road_building', freeRoads: 2 };
    const one = must(s, { type: 'build_ship', player: 0, edge: h.es[0] as number }).state;
    const two = must(one, { type: 'build_ship', player: 0, edge: h.es[1] as number }).state;
    expect(two.phase).toBe('main');
  });
});
