import { describe, expect, it } from 'vitest';
import {
  applyAction,
  getLegalActions,
  type Action,
  type GameEvent,
  type GameState,
} from '../../../src/engine';
import { pirateTargets } from '../../../src/engine/sea/rules';
import { build, give, must } from '../helpers';
import { X, code, hold, knight, xpatch } from '../expansion/xhelpers';
import {
  coastPath,
  cornersOf,
  forRoad,
  freeSeaHex,
  isCoast,
  path,
  sea,
  search,
  ships,
  smain,
  terrainOf,
  topo,
  type Path,
} from './helpers';

const xsea = () => smain('great_isle', 'expansion');
const attacked = (s: GameState) => xpatch(s, { attacked: true });
const legal = (s: GameState, type: Action['type']) =>
  getLegalActions(s, 0).filter((a) => a.type === type);
const beside = (s: GameState, h: number) =>
  topo(s).edgeHexes.flatMap((hs, e) => ((hs as number[]).includes(h) ? [e] : []));
const play = (s: GameState, card: Record<string, unknown>) =>
  must(s, { type: 'play_boon', player: 0, ...card } as Action);

/** Own settlement, then `n` ships leading away from it along the coast. */
function fleet(n = 3) {
  const s = xsea();
  const p = coastPath(s, n, (v) => isCoast(s, v));
  return { s: ships(build(s, p.vs[0] as number, 0), 0, p.es), ...p };
}

describe('knights at sea', () => {
  it('are recruited on a land corner beside an own ship', () => {
    const f = fleet();
    const s = give(f.s, 0, { wool: 1, ore: 1 });
    must(s, { type: 'build_knight', player: 0, vertex: f.vs[3] as number });
  });

  it('travel along own ships', () => {
    const f = fleet();
    const s = knight(f.s, f.vs[1] as number, 0, 1, true);
    const moves = getLegalActions(s, 0).flatMap((a) =>
      a.type === 'move_knight' && a.from === f.vs[1] ? [a.to] : [],
    );
    expect(moves).toContain(f.vs[3]);
  });

  it('cannot switch between road and ship without a building', () => {
    const s0 = xsea();
    const found = search(s0, (v) => {
      if (!isCoast(s0, v)) return null;
      const road = path(s0, v, 2, forRoad(s0));
      if (!road) return null;
      const p = path(
        s0,
        v,
        2,
        (e) =>
          !road.es.includes(e) &&
          (topo(s0).edgeHexes[e] as number[]).some((h) => terrainOf(s0, h) === 'sea'),
        (w) => !road.vs.includes(w),
      );
      return p ? { v, road, ship: p } : null;
    });
    let s = ships(s0, 0, found.ship.es);
    s = { ...s, edges: s.edges.map((o, e) => (found.road.es.includes(e) ? 0 : o)) };
    s = knight(s, found.road.vs[2] as number, 0, 1, true);
    const to = (t: GameState) =>
      getLegalActions(t, 0).flatMap((a) => (a.type === 'move_knight' ? [a.to] : []));
    expect(to(s)).not.toContain(found.ship.vs[2]);
    expect(to(build(s, found.v, 0))).toContain(found.ship.vs[2]);
  });

  it('chases the pirate from an adjacent hex once the first attack has come', () => {
    let s = xsea();
    const pirate = sea(s).pirate;
    const v = cornersOf(s, pirate)[0] as number;
    s = knight(s, v, 0, 1, true);
    expect(legal(s, 'chase_pirate')).toEqual([]);
    const hex = pirateTargets(s)[0] as number;
    expect(code(s, { type: 'chase_pirate', player: 0, from: v, hex })).toBe('EXPANSION_RULE');
    s = attacked(s);
    expect(legal(s, 'chase_pirate').length).toBeGreaterThan(0);
    const after = must(s, { type: 'chase_pirate', player: 0, from: v, hex }).state;
    expect(sea(after).pirate).toBe(hex);
    expect(X(after).knights[0]?.active).toBe(false);
    expect(code(s, { type: 'chase_pirate', player: 0, from: v, hex: pirate })).toBe(
      'BAD_ROBBER_MOVE',
    );
  });

  it('keeps the pirate locked on a 7 before the first attack', () => {
    const s = xsea();
    const home = sea(s).pirate;
    for (let rng = 1; rng < 3000; rng++) {
      const r = applyAction({ ...s, phase: 'roll', rng }, { type: 'roll_dice', player: 0 });
      if (!r.ok || r.state.exp?.attacked) continue;
      expect(r.state.phase).not.toBe('move_robber');
      expect(sea(r.state).pirate).toBe(home);
    }
  });
});

