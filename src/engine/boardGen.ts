import { shuffle, nextInt } from './rng';
import { LARGE_ID } from './table/maps';
import { TOPOLOGY, topologyFor, type Topology } from './topology';
import type { Board, HarborType, HexTile, Terrain } from './types';

export const MAX_TOKEN_RETRIES = 200;
export const MAX_TERRAIN_RETRIES = 20;

const TERRAIN_BAG: readonly Terrain[] = [
  ...Array<Terrain>(4).fill('forest'),
  ...Array<Terrain>(4).fill('pasture'),
  ...Array<Terrain>(4).fill('fields'),
  ...Array<Terrain>(3).fill('hills'),
  ...Array<Terrain>(3).fill('mountains'),
  'desert',
];
const TOKENS: readonly number[] = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
const HARBOR_BAG: readonly HarborType[] = [
  'generic',
  'generic',
  'generic',
  'generic',
  'wood',
  'brick',
  'wool',
  'grain',
  'ore',
];
/** Ring offsets of the 9 harbor edges (gaps 3,3,4 ×3 = 30): no two share a vertex. */
const HARBOR_OFFSETS: readonly number[] = [0, 3, 6, 10, 13, 16, 20, 23, 26];

/** What one kind of island is dealt from. */
interface BoardSet {
  readonly topo: Topology;
  readonly terrain: readonly Terrain[];
  readonly tokens: readonly number[];
  readonly harbors: readonly HarborType[];
  readonly offsets: readonly number[];
}

const many = <T>(pairs: readonly (readonly [T, number])[]): T[] =>
  pairs.flatMap(([v, n]) => Array<T>(n).fill(v));

/** The island for five and six players. Its coast has 38 edges: gaps of 3 and 4 between harbors. */
const largeSet = (): BoardSet => ({
  topo: topologyFor({ map: LARGE_ID }),
  terrain: many<Terrain>([
    ['forest', 6],
    ['pasture', 6],
    ['fields', 6],
    ['hills', 5],
    ['mountains', 5],
    ['desert', 2],
  ]),
  tokens: [
    ...[2, 2, 12, 12],
    ...many([3, 4, 5, 6, 8, 9, 10, 11].map((n): readonly [number, number] => [n, 3])),
  ],
  harbors: [...HARBOR_BAG, 'generic', 'wool'],
  offsets: [0, 3, 7, 10, 14, 17, 21, 24, 28, 31, 35],
});

function isHot(token: number | null): boolean {
  return token === 6 || token === 8;
}

function hasAdjacentHot(tokens: readonly (number | null)[], topo: Topology): boolean {
  for (let h = 0; h < tokens.length; h++) {
    if (!isHot(tokens[h] ?? null)) continue;
    for (const n of topo.hexNeighbors[h] as readonly number[]) {
      if (isHot(tokens[n] ?? null)) return true;
    }
  }
  return false;
}

export const generateBoard = (rng: number): [Board, number] =>
  deal(
    {
      topo: TOPOLOGY,
      terrain: TERRAIN_BAG,
      tokens: TOKENS,
      harbors: HARBOR_BAG,
      offsets: HARBOR_OFFSETS,
    },
    rng,
  );

export function generateLargeBoard(rng: number): [Board, number] {
  const [board, next] = deal(largeSet(), rng);
  return [{ ...board, map: LARGE_ID }, next];
}

function deal({ topo, ...set }: BoardSet, rng: number): [Board, number] {
  let s = rng;
  for (let outer = 0; outer < MAX_TERRAIN_RETRIES; outer++) {
    let terrains: Terrain[];
    [terrains, s] = shuffle(s, set.terrain);
    const land: number[] = [];
    terrains.forEach((t, h) => {
      if (t !== 'desert') land.push(h);
    });
    for (let inner = 0; inner < MAX_TOKEN_RETRIES; inner++) {
      let shuffled: number[];
      [shuffled, s] = shuffle(s, set.tokens);
      const tokens: (number | null)[] = terrains.map(() => null);
      land.forEach((h, i) => {
        tokens[h] = shuffled[i] as number;
      });
      if (hasAdjacentHot(tokens, topo)) continue;

      const hexes: HexTile[] = terrains.map((terrain, h) => ({
        terrain,
        token: tokens[h] ?? null,
      }));
      let types: HarborType[];
      [types, s] = shuffle(s, set.harbors);
      let offset: number;
      [offset, s] = nextInt(s, topo.coastRing.length);
      const harbors = set.offsets.map((o, i) => {
        const edge = topo.coastRing[(offset + o) % topo.coastRing.length] as number;
        return {
          type: types[i] as HarborType,
          edge,
          vertices: topo.edgeVertices[edge] as readonly [number, number],
        };
      });
      return [{ hexes, harbors }, s];
    }
  }
  throw new Error('generateBoard: no valid board found within retry bounds');
}

/** Returns a list of problems; empty means the board is valid. */
export function validateBoard(board: Board): string[] {
  const problems: string[] = [];
  const count = <T>(xs: readonly T[], v: T): number => xs.filter((x) => x === v).length;
  const terrains = board.hexes.map((h) => h.terrain);
  const expected: Record<Terrain, number> = {
    forest: 4,
    pasture: 4,
    fields: 4,
    hills: 3,
    mountains: 3,
    desert: 1,
    sea: 0,
    gold: 0,
    unknown: 0,
  };
  for (const t of Object.keys(expected) as Terrain[]) {
    if (count(terrains, t) !== expected[t]) problems.push(`terrain count ${t}`);
  }
  if (board.hexes.length !== 19) problems.push('hex count');
  const tokens = board.hexes.map((h) => h.token);
  const given = tokens.filter((t): t is number => t !== null).sort((a, b) => a - b);
  if (given.join() !== [...TOKENS].sort((a, b) => a - b).join()) problems.push('token multiset');
  board.hexes.forEach((h) => {
    if ((h.terrain === 'desert') !== (h.token === null)) problems.push('desert/token mismatch');
  });
  if (hasAdjacentHot(tokens, TOPOLOGY)) problems.push('adjacent 6/8');
  if (board.harbors.length !== 9) problems.push('harbor count');
  const coast = TOPOLOGY.coastRing;
  const usedVertices: number[] = [];
  for (const hb of board.harbors) {
    if (!coast.includes(hb.edge)) problems.push('harbor not on coast');
    usedVertices.push(...hb.vertices);
  }
  if (new Set(usedVertices).size !== usedVertices.length) problems.push('harbors share a vertex');
  const types = board.harbors.map((h) => h.type);
  if (count(types, 'generic') !== 4) problems.push('generic harbor count');
  for (const r of ['wood', 'brick', 'wool', 'grain', 'ore'] as const) {
    if (count(types, r) !== 1) problems.push(`harbor ${r}`);
  }
  return problems;
}

export function desertIndex(board: Board): number {
  return board.hexes.findIndex((h) => h.terrain === 'desert');
}
