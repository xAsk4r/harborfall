import type { DevCard, Hand, PlayerId } from '../engine';
import type { ChoiceModel, ExpHudModel } from './expansion';

export type BuildMode = 'road' | 'settlement' | 'city' | null;

export interface Settings {
  readonly speed: 'fast' | 'normal';
  readonly skip: boolean;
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
  readonly status: string;
  readonly hand: Hand;
  readonly devCards: readonly DevCardView[];
  readonly dice: readonly [number, number] | null;
  readonly can: {
    readonly roll: boolean;
    readonly road: boolean;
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
  /** The current step of a multi-step choice, if one is open. */
  readonly choice?: ChoiceModel | null;
}

export interface HudHandlers {
  roll(): void;
  mode(m: Exclude<BuildMode, null>): void;
  buyDev(): void;
  endTurn(): void;
  trade(): void;
  playDev(kind: DevCard): void;
  settings(): void;
}
