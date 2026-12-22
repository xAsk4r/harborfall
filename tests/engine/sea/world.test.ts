import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createGame,
  getLegalActions,
  viewFor,
  PLAYER_IDS,
  type Action,
  type GameState,
  type PlayerId,
} from '../../../src/engine';
import { nextActor } from '../../../src/bots/decide';
import { checkInvariants } from '../../../src/engine/invariants';
import { nextInt } from '../../../src/engine/rng';
import { MAP_IDS, SEA_MAPS } from '../../../src/engine/sea/maps';
import { validateMap } from '../../../src/engine/sea/validate';
import type { SeaMap } from '../../../src/engine/sea/mapFormat';
import { victoryPoints } from '../../../src/engine/state';
import { build, give, must, rigRoll } from '../helpers';
import { X } from '../expansion/xhelpers';
import {
  cornersOf,
  edgesAt,
  ends,
  forShip,
  hexesAt,
  isCoast,
  path,
  sea,
  seaPatch,
  search,
  ships,
  smain,
  terrainOf,
} from './helpers';

const goldHex = (s: GameState) => s.board.hexes.findIndex((h) => h.terrain === 'gold');

describe('gold', () => {
  /** Player 0 has a settlement and player 1 a city on the gold hex; player 1 is rolling. */
  function table(mode: 'base' | 'expansion' = 'base') {
    const s = smain('great_isle', mode, 1);
    const h = goldHex(s);
    const c = cornersOf(s, h);
    const set = build(build(s, c[0] as number, 0), c[3] as number, 1, 'city');
    return { s: { ...set, phase: 'roll' as const }, token: set.board.hexes[h]?.token as number };
  }

  it('lets each owner pick, active player first: one per settlement, two per city', () => {
    const t = table();
    let s = must(rigRoll(t.s, t.token), { type: 'roll_dice', player: 1 }).state;
    expect(s.phase).toBe('gold');
    expect(sea(s).gold).toEqual([1, 1, 0]);
    expect(getLegalActions(s, 0)).toEqual([]);
    expect(getLegalActions(s, 1)).toHaveLength(5);
    const before = s.players[1]?.hand.ore as number;
    s = must(s, { type: 'pick_gold', player: 1, resource: 'ore' }).state;
    s = must(s, { type: 'pick_gold', player: 1, resource: 'ore' }).state;
    expect(s.players[1]?.hand.ore).toBe(before + 2);
    s = must(s, { type: 'pick_gold', player: 0, resource: 'wool' }).state;
    expect(s.phase).toBe('main');
  });

  it('is limited by the bank', () => {
    const t = table();
    const only = { ...t.s, bank: { wood: 0, brick: 0, wool: 0, grain: 0, ore: 1 } };
    const s = must(rigRoll(only, t.token), { type: 'roll_dice', player: 1 }).state;
    expect(s.phase).toBe('gold');
    expect(applyAction(s, { type: 'pick_gold', player: 1, resource: 'wood' }).ok).toBe(false);
    const done = must(s, { type: 'pick_gold', player: 1, resource: 'ore' }).state;
    expect(done.phase).toBe('main');
    expect(sea(done).gold).toEqual([]);
  });

  it('gives resources, never commodities, in expansion', () => {
    const t = table('expansion');
    let s = must(rigRoll(t.s, t.token), { type: 'roll_dice', player: 1 }).state;
    for (let i = 0; i < 20 && s.phase === 'exp_choice'; i++)
      s = must(s, getLegalActions(s, nextActor(s))[0] as Action).state;
    expect(s.phase).toBe('gold');
    const commodities = X(s).commodities;
    while (s.phase === 'gold')
      s = must(s, getLegalActions(s, sea(s).gold[0] as PlayerId)[0] as Action).state;
    expect(X(s).commodities).toEqual(commodities);
  });

  it('never carries a 6 or an 8 on any map', () => {
    for (const id of MAP_IDS)
      for (let seed = 1; seed <= 30; seed++)
        for (const h of createGame({ seed, map: id }).board.hexes)
          if (h.terrain === 'gold') expect([6, 8]).not.toContain(h.token);
  });
});

