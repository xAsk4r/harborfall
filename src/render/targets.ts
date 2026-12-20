import type { Action } from '../engine';
import type { Pick, Targets } from './scene';

export type BuildMode = 'road' | 'settlement' | 'city' | null;

/**
 * Projects legal actions onto board spots. No rules here: a spot is clickable
 * only because `getLegalActions` returned an action for it. Build actions show
 * only in their build mode; setup placement and robber moves always show.
 */
export function pickableActions(legal: readonly Action[], mode: BuildMode): Map<string, Action> {
  const out = new Map<string, Action>();
  for (const a of legal) {
    if (a.type === 'place_setup_settlement') out.set(`vertex:${a.vertex}`, a);
    else if (a.type === 'place_setup_road') out.set(`edge:${a.edge}`, a);
    else if (a.type === 'move_robber') out.set(`hex:${a.hex}`, a);
    else if (a.type === 'build_road' && mode === 'road') out.set(`edge:${a.edge}`, a);
    else if (a.type === 'build_settlement' && mode === 'settlement')
      out.set(`vertex:${a.vertex}`, a);
    else if (a.type === 'build_city' && mode === 'city') out.set(`vertex:${a.vertex}`, a);
  }
  return out;
}

export const pickKey = (p: Pick): string => `${p.kind}:${p.id}`;

export function toTargets(pickable: ReadonlyMap<string, Action>): Targets {
  const t = { vertices: [] as number[], edges: [] as number[], hexes: [] as number[] };
  for (const key of pickable.keys()) {
    const [kind, id] = key.split(':') as [string, string];
    (kind === 'vertex' ? t.vertices : kind === 'edge' ? t.edges : t.hexes).push(Number(id));
  }
  return t;
}
