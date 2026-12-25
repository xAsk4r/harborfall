import type {
  Card,
  Commodity,
  CommodityHand,
  ExpansionState,
  OmenFace,
  PublicExpansion,
  Track,
} from './expansion/types';
import type { BoonId } from './expansion/progressCards';
import type { SeaState } from './sea/types';
import type { CardCounts, Fix, HandCard, TableState } from './table/types';

export const RESOURCES = ['wood', 'brick', 'wool', 'grain', 'ore'] as const;
export type Resource = (typeof RESOURCES)[number];
export type Hand = Record<Resource, number>;

export type Terrain =
  | 'forest'
  | 'pasture'
  | 'fields'
  | 'hills'
  | 'mountains'
  | 'desert'
  /** Sea module only. `unknown` appears only in redacted views. */
  | 'sea'
  | 'gold'
  | 'unknown';
export type HarborType = 'generic' | Resource;
export type DevCard = 'knight' | 'victory_point' | 'road_building' | 'year_of_plenty' | 'monopoly';

/** Seats 4 and 5 exist only at a table; the seats of a game are `seatsOf(state)`. */
export type PlayerId = 0 | 1 | 2 | 3 | 4 | 5;
/** The four seats of a bot game. */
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
  /** Sea module only: players pick the resources their gold hexes owe. */
  | 'gold'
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
  /** Id of the map whose layout the board uses; absent on the base board. */
  readonly map?: string;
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
  /** Present only when the sea module is on. */
  readonly sea?: SeaState;
  /** Present only at a table, where the cards are real and outside the device. */
  readonly table?: TableState;
}

export type GameMode = 'base' | 'expansion';