describe('island bonus', () => {
  /** A land corner on an island that is not the main one, with a ship already touching it. */
  function outpost() {
    const s = smain();
    const map = SEA_MAPS['great_isle'] as SeaMap;
    const at = search(s, (v) => {
      const island = hexesAt(s, v)
        .map((h) => map.tiles[h]?.island)
        .find((i) => i !== null && i !== undefined);
      if (!isCoast(s, v) || island === undefined || map.startIslands.includes(island as string))
        return null;
      const p = path(s, v, 3, forShip(s));
      return p && isCoast(s, p.vs[2] as number) ? { v, p, island } : null;
    });
    return { s: give(ships(s, 0, at.p.es), 0, { wood: 9, brick: 9, grain: 9, wool: 9 }), ...at };
  }

  it('pays 2 points for the first settlement on an island, once', () => {
    const o = outpost();
    const before = victoryPoints(o.s, 0);
    const r = must(o.s, { type: 'build_settlement', player: 0, vertex: o.v });
    expect(r.events).toContainEqual({
      type: 'island_bonus',
      player: 0,
      island: o.island,
      points: 2,
    });
    expect(victoryPoints(r.state, 0)).toBe(before + 3);
    const next = must(r.state, {
      type: 'build_settlement',
      player: 0,
      vertex: o.p.vs[2] as number,
    });
    expect(next.events.some((e) => e.type === 'island_bonus')).toBe(false);
  });

  it('pays nothing on a home island', () => {
    const o = outpost();
    const home = seaPatch(o.s, { home: [[o.island as string], [], [], []] });
    const r = must(home, { type: 'build_settlement', player: 0, vertex: o.v });
    expect(r.events.some((e) => e.type === 'island_bonus')).toBe(false);
  });
});

describe('unexplored hexes', () => {
  /** A ship edge whose far end is a corner of a hidden hex, and the corner to launch it from. */
  function frontier(s: GameState) {
    const fog = (v: number) => hexesAt(s, v).some((h) => sea(s).hidden.includes(h));
    return search(s, (v) => {
      if (fog(v)) return null;
      const edge = edgesAt(s, v).find((e) => forShip(s)(e) && ends(s, e).some(fog));
      const back = edgesAt(s, v).find((e) => e !== edge && forShip(s)(e));
      return edge === undefined || back === undefined ? null : { edge, back };
    });
  }

  const sail = (s: GameState) => {
    const f = frontier(s);
    return must(give(ships(s, 0, [f.back]), 0, { wood: 1, wool: 1 }), {
      type: 'build_ship',
      player: 0,
      edge: f.edge,
    });
  };

  it('turns up when a ship reaches a corner and pays for producing land', () => {
    let paid = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s: GameState = { ...createGame({ seed, map: 'fog_reach' }), phase: 'main' };
      const r = sail(s);
      const found = r.events.flatMap((e) => (e.type === 'hex_revealed' ? [e] : []));
      expect(found.length).toBeGreaterThan(0);
      expect(sea(r.state).hidden.length).toBe(sea(s).hidden.length - found.length);
      for (const e of found) expect(e.terrain).toBe(terrainOf(r.state, e.hex));
      paid += r.events.filter((e) => e.type === 'resources_gained').length;
    }
    expect(paid).toBeGreaterThan(0);
  });

  it('pays nothing from an empty bank', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s: GameState = {
        ...createGame({ seed, map: 'fog_reach' }),
        phase: 'road_building',
        freeRoads: 2,
        bank: { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 },
      };
      const f = frontier(s);
      const r = must(ships(s, 0, [f.back]), { type: 'build_ship', player: 0, edge: f.edge });
      expect(r.events.some((e) => e.type === 'hex_revealed')).toBe(true);
      expect(r.events.some((e) => e.type === 'resources_gained')).toBe(false);
    }
  });

  it('shows neither terrain nor token of a hidden hex to anyone', () => {
    const s = createGame({ seed: 5, map: 'fog_reach' });
    for (const p of PLAYER_IDS) {
      const view = viewFor(s, p);
      for (const h of sea(s).hidden)
        expect(view.board.hexes[h]).toEqual({ terrain: 'unknown', token: null });
      const pool = view.sea?.hiddenPool;
      expect(pool?.terrains).toEqual([...(pool?.terrains ?? [])].sort());
      expect(pool?.terrains).toHaveLength(sea(s).hidden.length);
    }
  });

  it('gives away nothing through views or legal actions, whatever lies under the fog', () => {
    /** The same position with the hidden contents dealt differently. */
    const reshuffle = (s: GameState): GameState => {
      const hidden = sea(s).hidden;
      const dealt = [...hidden.slice(1), ...hidden.slice(0, 1)].map(
        (h) => s.board.hexes[h] as GameState['board']['hexes'][number],
      );
      const hexes = s.board.hexes.map((x, i) => {
        const k = hidden.indexOf(i);
        return k < 0 ? x : (dealt[k] as typeof x);
      });
      return { ...s, board: { ...s.board, hexes } };
    };
    for (const mode of ['base', 'expansion'] as const) {
      let s = createGame({ seed: 8, mode, map: 'fog_reach' });
      let pick = 99;
      let checked = 0;
      for (let i = 0; i < 1500 && s.phase !== 'game_over' && sea(s).hidden.length > 1; i++) {
        if (i % 25 === 0) {
          const other = reshuffle(s);
          for (const p of PLAYER_IDS) {
            expect(viewFor(other, p)).toEqual(viewFor(s, p));
            expect(getLegalActions(other, p)).toEqual(getLegalActions(s, p));
          }
          checked++;
        }
        const legal = getLegalActions(s, nextActor(s));
        let k: number;
        [k, pick] = nextInt(pick, legal.length);
        s = must(s, legal[k] as Action).state;
      }
      expect(checked).toBeGreaterThan(5);
    }
  });
});

