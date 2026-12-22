import { at } from './at';
import { shuffle } from '../rng';
import { buildTopology } from '../topology';
import type { Board, HexTile, PlayerId } from '../types';
import { SEA_MAPS } from './maps';
import { producesToken } from './validate';
import { COMBINED_VP_BONUS, type SeaState } from './types';

/** Board and module state for a new game on `mapId`; `rng` places the hidden contents. */
export function createSea(
  mapId: string,
  expansion: boolean,
  rng: number,
): { board: Board; robber: number; sea: SeaState; rng: number } {
  const map = SEA_MAPS[mapId];
  if (map === undefined) throw new Error(`unknown map ${mapId}`);
  const topo = buildTopology(map.hexes);

  const [terrains, r1] = shuffle(rng, map.hiddenPool.terrains);
  const [tokens, r2] = shuffle(r1, map.hiddenPool.tokens);
  const hexes: HexTile[] = map.tiles.map((t) => ({ terrain: t.terrain, token: t.token }));
  let k = 0;
  map.hidden.forEach((h, i) => {
    const terrain = at(terrains, i);
    hexes[h] = { terrain, token: producesToken(terrain) ? at(tokens, k++) : null };
  });

  const harbors = map.harbors.map((hb) => {
    const a = at(at(topo.hexVertices, hb.hex), hb.side);
    const b = at(at(topo.hexVertices, hb.hex), (hb.side + 1) % 6);
    const edge = at(topo.vertexEdges, a).find((e) =>
      at(topo.edgeVertices, e).includes(b),
    ) as number;
    return { type: hb.type, edge, vertices: at(topo.edgeVertices, edge) };
  });

  const none = () => [0, 1, 2, 3].map(() => [] as string[]);
  return {
    board: { hexes, harbors, map: mapId },
    robber: map.robber,
    rng: r2,
    sea: {
      target: map.target + (expansion ? COMBINED_VP_BONUS : 0),
      ships: topo.edgeVertices.map((): PlayerId | null => null),
      pirate: map.pirate,
      built: [],
      moved: false,
      home: none(),
      bonus: none(),
      hidden: map.hidden,
      gold: [],
      resume: 'main',
      academy: [],
      robbed: 'robber',
      roadsOnly: false,
    },
  };
}
