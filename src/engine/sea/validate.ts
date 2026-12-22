import { at } from './at';
import { buildTopology, type Topology } from '../topology';
import { RESOURCES, type Terrain } from '../types';
import type { SeaMap } from './mapFormat';

/** Enough start corners that eight setup settlements can never run out (each blocks at most 4). */
export const MIN_START_SPOTS = 29;

export const producesToken = (t: Terrain): boolean => t !== 'sea' && t !== 'desert';
const isHot = (n: number | null): boolean => n === 6 || n === 8;
const validToken = (n: number): boolean => Number.isInteger(n) && n >= 2 && n <= 12 && n !== 7;

/** Corners where a setup settlement is allowed (ignoring the distance rule). */
export function startVertices(map: SeaMap, topo: Topology): number[] {
  const fog = new Set(map.hidden.flatMap((h) => topo.hexVertices[h] as readonly number[]));
  return topo.vertexPos.flatMap((_, v) => {
    const around = (topo.vertexHexes[v] as readonly number[]).map((h) => at(map.tiles, h));
    const starts = around.some(
      (t) => t.island !== null && t.terrain !== 'sea' && map.startIslands.includes(t.island),
    );
    const blocked =
      around.some((t) => t.terrain === 'gold') ||
      fog.has(v) ||
      (topo.vertexNeighbors[v] as readonly number[]).some((n) => fog.has(n));
    return starts && !blocked ? [v] : [];
  });
}

/** Returns a list of problems; empty means the map is valid. */
export function validateMap(map: SeaMap): string[] {
  const bad: string[] = [];
  const keys = map.hexes.map((h) => `${h.q},${h.r}`);
  if (new Set(keys).size !== keys.length) bad.push('duplicate hex');
  if (map.tiles.length !== map.hexes.length) return [...bad, 'tile count'];
  const topo = buildTopology(map.hexes);
  const hidden = new Set(map.hidden);
  if (!Number.isInteger(map.target) || map.target < 3) bad.push('victory target');

  map.tiles.forEach((t, h) => {
    const around = topo.hexNeighbors[h] as readonly number[];
    const land = t.terrain !== 'sea' && !hidden.has(h);
    if ((land || hidden.has(h)) && around.length !== 6) bad.push(`hex ${h} touches the map edge`);
    if (hidden.has(h)) {
      if (t.island === null) bad.push(`hidden hex ${h} without a zone id`);
      return;
    }
    if (t.terrain === 'unknown') bad.push(`hex ${h} has no terrain`);
    if ((t.island !== null) !== land) bad.push(`hex ${h} island id`);
    if ((t.token !== null) !== producesToken(t.terrain)) bad.push(`hex ${h} token`);
    if (t.token !== null && !validToken(t.token)) bad.push(`hex ${h} token value`);
    if (t.terrain === 'gold' && isHot(t.token)) bad.push(`gold hex ${h} has a 6 or 8`);
    for (const n of around) {
      const o = at(map.tiles, n);
      if (isHot(t.token) && isHot(o.token)) bad.push(`adjacent 6/8 at ${h} and ${n}`);
      if (land && !hidden.has(n) && o.terrain !== 'sea' && o.island !== t.island)
        bad.push(`islands ${t.island} and ${o.island} touch`);
    }
  });

  const fog = new Set(map.hidden.flatMap((h) => topo.hexVertices[h] as readonly number[]));
  map.tiles.forEach((t, h) => {
    if (hidden.has(h) || t.terrain === 'sea') return;
    if ((topo.hexVertices[h] as readonly number[]).some((v) => fog.has(v)))
      bad.push(`land hex ${h} touches a hidden hex`);
  });

  // each island is one connected piece of land (the hidden zone is a region, not an island)
  const ids = [...new Set(map.tiles.map((t, h) => (hidden.has(h) ? null : t.island)))];
  for (const id of ids) {
    if (id === null) continue;
    const mine = map.tiles.flatMap((t, h) => (t.island === id ? [h] : []));
    const seen = new Set([mine[0] as number]);
    for (const h of seen)
      for (const n of at(topo.hexNeighbors, h)) if (mine.includes(n)) seen.add(n);
    if (mine.some((h) => !seen.has(h))) bad.push(`island ${id} is split`);
  }

  const pool = map.hiddenPool;
  if (pool.terrains.length !== map.hidden.length) bad.push('hidden pool size');
  if (pool.tokens.length !== pool.terrains.filter(producesToken).length)
    bad.push('hidden token count');
  if (pool.tokens.some((n) => !validToken(n) || isHot(n))) bad.push('hidden pool token value');

  const used: number[] = [];
  for (const hb of map.harbors) {
    if (hb.hex < 0 || hb.side < 0 || hb.side > 5) {
      bad.push('harbor position');
      continue;
    }
    const a = at(at(topo.hexVertices, hb.hex), hb.side);
    const b = at(at(topo.hexVertices, hb.hex), (hb.side + 1) % 6);
    used.push(a, b);
    const beside = (topo.hexVertices[hb.hex] as readonly number[]).length;
    const edge = (topo.vertexEdges[a] as readonly number[]).find((e) =>
      (topo.edgeVertices[e] as readonly number[]).includes(b),
    ) as number;
    const sides = (topo.edgeHexes[edge] as readonly number[]).map((h) => at(map.tiles, h).terrain);
    if (beside !== 6 || sides.length !== 2 || sides.filter((s) => s === 'sea').length !== 1)
      bad.push(`harbor at hex ${hb.hex} side ${hb.side} is not on a coast`);
    if (at(map.tiles, hb.hex).terrain === 'sea') bad.push('harbor on a sea hex');
    if (hb.type !== 'generic' && !(RESOURCES as readonly string[]).includes(hb.type))
      bad.push('harbor type');
  }
  if (new Set(used).size !== used.length) bad.push('harbors share a corner');

  const robber = map.tiles[map.robber];
  if (robber === undefined || robber.terrain === 'sea' || hidden.has(map.robber))
    bad.push('robber start');
  if (map.tiles[map.pirate]?.terrain !== 'sea') bad.push('pirate start');
  const islands = new Set(map.tiles.map((t) => t.island));
  if (map.startIslands.length === 0 || map.startIslands.some((i) => !islands.has(i)))
    bad.push('start islands');
  if (startVertices(map, topo).length < MIN_START_SPOTS) bad.push('too few start corners');
  return bad;
}
