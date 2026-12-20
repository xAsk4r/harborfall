import { describe, expect, it } from 'vitest';
import { type GameState } from '../../src/engine';
import { build, errorCode, give, hand, mainState, must } from './helpers';

describe('bank trade', () => {
  const base = (h = {}) => give(mainState(), 0, { wood: 4, ...h });
  const at = (s: GameState, i: number) =>
    s.board.harbors[i] as GameState['board']['harbors'][number];

  it('4:1 by default, bank balances', () => {
    const r = must(base(), { type: 'bank_trade', player: 0, give: 'wood', receive: 'ore' });
    expect(r.state.players[0]?.hand).toEqual(hand({ ore: 1 }));
    expect(r.state.bank).toMatchObject({ wood: 23, ore: 18 });
    expect(r.events[0]).toMatchObject({ type: 'bank_traded', ratio: 4 });
  });

  it('3:1 with a generic harbor, 2:1 with the matching harbor, only when owned', () => {
    const s0 = base();
    const gi = s0.board.harbors.findIndex((h) => h.type === 'generic');
    const wi = s0.board.harbors.findIndex((h) => h.type === 'wood');
    const generic = build(s0, at(s0, gi).vertices[0], 0);
    expect(
      must(give(generic, 0, { wood: 3 }), {
        type: 'bank_trade',
        player: 0,
        give: 'wood',
        receive: 'ore',
      }).events[0],
    ).toMatchObject({ ratio: 3 });
    const special = build(s0, at(s0, wi).vertices[1], 0, 'city');
    const r = must(give(special, 0, { wood: 2 }), {
      type: 'bank_trade',
      player: 0,
      give: 'wood',
      receive: 'ore',
    });
    expect(r.events[0]).toMatchObject({ ratio: 2 });
    // a wood harbor does not help when giving brick; opponent's harbor does not help me
    expect(
      errorCode(give(special, 0, { brick: 3 }), {
        type: 'bank_trade',
        player: 0,
        give: 'brick',
        receive: 'ore',
      }),
    ).toBe('CANNOT_AFFORD');
    expect(
      errorCode(give(build(s0, at(s0, gi).vertices[0], 1), 0, { wood: 3 }), {
        type: 'bank_trade',
        player: 0,
        give: 'wood',
        receive: 'ore',
      }),
    ).toBe('CANNOT_AFFORD');
  });

  it('rejects same resource, too few cards, empty bank, wrong phase', () => {
    expect(
      errorCode(base(), { type: 'bank_trade', player: 0, give: 'wood', receive: 'wood' }),
    ).toBe('BAD_TRADE');
    expect(
      errorCode(base({ wood: 3 }), { type: 'bank_trade', player: 0, give: 'wood', receive: 'ore' }),
    ).toBe('CANNOT_AFFORD');
    const dry = { ...base(), bank: { ...base().bank, ore: 0 } };
    expect(errorCode(dry, { type: 'bank_trade', player: 0, give: 'wood', receive: 'ore' })).toBe(
      'BANK_EMPTY',
    );
    expect(
      errorCode(
        { ...base(), phase: 'roll' },
        { type: 'bank_trade', player: 0, give: 'wood', receive: 'ore' },
      ),
    ).toBe('WRONG_PHASE');
    expect(errorCode(base(), { type: 'bank_trade', player: 1, give: 'wood', receive: 'ore' })).toBe(
      'NOT_YOUR_TURN',
    );
  });
});

