import type { DevCard, Hand, PlayerId } from '../engine';
import type { ChoiceModel, ExpHudModel } from './expansion';

export type BuildMode = 'road' | 'ship' | 'route' | 'settlement' | 'city' | null;
/** Build modes that have a button. */
export type BuildButton = 'road' | 'ship' | 'settlement' | 'city';

export interface ScorePart {
  readonly key: 'settlements' | 'cities' | 'capitals' | 'islands' | 'longest' | 'army' | 'cards';
  readonly points: number;
}

/** Seafaring facts for the HUD; absent when the module is off. */
export interface SeaHudModel {
  readonly shipsLeft: number;
}

export interface Settings {
  readonly speed: 'fast' | 'normal';
  readonly skip: boolean;
  readonly sound: boolean;
  /** 0 to 100. */
  readonly volume: number;
  /** The quiet sea under the sounds. */
  readonly sea: boolean;
}

export interface PlayerPanel {
  readonly id: PlayerId;
  readonly vp: number;
  readonly cards: number;
  readonly devCards: number;
  readonly knights: number;
  readonly piecesLeft: {
    readonly road: number;
    readonly settlement: number;
    readonly city: number;
  };
  readonly longestRoad: boolean;
  readonly largestArmy: boolean;
  /** Points from new islands (seafaring only). */
  readonly islands?: number;
  readonly active: boolean;
  readonly you: boolean;
  /** Expansion only: active knight strength, improvement levels, progress cards held. */
  readonly x?: {
    readonly strength: number;
    readonly levels: readonly [number, number, number];
    readonly boons: number;
  };
}

export interface DevCardView {
  readonly kind: DevCard;
  readonly playable: boolean;
  readonly isNew: boolean;
}

/** Everything the HUD shows. The app derives it from the engine view and legal actions. */
export interface HudModel {
  readonly turn: number;
  readonly players: readonly PlayerPanel[];
  /** What the game is doing, or what it waits for. */
  readonly status: string;
  /** The viewer may build and trade now. */
  readonly open: boolean;
  /** Points that win this game, and the viewer's own by where they come from. */
  readonly target: number;
  readonly score: readonly ScorePart[];
  readonly hand: Hand;
  readonly devCards: readonly DevCardView[];
  /** Development cards nobody has bought yet. */
  readonly deck: number;
  readonly dice: readonly [number, number] | null;
  readonly can: {
    readonly roll: boolean;
    readonly road: boolean;
    readonly ship: boolean;
    readonly moveShip: boolean;
    readonly settlement: boolean;
    readonly city: boolean;
    readonly buyDev: boolean;
    readonly endTurn: boolean;
    readonly trade: boolean;
  };
  readonly mode: BuildMode;
  readonly log: readonly string[];
  /** Debug text for the legal-spot overlay; null hides it. */
  readonly dev: string | null;
  /** Expansion games only. */
  readonly x?: ExpHudModel;
  /** Seafaring games only. */
  readonly sea?: SeaHudModel;
  /** The current step of a multi-step choice, if one is open. */
  readonly choice?: ChoiceModel | null;
}

export interface HudHandlers {
  roll(): void;
  mode(m: BuildButton): void;
  moveShip(): void;
  /** Fits the whole board on screen again. */
  wholeMap(): void;
  /** Confirms the spot chosen by a finger. */
  confirmSpot(): void;
  buyDev(): void;
  endTurn(): void;
  trade(): void;
  playDev(kind: DevCard): void;
  settings(): void;
  help(): void;
  /** Back to the menu; the game is saved. */
  home(): void;
}
