import type { Card, KnightLevel, Track } from '../expansion/types';

/** Table mode: friends around one screen. The cards are real, every piece is on the device. */
export const MIN_SEATS = 2;
export const MAX_SEATS = 6;
/** The special building phase between turns starts at this many seats. */
export const SPECIAL_BUILD_SEATS = 5;

/** The most points one tap may add. */
export const MAX_ADDED_POINTS = 5;

export interface TableOptions {
  readonly seats: number;
  /** Hexes of the main island. Left out: 30 for five and six seats, else 19. */
  readonly hexes?: 19 | 30;
  /** Four small islands across the water, with ships and the pirate. */
  readonly islands?: boolean;
}

/** The highest count a correction may set for medals or knights played. */
export const MAX_COUNT = 20;

/** One correction, made for the acting player's pieces and numbers. */
export type Fix =
  | { readonly what: 'road' | 'ship'; readonly edge: number; readonly on: boolean }
  | {
      readonly what: 'building';
      readonly vertex: number;
      readonly kind: 'settlement' | 'city' | null;
    }
  | { readonly what: 'rampart'; readonly vertex: number; readonly on: boolean }
  /** Level 0 removes the knight. */
  | {
      readonly what: 'knight';
      readonly vertex: number;
      readonly level: 0 | KnightLevel;
      readonly active: boolean;
    }
  | { readonly what: 'robber' | 'pirate'; readonly hex: number }
  | { readonly what: 'caravan'; readonly hex: number | null }
  | { readonly what: 'capital'; readonly track: Track; readonly vertex: number }
  | { readonly what: 'token'; readonly hex: number; readonly token: number }
  | { readonly what: 'level'; readonly track: Track; readonly level: number }
  /** `army` counts the knight cards played. */
  | { readonly what: 'medals' | 'army'; readonly count: number }
  | { readonly what: 'raiders'; readonly step: number }
  /** For a tie the map alone cannot settle: gives it, or takes it from one of the tied. */
  | {
      readonly what: 'award';
      readonly award: 'longestRoad' | 'largestArmy';
      readonly on: boolean;
    };

/**
 * Present only at a table. Hands stay empty, the bank stays full and the decks stay empty there:
 * they count nothing, and no rule may read them.
 */
export interface TableState {
  /** Points each player added from real cards (landmarks and the like). */
  readonly points: readonly number[];
}

/** Cards by kind; a kind that is not needed is left out. */
export type CardCounts = Readonly<Partial<Record<Card, number>>>;

/**
 * Cards whose whole effect is in the hands. Playing one changes nothing on the map: the device
 * returns what it can count, and the screen words the rest.
 */
export const HAND_CARDS = [
  'year_of_plenty',
  'monopoly',
  'canal_works',
  'deep_shaft',
  'royal_feast',
  'agitator',
  'grand_broker',
  'harvest_claim',
  'guild_claim',
  'dock_levy',
  'informant',
] as const;
export type HandCard = (typeof HAND_CARDS)[number];
export const isHandCard = (x: unknown): x is HandCard =>
  (HAND_CARDS as readonly unknown[]).includes(x);
