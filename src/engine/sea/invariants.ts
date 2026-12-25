import { at } from './at';
import { topologyFor } from '../topology';
import { seatsOf } from '../state';
import type { GameState } from '../types';
import {
  S,
  edgeTouchesLand,
  edgeTouchesSea,
  isHidden,
  isSeaHex,
  landVertex,
  shipsOf,
} from './rules';
import { SHIPS_PER_PLAYER } from './types';

/** Seafaring-only invariants; empty means everything holds. */
export function seaInvariants(s: GameState): string[] {
  const bad: string[] = [];
  const sea = S(s);
  const topo = topologyFor(s.board);
  if (sea.ships.length !== topo.edgeVertices.length) bad.push('ship array size');
  for (const p of seatsOf(s)) {
    if (shipsOf(s, p).length > SHIPS_PER_PLAYER) bad.push(`p${p} has too many ships`);
    const got = at(sea.bonus, p);
    if (new Set(got).size !== got.length || got.some((i) => at(sea.home, p).includes(i)))
      bad.push(`p${p} island bonus granted twice or at home`);
  }
  const used = new Set<number>();
  sea.ships.forEach((ship, e) => {
    const road = s.edges[e] ?? null;
    if (ship !== null && road !== null) bad.push(`road and ship on edge ${e}`);
    if (ship !== null && !edgeTouchesSea(s, e)) bad.push(`ship on land at ${e}`);
    if (road !== null && !edgeTouchesLand(s, e)) bad.push(`road on water at ${e}`);
    if (ship !== null || road !== null) at(topo.edgeVertices, e).forEach((v) => used.add(v));
  });
  s.vertices.forEach((b, v) => {
    if (b === null) return;
    used.add(v);
    if (!landVertex(s, v)) bad.push(`building at sea at ${v}`);
  });
  for (const v of used)
    if (at(topo.vertexHexes, v).some((h) => isHidden(s, h)))
      bad.push(`hidden hex beside piece ${v}`);
  if (!isSeaHex(s, sea.pirate) || isHidden(s, sea.pirate)) bad.push('pirate off the sea');
  if (isSeaHex(s, s.robber) || isHidden(s, s.robber)) bad.push('robber off the land');
  if (s.board.hexes.some((h) => h.terrain === 'gold' && (h.token === 6 || h.token === 8)))
    bad.push('gold hex with 6 or 8');
  if ((s.phase === 'gold') !== sea.gold.length > 0) bad.push('gold queue/phase mismatch');
  return bad;
}
