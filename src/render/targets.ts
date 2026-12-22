import type { Action } from '../engine';
import type { Pick, Targets } from './scene';

/** `route` is the free placement of a road or a ship, whichever the edge takes. */
export type BuildMode = 'road' | 'ship' | 'route' | 'settlement' | 'city' | null;

/**
 * Projects legal actions onto board spots. No rules here: a spot is clickable
 * only because `getLegalActions` returned an action for it. Build actions show
 * only in their build mode; setup placement and robber moves always show. A spot
 * keeps every action it offers: a coast edge can take a road or a ship.
 */
export function pickableActions(
  legal: readonly Action[],
  mode: BuildMode,
): Map<string, readonly Action[]> {
  const out = new Map<string, readonly Action[]>();
  const add = (key: string, a: Action) => out.set(key, [...(out.get(key) ?? []), a]);
  for (const a of legal) {
    if (a.type === 'place_setup_settlement') add(`vertex:${a.vertex}`, a);
    else if (a.type === 'place_setup_road' || a.type === 'place_setup_ship')
      add(`edge:${a.edge}`, a);
    else if (a.type === 'move_robber') add(`hex:${a.hex}`, a);
    else if (a.type === 'build_road' && (mode === 'road' || mode === 'route'))
      add(`edge:${a.edge}`, a);
    else if (a.type === 'build_ship' && (mode === 'ship' || mode === 'route'))
      add(`edge:${a.edge}`, a);
    else if (a.type === 'build_settlement' && mode === 'settlement') add(`vertex:${a.vertex}`, a);
    else if (a.type === 'build_city' && mode === 'city') add(`vertex:${a.vertex}`, a);
  }
  return out;
}

export const pickKey = (p: Pick): string => `${p.kind}:${p.id}`;

export function toTargets(pickable: ReadonlyMap<string, unknown>): Targets {
  const t = { vertices: [] as number[], edges: [] as number[], hexes: [] as number[] };
  for (const key of pickable.keys()) {
    const [kind, id] = key.split(':') as [string, string];
    (kind === 'vertex' ? t.vertices : kind === 'edge' ? t.edges : t.hexes).push(Number(id));
  }
  return t;
}
