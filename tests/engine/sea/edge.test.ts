import { describe, expect, it } from 'vitest';
import { createGame, getLegalActions, type Action, type GameState } from '../../../src/engine';
import { anyFreeSpot } from '../../../src/engine/build';
import { pillageCity } from '../../../src/engine/expansion/raiders';
import { updateLongestRoad } from '../../../src/engine/awards';
import { checkInvariants } from '../../../src/engine/invariants';
import { build, give, must, roads, withDev } from '../helpers';
import {
  coastPath,
  cornersOf,
  edgesAt,
  ends,
  forRoad,
  forShip,
  freeSeaHex,
  hexesAt,
  isCoast,
  path,
  sea,
  seaPatch,
  search,
  ships,
  smain,
} from './helpers';

const moves = (s: GameState, type: Action['type']) =>
  getLegalActions(s, 0).filter((a) => a.type === type);

/** A fog position: `back` is an own ship, `edge` leads from it to a corner of a hidden hex. */
function frontier(s: GameState) {
  const fog = (v: number) => hexesAt(s, v).some((h) => sea(s).hidden.includes(h));
  return search(s, (v) => {
    if (fog(v)) return null;
    const edge = edgesAt(s, v).find((e) => forShip(s)(e) && ends(s, e).some(fog));
    const back = edgesAt(s, v).find((e) => e !== edge && forShip(s)(e));
    return edge === undefined || back === undefined ? null : { edge, back };
  });
}

describe('free pieces', () => {
  it('counts edges opened by the hex the first piece uncovers', () => {
    let checked = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s: GameState = {
        ...createGame({ seed, map: 'fog_reach' }),
        phase: 'road_building',
        freeRoads: 2,
      };
      const f = frontier(s);
      const after = must(ships(s, 0, [f.back]), {
        type: 'build_ship',
        player: 0,
        edge: f.edge,
      }).state;
      const main = after.phase === 'gold' ? sea(after).resume : after.phase;
      if (main !== 'road_building') expect(anyFreeSpot(after, 0)).toBe(false);
      else checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('lets Road Building place ships when no roads are left', () => {
    const base = smain();
    const p = coastPath(base, 2);
    let s = build(base, p.vs[0] as number, 0);
    s = {
      ...withDev(s, 0, ['road_building']),
      players: withDev(s, 0, ['road_building']).players.map((pl, i) =>
        i === 0 ? { ...pl, piecesLeft: { ...pl.piecesLeft, road: 0 } } : pl,
      ),
    };
    s = must(s, { type: 'play_road_building', player: 0 }).state;
    expect(s.freeRoads).toBe(2);
    expect(moves(s, 'build_road')).toEqual([]);
    s = must(s, { type: 'build_ship', player: 0, edge: p.es[0] as number }).state;
    s = must(s, { type: 'build_ship', player: 0, edge: p.es[1] as number }).state;
    expect(s.phase).toBe('main');
  });
});

describe('the knight card', () => {
  it('can move the pirate and steal', () => {
    let s = smain();
    const hex = freeSeaHex(s);
    // an edge of the hex itself, not one that only touches a corner
    const corners = cornersOf(s, hex);
    const edge = edgesAt(s, corners[0] as number).find((e) =>
      ends(s, e).every((v) => corners.includes(v)),
    ) as number;
    s = give(ships(s, 1, [edge]), 1, { ore: 1 });
    s = must(withDev(s, 0, ['knight']), { type: 'play_knight', player: 0 }).state;
    s = must(s, { type: 'move_pirate', player: 0, hex }).state;
    expect(s.phase).toBe('steal');
    s = must(s, { type: 'steal', player: 0, victim: 1 }).state;
    expect(s.players[0]?.hand.ore).toBe(1);
    expect(s.phase).toBe('main');
  });
});

describe('gold found in the fog', () => {
  it('gives the builder one pick, then play goes back where it was', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const s: GameState = {
        ...createGame({ seed, map: 'fog_reach' }),
        phase: 'road_building',
        freeRoads: 2,
      };
      const f = frontier(s);
      const after = must(ships(s, 0, [f.back]), {
        type: 'build_ship',
        player: 0,
        edge: f.edge,
      }).state;
      if (after.phase !== 'gold' || sea(after).resume !== 'road_building') continue;
      expect(sea(after).gold).toEqual([0]);
      const picked = must(after, { type: 'pick_gold', player: 0, resource: 'ore' }).state;
      expect(picked.phase).toBe('road_building');
      return;
    }
    throw new Error('no seed turned up gold');
  });
});

describe('pillage', () => {
  it('recounts the longest route when the city leaves the board', () => {
    const base = smain('great_isle', 'expansion');
    const found = search(base, (v) => {
      if (!isCoast(base, v)) return null;
      const road = path(base, v, 3, forRoad(base));
      if (!road) return null;
      const ship = path(
        base,
        v,
        3,
        (e) => forShip(base)(e) && !road.es.includes(e),
        (w) => !road.vs.includes(w),
      );
      return ship ? { v, road, ship } : null;
    });
    let s = ships(roads(base, 0, found.road.es), 0, found.ship.es);
    s = updateLongestRoad(build(s, found.v, 0, 'city'), []);
    expect(s.awards.longestRoad).toBe(0);
    s = {
      ...s,
      players: s.players.map((pl, i) =>
        i === 0 ? { ...pl, piecesLeft: { ...pl.piecesLeft, settlement: 0 } } : pl,
      ),
    };
    const after = pillageCity(s, 0, found.v, []);
    expect(after.vertices[found.v]).toBeNull();
    expect(after.awards.longestRoad).toBeNull();
  });
});

describe('invariants', () => {
  const s = smain();
  const p = coastPath(s, 2);
  const edge = p.es[0] as number;
  const inland = s.board.hexes.findIndex((h) => h.terrain !== 'sea');
  const water = freeSeaHex(s);

  it.each<[string, GameState]>([
    ['too many ships', ships(s, 0, [...Array(16).keys()])],
    [
      'road and ship',
      { ...ships(s, 0, [edge]), edges: s.edges.map((o, e) => (e === edge ? 0 : o)) },
    ],
    ['pirate off the sea', seaPatch(s, { pirate: inland })],
    ['robber off the land', { ...s, robber: water }],
    ['island bonus', seaPatch(s, { bonus: [['B', 'B'], [], [], []] })],
    ['island bonus', seaPatch(s, { home: [['B'], [], [], []], bonus: [['B'], [], [], []] })],
  ])('reports %s', (message, broken) => {
    expect(checkInvariants(broken).join('; ')).toContain(message);
  });
});
