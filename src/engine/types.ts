import type {
  Card,
  Commodity,
  CommodityHand,
  ExpansionState,
  OmenFace,
  PublicExpansion,
  Track,
} from './expansion/types';

export const RESOURCES = ['wood', 'brick', 'wool', 'grain', 'ore'] as const;
export type Resource = (typeof RESOURCES)[number];
export type Hand = Record<Resource, number>;

export type Terrain = 'forest' | 'pasture' | 'fields' | 'hills' | 'mountains' | 'desert';
export type HarborType = 'generic' | Resource;
export type DevCard = 'knight' | 'victory_point' | 'road_building' | 'year_of_plenty' | 'monopoly';

export type PlayerId = 0 | 1 | 2 | 3;
export const PLAYER_IDS: readonly PlayerId[] = [0, 1, 2, 3];

export type Phase =
  | 'setup_forward'
  | 'setup_backward'
  | 'roll'
  | 'discard'
  | 'move_robber'
  | 'steal'
  | 'road_building'
  | 'main'
  /** Expansion only: a pending pillage / academy / relocation choice (see expansion/types). */
  | 'exp_choice'
  | 'game_over';

export interface HexTile {
  readonly terrain: Terrain;
  readonly token: number | null;
}

export interface Harbor {
  readonly type: HarborType;
  readonly edge: number;
  readonly vertices: readonly [number, number];
}

export interface Board {
  readonly hexes: readonly HexTile[];
  readonly harbors: readonly Harbor[];
}

export interface Building {
  readonly owner: PlayerId;
  readonly kind: 'settlement' | 'city';
}

export interface PlayerState {
  readonly hand: Hand;
  readonly devCards: readonly DevCard[];
  /** Bought this turn: not playable until the owner's next turn. */
  readonly newDevCards: readonly DevCard[];
  readonly piecesLeft: {
    readonly settlement: number;
    readonly city: number;
    readonly road: number;
  };
  readonly knightsPlayed: number;
}

export interface GameState {
  readonly v: 1;
  readonly rng: number;
  readonly phase: Phase;
  readonly current: PlayerId;
  readonly turnNumber: number;
  /** Setup progress 0..2n-1, and the vertex of the settlement still awaiting its road. */
  readonly setup: { readonly step: number; readonly pendingRoadFrom: number | null };
  readonly board: Board;
  readonly robber: number;
  readonly vertices: readonly (Building | null)[];
  readonly edges: readonly (PlayerId | null)[];
  readonly bank: Hand;
  /** Top of the deck is the LAST element. */
  readonly devDeck: readonly DevCard[];
  readonly players: readonly PlayerState[];
  readonly lastRoll: readonly [number, number] | null;
  /** Cards each seat still has to discard (0 when none). */
  readonly discardsOwed: readonly number[];
  readonly winner: PlayerId | null;
  readonly devPlayed: boolean;
  readonly awards: { readonly longestRoad: PlayerId | null; readonly largestArmy: PlayerId | null };
  readonly trade: TradeOffer | null;
  readonly freeRoads: number;
  readonly robberReturn: 'roll' | 'main';
  /** Absent means a base game (keeps base state and hashes byte-identical). */
  readonly mode?: GameMode;
  /** Present only when mode is 'expansion'. */
  readonly exp?: ExpansionState;
}

export type GameMode = 'base' | 'expansion';

export interface TradeOffer {
  readonly from: PlayerId;
  /** What the active player gives / wants. */
  readonly give: Hand;
  readonly want: Hand;
  readonly responses: readonly ('accept' | 'reject' | null)[];
  readonly countered: boolean;
}

