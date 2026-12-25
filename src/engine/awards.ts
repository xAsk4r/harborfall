import { topologyFor } from './topology';
import { seatsOf } from './state';
import { player } from './core';
import type { GameEvent, GameState, PlayerId } from './types';

export const LONGEST_ROAD_MIN = 5;
export const LARGEST_ARMY_MIN = 3;

/** Longest trail of the player's roads: no edge reused, loops allowed, blocked by enemy buildings. */
export function longestRoadLength(state: GameState, p: PlayerId): number {
  const topo = topologyFor(state.board);
  const used: boolean[] = state.edges.map(() => false);
  // with the sea module ships count too; without it every own piece is a road
  const ships = state.sea?.ships;
  const kinds = state.edges.map((o, e) => (o === p ? 'road' : ships?.[e] === p ? 'ship' : null));
  let best = 0;
  const walk = (v: number, len: number, last: 'road' | 'ship' | null): void => {
    best = Math.max(best, len);
    const b = state.vertices[v];
    if (len > 0 && b !== null && b !== undefined && b.owner !== p) return; // cannot pass through
    if (len > 0 && state.exp?.knights.some((k) => k.vertex === v && k.owner !== p)) return;
    for (const e of topo.vertexEdges[v] as readonly number[]) {
      const type = kinds[e] ?? null;
      if (type === null || used[e]) continue;
      // road and ship join only at an own building
      if (last !== null && type !== last && state.vertices[v]?.owner !== p) continue;
      used[e] = true;
      const [a, c] = topo.edgeVertices[e] as readonly [number, number];
      walk(a === v ? c : a, len + 1, type);
      used[e] = false;
    }
  };
  // only the ends of own pieces can start a trail
  const starts = new Set<number>();
  kinds.forEach((type, e) => {
    if (type !== null) for (const v of topo.edgeVertices[e] as readonly number[]) starts.add(v);
  });
  for (const v of starts) walk(v, 0, null);
  return best;
}

/** Recomputes the longest-road holder. Call after any road or settlement is placed. */
export function updateLongestRoad(state: GameState, events: GameEvent[]): GameState {
  const len = seatsOf(state).map((p) => longestRoadLength(state, p));
  const holder = state.awards.longestRoad;
  const others = (h: PlayerId): number => Math.max(...len.filter((_, i) => i !== h));
  let next: PlayerId | null;
  if (
    holder !== null &&
    (len[holder] as number) >= LONGEST_ROAD_MIN &&
    (len[holder] as number) >= others(holder)
  ) {
    next = holder;
  } else {
    const top = Math.max(...len);
    const leaders = len.flatMap((n, i) =>
      n === top && n >= LONGEST_ROAD_MIN ? [i as PlayerId] : [],
    );
    next = leaders.length === 1 ? (leaders[0] as PlayerId) : null;
  }
  if (next === holder) return state;
  events.push({ type: 'longest_road_changed', holder: next });
  return { ...state, awards: { ...state.awards, longestRoad: next } };
}

/** Largest army: ≥3 knights and strictly more than the current holder. */
export function updateLargestArmy(
  state: GameState,
  actor: PlayerId,
  events: GameEvent[],
): GameState {
  const holder = state.awards.largestArmy;
  const mine = player(state, actor).knightsPlayed;
  if (holder === actor || mine < LARGEST_ARMY_MIN) return state;
  // nobody holding it means nobody has three, except at a table after a correction
  if (state.players.some((p, i) => i !== actor && p.knightsPlayed >= mine)) return state;
  events.push({ type: 'largest_army_changed', holder: actor });
  return { ...state, awards: { ...state.awards, largestArmy: actor } };
}
