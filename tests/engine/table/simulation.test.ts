import { describe, expect, it } from 'vitest';
import { TABLE_SETUPS, playTable } from '../../../scripts/table-play';

// a short run of each kind of table; the long one is `npm run sim:table`
describe('random tables', () => {
  it('keep every invariant, undo and save on all 20 kinds of table', () => {
    TABLE_SETUPS.forEach((kind, i) => {
      const r = playTable({ ...kind, hexes: kind.seats > 4 ? 30 : 19 }, 900 + i, 12);
      expect([kind, r.problem]).toEqual([kind, null]);
    });
  }, 60_000);
});
