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
  if (
    !(topologyFor(state.board).vertexEdges[v] as readonly number[]).some(
      (e) => state.edges[e] === p,
    )
  )
    return err('NOT_CONNECTED', 'settlement must touch your road');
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
  if (free) {
    const left = next.freeRoads - 1;
    next = { ...next, freeRoads: left };
    const more =
      left > 0 && player(next, a.player).piecesLeft.road > 0 && anyRoadSpot(next, a.player);
    if (!more) next = changePhase({ ...next, freeRoads: 0 }, 'main', events);
  }
  return { state: next, events };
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