describe('every map', () => {
  it('passes validation', () => {
    expect(MAP_IDS).toHaveLength(3);
    for (const id of MAP_IDS) expect(validateMap(SEA_MAPS[id] as SeaMap)).toEqual([]);
  });

  it('is rejected when broken', () => {
    const map = SEA_MAPS['great_isle'] as SeaMap;
    const land = map.tiles.findIndex((t) => t.terrain === 'forest');
    const water = map.tiles.findIndex((t) => t.terrain === 'sea');
    const gold = map.tiles.findIndex((t) => t.terrain === 'gold');
    const retile = (h: number, patch: Partial<SeaMap['tiles'][number]>): SeaMap => ({
      ...map,
      tiles: map.tiles.map((t, i) => (i === h ? { ...t, ...patch } : t)),
    });
    const broken: SeaMap[] = [
      retile(land, { token: 7 }),
      retile(land, { token: null }),
      retile(land, { island: null }),
      retile(water, { token: 5 }),
      retile(gold, { token: 6 }),
      { ...map, robber: water },
      { ...map, pirate: land },
      { ...map, target: 2 },
      { ...map, startIslands: ['nowhere'] },
      { ...map, hidden: [land] },
      { ...map, harbors: [{ hex: water, side: 0, type: 'generic' }] },
      { ...map, hiddenPool: { terrains: ['forest'], tokens: [] } },
    ];
    for (const bad of broken) expect(validateMap(bad)).not.toEqual([]);
  });

  it('refuses an unknown map', () => {
    expect(() => createGame({ seed: 1, map: 'nowhere' })).toThrow();
  });

  it.each(MAP_IDS.flatMap((id) => [[id, 'base'] as const, [id, 'expansion'] as const]))(
    '%s (%s): every offered action applies and invariants hold',
    (map, mode) => {
      let s = createGame({ seed: 2, mode, map });
      let pick = 7;
      for (let i = 0; i < 900 && s.phase !== 'game_over'; i++) {
        const actor = nextActor(s);
        const legal = getLegalActions(s, actor);
        expect(legal.length).toBeGreaterThan(0);
        if (i % 30 === 0) for (const a of legal) expect(applyAction(s, a).ok).toBe(true);
        let k: number;
        [k, pick] = nextInt(pick, legal.length);
        const a = legal[k] as Action;
        s = must(s, a).state;
        if (i % 10 === 0) expect(checkInvariants(s)).toEqual([]);
      }
    },
    60_000,
  );
});

describe('input', () => {
  it('rejects malformed module actions', () => {
    const s = smain();
    for (const a of [
      { type: 'build_ship', player: 0, edge: -1 },
      { type: 'place_setup_ship', player: 0, edge: 1e9 },
      { type: 'move_ship', player: 0, from: 0, to: 'x' },
      { type: 'move_pirate', player: 0, hex: 999 },
      { type: 'chase_pirate', player: 0, from: -1, hex: 0 },
      { type: 'chase_pirate', player: 0, from: 0, hex: -1 },
      { type: 'pick_gold', player: 0, resource: 'gold' },
    ])
      expect(applyAction(s, a).ok).toBe(false);
  });

  it('refuses module actions when the module is off', () => {
    const s: GameState = { ...createGame({ seed: 1 }), phase: 'main' };
    for (const type of ['build_ship', 'place_setup_ship'])
      expect(applyAction(s, { type, player: 0, edge: 0 }).ok).toBe(false);
    expect(applyAction(s, { type: 'move_pirate', player: 0, hex: 0 }).ok).toBe(false);
  });
});
