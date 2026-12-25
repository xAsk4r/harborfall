/**
 * A table around one device: names, the game, undo back to the last roll, and the log. The log
 * lives here and not in GameState, so undo restores the very same state.
 */
import { parseAction } from '../actions';
import { hashState } from '../hash';
import { checkInvariants } from '../invariants';
import { applyAction } from '../reducer';
import { createGame } from '../state';
import type { Action, ActionError, GameEvent, GameMode, GameState } from '../types';
import { topologyFor } from '../topology';
import { TABLE_LAYOUTS } from './maps';
import type { TableOptions } from './types';

export type TableLogEntry =
  | {
      readonly kind: 'action';
      readonly turn: number;
      readonly action: Action;
      readonly events: readonly GameEvent[];
    }
  | { readonly kind: 'undo'; readonly turn: number; readonly action: Action };

export interface TableSession {
  readonly v: 2;
  /** One name per seat. */
  readonly names: readonly string[];
  readonly state: GameState;
  /** The state right after the last roll, or the start of the table before any roll. */
  readonly from: GameState;
  /** What was done since `from`: undo replays all but the last. */
  readonly steps: readonly Action[];
  readonly log: readonly TableLogEntry[];
}

export type TableStep =
  | { readonly ok: true; readonly session: TableSession; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly error: ActionError };

export function startTable(
  options: Omit<TableOptions, 'seats'> & {
    readonly seed: number;
    readonly mode?: GameMode;
    readonly names: readonly string[];
  },
): TableSession {
  const { seed, mode, names, ...shape } = options;
  const table = { ...shape, seats: names.length };
  const state = createGame({ seed, ...(mode === undefined ? {} : { mode }), table });
  return { v: 2, names: [...names], state, from: state, steps: [], log: [] };
}

export function stepTable(t: TableSession, given: Action): TableStep {
  // the parsed action is kept: whatever else the object carried would not survive saving
  const parsed = parseAction(given, topologyFor(t.state.board), t.state.players.length);
  if (!parsed.ok) return parsed;
  const { action } = parsed;
  const r = applyAction(t.state, action);
  if (!r.ok) return r;
  const entry = { kind: 'action' as const, turn: t.state.turnNumber, action, events: r.events };
  // dice cannot be unseen: a roll, by hand or by Fate Weaver, is as far as undo goes
  const rolled = r.events.some((e) => e.type === 'dice_rolled');
  return {
    ok: true,
    events: r.events,
    session: {
      ...t,
      state: r.state,
      from: rolled ? r.state : t.from,
      steps: rolled ? [] : [...t.steps, action],
      log: [...t.log, entry],
    },
  };
}

export const canUndo = (t: TableSession): boolean => t.steps.length > 0;

function replay(from: GameState, steps: readonly Action[]): GameState {
  return steps.reduce((s, a) => {
    const r = applyAction(s, a);
    if (!r.ok) throw new Error(`replay refused ${a.type}: ${r.error.message}`);
    return r.state;
  }, from);
}

/** Takes back the last step; null when the last roll is reached. */
export function undoTable(t: TableSession): TableSession | null {
  const action = t.steps[t.steps.length - 1];
  if (action === undefined) return null;
  const steps = t.steps.slice(0, -1);
  return {
    ...t,
    state: replay(t.from, steps),
    steps,
    log: [...t.log, { kind: 'undo', turn: t.state.turnNumber, action }],
  };
}

export const tableSessionToText = (t: TableSession): string =>
  JSON.stringify({ ...t, hash: hashState(t) });

export type ParsedTable =
  | { readonly ok: true; readonly session: TableSession }
  /** `old`: a table of another version. Both mean: offer a new table. */
  | { readonly ok: false; readonly reason: 'old' | 'damaged' };

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

/** An unknown layout id would silently be read as the small island. */
const knownBoard = ({ board }: GameState): boolean =>
  (board.map === undefined || Object.hasOwn(TABLE_LAYOUTS, board.map)) &&
  board.hexes.length === topologyFor(board).hexes.length;

/** Reads a stored session. Never throws: whatever cannot be trusted is reported, not opened. */
export function parseTableSession(text: string): ParsedTable {
  try {
    const raw: unknown = JSON.parse(text);
    if (!isRecord(raw)) return { ok: false, reason: 'damaged' };
    // the first tables had no version number, only their seats
    if (raw['v'] !== 2)
      return { ok: false, reason: 'v' in raw || 'seats' in raw ? 'old' : 'damaged' };
    const { hash, ...rest } = raw;
    const t = rest as unknown as TableSession; // trusted only once the hash and the replay agree
    const good =
      hashState(t) === hash &&
      Array.isArray(t.log) &&
      t.state.table !== undefined &&
      knownBoard(t.state) &&
      t.names.length === t.state.players.length &&
      checkInvariants(t.state).length === 0 &&
      hashState(replay(t.from, t.steps)) === hashState(t.state);
    return good ? { ok: true, session: t } : { ok: false, reason: 'damaged' };
  } catch {
    return { ok: false, reason: 'damaged' };
  }
}
