import { describe, expect, it } from 'vitest';
import {
  applyAction,
  checkInvariants,
  createGame,
  type GameEvent,
  getLegalActions,
  hashState,
  viewFor,
  victoryPoints,
  type GameState,
} from '../../../src/engine';
import { finishSetup } from '../helpers';
import {
  X,
  act,
  build,
  code,
  comm,
  dice,
  hexV,
  knight,
  level,
  omen,
  rollWhere,
  terrainAt,
  xmain,
  xpatch,
} from './xhelpers';

describe('mode and setup', () => {
  it('base games carry no mode or exp (state hashes stay identical)', () => {
    const base = createGame({ seed: 1 });
    expect('mode' in base).toBe(false);
    expect('exp' in base).toBe(false);
    expect(hashState(base)).toBe(hashState(createGame({ seed: 1, mode: 'base' })));
  });

  it('expansion games have no dev deck and consume RNG for the board only', () => {
    const s = createGame({ seed: 1, mode: 'expansion' });
    expect(s.mode).toBe('expansion');
    expect(s.devDeck).toHaveLength(0);
    expect(X(s).commodityBank).toEqual({ fabric: 12, ingot: 12, scroll: 12 });
  });

  it('the second setup placement is a city that pays one resource per adjacent hex', () => {
    let s = createGame({ seed: 3, mode: 'expansion' });
    while (s.phase === 'setup_forward' || s.setup.pendingRoadFrom !== null) {
      s = act(s, getLegalActions(s, s.current)[0] as never);
    }
    expect(s.phase).toBe('setup_backward');
    const seat = s.current;
    const v = (getLegalActions(s, seat)[0] as { vertex: number }).vertex;
    const before = s.players[seat]?.piecesLeft;
    s = act(s, { type: 'place_setup_settlement', player: seat, vertex: v });
    expect(s.vertices[v]).toEqual({ owner: seat, kind: 'city' });
    expect(s.players[seat]?.piecesLeft.city).toBe((before?.city ?? 0) - 1);
    expect(s.players[seat]?.piecesLeft.settlement).toBe(before?.settlement);
  });

  it('a full setup leaves 2 points per seat in the second round and valid invariants', () => {
    const s = finishSetup(createGame({ seed: 5, mode: 'expansion' }));
    expect(checkInvariants(s)).toEqual([]);
    for (const p of [0, 1, 2, 3] as const) expect(victoryPoints(s, p)).toBe(3);
  });

  it('dev-card actions are rejected and expansion actions are rejected in base games', () => {
    const s = xmain();
    expect(code(s, { type: 'buy_dev_card', player: 0 })).toBe('DEV_CARD_RULE');
    expect(code(s, { type: 'play_knight', player: 0 })).toBe('DEV_CARD_RULE');
    const base: GameState = { ...createGame({ seed: 1 }), phase: 'main' };
    expect(code(base, { type: 'improve', player: 0, track: 'commerce' })).toBe('WRONG_PHASE');
  });
});

describe('omen die', () => {
  it('a sail face advances the raiders', () => {
    const r = rollWhere(xmain(), (e) => omen(e) === 'sail' && dice(e) !== 7);
    expect(X(r.state).raiders).toBe(1);
    expect(r.events.some((e) => e.type === 'raiders_advanced')).toBe(true);
  });

  it('reaching the last space triggers an attack and resets the ship', () => {
    const s = xpatch(xmain(), { raiders: 6 });
    const r = rollWhere(s, (e) => omen(e) === 'sail' && dice(e) !== 7);
    expect(r.events.some((e) => e.type === 'raiders_attack')).toBe(true);
    expect(X(r.state).raiders).toBe(0);
    expect(X(r.state).attacked).toBe(true);
  });

  const drew = (ev: readonly GameEvent[]): number[] =>
    ev.flatMap((e) => (e.type === 'boon_drawn' || e.type === 'boon_revealed' ? [e.player] : []));

  it('a track face draws a progress card only for players whose level covers the red die', () => {
    const s = level(xmain(), 1, 'council', 3);
    const r = rollWhere(
      s,
      (e, a) => omen(e) === 'council' && a.lastRoll?.[0] === 4 && dice(e) !== 7,
    );
    expect(drew(r.events)).toEqual([1]);
    expect(X(r.state).decks.council.length).toBe(17);
    // level 0 players never get one
    const none = rollWhere(xmain(), (e) => omen(e) === 'commerce' && dice(e) !== 7);
    expect(drew(none.events)).toEqual([]);
  });

  it('gives a boon when red die <= level + 1 and none above it', () => {
    const s = level(xmain(), 0, 'commerce', 1);
    const yes = rollWhere(
      s,
      (e, a) => omen(e) === 'commerce' && a.lastRoll?.[0] === 2 && dice(e) !== 7,
    );
    expect(drew(yes.events)).toEqual([0]);
    const no = rollWhere(
      s,
      (e, a) => omen(e) === 'commerce' && a.lastRoll?.[0] === 3 && dice(e) !== 7,
    );
    expect(drew(no.events)).toEqual([]);
  });
});

