import {
  applyAction,
  createGame,
  hashState,
  type Action,
  type GameEvent,
  type GameMode,
  type GameState,
} from '../engine';
import type { Settings } from '../ui';

const SAVE_KEY = 'harborfall.save.v1';
const SETTINGS_KEY = 'harborfall.settings.v1';
const TUTORIAL_KEY = 'harborfall.tutorial.v1';

export interface SaveFile {
  /** v1 saves (no `mode`) are always base games; v2 stores the mode. */
  readonly v: 1 | 2;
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

export function saveGame(seed: number, actions: readonly Action[], state: GameState): void {
  const file: SaveFile = {
    v: 2,
    seed,
    mode: state.mode ?? 'base',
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

/**
 * Rebuilds a game by replaying the action log from the seed, and accepts it only when
 * the result hashes identically to the saved state.
 */
export function replay(
  seed: number,
  actions: readonly Action[],
  mode: GameMode = 'base',
): Restored | null {
  let state = createGame({ seed, mode });
  const events: GameEvent[][] = [];
  for (const a of actions) {
    const r = applyAction(state, a);
    if (!r.ok) return null;
    state = r.state;
    events.push([...r.events]);
  }
  return { seed, state, actions: [...actions], events };
}

export function loadGame(): { restored: Restored | null; present: boolean } {
  const raw = read(SAVE_KEY);
  if (raw === null) return { restored: null, present: false };
  try {
    const f = JSON.parse(raw) as Partial<SaveFile>;
    if (
      (f.v !== 1 && f.v !== 2) ||
      typeof f.seed !== 'number' ||
      !Array.isArray(f.actions) ||
      !f.state
    ) {
      return { restored: null, present: true };
    }
    const r = replay(
      f.seed,
      f.actions as Action[],
      f.v === 2 && f.mode === 'expansion' ? 'expansion' : 'base',
    );
    if (r === null || hashState(r.state) !== f.hash || hashState(f.state) !== f.hash) {
      return { restored: null, present: true };
    }
    return { restored: r, present: true };
  } catch {
    return { restored: null, present: true };
  }
}

const DEFAULT_SETTINGS: Settings = { speed: 'normal', skip: false };

export function loadSettings(): Settings {
  try {
    const s = JSON.parse(read(SETTINGS_KEY) ?? 'null') as Partial<Settings> | null;
    return {
      speed: s?.speed === 'fast' ? 'fast' : 'normal',
      skip: s?.skip === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export const saveSettings = (s: Settings): void => void write(SETTINGS_KEY, JSON.stringify(s));
export const tutorialSeen = (): boolean => read(TUTORIAL_KEY) === '1';
export const markTutorialSeen = (): void => void write(TUTORIAL_KEY, '1');
