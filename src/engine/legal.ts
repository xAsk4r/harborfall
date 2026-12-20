import { stealVictims, vertexFreeForSettlement } from './reducer';
import { emptyHand } from './state';
import { HEX_COUNT, TOPOLOGY, VERTEX_COUNT } from './topology';
import { RESOURCES, type Action, type GameState, type Hand, type PlayerId } from './types';

/** All hands of exactly `count` cards that `hand` can pay. */
function discardChoices(hand: Hand, count: number): Hand[] {
  const out: Hand[] = [];
  const cur = emptyHand();
  const rec = (i: number, left: number): void => {
    const res = RESOURCES[i];
    if (res === undefined) {
      if (left === 0) out.push({ ...cur });
      return;
    }
    for (let n = Math.min(hand[res], left); n >= 0; n--) {
      cur[res] = n;
      rec(i + 1, left - n);
    }
    cur[res] = 0;
  };
  rec(0, count);
  return out;
}

/** Every action `player` may legally take right now. */
export function getLegalActions(state: GameState, player: PlayerId): Action[] {
  const out: Action[] = [];
  if (state.phase === 'game_over') return out;

  if (state.phase === 'discard') {
    const owes = state.discardsOwed[player] ?? 0;
    if (owes > 0) {
      const hand = state.players[player]?.hand;
      if (hand)
        for (const cards of discardChoices(hand, owes))
          out.push({ type: 'discard', player, cards });
    }
    return out;
  }
  if (player !== state.current) return out;

  switch (state.phase) {
    case 'setup_forward':
    case 'setup_backward': {
      const from = state.setup.pendingRoadFrom;
      if (from === null) {
        for (let v = 0; v < VERTEX_COUNT; v++) {
          if (vertexFreeForSettlement(state, v))
            out.push({ type: 'place_setup_settlement', player, vertex: v });
        }
      } else {
        for (const edge of TOPOLOGY.vertexEdges[from] as readonly number[]) {
          if (state.edges[edge] === null) out.push({ type: 'place_setup_road', player, edge });
        }
      }
      return out;
    }
    case 'roll':
      return [{ type: 'roll_dice', player }];
    case 'move_robber':
      for (let hex = 0; hex < HEX_COUNT; hex++) {
        if (hex !== state.robber) out.push({ type: 'move_robber', player, hex });
      }
      return out;
    case 'steal':
      return stealVictims(state, state.robber, player).map((victim) => ({
        type: 'steal' as const,
        player,
        victim,
      }));
    case 'main':
      return [{ type: 'end_turn', player }];
    default:
      return out;
  }
}
