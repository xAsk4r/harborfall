import { describe, expect, it } from 'vitest';
import type { GameState, PlayerId } from '../../../src/engine';
import { longestRoadLength, updateLongestRoad } from '../../../src/engine/awards';
import { build, give, must, roads } from '../helpers';
import { knight } from '../expansion/xhelpers';
import {
  coastPath,
  edgesAt,
  ends,
  forRoad,
  forShip,
  freeSeaHex,
  isCoast,
  path,
  search,
  ships,
  smain,
  topo,
} from './helpers';

/** Three roads and three ships meeting at one coastal corner. */
function joint(s: GameState) {
  return search(s, (v) => {
    if (!isCoast(s, v)) return null;
    const road = path(s, v, 3, forRoad(s));
    if (road === null) return null;
    const ship = path(
      s,
      v,
      3,
      (e) => forShip(s)(e) && !road.es.includes(e),
      (w) => !road.vs.includes(w),
    );
    return ship ? { v, road: road.es, ship: ship.es } : null;
  });
}

const award = (s: GameState) => updateLongestRoad(s, []).awards.longestRoad;

describe('longest route', () => {
  it('counts a mixed route through an own building', () => {
    const s = smain();
    const j = joint(s);
    const laid = build(ships(roads(s, 0, j.road), 0, j.ship), j.v, 0);
    expect(longestRoadLength(laid, 0)).toBe(6);
    expect(award(laid)).toBe(0);
  });

  it('does not change type without a building', () => {
    const s = smain();
    const j = joint(s);
    const laid = ships(roads(s, 0, j.road), 0, j.ship);
    expect(longestRoadLength(laid, 0)).toBe(3);
    expect(award(laid)).toBeNull();
  });

  it('takes the two longest arms of a branch', () => {
    const s = smain();
    const hex = freeSeaHex(s);
    const corner = (topo(s).hexVertices[hex] as number[])[0] as number;
    const arms = edgesAt(s, corner);
    expect(arms.length).toBe(3);
    expect(longestRoadLength(ships(s, 0, arms), 0)).toBe(2);
  });

  it('walks a loop once', () => {
    const s = smain();
    const corners = topo(s).hexVertices[freeSeaHex(s)] as number[];
    const ring = topo(s).edgeVertices.flatMap(([a, b], e) =>
      corners.includes(a) && corners.includes(b) ? [e] : [],
    );
    expect(ring.length).toBe(6);
    expect(longestRoadLength(ships(s, 0, ring), 0)).toBe(6);
  });

  const line = () => {
    const s = smain();
    const p = coastPath(s, 6, (v, i) => i !== 3 || isCoast(s, v));
    return { s: ships(build(s, p.vs[0] as number, 0), 0, p.es), ...p };
  };

  it('is broken by an opponent building', () => {
    const l = line();
    expect(longestRoadLength(l.s, 0)).toBe(6);
    expect(longestRoadLength(build(l.s, l.vs[3] as number, 1), 0)).toBe(3);
  });

  it('is broken by an opponent knight', () => {
    const s = smain('great_isle', 'expansion');
    const p = coastPath(s, 6);
    const laid = ships(s, 0, p.es);
    expect(longestRoadLength(knight(laid, p.vs[3] as number, 1), 0)).toBe(3);
    expect(longestRoadLength(knight(laid, p.vs[3] as number, 0), 0)).toBe(6);
  });

  it('gives nobody a tie, and leaves the holder in place on one', () => {
    const s = smain();
    const first = coastPath(s, 5);
    const taken = ships(s, 0, first.es);
    const second = search(taken, (v) =>
      first.vs.includes(v)
        ? null
        : path(
            taken,
            v,
            5,
            (e) => forShip(taken)(e) && !first.es.includes(e),
            (w) => !first.vs.includes(w),
          ),
    );
    const both = ships(taken, 1 as PlayerId, second.es);
    expect(award(both)).toBeNull();
    const held = { ...both, awards: { ...both.awards, longestRoad: 1 as PlayerId } };
    expect(award(held)).toBe(1);
  });

  it('is lost when a ship sails away from the route', () => {
    const base = smain();
    const found = search(base, (v) => {
      if (!isCoast(base, v)) return null;
      const p = path(base, v, 5, forShip(base));
      if (p === null) return null;
      // a spur from the second corner: the route with it is shorter than the straight line was
      const spur = edgesAt(base, p.vs[2] as number).find(
        (e) => !p.es.includes(e) && forShip(base)(e) && !ends(base, e).some((w) => w === p.vs[5]),
      );
      return spur === undefined ? null : { ...p, spur };
    });
    let s = ships(build(base, found.vs[0] as number, 0), 0, found.es);
    s = updateLongestRoad(give(s, 0, {}), []);
    expect(s.awards.longestRoad).toBe(0);
    const r = must(s, {
      type: 'move_ship',
      player: 0,
      from: found.es[4] as number,
      to: found.spur,
    });
    expect(longestRoadLength(r.state, 0)).toBe(4);
    expect(r.state.awards.longestRoad).toBeNull();
    expect(r.events).toContainEqual({ type: 'longest_road_changed', holder: null });
  });
});
