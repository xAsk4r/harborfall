import { fail, type StepResult } from '../core';
import type { Action, GameState } from '../types';
import {
  academyPick,
  discardExpansion,
  pillageChoice,
  relocateKnight,
  stealExpansion,
} from './choices';
import { rollExpansion } from './dice';
import { buildRampart, exchange, improve } from './improvements';
import { activateKnight, buildKnight, chaseRobber, moveKnight, promoteKnight } from './knights';
import { X, withExp } from './util';

export * from './types';
export { createExpansion } from './setup';
export { expansionLegal } from './legal';
export { expansionInvariants, recountVpExpansion } from './invariants';
export { choiceActor } from './choices';
export { isExpansion, modeOf, knightAt, cardCount, handLimit, X } from './util';
export { raiderStrength, contributions, pillageable, resolveAttack } from './raiders';

/**
 * Expansion overrides and new actions. Returns undefined when the base reducer handles the
 * action unchanged (the caller then falls through).
 */
export function dispatchExpansion(s: GameState, a: Action): StepResult | undefined {
  switch (a.type) {
    case 'buy_dev_card':
    case 'play_knight':
    case 'play_road_building':
    case 'play_year_of_plenty':
    case 'play_monopoly':
      return fail('DEV_CARD_RULE', 'there are no development cards in expansion mode');
    case 'roll_dice':
      return rollExpansion(s, a);
    case 'discard':
      return discardExpansion(s, a);
    case 'steal':
      return stealExpansion(s, a);
    case 'improve':
      return improve(s, a);
    case 'build_knight':
      return buildKnight(s, a);
    case 'activate_knight':
      return activateKnight(s, a);
    case 'promote_knight':
      return promoteKnight(s, a);
    case 'move_knight':
      return moveKnight(s, a);
    case 'chase_robber':
      return chaseRobber(s, a);
    case 'build_rampart':
      return buildRampart(s, a);
    case 'exchange':
      return exchange(s, a);
    case 'pillage_city':
      return pillageChoice(s, a);
    case 'academy_pick':
      return academyPick(s, a);
    case 'relocate_knight':
      return relocateKnight(s, a);
    default:
      return undefined;
  }
}

/** Knight flags last one turn. */
export function afterEndTurn(s: GameState): GameState {
  return withExp(s, {
    knights: X(s).knights.map((k) => ({ ...k, locked: false, promoted: false })),
  });
}

/** Expansion actions are rejected in base games. */
export function rejectInBase(a: Action): StepResult | undefined {
  switch (a.type) {
    case 'improve':
    case 'build_knight':
    case 'activate_knight':
    case 'promote_knight':
    case 'move_knight':
    case 'chase_robber':
    case 'build_rampart':
    case 'exchange':
    case 'pillage_city':
    case 'academy_pick':
    case 'relocate_knight':
      return fail('WRONG_PHASE', 'that action exists only in expansion mode');
    default:
      return undefined;
  }
}