// ---------- Actions ----------
export type Action =
  | { readonly type: 'place_setup_settlement'; readonly player: PlayerId; readonly vertex: number }
  | { readonly type: 'place_setup_road'; readonly player: PlayerId; readonly edge: number }
  | { readonly type: 'roll_dice'; readonly player: PlayerId }
  | {
      readonly type: 'discard';
      readonly player: PlayerId;
      readonly cards: Hand;
      /** Expansion only: commodity cards given up as well. */
      readonly commodities?: CommodityHand;
    }
  | { readonly type: 'move_robber'; readonly player: PlayerId; readonly hex: number }
  | { readonly type: 'steal'; readonly player: PlayerId; readonly victim: PlayerId }
  | { readonly type: 'end_turn'; readonly player: PlayerId }
  | { readonly type: 'build_road'; readonly player: PlayerId; readonly edge: number }
  | { readonly type: 'build_settlement'; readonly player: PlayerId; readonly vertex: number }
  | { readonly type: 'build_city'; readonly player: PlayerId; readonly vertex: number }
  | {
      readonly type: 'bank_trade';
      readonly player: PlayerId;
      readonly give: Resource;
      readonly receive: Resource;
    }
  | { readonly type: 'buy_dev_card'; readonly player: PlayerId }
  | { readonly type: 'play_knight'; readonly player: PlayerId }
  | { readonly type: 'play_road_building'; readonly player: PlayerId }
  | {
      readonly type: 'play_year_of_plenty';
      readonly player: PlayerId;
      readonly resources: readonly [Resource, Resource];
    }
  | { readonly type: 'play_monopoly'; readonly player: PlayerId; readonly resource: Resource }
  | {
      readonly type: 'propose_trade';
      readonly player: PlayerId;
      readonly give: Hand;
      readonly want: Hand;
    }
  | { readonly type: 'accept_trade'; readonly player: PlayerId }
  | { readonly type: 'reject_trade'; readonly player: PlayerId }
  | {
      readonly type: 'counter_trade';
      readonly player: PlayerId;
      readonly give: Hand;
      readonly want: Hand;
    }
  | { readonly type: 'confirm_trade'; readonly player: PlayerId; readonly partner: PlayerId }
  | { readonly type: 'cancel_trade'; readonly player: PlayerId }
  // ---- expansion mode ----
  | { readonly type: 'improve'; readonly player: PlayerId; readonly track: Track }
  | { readonly type: 'build_knight'; readonly player: PlayerId; readonly vertex: number }
  | { readonly type: 'activate_knight'; readonly player: PlayerId; readonly vertex: number }
  | { readonly type: 'promote_knight'; readonly player: PlayerId; readonly vertex: number }
  | {
      readonly type: 'move_knight';
      readonly player: PlayerId;
      readonly from: number;
      readonly to: number;
    }
  | {
      readonly type: 'chase_robber';
      readonly player: PlayerId;
      readonly from: number;
      readonly hex: number;
    }
  | { readonly type: 'build_rampart'; readonly player: PlayerId; readonly vertex: number }
  | {
      readonly type: 'exchange';
      readonly player: PlayerId;
      readonly give: Card;
      readonly receive: Card;
    }
  | { readonly type: 'pillage_city'; readonly player: PlayerId; readonly vertex: number }
  | { readonly type: 'academy_pick'; readonly player: PlayerId; readonly resource: Resource }
  | { readonly type: 'relocate_knight'; readonly player: PlayerId; readonly vertex: number };

export type ActionType = Action['type'];