export interface TradeOffer {
  readonly from: PlayerId;
  /** What the active player gives / wants. */
  readonly give: Hand;
  readonly want: Hand;
  /** Commodity cards in the offer (expansion). Absent when none, so base states keep their shape. */
  readonly giveCom?: CommodityHand;
  readonly wantCom?: CommodityHand;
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
      readonly giveCom?: CommodityHand;
      readonly wantCom?: CommodityHand;
    }
  | { readonly type: 'accept_trade'; readonly player: PlayerId }
  | { readonly type: 'reject_trade'; readonly player: PlayerId }
  | {
      readonly type: 'counter_trade';
      readonly player: PlayerId;
      readonly give: Hand;
      readonly want: Hand;
      readonly giveCom?: CommodityHand;
      readonly wantCom?: CommodityHand;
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
  | { readonly type: 'relocate_knight'; readonly player: PlayerId; readonly vertex: number }
  // ---- sea module ----
  | { readonly type: 'place_setup_ship'; readonly player: PlayerId; readonly edge: number }
  | { readonly type: 'build_ship'; readonly player: PlayerId; readonly edge: number }
  | {
      readonly type: 'move_ship';
      readonly player: PlayerId;
      readonly from: number;
      readonly to: number;
    }
  | { readonly type: 'move_pirate'; readonly player: PlayerId; readonly hex: number }
  | {
      readonly type: 'chase_pirate';
      readonly player: PlayerId;
      readonly from: number;
      readonly hex: number;
    }
  | { readonly type: 'pick_gold'; readonly player: PlayerId; readonly resource: Resource }
  | ({ readonly type: 'play_boon'; readonly player: PlayerId } & BoonPlay)
  | { readonly type: 'draw_boon'; readonly player: PlayerId; readonly track: Track }
  | { readonly type: 'discard_boon'; readonly player: PlayerId; readonly card: BoonId }
  | {
      readonly type: 'give_cards';
      readonly player: PlayerId;
      readonly cards: Hand;
      readonly commodities: CommodityHand;
    }
  | {
      readonly type: 'take_cards';
      readonly player: PlayerId;
      readonly cards: Hand;
      readonly commodities: CommodityHand;
    }
  | { readonly type: 'take_boon'; readonly player: PlayerId; readonly card: BoonId }
  | { readonly type: 'surrender_knight'; readonly player: PlayerId; readonly vertex: number }
  | { readonly type: 'place_capital'; readonly player: PlayerId; readonly vertex: number }
  // ---- table ----
  /** Points of real cards (a landmark, a point card), for any seat at any time. */
  | { readonly type: 'add_points'; readonly player: PlayerId; readonly amount: number }
  | { readonly type: 'declare_win'; readonly player: PlayerId }
  /** Makes the map match what `player` says happened, at any time. */
  | { readonly type: 'correct'; readonly player: PlayerId; readonly fix: Fix }
  /** A card whose effect is in the hands only. */
  | { readonly type: 'play_by_hand'; readonly player: PlayerId; readonly card: HandCard };

/** The card played and the choices its player makes up front (other players answer prompts). */
export type BoonPlay =
  | { readonly card: 'fate_weaver'; readonly dice: readonly [number, number] }
  | {
      readonly card:
        | 'scaffold'
        | 'canal_works'
        | 'deep_shaft'
        | 'paved_way'
        | 'rally'
        | 'royal_feast'
        | 'agitator';
    }
  | { readonly card: 'mason_guild' | 'healers_hall' | 'palace_plot'; readonly vertex: number }
  | { readonly card: 'star_chart'; readonly hexes: readonly [number, number] }
  | { readonly card: 'forge_master'; readonly vertices: readonly number[] }
  | { readonly card: 'harvest_claim'; readonly resource: Resource }
  /** One resource per opponent, in turn order from the player's left. */
  | { readonly card: 'dock_levy'; readonly offers: readonly Resource[] }
  | { readonly card: 'guild_claim'; readonly commodity: Commodity }
  /** Merchant Fleet: the one resource or commodity traded 2:1 this turn. */
  | { readonly card: 'trade_winds'; readonly kind: Resource | Commodity }
  | { readonly card: 'grand_broker' | 'informant' | 'turncoat'; readonly target: PlayerId }
  | { readonly card: 'caravan' | 'tax_collector'; readonly hex: number }
  | { readonly card: 'envoy'; readonly edge: number };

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
  // ---- sea module ----
  | { readonly type: 'setup_ship_placed'; readonly player: PlayerId; readonly edge: number }
  | { readonly type: 'ship_built'; readonly player: PlayerId; readonly edge: number }
  | {
      readonly type: 'ship_moved';
      readonly player: PlayerId;
      readonly from: number;
      readonly to: number;
    }
  | { readonly type: 'pirate_moved'; readonly player: PlayerId; readonly hex: number }
  | {
      readonly type: 'hex_revealed';
      readonly player: PlayerId;
      readonly hex: number;
      readonly terrain: Terrain;
      readonly token: number | null;
    }
  | { readonly type: 'gold_picked'; readonly player: PlayerId; readonly resource: Resource }
  | {
      readonly type: 'island_bonus';
      readonly player: PlayerId;
      readonly island: string;
      readonly points: number;
    }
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
      readonly type: 'boon_drawn';
      readonly player: PlayerId;
      readonly track: Track;
      /** Null for everyone but the drawer in redacted views. */
      readonly card: BoonId | null;
    }
  | { readonly type: 'boon_revealed'; readonly player: PlayerId; readonly card: BoonId }
  | { readonly type: 'boon_played'; readonly player: PlayerId; readonly card: BoonId }
  | { readonly type: 'boon_discarded'; readonly player: PlayerId; readonly card: BoonId | null }
  | {
      readonly type: 'boon_taken';
      readonly thief: PlayerId;
      readonly victim: PlayerId;
      readonly card: BoonId | null;
    }
  | {
      readonly type: 'cards_given';
      readonly player: PlayerId;
      readonly to: PlayerId | null;
      readonly count: number;
    }
  | {
      readonly type: 'cards_claimed';
      readonly player: PlayerId;
      readonly card: Card;
      readonly amount: number;
    }
  | { readonly type: 'caravan_placed'; readonly player: PlayerId; readonly hex: number }
  | {
      readonly type: 'capital_claimed';
      readonly player: PlayerId;
      readonly track: Track;
      readonly vertex: number;
    }
  | {
      readonly type: 'tokens_swapped';
      readonly player: PlayerId;
      readonly hexes: readonly [number, number];
    }
  | {
      readonly type: 'road_removed';
      readonly player: PlayerId;
      readonly owner: PlayerId;
      readonly edge: number;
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
  | { readonly type: 'academy_resource'; readonly player: PlayerId; readonly resource: Resource }
  // ---- table: what the hands must do. Never emitted in a bot game ----
  | { readonly type: 'payment_due'; readonly player: PlayerId; readonly cards: CardCounts }
  /** What the robber kept from one player; `gold` counts free picks. */
  | {
      readonly type: 'land_blocked';
      readonly hex: number;
      readonly reason: 'robber';
      readonly player: PlayerId;
      readonly cards: CardCounts;
      readonly gold: number;
    }
  | { readonly type: 'gold_due'; readonly player: PlayerId; readonly count: number }
  /** Academy level 3 and nothing received: one resource of the player's choice. */
  | { readonly type: 'academy_due'; readonly player: PlayerId }
  /** After a 7: the most cards each seat may keep without discarding half. */
  | { readonly type: 'discard_limits'; readonly limits: readonly number[] }
  /** `player` draws one card from one victim, or with `each` from every one of them. */
  | {
      readonly type: 'rob_due';
      readonly player: PlayerId;
      readonly victims: readonly PlayerId[];
      readonly each: boolean;
    }
  /** Strength of each seat's active knights when the raiders land. */
  | { readonly type: 'raid_shares'; readonly shares: readonly number[] }
  /** Takes one progress card of `track`, or of any track when null. */
  | { readonly type: 'boon_due'; readonly player: PlayerId; readonly track: Track | null }
  | {
      readonly type: 'card_by_hand';
      readonly player: PlayerId;
      readonly card: HandCard;
      /** Cards to take from the bank. */
      readonly count?: number;
      /** The seats the card touches. */
      readonly players?: readonly PlayerId[];
    }
  | { readonly type: 'corrected'; readonly player: PlayerId; readonly fix: Fix }
  /**
   * A capital nobody was given: the device cannot tell which city, or which of `players` was first.
   * A `capital` correction settles it.
   */
  | {
      readonly type: 'capital_due';
      readonly track: Track;
      readonly players: readonly PlayerId[];
    }
  | { readonly type: 'points_added'; readonly player: PlayerId; readonly amount: number }
  /** The seat on turn has reached the target: the table is asked, nothing ends. */
  | { readonly type: 'win_ready'; readonly player: PlayerId };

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
  | 'BAD_CHOICE'
  | 'CARDS_OUTSIDE'
  | 'NOT_ENOUGH_POINTS';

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

export interface PublicSea extends SeaState {
  /** What the hidden hexes may still be, sorted so it says nothing about where. */
  readonly hiddenPool: {
    readonly terrains: readonly Terrain[];
    readonly tokens: readonly number[];
  };
}

export interface PlayerView extends Omit<GameState, 'rng' | 'devDeck' | 'players' | 'exp' | 'sea'> {
  readonly sea?: PublicSea;
  /** Expansion public info: knights, levels, raiders, ramparts. Commodity hands are hidden. */
  readonly exp?: PublicExpansion;
  readonly myCommodities?: CommodityHand;
  readonly myBoons?: readonly BoonId[];
  /** What a Grand Broker (cards) or Informant (progress cards) prompt lets its chooser see. */
  readonly peek?:
    | { readonly hand: Hand; readonly commodities: CommodityHand }
    | { readonly boons: readonly BoonId[] };
  readonly viewer: PlayerId;
  readonly devDeckCount: number;
  readonly me: PlayerState;
  readonly others: readonly ({ readonly id: PlayerId } & PublicPlayer)[];
}
