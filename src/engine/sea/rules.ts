import { at } from './at';
/** Geometry and legality shared by the reducer, the legal list and the invariants (SPEC 15). */
import { topologyFor } from '../topology';
import { handTotal } from '../state';
import type { Board, ErrorCode, GameState, PlayerId } from '../types';
import { TABLE_MAPS } from '../table/maps';
import { SEA_MAPS } from './maps';
import type { SeaMap } from './mapFormat';
import { startVertices } from './validate';
import { SHIPS_PER_PLAYER, type SeaState } from './types';

export type Check = { code: ErrorCode; message: string } | null;
const err = (code: ErrorCode, message: string): Check => ({ code, message });
const list = (xs: readonly (readonly number[])[], i: number): readonly number[] =>
  xs[i] as readonly number[];

/** The module state; throws when the module is off (a programming error). */
export function S(s: GameState): SeaState {
  if (s.sea === undefined) throw new Error('not a seafaring game');
  return s.sea;
}
export const withSea = (s: GameState, patch: Partial<SeaState>): GameState => ({
  ...s,
  sea: { ...S(s), ...patch },
});

/** The sea map a board lies on; none for an island alone in the water, small or large. */
export const boardMap = ({ map = '' }: Board): SeaMap | undefined =>
  SEA_MAPS[map] ?? TABLE_MAPS[map];
export const mapOf = (s: GameState): SeaMap => boardMap(s.board) as SeaMap;

const terrain = (s: GameState, h: number) => s.board.hexes[h]?.terrain;
export const isSeaHex = (s: GameState, h: number): boolean => terrain(s, h) === 'sea';
export const isHidden = (s: GameState, h: number): boolean => s.sea?.hidden.includes(h) ?? false;

export const edgeTouchesLand = (s: GameState, e: number): boolean =>
  list(topologyFor(s.board).edgeHexes, e).some((h) => !isSeaHex(s, h));
export const edgeTouchesSea = (s: GameState, e: number): boolean =>
  list(topologyFor(s.board).edgeHexes, e).some((h) => isSeaHex(s, h));
/** An edge beside an unrevealed hex can never be built on: no network reaches it yet. */
export const edgeHidden = (s: GameState, e: number): boolean =>
  list(topologyFor(s.board).edgeHexes, e).some((h) => isHidden(s, h));
export const landVertex = (s: GameState, v: number): boolean =>
  list(topologyFor(s.board).vertexHexes, v).some((h) => !isSeaHex(s, h));
export const edgeByPirate = (s: GameState, e: number): boolean =>
  list(topologyFor(s.board).edgeHexes, e).includes(S(s).pirate);

const starts: Record<string, Set<number>> = {};
/** Corners open to setup settlements on this map (the distance rule is checked separately). */
export function isStartVertex(s: GameState, v: number): boolean {
  const id = s.board.map as string;
  starts[id] ??= new Set(startVertices(mapOf(s), topologyFor(s.board)));
  return (starts[id] as Set<number>).has(v);
}

/** The island a corner belongs to (hidden-zone land carries the zone id). */
export function islandOf(s: GameState, v: number): string | null {
  const tiles = mapOf(s).tiles;
  for (const h of list(topologyFor(s.board).vertexHexes, v)) {
    const id = at(tiles, h).island;
    if (id !== null && !isSeaHex(s, h)) return id;
  }
  return null;
}

/** A road or a ship of `p` touches the corner. */
export const touchesRoute = (s: GameState, p: PlayerId, v: number): boolean =>
  list(topologyFor(s.board).vertexEdges, v).some((e) => s.edges[e] === p || s.sea?.ships[e] === p);

export const shipsOf = (s: GameState, p: PlayerId): number[] =>
  S(s).ships.flatMap((o, e) => (o === p ? [e] : []));
/** Ships on the board per player, counted once per ship array (the legal list asks per edge). */
const counts = new WeakMap<SeaState['ships'], number[]>();
export function shipsLeft(s: GameState, p: PlayerId): number {
  const ships = S(s).ships;
  let n = counts.get(ships);
  if (n === undefined) {
    const tally = s.players.map(() => 0);
    for (const o of ships) if (o !== null) tally[o] = (tally[o] as number) + 1;
    counts.set(ships, (n = tally));
  }
  return SHIPS_PER_PLAYER - (n[p] as number);
}

const foreignKnight = (s: GameState, p: PlayerId, v: number): boolean =>
  s.exp?.knights.some((k) => k.vertex === v && k.owner !== p) ?? false;

/** A ship may start at an own building, or extend an own ship where no foe stands. */
function connectsShip(s: GameState, p: PlayerId, v: number): boolean {
  const b = s.vertices[v];
  if (b !== null && b !== undefined) return b.owner === p;
  if (foreignKnight(s, p, v)) return false;
  return list(topologyFor(s.board).vertexEdges, v).some((e) => S(s).ships[e] === p);
}