describe('progress cards at sea', () => {
  it('star_chart leaves hidden tokens alone', () => {
    let s = smain('fog_reach', 'expansion');
    const hidden = sea(s).hidden.find(
      (h) => ![2, 6, 8, 12, null].includes(s.board.hexes[h]?.token ?? null),
    );
    const known = s.board.hexes.findIndex(
      (x, i) =>
        !sea(s).hidden.includes(i) &&
        x.token !== null &&
        ![2, 6, 8, 12, s.board.hexes[hidden as number]?.token ?? null].includes(x.token),
    );
    s = hold(s, 0, ['star_chart']);
    expect(
      code(s, { type: 'play_boon', player: 0, card: 'star_chart', hexes: [known, hidden] }),
    ).toBeDefined();
  });

  it('canal_works does not harvest a gold hex', () => {
    let s = xsea();
    const gold = s.board.hexes.findIndex((h) => h.terrain === 'gold');
    const fields = (h: number) => terrainOf(s, h) === 'fields';
    const v = cornersOf(s, gold).find((c) => !(topo(s).vertexHexes[c] as number[]).some(fields));
    expect(v).toBeDefined();
    s = hold(build(s, v as number, 0), 0, ['canal_works']);
    expect(code(s, { type: 'play_boon', player: 0, card: 'canal_works' })).toBeDefined();
  });

  it('paved_way lays ships too', () => {
    const f = fleet(1);
    const s = hold(f.s, 0, ['paved_way']);
    const r = play(s, { card: 'paved_way' });
    expect(r.state.phase).toBe('road_building');
    expect(r.state.freeRoads).toBe(2);
    expect(getLegalActions(r.state, 0).some((a) => a.type === 'build_ship')).toBe(true);
  });

  it('caravan wants revealed producing land', () => {
    let s = xsea();
    const gold = s.board.hexes.findIndex((h) => h.terrain === 'gold');
    s = hold(build(s, cornersOf(s, gold)[0] as number, 0), 0, ['caravan']);
    expect(code(s, { type: 'play_boon', player: 0, card: 'caravan', hex: gold })).toBeDefined();
    const offered = getLegalActions(s, 0).flatMap((a) =>
      a.type === 'play_boon' && a.card === 'caravan' ? [a.hex] : [],
    );
    for (const h of offered)
      expect(['sea', 'gold', 'desert']).not.toContain(terrainOf(s, h as number));
  });

  it('tax_collector sends the pirate and takes a card from every ship owner there', () => {
    let s = attacked(xsea());
    const hex = freeSeaHex(s);
    const [a, b, c] = beside(s, hex);
    s = ships(ships(s, 1, [a as number]), 2, [c as number]);
    expect(b).toBeDefined();
    s = give(give(s, 1, { ore: 1 }), 2, { wool: 1 });
    s = hold(s, 0, ['tax_collector']);
    const r = play(s, { card: 'tax_collector', hex });
    expect(sea(r.state).pirate).toBe(hex);
    expect(r.state.players[0]?.hand).toMatchObject({ ore: 1, wool: 1 });
    expect(r.events.filter((e: GameEvent) => e.type === 'card_stolen')).toHaveLength(2);
  });

  it('palace_plot reaches a knight beside an own ship', () => {
    const f = fleet();
    let s = knight(f.s, f.vs[3] as number, 1);
    s = hold(s, 0, ['palace_plot']);
    const r = play(s, { card: 'palace_plot', vertex: f.vs[3] });
    expect(X(r.state).knights.some((k) => k.vertex === f.vs[3])).toBe(false);
  });

  it('turncoat may place the knight beside an own ship', () => {
    const f = fleet();
    let s = knight(f.s, f.vs[3] as number, 1);
    s = hold(s, 0, ['turncoat']);
    s = play(s, { card: 'turncoat', target: 1 }).state;
    s = must(s, getLegalActions(s, 1)[0] as Action).state;
    const spots = getLegalActions(s, 0).flatMap((x) => ('vertex' in x ? [x.vertex] : []));
    expect(spots).toContain(f.vs[2]);
  });

  it('envoy takes roads only and gives back a road only', () => {
    const f = fleet();
    let s = hold(f.s, 0, ['envoy']);
    expect(code(s, { type: 'play_boon', player: 0, card: 'envoy', edge: f.es[0] })).toBeDefined();
    const inland = path(s, f.vs[0] as number, 1, (e) => forRoad(s)(e) && !f.es.includes(e)) as Path;
    s = { ...s, edges: s.edges.map((o, e) => (e === inland.es[0] ? 0 : o)) };
    const r = play(s, { card: 'envoy', edge: inland.es[0] });
    expect(r.state.phase).toBe('road_building');
    expect(getLegalActions(r.state, 0).some((a) => a.type === 'build_ship')).toBe(false);
    expect(code(r.state, { type: 'build_ship', player: 0, edge: f.es[0] })).toBeDefined();
  });
});
