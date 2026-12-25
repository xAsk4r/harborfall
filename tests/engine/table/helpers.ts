import {
  createGame,
  getLegalActions,
  topologyFor,
  type GameEvent,
  type GameState,
  type PlayerId,
  type TableOptions,
} from '../../../src/engine';
import { finishSetup } from '../helpers';

export type Mode = 'base' | 'expansion';

export const table = (o: TableOptions, mode: Mode = 'base', seed = 1): GameState =>
  createGame({ seed, mode, table: o });

/** A table after setup, in the main phase of seat 0, as if it had rolled. */
export const started = (o: TableOptions, mode: Mode = 'base', seed = 1): GameState => ({
  ...finishSetup(table(o, mode, seed)),
  phase: 'main',
  lastRoll: [1, 1],
});

export const ofType = <T extends GameEvent['type']>(
  events: readonly GameEvent[],
  type: T,
): Extract<GameEvent, { type: T }>[] =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

export const legalTypes = (s: GameState, p: PlayerId): Set<string> =>
  new Set(getLegalActions(s, p).map((a) => a.type));

/** Puts pieces on the map with their counts; no rule is asked. */
export function put(
  s: GameState,
  p: PlayerId,
  o: { settlements?: readonly number[]; cities?: readonly number[]; roads?: readonly number[] },
): GameState {
  const { settlements = [], cities = [], roads = [] } = o;
  return {
    ...s,
    vertices: s.vertices.map((b, v) =>
      settlements.includes(v)
        ? { owner: p, kind: 'settlement' as const }
        : cities.includes(v)
          ? { owner: p, kind: 'city' as const }
          : b,
    ),
    edges: s.edges.map((b, e) => (roads.includes(e) ? p : b)),
    players: s.players.map((pl, i) =>
      i === p
        ? {
            ...pl,
            piecesLeft: {
              settlement: pl.piecesLeft.settlement - settlements.length,
              city: pl.piecesLeft.city - cities.length,
              road: pl.piecesLeft.road - roads.length,
            },
          }
        : pl,
    ),
  };
}

export const corners = (s: GameState, hex: number): readonly number[] =>
  topologyFor(s.board).hexVertices[hex] as readonly number[];