describe('player trade', () => {
  const base = () => give(give(mainState(), 0, { wood: 2 }), 1, { ore: 2 });
  const offer = {
    type: 'propose_trade',
    player: 0,
    give: hand({ wood: 1 }),
    want: hand({ ore: 1 }),
  } as const;

  it('offer -> accept -> confirm swaps cards', () => {
    let s = must(base(), offer).state;
    s = must(s, { type: 'accept_trade', player: 1 }).state;
    s = must(s, { type: 'confirm_trade', player: 0, partner: 1 }).state;
    expect(s.players[0]?.hand).toEqual(hand({ wood: 1, ore: 1 }));
    expect(s.players[1]?.hand).toEqual(hand({ wood: 1, ore: 1 }));
    expect(s.trade).toBeNull();
  });

  it('only the active player proposes, only others answer, only in main', () => {
    expect(errorCode(base(), { ...offer, player: 1 })).toBe('NOT_YOUR_TURN');
    expect(errorCode({ ...base(), phase: 'roll' }, offer)).toBe('WRONG_PHASE');
    const s = must(base(), offer).state;
    expect(errorCode(s, { type: 'accept_trade', player: 0 })).toBe('NOT_YOUR_TURN');
    expect(errorCode(base(), { type: 'accept_trade', player: 1 })).toBe('NO_TRADE');
    expect(errorCode(s, offer)).toBe('BAD_TRADE');
  });

  it('forbids gifts and identical-resource trades; requires the cards', () => {
    expect(errorCode(base(), { ...offer, want: hand() })).toBe('BAD_TRADE');
    expect(errorCode(base(), { ...offer, give: hand() })).toBe('BAD_TRADE');
    expect(errorCode(base(), { ...offer, want: hand({ wood: 1 }) })).toBe('BAD_TRADE');
    expect(
      errorCode(base(), { ...offer, give: hand({ wood: 1, ore: 1 }), want: hand({ ore: 1 }) }),
    ).toBe('BAD_TRADE');
    expect(errorCode(base(), { ...offer, give: hand({ wood: 3 }) })).toBe('CANNOT_AFFORD');
  });

  it('reject, cannot answer twice, cannot confirm without acceptance, cancel, end_turn closes', () => {
    let s = must(base(), offer).state;
    expect(errorCode(s, { type: 'confirm_trade', player: 0, partner: 1 })).toBe('BAD_TRADE');
    s = must(s, { type: 'reject_trade', player: 1 }).state;
    expect(errorCode(s, { type: 'accept_trade', player: 1 })).toBe('BAD_TRADE');
    expect(errorCode(s, { type: 'confirm_trade', player: 0, partner: 1 })).toBe('BAD_TRADE');
    expect(must(s, { type: 'cancel_trade', player: 0 }).state.trade).toBeNull();
    expect(errorCode(base(), { type: 'cancel_trade', player: 0 })).toBe('NO_TRADE');
    expect(errorCode(base(), { type: 'confirm_trade', player: 0, partner: 1 })).toBe('NO_TRADE');
    expect(must(s, { type: 'end_turn', player: 0 }).state.trade).toBeNull();
  });

  it('a responder without the cards cannot accept', () => {
    const s = must(give(base(), 1, { ore: 0 }), offer).state;
    expect(errorCode(s, { type: 'accept_trade', player: 1 })).toBe('CANNOT_AFFORD');
  });

  it('counter replaces the terms once and is confirmed by the active player', () => {
    let s = must(give(base(), 1, { ore: 2, grain: 1 }), offer).state;
    const counter = {
      type: 'counter_trade',
      player: 1,
      give: hand({ wood: 1 }),
      want: hand({ grain: 1 }),
    } as const;
    expect(errorCode(s, { ...counter, give: hand({ wood: 1 }), want: hand({ ore: 1 }) })).toBe(
      'BAD_TRADE',
    ); // unchanged terms
    expect(errorCode(s, { ...counter, want: hand({ grain: 9 }) })).toBe('CANNOT_AFFORD');
    expect(errorCode(s, { ...counter, give: hand({ wood: 5 }) })).toBe('BAD_TRADE'); // proposer cannot pay
    s = must(s, counter).state;
    expect(s.trade?.countered).toBe(true);
    expect(errorCode(s, { ...counter, player: 2 })).toBe('BAD_TRADE'); // only one counter
    s = must(s, { type: 'confirm_trade', player: 0, partner: 1 }).state;
    expect(s.players[0]?.hand).toEqual(hand({ wood: 1, grain: 1 }));
    expect(s.players[1]?.hand).toEqual(hand({ wood: 1, ore: 2 }));
  });

  it('confirm fails if the cards disappeared after acceptance', () => {
    let s = must(base(), offer).state;
    s = must(s, { type: 'accept_trade', player: 1 }).state;
    s = give(s, 1, {});
    expect(errorCode(s, { type: 'confirm_trade', player: 0, partner: 1 })).toBe('CANNOT_AFFORD');
    expect(errorCode(s, { type: 'confirm_trade', player: 0, partner: 0 })).toBe('BAD_TRADE');
  });
});
