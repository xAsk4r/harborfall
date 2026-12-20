import type { Hand, PlayerId, Resource } from '../types';

/** Commodities are produced by cities and spent on improvements (SPEC 11). */
export const COMMODITIES = ['fabric', 'ingot', 'scroll'] as const;
export type Commodity = (typeof COMMODITIES)[number];
export type CommodityHand = Record<Commodity, number>;
/** Any single card: a resource or a commodity. */
export type Card = Resource | Commodity;

export const TRACKS = ['commerce', 'council', 'academy'] as const;
export type Track = (typeof TRACKS)[number];
/** The commodity each track is bought with. */
export const TRACK_COMMODITY: Readonly<Record<Track, Commodity>> = {
  commerce: 'fabric',
  council: 'ingot',
  academy: 'scroll',
};

export type OmenFace = 'sail' | Track;

export type KnightLevel = 1 | 2 | 3;

export interface Knight {
  readonly vertex: number;
  readonly owner: PlayerId;
  readonly level: KnightLevel;
  readonly active: boolean;
  /** Activated this turn: may not act until the next turn. */
  readonly locked: boolean;
  /** Promoted this turn: may not be promoted again. */
  readonly promoted: boolean;
}

/** A decision somebody other than the roller must make before play continues. */
export type Choice =
  | { readonly kind: 'pillage'; readonly queue: readonly PlayerId[] }
  | { readonly kind: 'academy'; readonly queue: readonly PlayerId[] }
  | {
      readonly kind: 'relocate';
      readonly owner: PlayerId;
      /** Where the knight stood before it was displaced. */
      readonly from: number;
      readonly knight: Knight;
      readonly options: readonly number[];
    };

export interface ExpansionState {
  /** Hidden: each player's commodity cards. */
  readonly commodities: readonly CommodityHand[];
  readonly commodityBank: CommodityHand;
  readonly improvements: readonly Record<Track, number>[];
  readonly knights: readonly Knight[];
  /** Raiders ship position, 0..RAIDER_TRACK-1 (the attack resets it to 0). */
  readonly raiders: number;
  /** False until the first attack: the robber stays locked. */
  readonly attacked: boolean;
  /** Vertices of cities that have a rampart. */
  readonly ramparts: readonly number[];
  /** Guardian medals (1 VP each) per player. */
  readonly medals: readonly number[];
  /** Vertex of each track's metropolis, claimed in Phase 7 (null until then). */
  readonly metropolis: Readonly<Record<Track, number | null>>;
  readonly choice: Choice | null;
  /** What follows when `choice` is resolved. */
  readonly resume: 'production' | 'main';
  /** Red + yellow of the roll in progress (used when `resume` is 'production'). */
  readonly rollTotal: number;
  readonly lastOmen: OmenFace | null;
}

/** What other players may see: everything except commodity hands. */
export type PublicExpansion = Omit<ExpansionState, 'commodities'>;

export const RAIDER_TRACK = 7;
export const COMMODITY_SUPPLY = 12;
/** Phase 6 stops at level 3 (levels 4-5 come with metropolises in Phase 7). */
export const MAX_IMPROVEMENT = 3;
export const KNIGHTS_PER_LEVEL = 2;
export const MAX_RAMPARTS = 3;
export const EXPANSION_WIN_VP = 13;
export const HAND_LIMIT = 7;
export const RAMPART_BONUS = 2;

export const KNIGHT_COST: Hand = { wood: 0, brick: 0, wool: 1, grain: 0, ore: 1 };
export const ACTIVATE_COST: Hand = { wood: 0, brick: 0, wool: 0, grain: 1, ore: 0 };
export const RAMPART_COST: Hand = { wood: 0, brick: 2, wool: 0, grain: 0, ore: 0 };
