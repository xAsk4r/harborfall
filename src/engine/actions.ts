import { EDGE_COUNT, HEX_COUNT, VERTEX_COUNT } from './topology';
import {
  RESOURCES,
  type Action,
  type ActionError,
  type Hand,
  type PlayerId,
  type Resource,
} from './types';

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

const isResource = (x: unknown): x is Resource =>
  typeof x === 'string' && (RESOURCES as readonly string[]).includes(x);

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
    case 'build_road': {
      const edge = raw['edge'];
      if (!isIntIn(edge, EDGE_COUNT)) return bad('edge out of range');
      return { ok: true, action: { type: 'build_road', player, edge } };
    }
    case 'build_settlement':
    case 'build_city': {
      const vertex = raw['vertex'];
      if (!isIntIn(vertex, VERTEX_COUNT)) return bad('vertex out of range');
      return { ok: true, action: { type: raw['type'], player, vertex } };
    }
    case 'bank_trade': {
      const { give, receive } = raw;
      if (!isResource(give) || !isResource(receive)) return bad('give/receive must be resources');
      return { ok: true, action: { type: 'bank_trade', player, give, receive } };
    }
    case 'buy_dev_card':
    case 'play_knight':
    case 'play_road_building':
    case 'accept_trade':
    case 'reject_trade':
    case 'cancel_trade':
      return { ok: true, action: { type: raw['type'], player } };
    case 'play_year_of_plenty': {
      const r = raw['resources'];
      if (!Array.isArray(r) || r.length !== 2 || !isResource(r[0]) || !isResource(r[1]))
        return bad('resources must be two resources');
      return { ok: true, action: { type: 'play_year_of_plenty', player, resources: [r[0], r[1]] } };
    }
    case 'play_monopoly': {
      const resource = raw['resource'];
      if (!isResource(resource)) return bad('resource expected');
      return { ok: true, action: { type: 'play_monopoly', player, resource } };
    }
    case 'propose_trade':
    case 'counter_trade': {
      const give = parseHand(raw['give']);
      const want = parseHand(raw['want']);
      if (give === null || want === null) return bad('give/want must be hands');
      return { ok: true, action: { type: raw['type'], player, give, want } };
    }
    case 'confirm_trade': {
      const partner = raw['partner'];
      if (!isPlayer(partner)) return bad('partner must be an integer 0-3');
      return { ok: true, action: { type: 'confirm_trade', player, partner } };
    }
    default:
      return bad('unknown action type');
  }
}
