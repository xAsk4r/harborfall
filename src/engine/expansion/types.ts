import type { Hand, PlayerId, Resource } from '../types';
import type { BoonId } from './progressCards';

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
      /** Only at a table: a surrendered knight, placed on any own route and not from `from`. */
      readonly surrendered?: true;
    }
  /** Progress-card draws (tie on defence) and off-turn discards down to the hand limit. */
  | { readonly kind: 'boon'; readonly queue: readonly BoonTask[] }
  /** Players hand over cards of their choice: to a player, or to the bank when `to` is null. */
  | { readonly kind: 'give'; readonly to: PlayerId | null; readonly queue: readonly GiveTask[] }
  /** `by` looks at `from`'s hand and takes `count` cards (Grand Broker). */
  | {
      readonly kind: 'take';
      readonly by: PlayerId;
      readonly from: PlayerId;
      readonly count: number;
    }
  /** `by` looks at `from`'s progress cards and takes one (Informant). */
  | { readonly kind: 'spy'; readonly by: PlayerId; readonly from: PlayerId }
  /** `owner` removes one of their knights; `by` may then place one like it (Turncoat). */
  | { readonly kind: 'surrender'; readonly owner: PlayerId; readonly by: PlayerId }
  /** `owner` picks which city becomes the capital of `track`. */
  | {
      readonly kind: 'capital';
      readonly owner: PlayerId;
      readonly track: Track;
      readonly options: readonly number[];
    };

export interface BoonTask {
  readonly player: PlayerId;
  readonly task: 'draw' | 'discard';
}

export interface GiveTask {
  readonly player: PlayerId;
  readonly count: number;
  readonly commodityOnly: boolean;
}

/** Effects that last until the end of the current turn. */
export interface TurnEffects {
  /** Scaffolding: the next improvement costs one commodity less. */
  readonly discount: boolean;
  /** Trade Winds: cards the current player may trade 2:1 this turn. */
  readonly winds: readonly Card[];
}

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
  /** Hidden: progress-card decks, top card LAST. */
  readonly decks: Readonly<Record<Track, readonly BoonId[]>>;
  /** Hidden: each player's playable progress cards. */
  readonly boons: readonly (readonly BoonId[])[];
  /** Public: victory-point progress cards each player has revealed. */
  readonly boonVp: readonly (readonly BoonId[])[];
  /** The caravan piece: its holder trades that hex's resource 2:1 and scores 1 VP. */
  readonly caravan: { readonly owner: PlayerId; readonly hex: number } | null;
  readonly turnFx: TurnEffects;
}

/** What other players may see: no commodity hands, progress hands or deck order. */
export type PublicExpansion = Omit<ExpansionState, 'commodities' | 'decks' | 'boons'> & {
  readonly deckCounts: Readonly<Record<Track, number>>;
  readonly boonCounts: readonly number[];
};

export const RAIDER_TRACK = 7;
export const COMMODITY_SUPPLY = 12;
export const MAX_IMPROVEMENT = 5;
/** Reaching this level first claims the track's capital (metropolis). */
export const CAPITAL_LEVEL = 4;
export const CAPITAL_BONUS = 2;
export const CARAVAN_VP = 1;
export const KNIGHTS_PER_LEVEL = 2;
export const MAX_RAMPARTS = 3;
export const EXPANSION_WIN_VP = 13;
export const HAND_LIMIT = 7;
export const RAMPART_BONUS = 2;

export const KNIGHT_COST: Hand = { wood: 0, brick: 0, wool: 1, grain: 0, ore: 1 };
export const ACTIVATE_COST: Hand = { wood: 0, brick: 0, wool: 0, grain: 1, ore: 0 };
export const RAMPART_COST: Hand = { wood: 0, brick: 2, wool: 0, grain: 0, ore: 0 };