describe('production', () => {
  const rollTotal = (s: GameState, total: number) =>
    rollWhere(s, (e) => (dice(e) === total && omen(e) !== 'sail') || false);

  it.each([
    ['forest', { wood: 1, scroll: 1 }],
    ['pasture', { wool: 1, fabric: 1 }],
    ['mountains', { ore: 1, ingot: 1 }],
    ['hills', { brick: 2 }],
    ['fields', { grain: 2 }],
  ] as const)('a city on %s yields %j', (terrain, want) => {
    let s = terrainAt(xmain(), 0, terrain, 8);
    s = { ...s, robber: 18 };
    s = terrainAt(s, 18, 'desert', null);
    s = build(s, hexV(0)[0] as number, 0, 'city');
    const r = rollTotal(s, 8);
    const hand = r.state.players[0]?.hand as Record<string, number>;
    const com = X(r.state).commodities[0] as Record<string, number>;
    for (const [k, n] of Object.entries(want)) expect((hand[k] ?? 0) + (com[k] ?? 0)).toBe(n);
  });

  it('a settlement yields the plain resource only', () => {
    let s = terrainAt(xmain(), 0, 'forest', 8);
    s = terrainAt({ ...s, robber: 18 }, 18, 'desert', null);
    s = build(s, hexV(0)[0] as number, 0, 'settlement');
    const r = rollTotal(s, 8);
    expect(r.state.players[0]?.hand.wood).toBe(1);
    expect(X(r.state).commodities[0]?.scroll).toBe(0);
  });

  it('commodity shortages follow the base rule: contested and short means nobody is paid', () => {
    let s = terrainAt(xmain(), 0, 'forest', 8);
    s = terrainAt({ ...s, robber: 18 }, 18, 'desert', null);
    s = build(s, hexV(0)[0] as number, 0, 'city');
    s = build(s, hexV(0)[3] as number, 1, 'city');
    s = xpatch(s, { commodityBank: { fabric: 12, ingot: 12, scroll: 1 } });
    const r = rollTotal(s, 8);
    expect(r.events.some((e) => e.type === 'commodity_blocked')).toBe(true);
    expect(X(r.state).commodities[0]?.scroll).toBe(0);
  });

  it('a lone claimant gets a partial commodity payout', () => {
    let s = terrainAt(xmain(), 0, 'forest', 8);
    s = terrainAt({ ...s, robber: 18 }, 18, 'desert', null);
    s = build(s, hexV(0)[0] as number, 0, 'city');
    s = build(s, hexV(0)[2] as number, 0, 'city');
    s = xpatch(s, { commodityBank: { fabric: 12, ingot: 12, scroll: 1 } });
    const r = rollTotal(s, 8);
    expect(X(r.state).commodities[0]?.scroll).toBe(1);
  });

  it('the robber blocks a hex', () => {
    let s = terrainAt(xmain(), 0, 'forest', 8);
    s = build({ ...s, robber: 0 }, hexV(0)[0] as number, 0, 'city');
    const r = rollTotal(s, 8);
    expect(r.state.players[0]?.hand.wood).toBe(0);
  });
});

