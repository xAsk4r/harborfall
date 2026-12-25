import {
  ISLAND_BONUS_VP,
  longestRoadLength,
  PLAYER_IDS,
  victoryPoints,
  type GameEvent,
  type GameState,
} from '../engine';
import type { VictoryModel } from '../ui';

/** How often each total from 2 to 12 was thrown. */
export function countRolls(events: readonly GameEvent[]): number[] {
  const rolls = Array<number>(11).fill(0);
  for (const e of events) {
    if (e.type !== 'dice_rolled') continue;
    const i = e.dice[0] + e.dice[1] - 2;
    rolls[i] = (rolls[i] ?? 0) + 1;
  }
  return rolls;
}

/** End-of-game numbers. Counts come from the final state and the event history. */
export function buildStats(
  state: GameState,
  events: readonly (readonly GameEvent[])[],
  humanSeat: number | null,
): VictoryModel {
  const produced = [0, 0, 0, 0];
  for (const batch of events) {
    for (const e of batch) {
      if (e.type === 'resources_produced')
        produced[e.player] = (produced[e.player] ?? 0) + e.amount;
    }
  }
  const winner = state.winner ?? state.current;
  return {
    winner,
    youWon: humanSeat === winner,
    turns: state.turnNumber,
    rolls: countRolls(events.flat()),
    rows: PLAYER_IDS.map((id) => ({
      id,
      vp: victoryPoints(state, id),
      settlements: state.vertices.filter((v) => v?.owner === id && v.kind === 'settlement').length,
      cities: state.vertices.filter((v) => v?.owner === id && v.kind === 'city').length,
      roads: state.edges.filter((o) => o === id).length,
      ...(state.sea
        ? {
            ships: state.sea.ships.filter((o) => o === id).length,
            islands: ISLAND_BONUS_VP * (state.sea.bonus[id]?.length ?? 0),
          }
        : {}),
      longest: longestRoadLength(state, id),
      knights: state.players[id]?.knightsPlayed ?? 0,
      produced: produced[id] ?? 0,
    })),
  };
}
