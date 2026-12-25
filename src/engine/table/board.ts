import { generateBoard, generateLargeBoard } from '../boardGen';
import { shuffle } from '../rng';
import { topologyFor } from '../topology';
import type { Board, HexTile, Terrain } from '../types';
import { TABLE_MAPS } from './maps';

const ISLE_TERRAIN: readonly Terrain[] = [
  'gold',
  'gold',
  'forest',
  'hills',
  'pasture',
  'pasture',
  'fields',
  'mountains',
];
/** No 6 or 8: gold may never carry one. */
const ISLE_TOKENS: readonly number[] = [3, 4, 4, 5, 9, 10, 10, 11];

/** Deals a table board. The main island is dealt first, so it is the same with and without sea. */
export function dealBoard(hexes: 19 | 30, islands: boolean, rng: number): [Board, number] {
  const [land, r1] = hexes === 30 ? generateLargeBoard(rng) : generateBoard(rng);
  if (!islands) return [land, r1];
  const [terrains, r2] = shuffle(r1, ISLE_TERRAIN);
  const [tokens, r3] = shuffle(r2, ISLE_TOKENS);
  const id = `table_${hexes}_sea`;
  const tiles = (TABLE_MAPS[id] as (typeof TABLE_MAPS)[string]).tiles;
  // both lists run row by row, so the n-th main hex of the sea map is hex n of the land board
  const main = tiles.flatMap((t, h) => (t.island === 'A' ? [h] : []));
  let isle = 0;
  const dealt = tiles.map((t, h): HexTile => {
    if (t.island === null) return { terrain: 'sea', token: null };
    if (t.island === 'A') return land.hexes[main.indexOf(h)] as HexTile;
    const i = isle++;
    return { terrain: terrains[i] as Terrain, token: tokens[i] as number };
  });
  const from = topologyFor(land);
  const to = topologyFor({ map: id });
  const harbors = land.harbors.map((hb) => {
    const h = (from.edgeHexes[hb.edge] as readonly number[])[0] as number;
    const side = (v: number) => (from.hexVertices[h] as readonly number[]).indexOf(v);
    const around = to.hexVertices[main[h] as number] as readonly number[];
    const [a, b] = hb.vertices.map((v) => around[side(v)] as number) as [number, number];
    const edge = (to.vertexEdges[a] as readonly number[]).find((e) =>
      (to.edgeVertices[e] as readonly number[]).includes(b),
    ) as number;
    return { type: hb.type, edge, vertices: to.edgeVertices[edge] as readonly [number, number] };
  });
  return [{ hexes: dealt, harbors, map: id }, r3];
}
