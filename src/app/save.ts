import {
  applyAction,
  createGame,
  hashState,
  parseTableSession,
  SEA_MAPS,
  tableSessionToText,
  type Action,
  type GameEvent,
  type GameMode,
  type GameState,
  type TableSession,
} from '../engine';
// type-only: the bot code itself loads with the game, not with the menu
import type { Difficulty } from '../bots';
import type { MenuPrefs, Settings } from '../ui';
import { EXTRAS, type TableLook } from '../ui/table/view';

const SAVE_KEY = 'harborfall.save.v1';
const SETTINGS_KEY = 'harborfall.settings.v1';
const TUTORIAL_KEY = 'harborfall.tutorial.v1';
const MENU_KEY = 'harborfall.menu.v1';
/** Tables of the first version, with real pieces. They are only recognised, never opened. */
const TABLE_KEY = 'harborfall.table.v1';
const TABLE_LOOK_KEY = 'harborfall.table.view.v1';
const TABLE_SESSION_KEY = 'harborfall.table.v2';
/** The players' own rules: kept for every table, and never cleared with one. */
const TABLE_NOTES_KEY = 'harborfall.table.notes.v1';
const X_TUTORIAL_KEY = 'harborfall.tutorial.expansion.v1';
const SEA_TUTORIAL_KEY = 'harborfall.tutorial.sea.v1';

/** Per-seat choices that are not part of the engine state. Seat 0 is the human (its entry is unused). */
export interface GameConfig {
  readonly levels: readonly [Difficulty, Difficulty, Difficulty, Difficulty];
}

export const DEFAULT_CONFIG: GameConfig = {
  levels: ['normal', 'normal', 'normal', 'normal'],
};

export interface SaveFile {
  /**
   * v1 saves (no `mode`) are always base games; v2 stores the mode; v3 adds `config`; v4 adds `map`
   * (the seafaring module). Older files have no map, so they migrate to the module being off.
   */
  readonly v: 1 | 2 | 3 | 4;
  /** Present only for seafaring games. */
  readonly map?: string;
  readonly config?: GameConfig;
  readonly seed: number;
  readonly mode?: GameMode;
  /** Every action applied since `createGame({seed})`. */
  readonly actions: readonly Action[];
  /** Redundant on purpose: lets us detect a corrupt or tampered save. */
  readonly state: GameState;
  readonly hash: string;
}

export interface Restored {
  readonly seed: number;
  readonly config: GameConfig;
  readonly state: GameState;
  readonly actions: Action[];
  readonly events: GameEvent[][];
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false; // private mode or quota: the game still plays, it just cannot resume
  }
}

export function saveGame(
  seed: number,
  actions: readonly Action[],
  state: GameState,
  config: GameConfig,
): void {
  const file: SaveFile = {
    v: 4,
    config,
    seed,
    mode: state.mode ?? 'base',
    ...(state.board.map === undefined ? {} : { map: state.board.map }),
    actions,
    state,
    hash: hashState(state),
  };
  write(SAVE_KEY, JSON.stringify(file));
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* nothing to clear */
  }
}

/** Forgets every stored table, of either version. */
export function clearTable(): void {
  try {
    localStorage.removeItem(TABLE_KEY);
    localStorage.removeItem(TABLE_SESSION_KEY);
  } catch {
    /* nothing to clear */
  }
}

/**
 * The table that waits on this device. `problem` says that what is stored cannot be opened: the
 * person is offered a new table.
 */
export function loadTableSession(): {
  readonly session: TableSession | null;
  readonly problem: 'old' | 'damaged' | null;
} {
  const raw = read(TABLE_SESSION_KEY);
  if (raw === null) return { session: null, problem: read(TABLE_KEY) === null ? null : 'old' };
  const r = parseTableSession(raw);
  return r.ok ? { session: r.session, problem: null } : { session: null, problem: r.reason };
}

/** False when the device could not store it. */
export const saveTableSession = (t: TableSession): boolean =>
  write(TABLE_SESSION_KEY, tableSessionToText(t));

export const loadTableNotes = (): string => read(TABLE_NOTES_KEY) ?? '';
export const saveTableNotes = (text: string): boolean => write(TABLE_NOTES_KEY, text);

/** How this device shows a table; it stays for every table played on it. */
export function loadTableLook(): TableLook {
  try {
    const l = JSON.parse(read(TABLE_LOOK_KEY) ?? 'null') as Partial<TableLook> | null;
    const hidden: readonly unknown[] = Array.isArray(l?.hidden) ? l.hidden : [];
    return { around: l?.around === true, hidden: EXTRAS.filter((x) => hidden.includes(x)) };
  } catch {
    return { around: false, hidden: [] };
  }
}

export const saveTableLook = (l: TableLook): void => void write(TABLE_LOOK_KEY, JSON.stringify(l));