/** Why `p` may not put a ship on the edge, ignoring connection. */
export function shipSpot(s: GameState, p: PlayerId, e: number): Check {
  if (S(s).ships[e] !== null || s.edges[e] !== null) return err('OCCUPIED', 'edge occupied');
  if (shipsLeft(s, p) <= 0) return err('NO_PIECES', 'no ships left');
  // answered before the terrain is looked at, so a refusal never tells what is hidden
  if (edgeHidden(s, e))
    return err('NOT_CONNECTED', 'a ship must extend your ships or start at your building');
  if (!edgeTouchesSea(s, e)) return err('NOT_CONNECTED', 'a ship needs water');
  if (edgeByPirate(s, e)) return err('OCCUPIED', 'the pirate holds that water');
  return null;
}

export function checkShip(s: GameState, p: PlayerId, e: number): Check {
  const bad = shipSpot(s, p, e);
  if (bad) return bad;
  const ends = topologyFor(s.board).edgeVertices[e] as readonly [number, number];
  return ends.some((v) => connectsShip(s, p, v))
    ? null
    : err('NOT_CONNECTED', 'a ship must extend your ships or start at your building');
}

export const anyShipSpot = (s: GameState, p: PlayerId): boolean =>
  S(s).ships.some((_, e) => checkShip(s, p, e) === null);

/** Nothing of the owner holds this end of the ship: no building, knight or other ship. */
function openEnd(s: GameState, p: PlayerId, e: number, v: number): boolean {
  if (s.vertices[v]?.owner === p) return false;
  if (s.exp?.knights.some((k) => k.vertex === v && k.owner === p)) return false;
  return list(topologyFor(s.board).vertexEdges, v).every((f) => f === e || S(s).ships[f] !== p);
}

/** True when the route holding the ship (SPEC 15.4 S3) touches two or more own buildings. */
function closedRoute(s: GameState, p: PlayerId, start: number): boolean {
  const topo = topologyFor(s.board);
  const ports = new Set<number>();
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length > 0) {
    for (const v of topo.edgeVertices[queue.pop() as number] as readonly number[]) {
      if (s.vertices[v]?.owner === p) {
        ports.add(v);
        continue;
      }
      for (const f of list(topo.vertexEdges, v)) {
        if (seen.has(f) || S(s).ships[f] !== p) continue;
        seen.add(f);
        queue.push(f);
      }
    }
  }
  return ports.size >= 2;
}

/** Why the ship may not be lifted now. */
export function checkLift(s: GameState, p: PlayerId, e: number): Check {
  if (S(s).moved) return err('NOT_CONNECTED', 'one ship move per turn');
  if (S(s).ships[e] !== p) return err('NOT_CONNECTED', 'no ship of yours there');
  if (S(s).built.includes(e)) return err('NOT_CONNECTED', 'that ship was built this turn');
  if (edgeByPirate(s, e)) return err('OCCUPIED', 'the pirate holds that water');
  const ends = topologyFor(s.board).edgeVertices[e] as readonly [number, number];
  if (!ends.some((v) => openEnd(s, p, e, v)) || closedRoute(s, p, e))
    return err('NOT_CONNECTED', 'only the open end of an unfinished route may sail');
  return null;
}

/** The board with one ship lifted: what a destination is checked against. */
export const lifted = (s: GameState, e: number): GameState =>
  withSea(s, { ships: S(s).ships.map((o, i) => (i === e ? null : o)) });

export const movableShips = (s: GameState, p: PlayerId): number[] =>
  shipsOf(s, p).filter((e) => checkLift(s, p, e) === null);

export function shipDestinations(s: GameState, p: PlayerId, from: number): number[] {
  const without = lifted(s, from);
  return S(s).ships.flatMap((_, e) => (e !== from && checkShip(without, p, e) === null ? [e] : []));
}

/** Where the robber may go: any other revealed land hex (every other hex without the module). */
export const robberTargets = (s: GameState): number[] =>
  s.board.hexes.flatMap((_, h) =>
    h === s.robber || (s.sea !== undefined && (isSeaHex(s, h) || isHidden(s, h))) ? [] : [h],
  );

export const pirateTargets = (s: GameState): number[] =>
  s.board.hexes.flatMap((_, h) =>
    s.sea !== undefined && h !== s.sea.pirate && isSeaHex(s, h) && !isHidden(s, h) ? [h] : [],
  );

/** Opponents with a ship beside the hex and at least one card (at a table: anyone may hold one). */
export function shipVictims(s: GameState, hex: number, thief: PlayerId): PlayerId[] {
  const found = new Set<PlayerId>();
  S(s).ships.forEach((o, e) => {
    if (o === null || o === thief || !list(topologyFor(s.board).edgeHexes, e).includes(hex)) return;
    const comm = s.exp?.commodities[o];
    const extra = comm ? comm.fabric + comm.ingot + comm.scroll : 0;
    if (s.table !== undefined || handTotal(at(s.players, o).hand) + extra > 0) found.add(o);
  });
  return [...found].sort((a, b) => a - b);
}
