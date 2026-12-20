import { EDGE_COUNT, HEX_COUNT, VERTEX_COUNT } from './topology';
import { RESOURCES, type Action, type ActionError, type Hand, type PlayerId } from './types';

export type ParseResult =
  | { readonly ok: true; readonly action: Action }
  | { readonly ok: false; readonly error: ActionError };

const bad = (message: string): ParseResult => ({
  ok: false,
  error: { code: 'INVALID_ACTION', message },
});

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

const isIntIn = (x: unknown, max: number): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < max;

const isPlayer = (x: unknown): x is PlayerId => isIntIn(x, 4);

function parseHand(x: unknown): Hand | null {
  if (!isRecord(x)) return null;
  const out: Hand = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
  for (const k of Object.keys(x)) {
    if (!(RESOURCES as readonly string[]).includes(k)) return null;
  }
  for (const r of RESOURCES) {
    const v = x[r];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return null;
    out[r] = v;
  }
  return out;
}

/** Validates untrusted input (e.g. from a network) into a typed Action. */
export function parseAction(raw: unknown): ParseResult {
  if (!isRecord(raw)) return bad('action must be an object');
  const player = raw['player'];
  if (!isPlayer(player)) return bad('player must be an integer 0-3');
  switch (raw['type']) {
    case 'place_setup_settlement': {
      const vertex = raw['vertex'];
      if (!isIntIn(vertex, VERTEX_COUNT)) return bad('vertex out of range');
      return { ok: true, action: { type: 'place_setup_settlement', player, vertex } };
    }
    case 'place_setup_road': {
      const edge = raw['edge'];
      if (!isIntIn(edge, EDGE_COUNT)) return bad('edge out of range');
      return { ok: true, action: { type: 'place_setup_road', player, edge } };
    }
    case 'roll_dice':
      return { ok: true, action: { type: 'roll_dice', player } };
    case 'end_turn':
      return { ok: true, action: { type: 'end_turn', player } };
    case 'discard': {
      const cards = parseHand(raw['cards']);
      if (cards === null) return bad('cards must be a hand of non-negative integers');
      return { ok: true, action: { type: 'discard', player, cards } };
    }
    case 'move_robber': {
      const hex = raw['hex'];
      if (!isIntIn(hex, HEX_COUNT)) return bad('hex out of range');
      return { ok: true, action: { type: 'move_robber', player, hex } };
    }
    case 'steal': {
      const victim = raw['victim'];
      if (!isPlayer(victim)) return bad('victim must be an integer 0-3');
      return { ok: true, action: { type: 'steal', player, victim } };
    }
    default:
      return bad('unknown action type');
  }
}
