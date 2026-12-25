/** The actions that exist only at a table, and the ones a table leaves to the hands. */
import { changePhase, fail, type StepResult } from '../core';
import { touchesMine } from '../expansion/cards';
import { setAt, turnOrder, victoryPoints, victoryTarget } from '../state';
import type { Action, ActionType, GameEvent, GameState, PlayerId, Terrain } from '../types';
import { correct } from './correct';
import type { HandCard, TableState } from './types';

type Of<T extends ActionType> = Extract<Action, { type: T }>;

/** These need cards the device cannot see. */
const IN_HANDS: ReadonlySet<ActionType> = new Set<ActionType>([
  'buy_dev_card',
  'play_year_of_plenty',
  'play_monopoly',
  'bank_trade',
  'exchange',
  'propose_trade',
  'accept_trade',
  'reject_trade',
  'counter_trade',
  'confirm_trade',
  'cancel_trade',
  'discard',
  'steal',
  'pick_gold',
  'academy_pick',
  'draw_boon',
  'discard_boon',
  'give_cards',
  'take_cards',
  'take_boon',
]);

/** Undefined when the usual rules handle the action. */
export function dispatchTable(s: GameState, a: Action): StepResult | undefined {
  switch (a.type) {
    case 'add_points':
    case 'correct':
    case 'declare_win':
    case 'play_by_hand':
      break;
    default:
      return s.table !== undefined && IN_HANDS.has(a.type)
        ? fail('CARDS_OUTSIDE', 'the cards are real: do this by hand')
        : undefined;
  }
  if (s.table === undefined) return fail('WRONG_PHASE', 'that action exists only at a table');
  switch (a.type) {
    case 'add_points':
      return addPoints(s, s.table, a);
    case 'correct':
      return correct(s, a);
    case 'declare_win':
      return declareWin(s, a);
    case 'play_by_hand':
      return playByHand(s, a);
  }
}

function addPoints(s: GameState, t: TableState, a: Of<'add_points'>): StepResult {
  const sum = (t.points[a.player] ?? 0) + a.amount;
  if (sum < 0) return fail('BAD_CHOICE', 'added points cannot go below zero');
  return {
    state: { ...s, table: { ...t, points: setAt(t.points, a.player, sum) } },
    events: [{ type: 'points_added', player: a.player, amount: a.amount }],
  };
}

/** The seat on turn has the points to win. */
export const canDeclare = (s: GameState): boolean =>
  s.table !== undefined &&
  !s.phase.startsWith('setup') &&
  s.phase !== 'game_over' &&
  victoryPoints(s, s.current) >= victoryTarget(s);

function declareWin(s: GameState, a: Of<'declare_win'>): StepResult {
  if (s.phase !== 'roll' && s.phase !== 'main') return fail('WRONG_PHASE', 'finish this first');
  if (a.player !== s.current) return fail('NOT_YOUR_TURN', 'a win is declared on your own turn');
  if (!canDeclare(s)) return fail('NOT_ENOUGH_POINTS', 'not enough points');
  const events: GameEvent[] = [];
  const state = changePhase({ ...s, winner: a.player }, 'game_over', events);
  return { state, events: [...events, { type: 'game_won', player: a.player }] };
}

const isDev = (c: HandCard): c is 'year_of_plenty' | 'monopoly' =>
  c === 'year_of_plenty' || c === 'monopoly';

/** Two cards for each such hex beside the player's buildings. */
const harvest = (s: GameState, p: PlayerId, terrain: Terrain): number =>
  2 * s.board.hexes.filter((h, i) => h.terrain === terrain && touchesMine(s, p, i)).length;

function playByHand(s: GameState, a: Of<'play_by_hand'>): StepResult {
  const { player: p, card } = a;
  if (isDev(card) === (s.exp !== undefined))
    return fail('WRONG_PHASE', 'that card is not in this game');
  if (s.phase !== 'main') return fail('WRONG_PHASE', 'cannot play that card now');
  if (p !== s.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (isDev(card)) {
    if (s.devPlayed) return fail('DEV_CARD_RULE', 'one development card per turn');
    return {
      state: { ...s, devPlayed: true },
      events: [
        { type: 'dev_card_played', player: p, card },
        { type: 'card_by_hand', player: p, card },
      ],
    };
  }
  const mine = victoryPoints(s, p);
  const seats = (hit: (points: number) => boolean): PlayerId[] =>
    turnOrder(s, p).filter((o) => o !== p && hit(victoryPoints(s, o)));
  let count: number | undefined;
  let players: PlayerId[] | undefined;
  if (card === 'canal_works') count = harvest(s, p, 'fields');
  if (card === 'deep_shaft') count = harvest(s, p, 'mountains');
  if (card === 'agitator') players = seats((n) => n >= mine);
  if (card === 'royal_feast' || card === 'grand_broker') players = seats((n) => n > mine);
  if (count === 0) return fail('EXPANSION_RULE', 'no matching hex next to your buildings');
  if (players?.length === 0) return fail('EXPANSION_RULE', 'no player is affected');
  return {
    state: s,
    events: [
      { type: 'boon_played', player: p, card },
      {
        type: 'card_by_hand',
        player: p,
        card,
        ...(count === undefined ? {} : { count }),
        ...(players === undefined ? {} : { players }),
      },
    ],
  };
}

/** Pieces bought between turns count as bought before the turn: they may act in it. */
export function clearBought(s: GameState): GameState {
  return {
    ...s,
    ...(s.exp === undefined
      ? {}
      : {
          exp: {
            ...s.exp,
            knights: s.exp.knights.map((k) => ({ ...k, locked: false, promoted: false })),
          },
        }),
    ...(s.sea === undefined ? {} : { sea: { ...s.sea, built: [] } }),
  };
}
