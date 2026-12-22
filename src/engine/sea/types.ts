import type { Phase, PlayerId } from '../types';

export const SHIPS_PER_PLAYER = 15;
export const ISLAND_BONUS_VP = 2;
/** Added to a map's target when the sea module is combined with expansion mode. */
export const COMBINED_VP_BONUS = 3;

/** Everything the module adds to GameState; the field is absent when the module is off. */
export interface SeaState {
  /** Points needed to win this game. */
  readonly target: number;
  /** Ship owner per edge id (never an edge that holds a road). */
  readonly ships: readonly (PlayerId | null)[];
  /** Sea hex the pirate is on. */
  readonly pirate: number;
  /** Ship edges built during the current turn: they may not move. */
  readonly built: readonly number[];
  /** A ship has been moved this turn. */
  readonly moved: boolean;
  /** Island ids of each player's setup buildings. */
  readonly home: readonly (readonly string[])[];
  /** Island ids that paid each player the island bonus. */
  readonly bonus: readonly (readonly string[])[];
  /** Hexes not yet revealed. Their terrain and token are secret (see viewFor). */
  readonly hidden: readonly number[];
  /** Pending gold picks in order, one entry per card. */
  readonly gold: readonly PlayerId[];
  /** Phase to return to when the gold queue empties. */
  readonly resume: Phase;
  /** Academy bonuses waiting behind the gold picks (expansion only). */
  readonly academy: readonly PlayerId[];
  /** The piece moved last: it decides whom the mover may steal from. */
  readonly robbed: 'robber' | 'pirate';
  /** The current free placement (Envoy) allows a road only. */
  readonly roadsOnly: boolean;
}