/** Accepts only a well-formed config; anything else (old saves, edits) falls back to Normal. */
function parseConfig(raw: unknown): GameConfig {
  const l = (raw as Partial<GameConfig> | undefined)?.levels;
  const ok = (x: unknown): boolean => x === 'easy' || x === 'normal' || x === 'hard';
  if (!Array.isArray(l) || l.length !== 4 || !l.every(ok)) return DEFAULT_CONFIG;
  return { levels: l as unknown as GameConfig['levels'] };
}

/**
 * Rebuilds a game by replaying the action log from the seed, and accepts it only when
 * the result hashes identically to the saved state.
 */
export function replay(
  seed: number,
  actions: readonly Action[],
  mode: GameMode = 'base',
  config: GameConfig = DEFAULT_CONFIG,
  map?: string,
): Restored | null {
  let state = createGame({ seed, mode, ...(map === undefined ? {} : { map }) });
  const events: GameEvent[][] = [];
  for (const a of actions) {
    const r = applyAction(state, a);
    if (!r.ok) return null;
    state = r.state;
    events.push([...r.events]);
  }
  return { seed, config, state, actions: [...actions], events };
}

export function loadGame(): { restored: Restored | null; present: boolean } {
  const raw = read(SAVE_KEY);
  if (raw === null) return { restored: null, present: false };
  try {
    const f = JSON.parse(raw) as Partial<SaveFile>;
    if (
      (f.v !== 1 && f.v !== 2 && f.v !== 3 && f.v !== 4) ||
      (f.map !== undefined && typeof f.map !== 'string') ||
      typeof f.seed !== 'number' ||
      !Array.isArray(f.actions) ||
      !f.state
    ) {
      return { restored: null, present: true };
    }
    const r = replay(
      f.seed,
      f.actions as Action[],
      f.v !== 1 && f.mode === 'expansion' ? 'expansion' : 'base',
      f.v === 3 || f.v === 4 ? parseConfig(f.config) : DEFAULT_CONFIG,
      f.v === 4 ? f.map : undefined,
    );
    if (r === null || hashState(r.state) !== f.hash || hashState(f.state) !== f.hash) {
      return { restored: null, present: true };
    }
    return { restored: r, present: true };
  } catch {
    return { restored: null, present: true };
  }
}

const DEFAULT_SETTINGS: Settings = {
  speed: 'normal',
  skip: false,
  sound: true,
  volume: 70,
  sea: true,
};

export function loadSettings(): Settings {
  try {
    const s = JSON.parse(read(SETTINGS_KEY) ?? 'null') as Partial<Settings> | null;
    return {
      speed: s?.speed === 'fast' ? 'fast' : 'normal',
      skip: s?.skip === true,
      sound: s?.sound !== false,
      volume:
        typeof s?.volume === 'number' && s.volume >= 0 && s.volume <= 100
          ? s.volume
          : DEFAULT_SETTINGS.volume,
      sea: s?.sea !== false,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export const saveSettings = (s: Settings): void => void write(SETTINGS_KEY, JSON.stringify(s));
export const tutorialSeen = (): boolean => read(TUTORIAL_KEY) === '1';
export const markTutorialSeen = (): void => void write(TUTORIAL_KEY, '1');

export const expansionTutorialSeen = (): boolean => read(X_TUTORIAL_KEY) === '1';
export const markExpansionTutorialSeen = (): void => void write(X_TUTORIAL_KEY, '1');

export const seaTutorialSeen = (): boolean => read(SEA_TUTORIAL_KEY) === '1';
export const markSeaTutorialSeen = (): void => void write(SEA_TUTORIAL_KEY, '1');

const DEFAULT_PREFS: MenuPrefs = { mode: 'base', levels: ['normal', 'normal', 'normal'] };

/** The menu's last choices; anything unreadable falls back to the defaults. */
export function loadMenuPrefs(): MenuPrefs {
  try {
    const p = JSON.parse(read(MENU_KEY) ?? 'null') as Partial<MenuPrefs> | null;
    const ok = (x: unknown): x is 'easy' | 'normal' | 'hard' =>
      x === 'easy' || x === 'normal' || x === 'hard';
    const levels = Array.isArray(p?.levels) && p.levels.length === 3 && p.levels.every(ok);
    return {
      mode: p?.mode === 'expansion' ? 'expansion' : 'base',
      levels: levels ? (p.levels as MenuPrefs['levels']) : DEFAULT_PREFS.levels,
      ...(typeof p?.map === 'string' && Object.hasOwn(SEA_MAPS, p.map) ? { map: p.map } : {}),
      ...(p?.play === 'table' || p?.play === 'bots' ? { play: p.play } : {}),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export const saveMenuPrefs = (p: MenuPrefs): void => void write(MENU_KEY, JSON.stringify(p));
