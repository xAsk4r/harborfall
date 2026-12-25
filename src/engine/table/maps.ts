/**
 * The fixed shapes of table boards. Only the shape lives here: terrain and numbers are dealt into
 * the state (see table/board). Pure data: imports nothing from topology or state.
 */
import type { Axial } from '../hex';
import { parseMap, type SeaMap } from '../sea/mapFormat';

/** The 30-hex island: rows of 3, 4, 5, 6, 5, 4 and 3. */
export const LARGE_ID = 'table_30';
export const LARGE_HEXES: readonly Axial[] = [3, 4, 5, 6, 5, 4, 3].flatMap((n, i) =>
  Array.from({ length: n }, (_, k) => ({ q: k - Math.min(i, 3), r: i - 3 })),
);

/** `D` marks land of the island that follows; its real terrain is dealt. Island A is the main one. */
const land = (id: string, rows: readonly string[]): SeaMap =>
  parseMap({ id, target: 12, rows, harbors: [], startIslands: ['A'] });

const SMALL_ISLES = land('table_19_sea', [
  '-   -   ~   ~   ~   ~   ~   -   -',
  '-   DB  ~   ~   ~*  ~   DC  -   -',
  '-   DB  ~   DA  DA  DA  ~   DC  -',
  '~   ~   DA  DA  DA  DA  ~   ~   -',
  '~   ~   DA  DA  DA  DA  DA  ~   ~',
  '~   ~   DA  DA  DA  DA  ~   ~   -',
  '-   DD  ~   DA  DA  DA  ~   DE  -',
  '-   DD  ~   ~   ~   ~   DE  -   -',
  '-   -   ~   ~   ~   ~   ~   -   -',
]);

const LARGE_ISLES = land('table_30_sea', [
  '-   -   -   ~   ~   ~   ~   ~   -   -',
  '-   -   DB  ~   ~   ~*  ~   DC  -   -',
  '-   -   DB  ~   DA  DA  DA  ~   DC  -',
  '-   ~   ~   DA  DA  DA  DA  ~   ~   -',
  '-   ~   ~   DA  DA  DA  DA  DA  ~   ~',
  '~   ~   DA  DA  DA  DA  DA  DA  ~   ~',
  '-   ~   ~   DA  DA  DA  DA  DA  ~   ~',
  '-   ~   ~   DA  DA  DA  DA  ~   ~   -',
  '-   -   DD  ~   DA  DA  DA  ~   DE  -',
  '-   -   DD  ~   ~   ~   ~   DE  -   -',
  '-   -   -   ~   ~   ~   ~   ~   -   -',
]);

/** Table boards with islands, by id. Kept apart from SEA_MAPS, which the bot game's menu lists. */
export const TABLE_MAPS: Readonly<Record<string, SeaMap>> = {
  [SMALL_ISLES.id]: SMALL_ISLES,
  [LARGE_ISLES.id]: LARGE_ISLES,
};

export const TABLE_LAYOUTS: Readonly<Record<string, readonly Axial[]>> = {
  [LARGE_ID]: LARGE_HEXES,
  [SMALL_ISLES.id]: SMALL_ISLES.hexes,
  [LARGE_ISLES.id]: LARGE_ISLES.hexes,
};
