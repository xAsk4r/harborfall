import { addHands, bankRatio, canPay, fail, player, withPlayer, type StepResult } from './core';
import { handTotal } from './state';
import { RESOURCES, type Action, type GameState, type Hand, type PlayerId } from './types';

/** Both sides non-empty and no resource on both sides (no gifts, no swapping a card for itself). */
export function validTerms(give: Hand, want: Hand): boolean {
  return (
    handTotal(give) > 0 &&
    handTotal(want) > 0 &&
    RESOURCES.every((r) => give[r] === 0 || want[r] === 0)
  );
}

const sameHand = (a: Hand, b: Hand): boolean => RESOURCES.every((r) => a[r] === b[r]);

type Of<T extends Action['type']> = Extract<Action, { type: T }>;

export function bankTrade(state: GameState, a: Of<'bank_trade'>): StepResult {
  if (state.phase !== 'main') return fail('WRONG_PHASE', 'cannot trade now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (a.give === a.receive) return fail('BAD_TRADE', 'choose two different resources');
  const ratio = bankRatio(state, a.player, a.give);
  const me = player(state, a.player);
  if (me.hand[a.give] < ratio) return fail('CANNOT_AFFORD', `need ${ratio} ${a.give}`);
  if (state.bank[a.receive] < 1) return fail('BANK_EMPTY', 'bank has none of that resource');
  const next = withPlayer(
    {
      ...state,
      bank: {
        ...state.bank,
        [a.give]: state.bank[a.give] + ratio,
        [a.receive]: state.bank[a.receive] - 1,
      },
    },
    a.player,
    {
      ...me,
      hand: { ...me.hand, [a.give]: me.hand[a.give] - ratio, [a.receive]: me.hand[a.receive] + 1 },
    },
  );
  return {
    state: next,
    events: [{ type: 'bank_traded', player: a.player, give: a.give, receive: a.receive, ratio }],
  };
}

function activeOnly(state: GameState, p: PlayerId): StepResult | null {
  if (state.phase !== 'main') return fail('WRONG_PHASE', 'trading happens in the main phase');
  if (p !== state.current) return fail('NOT_YOUR_TURN', 'only the active player can do that');
  return null;
}

function responderOnly(state: GameState, p: PlayerId): StepResult | null {
  if (state.phase !== 'main') return fail('WRONG_PHASE', 'trading happens in the main phase');
  if (state.trade === null) return fail('NO_TRADE', 'no open offer');
  if (p === state.current)
    return fail('NOT_YOUR_TURN', 'the proposer cannot answer their own offer');
  return null;
}

export function proposeTrade(state: GameState, a: Of<'propose_trade'>): StepResult {
  const bad = activeOnly(state, a.player);
  if (bad) return bad;
  if (state.trade !== null) return fail('BAD_TRADE', 'an offer is already open');
  if (!validTerms(a.give, a.want)) return fail('BAD_TRADE', 'invalid terms');
  if (!canPay(player(state, a.player).hand, a.give))
    return fail('CANNOT_AFFORD', 'you do not hold those cards');
  const trade = {
    from: a.player,
    give: a.give,
    want: a.want,
    responses: [null, null, null, null],
    countered: false,
  };
  return { state: { ...state, trade }, events: [{ type: 'trade_proposed', player: a.player }] };
}

function answer(state: GameState, p: PlayerId, accepted: boolean): StepResult {
  const bad = responderOnly(state, p);
  if (bad) return bad;
  const t = state.trade as NonNullable<GameState['trade']>;
  if (t.responses[p] !== null) return fail('BAD_TRADE', 'already answered');
  if (accepted && !canPay(player(state, p).hand, t.want))
    return fail('CANNOT_AFFORD', 'you do not hold those cards');
  const responses = t.responses.map((r, i) => (i === p ? (accepted ? 'accept' : 'reject') : r));
  return {
    state: { ...state, trade: { ...t, responses } },
    events: [{ type: 'trade_answered', player: p, accepted }],
  };
}

export const acceptTrade = (s: GameState, a: Of<'accept_trade'>): StepResult =>
  answer(s, a.player, true);
export const rejectTrade = (s: GameState, a: Of<'reject_trade'>): StepResult =>
  answer(s, a.player, false);

export function counterTrade(state: GameState, a: Of<'counter_trade'>): StepResult {
  const bad = responderOnly(state, a.player);
  if (bad) return bad;
  const t = state.trade as NonNullable<GameState['trade']>;
  if (t.countered) return fail('BAD_TRADE', 'this offer was already countered');
  if (!validTerms(a.give, a.want) || (sameHand(a.give, t.give) && sameHand(a.want, t.want)))
    return fail('BAD_TRADE', 'invalid counter terms');
  if (!canPay(player(state, a.player).hand, a.want))
    return fail('CANNOT_AFFORD', 'you do not hold those cards');
  if (!canPay(player(state, t.from).hand, a.give))
    return fail('BAD_TRADE', 'proposer cannot pay that');
  const responses = t.responses.map((_, i) => (i === a.player ? ('accept' as const) : null));
  return {
    state: { ...state, trade: { ...t, give: a.give, want: a.want, responses, countered: true } },
    events: [{ type: 'trade_countered', player: a.player }],
  };
}

export function confirmTrade(state: GameState, a: Of<'confirm_trade'>): StepResult {
  const bad = activeOnly(state, a.player);
  if (bad) return bad;
  const t = state.trade;
  if (t === null) return fail('NO_TRADE', 'no open offer');
  if (a.partner === a.player || t.responses[a.partner] !== 'accept')
    return fail('BAD_TRADE', 'that player has not accepted');
  const me = player(state, a.player);
  const them = player(state, a.partner);
  if (!canPay(me.hand, t.give) || !canPay(them.hand, t.want))
    return fail('CANNOT_AFFORD', 'cards no longer available');
  let next = withPlayer(state, a.player, {
    ...me,
    hand: addHands(addHands(me.hand, t.give, -1), t.want, 1),
  });
  next = withPlayer(next, a.partner, {
    ...them,
    hand: addHands(addHands(them.hand, t.want, -1), t.give, 1),
  });
  return {
    state: { ...next, trade: null },
    events: [{ type: 'trade_completed', player: a.player, partner: a.partner }],
  };
}

export function cancelTrade(state: GameState, a: Of<'cancel_trade'>): StepResult {
  const bad = activeOnly(state, a.player);
  if (bad) return bad;
  if (state.trade === null) return fail('NO_TRADE', 'no open offer');
  return { state: { ...state, trade: null }, events: [{ type: 'trade_cancelled' }] };
}
