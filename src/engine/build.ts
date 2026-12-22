import { updateLongestRoad } from './awards';
import {
  COST,
  canPay,
  changePhase,
  fail,
  payBank,
  player,
  vertexFreeForSettlement,
  withPlayer,
  type StepResult,
} from './core';
import { setAt } from './state';
import { topologyFor } from './topology';
import { islandBonus, reveal } from './sea/hooks';
import {
  anyShipSpot,
  edgeHidden,
  edgeTouchesLand,
  landVertex,
  touchesRoute,
  withSea,
} from './sea/rules';
import type { Action, ErrorCode, GameEvent, GameState, PlayerId } from './types';

type Check = { code: ErrorCode; message: string } | null;
const err = (code: ErrorCode, message: string): Check => ({ code, message });

/** Own building at the vertex, or an own road reaching it that no opponent building blocks. */
function connects(state: GameState, p: PlayerId, v: number): boolean {
  const b = state.vertices[v];
  if (b !== null && b !== undefined) return b.owner === p;
  const k = state.exp?.knights.find((x) => x.vertex === v);
  if (k !== undefined && k.owner !== p) return false; // an enemy knight blocks the way
  return (topologyFor(state.board).vertexEdges[v] as readonly number[]).some(
    (e) => state.edges[e] === p,
  );
}

export function checkRoad(state: GameState, p: PlayerId, edge: number): Check {
  if (state.edges[edge] !== null) return err('OCCUPIED', 'edge occupied');
  if (state.sea !== undefined && state.sea.ships[edge] !== null)
    return err('OCCUPIED', 'a ship is there');
  if (state.sea !== undefined && edgeHidden(state, edge))
    return err('NOT_CONNECTED', 'road must connect to your network');
  if (state.sea !== undefined && !edgeTouchesLand(state, edge))
    return err('NOT_CONNECTED', 'a road needs land');
  if (player(state, p).piecesLeft.road <= 0) return err('NO_PIECES', 'no roads left');
  const ends = topologyFor(state.board).edgeVertices[edge] as readonly [number, number];
  if (!ends.some((v) => connects(state, p, v)))
    return err('NOT_CONNECTED', 'road must connect to your network');
  return null;
}

export function checkSettlement(state: GameState, p: PlayerId, v: number): Check {
  if (state.vertices[v] !== null) return err('OCCUPIED', 'vertex occupied');
  if (state.exp?.knights.some((k) => k.vertex === v))
    return err('OCCUPIED', 'a knight stands there; move it first');
  if (!vertexFreeForSettlement(state, v))
    return err('DISTANCE_RULE', 'too close to another settlement');
  if (player(state, p).piecesLeft.settlement <= 0) return err('NO_PIECES', 'no settlements left');
  if (!touchesRoute(state, p, v)) return err('NOT_CONNECTED', 'settlement must touch your road');
  if (state.sea !== undefined && !landVertex(state, v))
    return err('NOT_CONNECTED', 'no land there');
  return null;
}

export function checkCity(state: GameState, p: PlayerId, v: number): Check {
  const b = state.vertices[v];
  if (b === null || b === undefined || b.owner !== p || b.kind !== 'settlement')
    return err('NOT_CONNECTED', 'you can only upgrade your own settlement');
  if (player(state, p).piecesLeft.city <= 0) return err('NO_PIECES', 'no cities left');
  return null;
}

export function buildRoad(
  state: GameState,
  a: Extract<Action, { type: 'build_road' }>,
): StepResult {
  const free = state.phase === 'road_building';
  if (!free && state.phase !== 'main') return fail('WRONG_PHASE', 'cannot build now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  const bad = checkRoad(state, a.player, a.edge);
  if (bad) return { error: bad };
  if (!free && !canPay(player(state, a.player).hand, COST.road))
    return fail('CANNOT_AFFORD', 'need brick + wood');

  const events: GameEvent[] = [{ type: 'built', player: a.player, piece: 'road', at: a.edge }];
  let next: GameState = { ...state, edges: setAt(state.edges, a.edge, a.player) };
  const me = player(next, a.player);
  next = withPlayer(next, a.player, {
    ...me,
    piecesLeft: { ...me.piecesLeft, road: me.piecesLeft.road - 1 },
  });
  if (!free) next = payBank(next, a.player, COST.road);
  next = updateLongestRoad(next, events);
  if (free) next = afterFreePiece(next, events);
  return { state: next, events };
}

/** Road Building and similar: counts a free road or ship, and ends the phase when none is left. */
export function afterFreePiece(state: GameState, events: GameEvent[]): GameState {
  const left = state.freeRoads - 1;
  const next = { ...state, freeRoads: left };
  // the piece just placed may uncover hexes (applied after dispatch), which opens edges beside them
  const seen = next.sea === undefined ? next : reveal(next, next.current, []);
  if (left > 0 && anyFreeSpot(seen, seen.current)) return next;
  const done = next.sea === undefined ? next : withSea(next, { roadsOnly: false });
  return changePhase({ ...done, freeRoads: 0 }, 'main', events);
}

/** Somewhere to put a free piece: a road, or with the sea module a ship. */
export function anyFreeSpot(state: GameState, p: PlayerId): boolean {
  return (
    anyRoadSpot(state, p) ||
    (state.sea !== undefined && !state.sea.roadsOnly && anyShipSpot(state, p))
  );
}

export function anyRoadSpot(state: GameState, p: PlayerId): boolean {
  return state.edges.some((_, e) => checkRoad(state, p, e) === null);
}

export function buildSettlement(
  state: GameState,
  a: Extract<Action, { type: 'build_settlement' }>,
): StepResult {
  if (state.phase !== 'main') return fail('WRONG_PHASE', 'cannot build now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  const bad = checkSettlement(state, a.player, a.vertex);
  if (bad) return { error: bad };
  if (!canPay(player(state, a.player).hand, COST.settlement))
    return fail('CANNOT_AFFORD', 'need brick, wood, wool, grain');

  const events: GameEvent[] = [
    { type: 'built', player: a.player, piece: 'settlement', at: a.vertex },
  ];
  let next: GameState = {
    ...state,
    vertices: setAt(state.vertices, a.vertex, { owner: a.player, kind: 'settlement' as const }),
  };
  const me = player(next, a.player);
  next = withPlayer(next, a.player, {
    ...me,
    piecesLeft: { ...me.piecesLeft, settlement: me.piecesLeft.settlement - 1 },
  });
  next = payBank(next, a.player, COST.settlement);
  if (next.sea !== undefined) next = islandBonus(next, a.player, a.vertex, events);
  return { state: updateLongestRoad(next, events), events };
}

export function buildCity(
  state: GameState,
  a: Extract<Action, { type: 'build_city' }>,
): StepResult {
  if (state.phase !== 'main') return fail('WRONG_PHASE', 'cannot build now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  const bad = checkCity(state, a.player, a.vertex);
  if (bad) return { error: bad };
  if (!canPay(player(state, a.player).hand, COST.city))
    return fail('CANNOT_AFFORD', 'need 2 grain + 3 ore');

  let next: GameState = {
    ...state,
    vertices: setAt(state.vertices, a.vertex, { owner: a.player, kind: 'city' as const }),
  };
  const me = player(next, a.player);
  next = withPlayer(next, a.player, {
    ...me,
    piecesLeft: {
      ...me.piecesLeft,
      city: me.piecesLeft.city - 1,
      settlement: me.piecesLeft.settlement + 1,
    },
  });
  return {
    state: payBank(next, a.player, COST.city),
    events: [{ type: 'built', player: a.player, piece: 'city', at: a.vertex }],
  };
}
