/** What the screen of a table shows. The app works it out of the session; no part here knows a rule. */
import type { Card, CardCounts, PlayerId, TableCard, Terrain, Track } from '../../engine';
import type { ChoiceModel } from '../expansion';
import type { ScorePart } from '../model';

/** The parts around the map that people may switch off, each on its own. */
export const EXTRAS = ['raid', 'log', 'growth', 'book', 'badges', 'status', 'results'] as const;
export type Extra = (typeof EXTRAS)[number];

/** How this device shows a table. */
export interface TableLook {
  /** Every second player sits across the table and reads from there. */
  readonly around: boolean;
  readonly hidden: readonly Extra[];
}

export type TableTileId =
  | 'road'
  | 'ship'
  | 'settlement'
  | 'city'
  | 'x-knights'
  | 'x-rampart'
  | 'moveShip'
  | 'develop'
  | 'card'
  | 'undo';

export interface TileView {
  readonly id: TableTileId;
  /** Why it does nothing now; null when it works. */
  readonly why: string | null;
  readonly on: boolean;
}

/** One of the real cards, and why it cannot be played now; null when it can. */
export interface CardView {
  readonly id: TableCard;
  readonly why: string | null;
}

export interface SeatView {
  readonly id: PlayerId;
  readonly name: string;
  readonly points: number;
  /** Where the points come from; `added` is what the player entered for real cards. */
  readonly score: readonly ScorePart[];
  readonly added: number;
  readonly road: { readonly length: number; readonly held: boolean };
  /** Awake knights in cities and knights, knight cards played otherwise. */
  readonly army: { readonly strength: number; readonly held: boolean };
  readonly medals: number;
  readonly capitals: readonly Track[];
  readonly levels: Readonly<Record<Track, number>> | null;
  readonly pieces: {
    readonly road: number;
    readonly ship: number | null;
    readonly settlement: number;
    readonly city: number;
  };
  /** Cards of one kind the bank takes for one other card. */
  readonly rates: readonly (readonly [Card, number])[];
  /** The number this player threw last. */
  readonly last: number | null;
}

export interface GrowthRow {
  readonly track: Track;
  readonly level: number;
  /** Goods the next level costs. */
  readonly cost: number;
  readonly why: string | null;
}

export type FixTool =
  | 'road'
  | 'ship'
  | 'settlement'
  | 'city'
  | 'rampart'
  | 'knight'
  | 'capital'
  | 'robber'
  | 'pirate'
  | 'caravan'
  | 'token'
  | 'counts';
/** The numbers that can be set by hand. */
export type FixCount = Track | 'medals' | 'army' | 'raiders';

export interface FixView {
  readonly seat: PlayerId;
  readonly tool: FixTool;
  readonly tools: readonly FixTool[];
  readonly level: 1 | 2 | 3;
  readonly active: boolean;
  readonly track: Track;
  readonly token: number;
  /** Some spot on the map can be corrected with this tool. */
  readonly any: boolean;
  readonly counts: readonly { readonly id: FixCount; readonly n: number; readonly max: number }[];
  /** Awards the map cannot settle by itself: who holds them, and whether this seat may. */
  readonly awards: readonly {
    readonly id: 'longestRoad' | 'largestArmy';
    readonly on: boolean;
    readonly can: boolean;
  }[];
}

export interface ThrowView {
  readonly dice: readonly [number, number];
  readonly omen: Track | 'sail' | null;
  readonly by: PlayerId;
  /** It is the throw of this turn; an older one stays in its corner, dimmed. */
  readonly now: boolean;
}

export interface TableModel {
  readonly turn: number;
  readonly target: number;
  readonly seats: readonly SeatView[];
  /** Whose turn it is. */
  readonly current: PlayerId;
  /** Whom the screen speaks to: not always the player on turn. */
  readonly actor: PlayerId;
  readonly title: string;
  readonly line: string;
  readonly note: string;
  /** The real cards to put back for what was just built. */
  readonly pay: { readonly name: string; readonly cards: CardCounts } | null;
  readonly setup: boolean;
  readonly thrown: ThrowView | null;
  /** Between two turns of a big table: who may build now. Empty at any other time. */
  readonly builders: readonly { readonly id: PlayerId; readonly on: boolean }[];
  readonly tiles: readonly TileView[];
  /** The one brass button; null when there is nothing for it to do. */
  readonly main: { readonly id: 'roll' | 'endTurn'; readonly why: string | null } | null;
  readonly undo: string | null;
  /** The player on turn has the points to win. */
  readonly win: boolean;
  readonly choice: ChoiceModel | null;
  readonly raid: {
    readonly step: number;
    readonly strength: number;
    readonly defense: number;
  } | null;
  /** The tracks of the player who builds now. */
  readonly growth: readonly GrowthRow[];
  readonly fix: FixView | null;
  readonly log: readonly string[];
}

export interface Gain {
  readonly player: PlayerId;
  readonly cards: CardCounts;
  /** Cards of any resource the player likes. */
  readonly any: number;
}

/** What a throw, or the end of the setup, asks of the hands around the table. */
export interface Results {
  readonly dice: readonly [number, number] | null;
  readonly omen: Track | 'sail' | null;
  readonly by: PlayerId;
  readonly raid: {
    readonly strength: number;
    readonly defense: number;
    readonly defended: boolean;
    readonly shares: readonly number[];
    readonly lost: readonly PlayerId[];
    readonly guardian: PlayerId | null;
    /** As strong as each other: each draws a card of a colour they choose. */
    readonly tied: readonly PlayerId[];
  } | null;
  readonly gate: { readonly track: Track; readonly players: readonly PlayerId[] } | null;
  readonly gains: readonly Gain[];
  readonly none: readonly PlayerId[];
  /** What the robber kept from whom. */
  readonly blocked: readonly Gain[];
  /** The land he stands on, when it would have paid. */
  readonly held: Terrain | null;
  /** After a seven: the most cards each seat may keep. */
  readonly limits: readonly number[] | null;
  /** After a seven: whether the robber moves, or still waits for the first raid. */
  readonly robber: 'move' | 'waits' | null;
}

export interface TableHandlers {
  tile(id: TableTileId): void;
  /** The brass button. */
  main(): void;
  /** Someone's place in the strip was pressed. True when the app used it. */
  seat(p: PlayerId): boolean;
  /** Somebody else builds between two turns. */
  builder(p: PlayerId): void;
  improve(track: Track): void;
  choose(key: string): void;
  done(): void;
  /** What the players wrote in the notebook. */
  readonly notes: { read(): string; write(text: string): void };
  /** The cards of this game as they stand now, asked when the window about them opens. */
  cards(): readonly CardView[];
  /** Somebody laid this card on the table. */
  play(card: TableCard, by: PlayerId): void;
  /** The window about the throw was closed. */
  told(): void;
  cancel(): void;
  confirmSpot(): void;
  wholeMap(): void;
  rename(p: PlayerId, name: string): void;
  points(p: PlayerId, by: number): void;
  win(): void;
  results(): void;
  fix(
    patch: Partial<Pick<FixView, 'seat' | 'tool' | 'level' | 'active' | 'track' | 'token'>>,
  ): void;
  count(id: FixCount, n: number): void;
  award(id: 'longestRoad' | 'largestArmy', on: boolean): void;
  endFix(): void;
  home(): void;
  help(): void;
  settings(): void;
  /** The free sea changed. */
  room(): void;
}
