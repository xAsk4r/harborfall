import { describe, expect, it } from 'vitest';
import {
  MAP_IDS,
  applyAction,
  checkInvariants,
  createGame,
  getLegalActions,
  parseAction,
  startVertices,
  topologyFor,
  victoryTarget,
  type PlayerId,
  type Terrain,
} from '../../../src/engine';
import { TABLE_MAPS } from '../../../src/engine/table/maps';
import { finishSetup, must } from '../helpers';
import { ofType, table, type Mode } from './helpers';

const SEATS = [2, 3, 4, 5, 6];
const SHAPES = [
  { hexes: 19, islands: false },
  { hexes: 30, islands: false },
  { hexes: 19, islands: true },
  { hexes: 30, islands: true },
] as const;

describe('table boards', () => {
  it.each(SHAPES)('deals $hexes hexes, islands $islands', ({ hexes, islands }) => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const s = table({ seats: 4, hexes, islands }, 'base', seed);
      const topo = topologyFor(s.board);
      seen.add(JSON.stringify(s.board.hexes));
      expect(s.board.hexes).toHaveLength(topo.hexes.length);
      const count = (t: Terrain) => s.board.hexes.filter((h) => h.terrain === t).length;
      const isle = islands ? 1 : 0; // the islands add one of each, a second pasture and two gold
      const big = hexes === 30;
      expect(count('desert')).toBe(big ? 2 : 1);
      expect(count('forest')).toBe((big ? 6 : 4) + isle);
      expect(count('pasture')).toBe((big ? 6 : 4) + 2 * isle);
      expect(count('mountains')).toBe((big ? 5 : 3) + isle);
      expect(count('gold')).toBe(2 * isle);
      expect(s.board.hexes[s.robber]?.terrain).toBe('desert');
      // no two red numbers side by side, none on gold
      s.board.hexes.forEach((h, i) => {
        if (h.token !== 6 && h.token !== 8) return;
        expect(h.terrain).not.toBe('gold');
        for (const n of topo.hexNeighbors[i] as readonly number[])
          expect([6, 8]).not.toContain(s.board.hexes[n]?.token);
      });
      // harbors: on the coast of the main island, no shared corner
      expect(s.board.harbors).toHaveLength(big ? 11 : 9);
      const used = s.board.harbors.flatMap((h) => h.vertices);
      expect(new Set(used).size).toBe(used.length);
      for (const h of s.board.harbors) {
        const land = (topo.edgeHexes[h.edge] as readonly number[]).filter(
          (x) => s.board.hexes[x]?.terrain !== 'sea',
        );
        expect(land).toHaveLength(1);
        expect(topo.edgeVertices[h.edge]).toEqual(h.vertices);
      }
      expect(checkInvariants(s)).toEqual([]);
    }
    expect(seen.size).toBe(12);
  });

  it('is the same table for the same seed, and picks the size by seats', () => {
    expect(table({ seats: 5, islands: true })).toEqual(table({ seats: 5, islands: true }));
    const land = (seats: number) =>
      table({ seats }).board.hexes.filter((h) => h.terrain !== 'sea').length;
    expect(SEATS.map(land)).toEqual([19, 19, 19, 30, 30]);
  });

  it('keeps the islands apart, and off the menu of the bot game', () => {
    for (const m of Object.values(TABLE_MAPS)) {
      const topo = topologyFor({ map: m.id });
      const sizes: Record<string, number> = {};
      m.tiles.forEach((t, h) => {
        if (t.island === null) return;
        sizes[t.island] = (sizes[t.island] ?? 0) + 1;
        for (const n of topo.hexNeighbors[h] as readonly number[])
          expect([null, t.island]).toContain(m.tiles[n]?.island);
      });
      expect(Object.keys(sizes).sort()).toEqual(['A', 'B', 'C', 'D', 'E']);
      expect([sizes['B'], sizes['C'], sizes['D'], sizes['E']]).toEqual([2, 2, 2, 2]);
      expect(MAP_IDS).not.toContain(m.id);
      expect(startVertices(m, topo).length).toBeGreaterThanOrEqual(48); // six seats never run out
    }
  });

  it('refuses a table it cannot seat', () => {
    expect(() => table({ seats: 1 })).toThrow();
    expect(() => table({ seats: 7 })).toThrow();
  });
});

describe('table setup', () => {
  const modes: Mode[] = ['base', 'expansion'];
  it('goes forward, then back, for every number of seats', () => {
    for (const mode of modes)
      for (const seats of SEATS)
        for (const { hexes, islands } of SHAPES) {
          let s = table({ seats, hexes, islands }, mode);
          const order: PlayerId[] = [];
          while (s.phase.startsWith('setup')) {
            if (s.setup.pendingRoadFrom === null) order.push(s.current);
            s = must(s, getLegalActions(s, s.current)[0] as never).state;
          }
          const forward = Array.from({ length: seats }, (_, i) => i);
          expect(order).toEqual([...forward, ...[...forward].reverse()]);
          expect([s.phase, s.current, s.turnNumber]).toEqual(['roll', 0, 1]);
          expect(checkInvariants(s)).toEqual([]);
          const second = mode === 'expansion' ? 'city' : 'settlement';
          forward.forEach((p) => {
            const mine = s.vertices.filter((b) => b?.owner === p).map((b) => b?.kind);
            expect(mine.sort()).toEqual([second, 'settlement'].sort());
            expect(s.players[p]?.piecesLeft).toEqual(
              mode === 'expansion'
                ? { settlement: 4, city: 3, road: 13 }
                : { settlement: 3, city: 4, road: 13 },
            );
          });
        }
  });

  it('starts everyone on the main island and names the starting cards without holding them', () => {
    let s = table({ seats: 6, islands: true });
    const main = new Set(startVertices(TABLE_MAPS['table_30_sea'] as never, topologyFor(s.board)));
    const granted = new Set<number>();
    while (s.phase.startsWith('setup')) {
      const legal = getLegalActions(s, s.current);
      for (const a of legal) if ('vertex' in a) expect(main.has(a.vertex)).toBe(true);
      const r = must(s, legal[legal.length - 1] as never);
      for (const e of ofType(r.events, 'setup_resources_granted')) granted.add(e.player);
      s = r.state;
    }
    expect(granted.size).toBe(6);
    expect(s.players.every((p) => Object.values(p.hand).every((n) => n === 0))).toBe(true);
    expect(s.bank.wood).toBe(19);
  });

  it('counts the points to win from the mode and the islands', () => {
    const target = (mode: Mode, islands: boolean) =>
      victoryTarget(table({ seats: 3, islands }, mode));
    expect([target('base', false), target('expansion', false)]).toEqual([10, 13]);
    expect([target('base', true), target('expansion', true)]).toEqual([12, 15]);
  });

  it('knows only the seats of its own game', () => {
    const six = finishSetup(table({ seats: 6 }));
    expect(applyAction(six, { type: 'roll_dice', player: 6 })).toMatchObject({ ok: false });
    expect(parseAction({ type: 'roll_dice', player: 5 }, undefined, 6).ok).toBe(true);
    expect(parseAction({ type: 'roll_dice', player: 4 }).ok).toBe(false);
    const two = table({ seats: 2 });
    expect(applyAction(two, { type: 'roll_dice', player: 2 })).toMatchObject({
      error: { code: 'INVALID_ACTION' },
    });
    expect('table' in createGame({ seed: 1 })).toBe(false);
  });
});
