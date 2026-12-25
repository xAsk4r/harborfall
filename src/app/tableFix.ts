/** Corrections on the map: what a tap means, and which spots the engine would accept. */
import {
  applyAction,
  topologyFor,
  type Fix,
  type GameState,
  type PlayerId,
  type Track,
} from '../engine';
import type { FixTool, FixView } from '../ui/table/view';

export interface FixState {
  readonly seat: PlayerId;
  readonly tool: FixTool;
  readonly level: FixView['level'];
  readonly active: boolean;
  readonly track: Track;
  readonly token: number;
}

type MapTool = Exclude<FixTool, 'counts'>;
export const SPOT: Readonly<Record<MapTool, 'vertex' | 'edge' | 'hex'>> = {
  road: 'edge',
  ship: 'edge',
  settlement: 'vertex',
  city: 'vertex',
  rampart: 'vertex',
  knight: 'vertex',
  capital: 'vertex',
  robber: 'hex',
  pirate: 'hex',
  caravan: 'hex',
  token: 'hex',
};

export const fixTools = (s: GameState): FixTool[] => [
  'road',
  ...(s.sea ? (['ship'] as const) : []),
  'settlement',
  'city',
  ...(s.exp ? (['rampart', 'knight', 'capital'] as const) : []),
  'robber',
  ...(s.sea ? (['pirate'] as const) : []),
  ...(s.exp ? (['caravan'] as const) : []),
  'token',
  'counts',
];

/** What a tap on spot `id` corrects: the piece is put there, or taken away when it stands there. */
export function fixAt(s: GameState, f: FixState, id: number): Fix | null {
  const { tool, seat } = f;
  switch (tool) {
    case 'road':
      return { what: 'road', edge: id, on: s.edges[id] !== seat };
    case 'ship':
      return { what: 'ship', edge: id, on: s.sea?.ships[id] !== seat };
    case 'settlement':
    case 'city': {
      const b = s.vertices[id];
      return {
        what: 'building',
        vertex: id,
        kind: b?.owner === seat && b.kind === tool ? null : tool,
      };
    }
    case 'rampart':
      return { what: 'rampart', vertex: id, on: !(s.exp?.ramparts.includes(id) ?? false) };
    case 'knight': {
      const k = s.exp?.knights.find((x) => x.vertex === id);
      const same = k?.owner === seat && k.level === f.level && k.active === f.active;
      return { what: 'knight', vertex: id, level: same ? 0 : f.level, active: !same && f.active };
    }
    case 'capital':
      return { what: 'capital', track: f.track, vertex: id };
    case 'robber':
    case 'pirate':
      return { what: tool, hex: id };
    case 'caravan': {
      const c = s.exp?.caravan;
      return { what: 'caravan', hex: c?.owner === seat && c.hex === id ? null : id };
    }
    case 'token':
      return { what: 'token', hex: id, token: f.token };
    case 'counts':
      return null;
  }
}

/** Every spot where the engine accepts the correction, as the keys the board uses. */
export function fixSpots(s: GameState, f: FixState): Map<string, Fix> {
  const out = new Map<string, Fix>();
  if (f.tool === 'counts') return out;
  const kind = SPOT[f.tool];
  const topo = topologyFor(s.board);
  const n = { vertex: topo.vertexPos, edge: topo.edgeVertices, hex: topo.hexes }[kind].length;
  for (let id = 0; id < n; id++) {
    const fix = fixAt(s, f, id);
    if (fix && applyAction(s, { type: 'correct', player: f.seat, fix }).ok)
      out.set(`${kind}:${id}`, fix);
  }
  return out;
}
