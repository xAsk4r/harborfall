import type { Track } from './types';

/**
 * Progress-card ("boon") decks: data only, no logic (SPEC 12).
 * Counts and timings checked against the published rulebook (mechanics only).
 * Names and card text live in src/ui/i18n under `boon.<id>.name` / `boon.<id>.text`.
 *
 * timing: 'before_roll' = only in the owner's turn before rolling;
 *         'after_roll'  = only in the owner's turn after the roll is resolved;
 *         'on_draw'     = victory point, revealed when drawn (never held, not stealable).
 */
export type BoonTiming = 'before_roll' | 'after_roll' | 'on_draw';

export interface BoonDef {
  readonly id: string;
  /** Deck = the improvement track whose seal draws it. */
  readonly deck: Track;
  readonly count: number;
  readonly timing: BoonTiming;
  readonly vp: 0 | 1;
}

export const BOONS = [
  // academy deck (18)
  { id: 'fate_weaver', deck: 'academy', count: 2, timing: 'before_roll', vp: 0 },
  { id: 'scaffold', deck: 'academy', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'mason_guild', deck: 'academy', count: 1, timing: 'after_roll', vp: 0 },
  { id: 'star_chart', deck: 'academy', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'canal_works', deck: 'academy', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'healers_hall', deck: 'academy', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'deep_shaft', deck: 'academy', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'great_codex', deck: 'academy', count: 1, timing: 'on_draw', vp: 1 },
  { id: 'paved_way', deck: 'academy', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'forge_master', deck: 'academy', count: 2, timing: 'after_roll', vp: 0 },
  // commerce deck (18)
  { id: 'dock_levy', deck: 'commerce', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'grand_broker', deck: 'commerce', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'caravan', deck: 'commerce', count: 6, timing: 'after_roll', vp: 0 },
  { id: 'trade_winds', deck: 'commerce', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'harvest_claim', deck: 'commerce', count: 4, timing: 'after_roll', vp: 0 },
  { id: 'guild_claim', deck: 'commerce', count: 2, timing: 'after_roll', vp: 0 },
  // council deck (18)
  { id: 'tax_collector', deck: 'council', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'royal_charter', deck: 'council', count: 1, timing: 'on_draw', vp: 1 },
  { id: 'turncoat', deck: 'council', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'envoy', deck: 'council', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'palace_plot', deck: 'council', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'agitator', deck: 'council', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'informant', deck: 'council', count: 3, timing: 'after_roll', vp: 0 },
  { id: 'rally', deck: 'council', count: 2, timing: 'after_roll', vp: 0 },
  { id: 'royal_feast', deck: 'council', count: 2, timing: 'after_roll', vp: 0 },
] as const satisfies readonly BoonDef[];

export type BoonId = (typeof BOONS)[number]['id'];

/** Progress cards a player may hold; VP cards do not count. */
export const BOON_HAND_LIMIT = 4;
