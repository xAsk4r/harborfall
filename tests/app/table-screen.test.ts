import { describe, expect, it } from 'vitest';
import {
  getLegalActions,
  startTable,
  stepTable,
  undoTable,
  type Action,
  type TableSession,
} from '../../src/engine';
import { fixSpots, type FixState } from '../../src/app/tableFix';
import {
  lastThrow,
  lived,
  paymentOf,
  ratesText,
  resultsOf,
  seatView,
} from '../../src/app/tableModel';
import { countRolls } from '../../src/app/stats';

const step = (t: TableSession, a: Action): TableSession => {
  const r = stepTable(t, a);
  if (!r.ok) throw new Error(r.error.message);
  return r.session;
};
const legal = (t: TableSession) => getLegalActions(t.state, t.state.current);
const names = ['a', 'b', 'c'];
/** A table after its setup; every step takes the first thing allowed. */
function played(seed: number, mode: 'base' | 'expansion' = 'base'): TableSession {
  let t = startTable({ seed, names, mode });
  while (t.state.phase.startsWith('setup')) t = step(t, legal(t)[0] as Action);
  return t;
}

describe('what the table screen tells', () => {
  it('shows the starting cards once, and nothing while the setup lasts', () => {
    let t = startTable({ seed: 4, names });
    t = step(t, legal(t)[0] as Action);
    expect(resultsOf(t.state, lived(t.log))).toBeNull();
    t = played(4);
    const r = resultsOf(t.state, lived(t.log));
    expect(r?.dice).toBeNull();
    expect(r?.gains.length).toBeGreaterThan(0);
  });

  it('sums what a throw pays, names who gets nothing, and keeps the throw for the next player', () => {
    for (let seed = 1; seed < 12; seed++) {
      let t = played(seed);
      t = step(t, { type: 'roll_dice', player: 0 });
      const r = resultsOf(t.state, lived(t.log));
      const [a, b] = t.state.lastRoll as readonly [number, number];
      expect(r?.dice).toEqual([a, b]);
      expect(lastThrow(t.state, lived(t.log))).toMatchObject({ dice: [a, b], by: 0, now: true });
      if (a + b === 7) {
        expect(r?.limits).toEqual([7, 7, 7]);
        continue;
      }
      const all = [...(r?.gains.map((g) => g.player) ?? []), ...(r?.none ?? [])];
      expect([...all].sort()).toEqual([0, 1, 2]);
      t = step(t, { type: 'end_turn', player: 0 });
      expect(lastThrow(t.state, lived(t.log))).toMatchObject({ dice: [a, b], by: 0, now: false });
    }
  });

  it('says the price most cards share once, and then the better ones', () => {
    const at = (wool: number, rest: number) =>
      ratesText([
        ['wood', rest],
        ['brick', rest],
        ['wool', wool],
      ]);
    expect(at(4, 4)).toBe('');
    expect(at(3, 3)).toBe('3:1');
    expect(at(2, 3)).toBe('3:1، صوف 2:1');
    expect(at(2, 4)).toBe('صوف 2:1');
  });

  it('counts every throw for the closing screen', () => {
    let t = played(4);
    const thrown: number[] = [];
    while (thrown.length < 12) {
      const { phase, current, lastRoll } = t.state;
      if (phase === 'main') thrown.push((lastRoll?.[0] ?? 0) + (lastRoll?.[1] ?? 0));
      const type = phase === 'main' ? 'end_turn' : phase === 'roll' ? 'roll_dice' : null;
      t = step(t, type ? { type, player: current } : (legal(t)[0] as Action));
    }
    const rolls = countRolls(lived(t.log).flatMap((e) => e.events));
    expect(rolls).toEqual(
      Array.from({ length: 11 }, (_, i) => thrown.filter((n) => n === i + 2).length),
    );
  });

  it('reminds of the cards to pay until the piece is taken back', () => {
    let t = played(4);
    t = step(t, { type: 'roll_dice', player: 0 });
    while (t.state.phase !== 'main') t = step(t, legal(t)[0] as Action);
    const road = legal(t).find((a) => a.type === 'build_road') as Action;
    t = step(t, road);
    expect(paymentOf(lived(t.log))).toMatchObject({ player: 0, cards: { wood: 1, brick: 1 } });
    t = undoTable(t) as TableSession;
    expect(paymentOf(lived(t.log))).toBeNull();
  });

  it('counts points and pieces from the map', () => {
    const t = played(2, 'expansion');
    const s = seatView(t, lived(t.log), 1);
    // the second building of the setup is a city
    expect(s.points).toBe(3);
    expect(s.pieces).toMatchObject({ road: 13, settlement: 4, city: 3, ship: null });
    expect(s.rates).toHaveLength(8);
  });
});

describe('correction mode', () => {
  it('offers only what the engine accepts, and a second tap takes the piece away', () => {
    const t = played(4);
    const f: FixState = {
      seat: 0,
      tool: 'settlement',
      level: 1,
      active: false,
      track: 'commerce',
      token: 8,
    };
    const own = t.state.vertices.findIndex((b) => b?.owner === 0);
    const spots = fixSpots(t.state, f);
    expect(spots.size).toBeGreaterThan(1);
    const fix = spots.get(`vertex:${own}`);
    expect(fix).toEqual({ what: 'building', vertex: own, kind: null });
    const after = step(t, { type: 'correct', player: 0, fix: fix as NonNullable<typeof fix> });
    expect(after.state.vertices[own]).toBeNull();
    expect(fixSpots(t.state, { ...f, tool: 'counts' }).size).toBe(0);
  });
});
