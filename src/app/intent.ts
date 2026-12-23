import type { Action, BoonId, CommodityHand, Hand, PlayerId } from '../engine';

/**
 * Step-by-step choosing among legal actions. No rules here: every option offered is a
 * prefix of some action in the legal list, so nothing illegal can ever be chosen.
 */
export type Step =
  | { readonly kind: 'vertex' | 'edge' | 'hex'; readonly id: number }
  | { readonly kind: 'opt'; readonly key: string };

/** The button (or prompt) an action is reached from; null for actions with their own UI. */
export type IntentId =
  | 'improve'
  | 'knight_build'
  | 'knight_activate'
  | 'knight_promote'
  | 'knight_move'
  | 'knight_chase'
  | 'rampart'
  | 'exchange'
  | 'discard_boon'
  | 'prompt'
  | 'move_ship'
  | 'blockade'
  | `boon:${BoonId}`;

const PROMPTS = new Set<Action['type']>([
  'pillage_city',
  'academy_pick',
  'relocate_knight',
  'draw_boon',
  'give_cards',
  'take_cards',
  'take_boon',
  'surrender_knight',
  'place_capital',
  'pick_gold',
]);

/** `sea`: in the seafaring module a robber move is one half of the robber-or-pirate question. */
export function intentOf(a: Action, phase: string, sea = false): IntentId | null {
  if (PROMPTS.has(a.type)) return 'prompt';
  switch (a.type) {
    case 'improve':
      return 'improve';
    case 'build_knight':
      return 'knight_build';
    case 'activate_knight':
      return 'knight_activate';
    case 'promote_knight':
      return 'knight_promote';
    case 'move_knight':
      return 'knight_move';
    case 'chase_robber':
    case 'chase_pirate':
      return 'knight_chase';
    case 'move_ship':
      return 'move_ship';
    case 'move_robber':
      return sea ? 'blockade' : null;
    case 'move_pirate':
      return 'blockade';
    case 'build_rampart':
      return 'rampart';
    case 'exchange':
      return 'exchange';
    case 'discard_boon':
      // off-turn the 5th card must go at once: that is a prompt
      return phase === 'exp_choice' ? 'prompt' : 'discard_boon';
    case 'play_boon':
      return `boon:${a.card}`;
    default:
      return null;
  }
}

