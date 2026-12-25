import {
  COMMODITIES,
  TRACKS,
  type Card,
  type Commodity,
  type CommodityHand,
  type Track,
} from './expansion/types';
import { PLAYER_COUNT } from './state';
import { parseFix } from './table/correct';
import { MAX_ADDED_POINTS, isHandCard } from './table/types';
import { TOPOLOGY, type Topology } from './topology';
import { isBoonId } from './expansion/deck';
import {
  RESOURCES,
  type Action,
  type ActionError,
  type BoonPlay,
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

const isPlayer = (x: unknown, seats: number): x is PlayerId => isIntIn(x, seats);

const isTrack = (x: unknown): x is Track =>
  typeof x === 'string' && (TRACKS as readonly string[]).includes(x);

const isCard = (x: unknown): x is Card =>
  isResource(x) || (typeof x === 'string' && (COMMODITIES as readonly string[]).includes(x));

function parseCommodities(x: unknown): CommodityHand | null {
  if (!isRecord(x)) return null;
  const out: CommodityHand = { fabric: 0, ingot: 0, scroll: 0 };
  if (Object.keys(x).some((k) => !(COMMODITIES as readonly string[]).includes(k))) return null;
  for (const c of COMMODITIES as readonly Commodity[]) {
    const v = x[c] ?? 0;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return null;
    out[c] = v;
  }
  return out;
}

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

/** Validates untrusted input into a typed Action, for a board of `topo` and `seats` players. */
export function parseAction(
  raw: unknown,
  topo: Topology = TOPOLOGY,
  seats: number = PLAYER_COUNT,
): ParseResult {
  const size = { ...sizeOf(topo), seats };
  if (!isRecord(raw)) return bad('action must be an object');
  const player = raw['player'];
  if (!isPlayer(player, seats)) return bad(`player must be an integer 0-${seats - 1}`);
  switch (raw['type']) {
    case 'place_setup_settlement': {
      const vertex = raw['vertex'];
      if (!isIntIn(vertex, size.vertex)) return bad('vertex out of range');
      return { ok: true, action: { type: 'place_setup_settlement', player, vertex } };
    }
    case 'place_setup_road': {
      const edge = raw['edge'];
      if (!isIntIn(edge, size.edge)) return bad('edge out of range');
      return { ok: true, action: { type: 'place_setup_road', player, edge } };
    }
    case 'roll_dice':
      return { ok: true, action: { type: 'roll_dice', player } };
    case 'end_turn':
      return { ok: true, action: { type: 'end_turn', player } };
    case 'discard': {
      const cards = parseHand(raw['cards']);
      if (cards === null) return bad('cards must be a hand of non-negative integers');
      if (raw['commodities'] === undefined)
        return { ok: true, action: { type: 'discard', player, cards } };
      const commodities = parseCommodities(raw['commodities']);
      if (commodities === null) return bad('commodities must be non-negative integers');
      return { ok: true, action: { type: 'discard', player, cards, commodities } };
    }
    case 'move_robber': {
      const hex = raw['hex'];
      if (!isIntIn(hex, size.hex)) return bad('hex out of range');
      return { ok: true, action: { type: 'move_robber', player, hex } };
    }
    case 'steal': {
      const victim = raw['victim'];
      if (!isPlayer(victim, seats)) return bad(`victim must be an integer 0-${seats - 1}`);
      return { ok: true, action: { type: 'steal', player, victim } };
    }
    case 'build_road': {
      const edge = raw['edge'];
      if (!isIntIn(edge, size.edge)) return bad('edge out of range');
      return { ok: true, action: { type: 'build_road', player, edge } };
    }
    case 'build_settlement':
    case 'build_city': {
      const vertex = raw['vertex'];
      if (!isIntIn(vertex, size.vertex)) return bad('vertex out of range');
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
      const extra: { giveCom?: CommodityHand; wantCom?: CommodityHand } = {};
      for (const key of ['giveCom', 'wantCom'] as const) {
        if (raw[key] === undefined) continue;
        const h = parseCommodities(raw[key]);
        if (h === null) return bad('commodities must be non-negative integers');
        if (COMMODITIES.some((c) => h[c as Commodity] > 0)) extra[key] = h;
      }
      return { ok: true, action: { type: raw['type'], player, give, want, ...extra } };
    }
    case 'confirm_trade': {
      const partner = raw['partner'];
      if (!isPlayer(partner, seats)) return bad(`partner must be an integer 0-${seats - 1}`);
      return { ok: true, action: { type: 'confirm_trade', player, partner } };
    }
    case 'improve': {
      const track = raw['track'];
      if (!isTrack(track)) return bad('unknown improvement track');
      return { ok: true, action: { type: 'improve', player, track } };
    }
    case 'build_knight':
    case 'activate_knight':
    case 'promote_knight':
    case 'build_rampart':
    case 'pillage_city':
    case 'relocate_knight': {
      const vertex = raw['vertex'];
      if (!isIntIn(vertex, size.vertex)) return bad('vertex out of range');
      return { ok: true, action: { type: raw['type'], player, vertex } };
    }
    case 'move_knight': {
      const { from, to } = raw;
      if (!isIntIn(from, size.vertex) || !isIntIn(to, size.vertex))
        return bad('vertex out of range');
      return { ok: true, action: { type: 'move_knight', player, from, to } };
    }
    case 'chase_robber': {
      const { from, hex } = raw;
      if (!isIntIn(from, size.vertex)) return bad('vertex out of range');
      if (!isIntIn(hex, size.hex)) return bad('hex out of range');
      return { ok: true, action: { type: 'chase_robber', player, from, hex } };
    }
    case 'exchange': {
      const { give, receive } = raw;
      if (!isCard(give) || !isCard(receive)) return bad('give/receive must be cards');
      return { ok: true, action: { type: 'exchange', player, give, receive } };
    }
    case 'academy_pick': {
      const resource = raw['resource'];
      if (!isResource(resource)) return bad('resource expected');
      return { ok: true, action: { type: 'academy_pick', player, resource } };
    }
    case 'play_boon': {
      const play = parseBoonPlay(raw, size);
      if (typeof play === 'string') return bad(play);
      return { ok: true, action: { type: 'play_boon', player, ...play } };
    }
    case 'draw_boon': {
      const track = raw['track'];
      if (!isTrack(track)) return bad('unknown deck');
      return { ok: true, action: { type: 'draw_boon', player, track } };
    }
    case 'discard_boon':
    case 'take_boon': {
      const card = raw['card'];
      if (!isBoonId(card)) return bad('unknown progress card');
      return raw['type'] === 'take_boon'
        ? { ok: true, action: { type: 'take_boon', player, card } }
        : { ok: true, action: { type: 'discard_boon', player, card } };
    }
    case 'give_cards':
    case 'take_cards': {
      const cards = parseHand(raw['cards']);
      const commodities = parseCommodities(raw['commodities']);
      if (cards === null || commodities === null) return bad('cards/commodities must be hands');
      return { ok: true, action: { type: raw['type'], player, cards, commodities } };
    }
    case 'surrender_knight':
    case 'place_capital': {
      const vertex = raw['vertex'];
      if (!isIntIn(vertex, size.vertex)) return bad('vertex out of range');
      return { ok: true, action: { type: raw['type'], player, vertex } };
    }
    case 'place_setup_ship':
    case 'build_ship': {
      const edge = raw['edge'];
      if (!isIntIn(edge, size.edge)) return bad('edge out of range');
      return { ok: true, action: { type: raw['type'], player, edge } };
    }
    case 'move_ship': {
      const { from, to } = raw;
      if (!isIntIn(from, size.edge) || !isIntIn(to, size.edge)) return bad('edge out of range');
      return { ok: true, action: { type: 'move_ship', player, from, to } };
    }
    case 'move_pirate': {
      const hex = raw['hex'];
      if (!isIntIn(hex, size.hex)) return bad('hex out of range');
      return { ok: true, action: { type: 'move_pirate', player, hex } };
    }
    case 'chase_pirate': {
      const { from, hex } = raw;
      if (!isIntIn(from, size.vertex)) return bad('vertex out of range');
      if (!isIntIn(hex, size.hex)) return bad('hex out of range');
      return { ok: true, action: { type: 'chase_pirate', player, from, hex } };
    }
    case 'pick_gold': {
      const resource = raw['resource'];
      if (!isResource(resource)) return bad('resource expected');
      return { ok: true, action: { type: 'pick_gold', player, resource } };
    }
    case 'add_points': {
      const amount = raw['amount'];
      if (typeof amount !== 'number' || !Number.isInteger(amount) || amount === 0)
        return bad('amount must be a whole number');
      if (Math.abs(amount) > MAX_ADDED_POINTS) return bad('too many points at once');
      return { ok: true, action: { type: 'add_points', player, amount } };
    }
    case 'correct': {
      const fix = parseFix(raw['fix'], size);
      if (typeof fix === 'string') return bad(fix);
      return { ok: true, action: { type: 'correct', player, fix } };
    }
    case 'declare_win':
      return { ok: true, action: { type: 'declare_win', player } };
    case 'play_by_hand': {
      const card = raw['card'];
      if (!isHandCard(card)) return bad('not a card for the hands only');
      return { ok: true, action: { type: 'play_by_hand', player, card } };
    }
    default:
      return bad('unknown action type');
  }
}

const isDie = (x: unknown): x is number => isIntIn(x, 7) && x >= 1;

const sizeOf = (t: Topology) => ({
  vertex: t.vertexPos.length,
  edge: t.edgeVertices.length,
  hex: t.hexes.length,
});

/** The card-specific part of a play_boon action, or an error message. */
function parseBoonPlay(
  raw: Record<string, unknown>,
  size: ReturnType<typeof sizeOf> & { readonly seats: number },
): BoonPlay | string {
  const card = raw['card'];
  if (!isBoonId(card)) return 'unknown progress card';
  switch (card) {
    case 'great_codex':
    case 'royal_charter':
      return 'victory-point cards are not played';
    case 'trade_winds': {
      const kind = raw['kind'];
      return isCard(kind) ? { card, kind } : 'kind must be a resource or commodity';
    }
    case 'fate_weaver': {
      const d = raw['dice'];
      if (!Array.isArray(d) || d.length !== 2 || !isDie(d[0]) || !isDie(d[1]))
        return 'dice must be two numbers 1-6';
      return { card, dice: [d[0], d[1]] };
    }
    case 'scaffold':
    case 'canal_works':
    case 'deep_shaft':
    case 'paved_way':
    case 'rally':
    case 'royal_feast':
    case 'agitator':
      return { card };
    case 'mason_guild':
    case 'healers_hall':
    case 'palace_plot': {
      const vertex = raw['vertex'];
      return isIntIn(vertex, size.vertex) ? { card, vertex } : 'vertex out of range';
    }
    case 'star_chart': {
      const h = raw['hexes'];
      if (
        !Array.isArray(h) ||
        h.length !== 2 ||
        !isIntIn(h[0], size.hex) ||
        !isIntIn(h[1], size.hex)
      )
        return 'hexes must be two hex indices';
      return { card, hexes: [h[0], h[1]] };
    }
    case 'forge_master': {
      const v = raw['vertices'];
      if (
        !Array.isArray(v) ||
        v.length < 1 ||
        v.length > 2 ||
        !v.every((x) => isIntIn(x, size.vertex))
      )
        return 'vertices must be one or two vertex indices';
      return { card, vertices: v as number[] };
    }
    case 'dock_levy': {
      const offers = raw['offers'];
      return Array.isArray(offers) && offers.length === size.seats - 1 && offers.every(isResource)
        ? { card, offers: offers as Resource[] }
        : 'one resource per opponent expected';
    }
    case 'harvest_claim': {
      const resource = raw['resource'];
      return isResource(resource) ? { card, resource } : 'resource expected';
    }
    case 'guild_claim': {
      const commodity = raw['commodity'];
      return isCard(commodity) && !isResource(commodity)
        ? { card, commodity }
        : 'commodity expected';
    }
    case 'grand_broker':
    case 'informant':
    case 'turncoat': {
      const target = raw['target'];
      return isPlayer(target, size.seats)
        ? { card, target }
        : `target must be an integer 0-${size.seats - 1}`;
    }
    case 'caravan':
    case 'tax_collector': {
      const hex = raw['hex'];
      return isIntIn(hex, size.hex) ? { card, hex } : 'hex out of range';
    }
    case 'envoy': {
      const edge = raw['edge'];
      return isIntIn(edge, size.edge) ? { card, edge } : 'edge out of range';
    }
  }
}
