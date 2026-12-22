import { describe, expect, it } from 'vitest';
import {
  applyAction,
  getLegalActions,
  parseAction,
  type Action,
  type GameState,
  type Hand,
} from '../../../src/engine';
import { exchangeRatio } from '../../../src/engine/expansion/improvements';
import { checkInvariants } from '../../../src/engine/invariants';
import { give as giveRes } from '../helpers';
import { X, comm, hold, xmain, xpatch } from './xhelpers';

const run = (s: GameState, ...actions: Action[]): GameState =>
  actions.reduce((cur, a) => {
    const r = applyAction(cur, a);
    if (!r.ok) throw new Error(r.error.message);
    return r.state;
  }, s);

const none: Hand = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
const com = (h: Partial<Record<'fabric' | 'ingot' | 'scroll', number>>) => ({
  fabric: 0,
  ingot: 0,
  scroll: 0,
  ...h,
});

/** Seat 0 holds 1 scroll, seat 1 holds 1 grain. */
const table = (): GameState => {
  const s = giveRes(comm(xmain(), 0, { scroll: 1 }), 1, { grain: 1 });
  return { ...s, bank: { ...s.bank, grain: s.bank.grain - 1 } };
};

const offer: Action = {
  type: 'propose_trade',
  player: 0,
  give: none,
  want: { ...none, grain: 1 },
  giveCom: com({ scroll: 1 }),
};

describe('commodities trade between players like resources', () => {
  it('moves a commodity for a resource on confirm and keeps the supply', () => {
    const s = run(
      table(),
      offer,
      { type: 'accept_trade', player: 1 },
      { type: 'confirm_trade', player: 0, partner: 1 },
    );
    expect(X(s).commodities[0]?.scroll).toBe(0);
    expect(X(s).commodities[1]?.scroll).toBe(1);
    expect(s.players[0]?.hand.grain).toBe(1);
    expect(s.players[1]?.hand.grain).toBe(0);
    expect(checkInvariants(s)).toEqual([]);
  });

  it('refuses an offer of commodities the proposer does not hold', () => {
    const r = applyAction(table(), { ...offer, giveCom: com({ scroll: 2 }) });
    expect(r.ok).toBe(false);
  });

  it('only lets a player accept who holds the wanted commodity', () => {
    const want: Action = {
      type: 'propose_trade',
      player: 0,
      give: none,
      want: none,
      giveCom: com({ scroll: 1 }),
      wantCom: com({ fabric: 1 }),
    };
    const s = run(table(), want);
    expect(getLegalActions(s, 1).some((a) => a.type === 'accept_trade')).toBe(false);
    expect(applyAction(s, { type: 'accept_trade', player: 1 }).ok).toBe(false);
  });

  it('refuses the same commodity on both sides, and commodities in a base game', () => {
    const swap = { ...offer, want: none, wantCom: com({ scroll: 1 }) };
    expect(applyAction(table(), swap).ok).toBe(false);
    const base = { ...table(), mode: undefined, exp: undefined } as unknown as GameState;
    expect(applyAction(base, offer).ok).toBe(false);
  });

  it('parses commodity terms and drops empty ones', () => {
    const r = parseAction({ ...offer, wantCom: com({}) });
    expect(r.ok && r.action).toEqual(offer);
  });
});

describe('a generic 3:1 harbor covers commodities', () => {
  const s = comm(xmain(), 0, { fabric: 3 });
  const harbor = s.board.harbors.find((h) => h.type === 'generic');
  const at = (harbor?.vertices[0] ?? 0) as number;
  const onHarbor = {
    ...s,
    vertices: s.vertices.map((v, i) =>
      i === at ? { owner: 0 as const, kind: 'settlement' as const } : v,
    ),
  };

  it('is 4:1 without a harbor and 3:1 with a building on a generic one', () => {
    expect(exchangeRatio(s, 0, 'fabric')).toBe(4);
    expect(exchangeRatio(onHarbor, 0, 'fabric')).toBe(3);
    const after = run(onHarbor, { type: 'exchange', player: 0, give: 'fabric', receive: 'ore' });
    expect(X(after).commodities[0]?.fabric).toBe(0);
  });
});

describe('Merchant Fleet covers one chosen card', () => {
  const fleet = () => hold(comm(xmain(), 0, { fabric: 2 }), 0, ['trade_winds']);

  it('gives 2:1 on the chosen kind only', () => {
    const s = run(fleet(), {
      type: 'play_boon',
      player: 0,
      card: 'trade_winds',
      kind: 'fabric',
    });
    expect(X(s).turnFx.winds).toEqual(['fabric']);
    expect(exchangeRatio(s, 0, 'fabric')).toBe(2);
    expect(exchangeRatio(s, 0, 'ingot')).toBe(4);
    expect(exchangeRatio(s, 0, 'wood')).toBe(exchangeRatio(fleet(), 0, 'wood'));
  });

  it('lists one play per kind and refuses a kind already chosen', () => {
    const plays = getLegalActions(fleet(), 0).filter((a) => a.type === 'play_boon');
    expect(plays).toHaveLength(8);
    const s = xpatch(fleet(), { turnFx: { discount: false, winds: ['fabric'] } });
    const again = { type: 'play_boon', player: 0, card: 'trade_winds', kind: 'fabric' } as const;
    expect(applyAction(s, again).ok).toBe(false);
  });
});