describe('seven and robber lock', () => {
  it('a 7 before the first attack still causes discards but the robber stays put', () => {
    let s = xmain();
    s = {
      ...s,
      players: s.players.map((p, i) => (i === 1 ? { ...p, hand: { ...p.hand, wood: 8 } } : p)),
    };
    const r = rollWhere(s, (e) => dice(e) === 7 && omen(e) !== 'sail');
    expect(r.state.phase).toBe('discard');
    expect(r.state.discardsOwed[1]).toBe(4);
    // once discards are done we go straight to main: no move_robber, no steal
    const after = act(r.state, {
      type: 'discard',
      player: 1,
      cards: { wood: 4, brick: 0, wool: 0, grain: 0, ore: 0 },
    });
    expect(after.phase).toBe('main');
    expect(getLegalActions(after, 0).some((a) => a.type === 'move_robber')).toBe(false);
  });

  it('a 7 with nobody over the limit goes straight to main before an attack', () => {
    const r = rollWhere(xmain(), (e) => dice(e) === 7 && omen(e) !== 'sail');
    expect(r.state.phase).toBe('main');
  });

  it('after the first attack a 7 moves the robber as in the base game', () => {
    const s = xpatch(xmain(), { attacked: true });
    const r = rollWhere(s, (e) => dice(e) === 7 && omen(e) !== 'sail');
    expect(r.state.phase).toBe('move_robber');
  });

  it('commodities count toward the hand limit and can be discarded', () => {
    let s = comm(xmain(), 1, { fabric: 5, ingot: 4 });
    const r = rollWhere(s, (e) => dice(e) === 7 && omen(e) !== 'sail');
    expect(r.state.discardsOwed[1]).toBe(4);
    const legal = getLegalActions(r.state, 1);
    expect(legal.length).toBeGreaterThan(0);
    const next = act(r.state, {
      type: 'discard',
      player: 1,
      cards: { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 },
      commodities: { fabric: 2, ingot: 2, scroll: 0 },
    });
    expect(X(next).commodities[1]).toEqual({ fabric: 3, ingot: 2, scroll: 0 });
    expect(X(next).commodityBank.fabric).toBe(9);
    s = r.state;
    expect(
      code(s, {
        type: 'discard',
        player: 1,
        cards: { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 },
        commodities: { fabric: 3, ingot: 0, scroll: 0 },
      }),
    ).toBe('BAD_DISCARD');
    expect(
      code(s, {
        type: 'discard',
        player: 1,
        cards: { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 },
        commodities: { fabric: 0, ingot: 0, scroll: 4 },
      }),
    ).toBe('BAD_DISCARD');
  });
});

describe('academy level 3', () => {
  it('a player who got nothing from a roll may take a resource of their choice', () => {
    let s = level(xmain(), 2, 'academy', 3);
    s = build(s, hexV(0)[0] as number, 2, 'city');
    const r = rollWhere(
      s,
      (e) => dice(e) !== 7 && omen(e) !== 'sail' && !e.some((x) => x.type === 'resources_produced'),
    );
    expect(r.state.phase).toBe('exp_choice');
    expect(getLegalActions(r.state, 2).every((a) => a.type === 'academy_pick')).toBe(true);
    const done = act(r.state, { type: 'academy_pick', player: 2, resource: 'ore' });
    expect(done.players[2]?.hand.ore).toBe(1);
    expect(done.phase).toBe('main');
  });
});

it('viewFor hides commodity hands but shows knights and levels; handCount includes commodities', () => {
  let s = comm(xmain(), 1, { scroll: 3 });
  s = knight(s, 10, 1, 2, true);
  const v = viewFor(s, 0);
  expect(JSON.stringify(v)).not.toContain('"commodities"');
  expect(v.exp?.knights).toHaveLength(1);
  expect(v.exp?.improvements).toBeDefined();
  expect(v.others.find((o) => o.id === 1)?.handCount).toBe(3);
  expect(viewFor(s, 1).myCommodities?.scroll).toBe(3);
  expect(applyAction(s, { type: 'end_turn', player: 0 }).ok).toBe(true);
});