/** A hand of resources and commodities as one option key (only counts above zero). */
export function handKey(cards: Hand, com: CommodityHand | undefined): string {
  const parts = [...Object.entries(cards), ...Object.entries(com ?? {})]
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${k}${n}`);
  return `hand:${parts.join(',')}`;
}

const isCommodity = (k: string): boolean => k === 'fabric' || k === 'ingot' || k === 'scroll';

const v = (id: number): Step => ({ kind: 'vertex', id });
const edge = (id: number): Step => ({ kind: 'edge', id });
const hex = (id: number): Step => ({ kind: 'hex', id });
const opt = (key: string): Step => ({ kind: 'opt', key });

export function stepsOf(a: Action): Step[] {
  switch (a.type) {
    case 'improve':
      return [opt(`track:${a.track}`)];
    case 'build_knight':
    case 'activate_knight':
    case 'promote_knight':
    case 'build_rampart':
    case 'pillage_city':
    case 'relocate_knight':
    case 'surrender_knight':
    case 'place_capital':
      return [v(a.vertex)];
    case 'move_knight':
      return [v(a.from), v(a.to)];
    // robber hexes are land and pirate hexes are sea, so the hex alone tells which one moves
    case 'chase_robber':
    case 'chase_pirate':
      return [v(a.from), hex(a.hex)];
    case 'move_ship':
      return [edge(a.from), edge(a.to)];
    case 'move_robber':
      return [opt('piece:robber'), hex(a.hex)];
    case 'move_pirate':
      return [opt('piece:pirate'), hex(a.hex)];
    case 'pick_gold':
      return [opt(`res:${a.resource}`)];
    case 'exchange':
      return [opt(`give:${a.give}`), opt(`get:${a.receive}`)];
    case 'academy_pick':
      return [opt(`res:${a.resource}`)];
    case 'draw_boon':
      return [opt(`track:${a.track}`)];
    case 'discard_boon':
    case 'take_boon':
      return [opt(`card:${a.card}`)];
    case 'give_cards':
    case 'take_cards':
      return [opt(handKey(a.cards, a.commodities))];
    case 'play_boon':
      switch (a.card) {
        case 'fate_weaver':
          return [opt(`die:${a.dice[0]}`), opt(`die:${a.dice[1]}`)];
        case 'mason_guild':
        case 'healers_hall':
        case 'palace_plot':
          return [v(a.vertex)];
        case 'star_chart':
          return a.hexes.map((id) => ({ kind: 'hex' as const, id }));
        case 'forge_master':
          return a.vertices.map(v);
        case 'dock_levy':
          return a.offers.map((r) => opt(`res:${r}`));
        case 'harvest_claim':
          return [opt(`res:${a.resource}`)];
        case 'guild_claim':
          return [opt(`com:${a.commodity}`)];
        case 'trade_winds':
          return [opt(isCommodity(a.kind) ? `com:${a.kind}` : `res:${a.kind}`)];
        case 'grand_broker':
        case 'informant':
        case 'turncoat':
          return [opt(`player:${a.target}`)];
        case 'caravan':
        case 'tax_collector':
          return [{ kind: 'hex', id: a.hex }];
        case 'envoy':
          return [{ kind: 'edge', id: a.edge }];
        default:
          return [];
      }
    default:
      return [];
  }
}

export const stepKey = (s: Step): string => (s.kind === 'opt' ? s.key : `${s.kind}:${s.id}`);

export interface Narrowed {
  /** Exactly one action left whose steps are all chosen: commit it. */
  readonly done: Action | null;
  /** Distinct next steps among the remaining actions. */
  readonly next: readonly Step[];
  /** Some remaining action is already complete while others go on (offer a "done" button). */
  readonly finish: Action | null;
}

/** Narrows `candidates` by the steps chosen so far. */
export function narrow(candidates: readonly Action[], chosen: readonly Step[]): Narrowed {
  const depth = chosen.length;
  const keys = chosen.map(stepKey);
  const left = candidates.filter((a) => {
    const s = stepsOf(a);
    return s.length >= depth && keys.every((k, i) => stepKey(s[i] as Step) === k);
  });
  const complete = left.filter((a) => stepsOf(a).length === depth);
  const longer = left.filter((a) => stepsOf(a).length > depth);
  if (longer.length === 0) return { done: complete[0] ?? null, next: [], finish: null };
  const seen = new Map<string, Step>();
  for (const a of longer) {
    const s = stepsOf(a)[depth] as Step;
    seen.set(stepKey(s), s);
  }
  // a single remaining action needs no more questions
  if (left.length === 1) return { done: left[0] as Action, next: [], finish: null };
  return { done: null, next: [...seen.values()], finish: complete[0] ?? null };
}

/** Board moves whose last pick is always the player's, even when only one spot is left. */
const PICK_ALL = new Set<Action['type']>(['move_ship', 'move_robber', 'move_pirate']);

/**
 * `narrow`, except that it never acts for the player: a lone action still shows its first target,
 * and a move still asks for its destination.
 */
export function nextSteps(candidates: readonly Action[], chosen: readonly Step[]): Narrowed {
  const n = narrow(candidates, chosen);
  if (n.done === null) return n;
  const step = stepsOf(n.done)[chosen.length];
  if (step === undefined || (chosen.length > 0 && !PICK_ALL.has(n.done.type))) return n;
  return { done: null, next: [step], finish: null };
}

/**
 * A counter replaces the offer and drops the other answers. Between bots that silently undid the
 * human's acceptance, so bots only counter the human's own offers.
 */
export function keepOffer(a: Action, proposer: PlayerId, human: PlayerId | null): Action {
  return a.type === 'counter_trade' && proposer !== human
    ? { type: 'reject_trade', player: a.player }
    : a;
}
