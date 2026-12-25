import { describe, expect, it } from 'vitest';
import { BOONS, DEV_DECK, bankSupply, devSupply, victoryPoints } from '../../src/engine';
import { tableCardName, tableCardText } from '../../src/ui/i18n';
import { COLORS, linkOf } from '../../src/ui/table/links';
import {
  PAGES,
  bankRows,
  cardRows,
  pointRows,
  rulesOf,
  type BookGame,
} from '../../src/ui/table/pages';
import { put, started, table } from '../engine/table/helpers';

const game = (o: Partial<BookGame> = {}): BookGame => ({
  expansion: true,
  sea: true,
  seats: 4,
  target: 15,
  ...o,
});

describe('the notebook of a table', () => {
  it('shows every special and development card with its link, count and effect', () => {
    for (const seats of [4, 6]) {
      const rows = COLORS.flatMap((c) => cardRows(c, seats));
      const count = (id: string) => rows.find((r) => r.id === id)?.count;
      expect(rows).toHaveLength(BOONS.length + DEV_DECK.length);
      for (const b of BOONS) expect([b.id, count(b.id)]).toEqual([b.id, b.count]);
      for (const [id] of DEV_DECK) expect([id, count(id)]).toEqual([id, devSupply(id, seats)]);
      for (const r of rows) {
        expect(r.name).toBe(tableCardName(r.id));
        expect(r.text).toBe(tableCardText(r.id));
        expect(r.name.length * r.text.length).toBeGreaterThan(0);
        expect(r.links.reduce((n, l) => n + l.copies, 0)).toBe(r.count);
        for (const l of linkOf(r.id).links) expect(r.links.map((x) => x.face)).toContain(l.face);
      }
    }
  });

  it('names what each playing card is worth and how many the bank holds', () => {
    expect(bankRows(game())).toHaveLength(8);
    expect(bankRows(game({ expansion: false }))).toHaveLength(5);
    for (const r of bankRows(game({ seats: 6 }))) expect(r.count).toBe(bankSupply(r.card, 6));
  });

  it('counts points as the engine does', () => {
    const points = (id: string, o: Partial<BookGame> = {}) =>
      pointRows(game(o)).find((r) => r.id === id)?.points;
    const s = table({ seats: 3 });
    const one = put(s, 0, { settlements: [0] });
    expect(points('settlement')).toBe(victoryPoints(one, 0));
    expect(points('city')).toBe(victoryPoints(put(s, 0, { cities: [0] }), 0));
    const held = (a: object) => victoryPoints({ ...s, awards: { ...s.awards, ...a } }, 0);
    expect(points('longest')).toBe(held({ longestRoad: 0 }));
    expect(points('army', { expansion: false })).toBe(held({ largestArmy: 0 }));
    const x = started({ seats: 3 }, 'expansion');
    const exp = x.exp as NonNullable<typeof x.exp>;
    const more = (o: object) =>
      victoryPoints({ ...x, exp: { ...exp, ...o } }, 0) - victoryPoints(x, 0);
    expect(points('medal')).toBe(more({ medals: [1, 0, 0] }));
    expect(points('caravan')).toBe(more({ caravan: { owner: 0, hex: 0, resource: 'wood' } }));
  });

  it('has words on every page, filled in, for every kind of game', () => {
    for (const expansion of [true, false])
      for (const sea of [true, false])
        for (const seats of [4, 6])
          for (const page of ['turn', 'setup', 'seven'] as const) {
            const lines = rulesOf(page, game({ expansion, sea, seats })).flatMap((r) => r.lines);
            expect(lines.length).toBeGreaterThan(1);
            for (const l of lines) expect(l).not.toMatch(/[{}]|undefined|NaN/);
          }
    expect(PAGES).toHaveLength(11);
  });
});
