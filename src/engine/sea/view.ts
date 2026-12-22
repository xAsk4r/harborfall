import { at } from './at';
import type { Board, GameState, PublicSea, Terrain } from '../types';
import { S } from './rules';

/** Hidden hexes show nothing; the pool of what they may be is sorted, so order leaks nothing. */
export function seaView(s: GameState): { board: Board; sea: PublicSea } {
  const sea = S(s);
  const hidden = sea.hidden.map((h) => at(s.board.hexes, h));
  const hexes = s.board.hexes.map((t, h) =>
    sea.hidden.includes(h) ? { terrain: 'unknown' as Terrain, token: null } : t,
  );
  return {
    board: { ...s.board, hexes },
    sea: {
      ...sea,
      hiddenPool: {
        terrains: hidden.map((t) => t.terrain).sort(),
        tokens: hidden.flatMap((t) => (t.token === null ? [] : [t.token])).sort((a, b) => a - b),
      },
    },
  };
}
