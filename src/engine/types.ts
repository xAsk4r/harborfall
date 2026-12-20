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
  | 'main'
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
}

// ---------- Actions ----------
export type Action =
  | { readonly type: 'place_setup_settlement'; readonly player: PlayerId; readonly vertex: number }
  | { readonly type: 'place_setup_road'; readonly player: PlayerId; readonly edge: number }
  | { readonly type: 'roll_dice'; readonly player: PlayerId }
  | { readonly type: 'discard'; readonly player: PlayerId; readonly cards: Hand }
  | { readonly type: 'move_robber'; readonly player: PlayerId; readonly hex: number }
  | { readonly type: 'steal'; readonly player: PlayerId; readonly victim: PlayerId }
  | { readonly type: 'end_turn'; readonly player: PlayerId };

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
  | { readonly type: 'game_won'; readonly player: PlayerId };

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
  | 'BAD_VICTIM';

export interface ActionError {
  readonly code: ErrorCode;
  readonly message: string;
}

export type ApplyResult =
  | { readonly ok: true; readonly state: GameState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly error: ActionError };

// ---------- Redacted view ----------
export interface PublicPlayer {
  readonly handCount: number;
  readonly devCardCount: number;
  readonly piecesLeft: PlayerState['piecesLeft'];
  readonly knightsPlayed: number;
}

export interface PlayerView extends Omit<GameState, 'rng' | 'devDeck' | 'players'> {
  readonly viewer: PlayerId;
  readonly devDeckCount: number;
  readonly me: PlayerState;
  readonly others: readonly ({ readonly id: PlayerId } & PublicPlayer)[];
}
