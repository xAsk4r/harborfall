import { addHands, bankRatio, canPay, fail, player, withPlayer, type StepResult } from './core';
import { COMMODITIES, type CommodityHand } from './expansion/types';
import { moveCard } from './expansion/util';
import { handTotal } from './state';
import { RESOURCES, type Action, type GameState, type Hand, type PlayerId } from './types';

/** The two sides of an offer; commodity parts are absent when empty. */
export interface Terms {
  readonly give: Hand;
  readonly want: Hand;
  readonly giveCom?: CommodityHand;
  readonly wantCom?: CommodityHand;
}

const comTotal = (h: CommodityHand | undefined): number =>
  h === undefined ? 0 : COMMODITIES.reduce((n, c) => n + h[c], 0);

/** Both sides non-empty and no card kind on both sides (no gifts, no swapping a card for itself). */
export function validTerms(
  give: Hand,
  want: Hand,
  giveCom?: CommodityHand,
  wantCom?: CommodityHand,
): boolean {
  return (
    handTotal(give) + comTotal(giveCom) > 0 &&
    handTotal(want) + comTotal(wantCom) > 0 &&
    RESOURCES.every((r) => give[r] === 0 || want[r] === 0) &&
    COMMODITIES.every((c) => !giveCom?.[c] || !wantCom?.[c])
  );
}

/** Whether `p` holds every card of one side of an offer. */
export function holds(s: GameState, p: PlayerId, hand: Hand, com?: CommodityHand): boolean {
  if (!canPay(player(s, p).hand, hand)) return false;
  if (comTotal(com) === 0) return true;
  const mine = s.exp?.commodities[p];
  return mine !== undefined && COMMODITIES.every((c) => mine[c] >= (com as CommodityHand)[c]);
}

const commodityParts = (t: Terms) => ({
  ...(comTotal(t.giveCom) > 0 ? { giveCom: t.giveCom as CommodityHand } : {}),
  ...(comTotal(t.wantCom) > 0 ? { wantCom: t.wantCom as CommodityHand } : {}),
});

const sameTerms = (a: Terms, b: Terms): boolean =>
  RESOURCES.every((r) => a.give[r] === b.give[r] && a.want[r] === b.want[r]) &&
  COMMODITIES.every(
    (c) =>
      (a.giveCom?.[c] ?? 0) === (b.giveCom?.[c] ?? 0) &&
      (a.wantCom?.[c] ?? 0) === (b.wantCom?.[c] ?? 0),
  );

const hasCommodities = (t: Terms): boolean => comTotal(t.giveCom) + comTotal(t.wantCom) > 0;

const termsOk = (s: GameState, t: Terms): boolean =>
  (s.exp !== undefined || !hasCommodities(t)) && validTerms(t.give, t.want, t.giveCom, t.wantCom);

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
  if (!termsOk(state, a)) return fail('BAD_TRADE', 'invalid terms');
  if (!holds(state, a.player, a.give, a.giveCom))
    return fail('CANNOT_AFFORD', 'you do not hold those cards');
  const trade = {
    from: a.player,
    give: a.give,
    want: a.want,
    ...commodityParts(a),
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
  if (accepted && !holds(state, p, t.want, t.wantCom))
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
  if (!termsOk(state, a) || sameTerms(a, t)) return fail('BAD_TRADE', 'invalid counter terms');
  if (!holds(state, a.player, a.want, a.wantCom))
    return fail('CANNOT_AFFORD', 'you do not hold those cards');
  if (!holds(state, t.from, a.give, a.giveCom))
    return fail('BAD_TRADE', 'proposer cannot pay that');
  const responses = t.responses.map((_, i) => (i === a.player ? ('accept' as const) : null));
  const { from } = t;
  const trade = {
    from,
    give: a.give,
    want: a.want,
    ...commodityParts(a),
    responses,
    countered: true,
  };
  return {
    state: { ...state, trade },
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
  if (!holds(state, a.player, t.give, t.giveCom) || !holds(state, a.partner, t.want, t.wantCom))
    return fail('CANNOT_AFFORD', 'cards no longer available');
  let next = withPlayer(state, a.player, {
    ...me,
    hand: addHands(addHands(me.hand, t.give, -1), t.want, 1),
  });
  next = withPlayer(next, a.partner, {
    ...them,
    hand: addHands(addHands(them.hand, t.want, -1), t.give, 1),
  });
  if (hasCommodities(t)) {
    for (const c of COMMODITIES) {
      const n = (t.giveCom?.[c] ?? 0) - (t.wantCom?.[c] ?? 0);
      if (n === 0) continue;
      next = moveCard(moveCard(next, a.player, c, -n), a.partner, c, n);
    }
  }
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