// ---------- Events ----------
export type GameEvent =
  | { readonly type: 'setup_settlement_placed'; readonly player: PlayerId; readonly vertex: number }
  | { readonly type: 'setup_road_placed'; readonly player: PlayerId; readonly edge: number }
  | {
      readonly type: 'setup_resources_granted';
      readonly player: PlayerId;
      readonly resources: Hand;
    }
  | { readonly type: 'turn_started'; readonly player: PlayerId }
  | { readonly type: 'phase_changed'; readonly from: Phase; readonly to: Phase }
  | {
      readonly type: 'dice_rolled';
      readonly player: PlayerId;
      readonly dice: readonly [number, number];
    }
  | {
      readonly type: 'resources_produced';
      readonly player: PlayerId;
      readonly resource: Resource;
      readonly amount: number;
    }
  | { readonly type: 'production_blocked'; readonly resource: Resource; readonly owed: number }
  | {
      readonly type: 'bank_partial_payout';
      readonly resource: Resource;
      readonly player: PlayerId;
      readonly amount: number;
    }
  | { readonly type: 'player_discarded'; readonly player: PlayerId; readonly count: number }
  | { readonly type: 'robber_moved'; readonly player: PlayerId; readonly hex: number }
  | {
      readonly type: 'card_stolen';
      readonly thief: PlayerId;
      readonly victim: PlayerId;
      /** Present only for the two involved players in redacted views. */
      readonly resource: Resource | null;
    }
  | {
      readonly type: 'built';
      readonly player: PlayerId;
      readonly piece: 'road' | 'settlement' | 'city';
      readonly at: number;
    }
  | {
      readonly type: 'bank_traded';
      readonly player: PlayerId;
      readonly give: Resource;
      readonly receive: Resource;
      readonly ratio: number;
    }
  | { readonly type: 'dev_card_bought'; readonly player: PlayerId; readonly card: DevCard | null }
  | { readonly type: 'dev_card_played'; readonly player: PlayerId; readonly card: DevCard }
  | {
      readonly type: 'resources_gained';
      readonly player: PlayerId;
      readonly resources: Hand;
    }
  | {
      readonly type: 'monopoly_taken';
      readonly player: PlayerId;
      readonly resource: Resource;
      readonly amount: number;
    }
  | { readonly type: 'trade_proposed'; readonly player: PlayerId }
  | { readonly type: 'trade_answered'; readonly player: PlayerId; readonly accepted: boolean }
  | { readonly type: 'trade_countered'; readonly player: PlayerId }
  | { readonly type: 'trade_completed'; readonly player: PlayerId; readonly partner: PlayerId }
  | { readonly type: 'trade_cancelled' }
  | { readonly type: 'longest_road_changed'; readonly holder: PlayerId | null }
  | { readonly type: 'largest_army_changed'; readonly holder: PlayerId | null }
  | { readonly type: 'game_won'; readonly player: PlayerId }
  // ---- expansion mode ----
  | { readonly type: 'omen_rolled'; readonly face: OmenFace }
  | { readonly type: 'raiders_advanced'; readonly position: number }
  | {
      readonly type: 'raiders_attack';
      readonly strength: number;
      readonly defense: number;
      readonly defended: boolean;
    }
  | { readonly type: 'guardian_awarded'; readonly player: PlayerId }
  | {
      readonly type: 'boon_stub';
      readonly player: PlayerId;
      readonly source: 'gate' | 'tie';
      readonly track: Track | null;
    }
  | { readonly type: 'city_pillaged'; readonly player: PlayerId; readonly vertex: number }
  | {
      readonly type: 'commodities_produced';
      readonly player: PlayerId;
      readonly commodity: Commodity;
      readonly amount: number;
    }
  | { readonly type: 'commodity_blocked'; readonly commodity: Commodity; readonly owed: number }
  | {
      readonly type: 'commodity_stolen';
      readonly thief: PlayerId;
      readonly victim: PlayerId;
      readonly commodity: Commodity | null;
    }
  | {
      readonly type: 'improved';
      readonly player: PlayerId;
      readonly track: Track;
      readonly level: number;
    }
  | { readonly type: 'knight_built'; readonly player: PlayerId; readonly vertex: number }
  | { readonly type: 'knight_activated'; readonly player: PlayerId; readonly vertex: number }
  | {
      readonly type: 'knight_promoted';
      readonly player: PlayerId;
      readonly vertex: number;
      readonly level: number;
    }
  | {
      readonly type: 'knight_moved';
      readonly player: PlayerId;
      readonly from: number;
      readonly to: number;
    }
  | {
      readonly type: 'knight_displaced';
      readonly player: PlayerId;
      readonly victim: PlayerId;
      readonly at: number;
    }
  | {
      readonly type: 'knight_relocated';
      readonly player: PlayerId;
      readonly from: number;
      readonly to: number | null;
    }
  | { readonly type: 'knights_deactivated' }
  | { readonly type: 'rampart_built'; readonly player: PlayerId; readonly vertex: number }
  | {
      readonly type: 'exchanged';
      readonly player: PlayerId;
      readonly give: Card;
      readonly receive: Card;
      readonly ratio: number;
    }
  | { readonly type: 'academy_resource'; readonly player: PlayerId; readonly resource: Resource };

// ---------- Errors / results ----------
export type ErrorCode =
  | 'INVALID_ACTION'
  | 'WRONG_PHASE'
  | 'NOT_YOUR_TURN'
  | 'GAME_OVER'
  | 'OCCUPIED'
  | 'DISTANCE_RULE'
  | 'NOT_CONNECTED'
  | 'NO_PIECES'
  | 'BAD_DISCARD'
  | 'BAD_ROBBER_MOVE'
  | 'BAD_VICTIM'
  | 'CANNOT_AFFORD'
  | 'BAD_TRADE'
  | 'NO_TRADE'
  | 'DEV_CARD_RULE'
  | 'BANK_EMPTY'
  | 'EXPANSION_RULE'
  | 'BAD_CHOICE';

export interface ActionError {
  readonly code: ErrorCode;
  readonly message: string;
}

export type ApplyResult =
  | { readonly ok: true; readonly state: GameState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly error: ActionError };

// ---------- Redacted view ----------
export interface PublicPlayer {
  /** Resource cards plus (expansion) commodity cards. */
  readonly handCount: number;
  readonly devCardCount: number;
  readonly piecesLeft: PlayerState['piecesLeft'];
  readonly knightsPlayed: number;
}

export interface PlayerView extends Omit<GameState, 'rng' | 'devDeck' | 'players' | 'exp'> {
  /** Expansion public info: knights, levels, raiders, ramparts. Commodity hands are hidden. */
  readonly exp?: PublicExpansion;
  readonly myCommodities?: CommodityHand;
  readonly viewer: PlayerId;
  readonly devDeckCount: number;
  readonly me: PlayerState;
  readonly others: readonly ({ readonly id: PlayerId } & PublicPlayer)[];
}
