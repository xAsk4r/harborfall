import { fail, type StepResult } from '../core';
import type { Action, GameState } from '../types';
import { playBoon } from './cards';
import {
  academyPick,
  discardBoon,
  discardExpansion,
  drawBoonChoice,
  giveCards,
  pillageChoice,
  relocateKnight,
  stealExpansion,
  surrenderKnight,
  takeBoon,
  takeCards,
} from './choices';
import { boonsOf } from './deck';
import { rollExpansion } from './dice';
import { buildRampart, exchange, improve, placeCapital } from './improvements';
import { BOON_HAND_LIMIT } from './progressCards';
import { activateKnight, buildKnight, chaseRobber, moveKnight, promoteKnight } from './knights';
import { X, withExp } from './util';

export * from './types';
export { BOONS, BOON_HAND_LIMIT, type BoonId, type BoonDef } from './progressCards';
export { createExpansion } from './setup';
export { expansionLegal } from './legal';
export { expansionInvariants, recountVpExpansion } from './invariants';
export { choiceActor } from './choices';
export { exchangeRatio, improveCost } from './improvements';
export { deckOf } from './deck';
export { isExpansion, modeOf, knightAt, cardCount, handLimit, isCommodity, X } from './util';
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
    case 'play_boon':
      return playBoon(s, a);
    case 'draw_boon':
      return drawBoonChoice(s, a);
    case 'discard_boon':
      return discardBoon(s, a);
    case 'give_cards':
      return giveCards(s, a);
    case 'take_cards':
      return takeCards(s, a);
    case 'take_boon':
      return takeBoon(s, a);
    case 'surrender_knight':
      return surrenderKnight(s, a);
    case 'place_capital':
      return placeCapital(s, a);
    case 'end_turn':
      // the base reducer ends the turn once the progress hand is within the limit
      return s.phase === 'main' &&
        a.player === s.current &&
        boonsOf(s, a.player).length > BOON_HAND_LIMIT
        ? fail('EXPANSION_RULE', `play or discard down to ${BOON_HAND_LIMIT} progress cards first`)
        : undefined;
    default:
      return undefined;
  }
}

/** Knight flags and card effects last one turn. */
export function afterEndTurn(s: GameState): GameState {
  return withExp(s, {
    knights: X(s).knights.map((k) => ({ ...k, locked: false, promoted: false })),
    turnFx: { discount: false, winds: [] },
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
    case 'play_boon':
    case 'draw_boon':
    case 'discard_boon':
    case 'give_cards':
    case 'take_cards':
    case 'take_boon':
    case 'surrender_knight':
    case 'place_capital':
      return fail('WRONG_PHASE', 'that action exists only in expansion mode');
    default:
      return undefined;
  }
}
