import { describe, expect, it } from 'vitest';
import {
  RESOURCES,
  createGame,
  victoryPoints,
  type GameState,
  type PlayerId,
} from '../../src/engine';
import {
  build,
  errorCode,
  finishSetup,
  hand,
  hexVerts,
  inPhase,
  must,
  productionBoard,
  rigRoll,
  setHand,
} from './helpers';

const roll = (s: GameState, total: number, p: PlayerId = 0) =>
  must(rigRoll(s, total), { type: 'roll_dice', player: p });

describe('production', () => {
  it('settlement pays 1, city pays 2, several players, robber hex pays nothing', () => {
    const [a, b, c] = hexVerts(0) as [number, number, number];
    let s = build(productionBoard(), a, 0);
    s = build(s, c, 1, 'city');
    s = build(s, hexVerts(1)[0] as number, 2); // adjacent to hex 1 (hills) only if shared; harmless
    const r = roll(s, 8);
    expect(r.state.players[0]?.hand.wood).toBe(1);
    expect(r.state.players[1]?.hand.wood).toBe(2);
    expect(r.state.bank.wood).toBe(16);
    expect(r.state.phase).toBe('main');
    expect(r.state.lastRoll?.[0]).toBeGreaterThan(0);
    expect(r.events.filter((e) => e.type === 'resources_produced').length).toBeGreaterThanOrEqual(
      2,
    );
    void b;
    // robber on hex 0 blocks it
    const blocked = roll({ ...s, robber: 0 }, 8);
    expect(blocked.state.players[0]?.hand.wood).toBe(0);
    expect(blocked.state.players[1]?.hand.wood).toBe(0);
  });

  it('desert and non-matching tokens produce nothing', () => {
    const s = build(productionBoard(), hexVerts(0)[0] as number, 0);
    const r = roll(s, 5);
    expect(r.state.players[0]?.hand).toEqual(hand());
    const sum = Object.values(r.state.bank).reduce((x, y) => x + y, 0);
    expect(sum).toBe(95);
  });

  it('bank shortage: two players owed and not enough => nobody gets it', () => {
    let s = build(productionBoard(), hexVerts(0)[0] as number, 0);
    s = build(s, hexVerts(0)[3] as number, 1);
    s = { ...s, bank: { ...s.bank, wood: 1 } };
    const r = roll(s, 8);
    expect(r.state.players[0]?.hand.wood).toBe(0);
    expect(r.state.players[1]?.hand.wood).toBe(0);
    expect(r.state.bank.wood).toBe(1);
    expect(r.events).toContainEqual({ type: 'production_blocked', resource: 'wood', owed: 2 });
  });

  it('bank shortage: a single owed player receives what is left', () => {
    const s0 = build(productionBoard(), hexVerts(0)[0] as number, 0, 'city');
    const r = roll({ ...s0, bank: { ...s0.bank, wood: 1 } }, 8);
    expect(r.state.players[0]?.hand.wood).toBe(1);
    expect(r.state.bank.wood).toBe(0);
    expect(r.events).toContainEqual({
      type: 'bank_partial_payout',
      resource: 'wood',
      player: 0,
      amount: 1,
    });
  });

  it('bank at zero and single player owed => nothing, blocked event', () => {
    const s0 = build(productionBoard(), hexVerts(0)[0] as number, 0);
    const r = roll({ ...s0, bank: { ...s0.bank, wood: 0 } }, 8);
    expect(r.state.players[0]?.hand.wood).toBe(0);
    expect(r.events.some((e) => e.type === 'production_blocked')).toBe(true);
  });

  it('shortage is evaluated per resource independently', () => {
    // hex0 forest and hex1 hills both token 8; two players share each resource
    let s = productionBoard();
    s = build(s, hexVerts(0)[0] as number, 0);
    s = build(s, hexVerts(0)[3] as number, 1);
    s = build(s, hexVerts(1)[5] as number, 0);
    s = build(s, hexVerts(1)[2] as number, 1);
    s = { ...s, bank: { ...s.bank, wood: 1 } }; // wood short, brick fine
    const r = roll(s, 8);
    const gotBrick = (r.state.players[0]?.hand.brick ?? 0) + (r.state.players[1]?.hand.brick ?? 0);
    expect(gotBrick).toBeGreaterThanOrEqual(1);
    expect((r.state.players[0]?.hand.wood ?? 0) + (r.state.players[1]?.hand.wood ?? 0)).toBe(0);
  });
});

describe('turn flow', () => {
  const ready = () => finishSetup(createGame({ seed: 3 }));

  it('roll then end_turn passes to the next seat; only the roller may act', () => {
    let s = ready();
    expect(errorCode(s, { type: 'roll_dice', player: 1 })).toBe('NOT_YOUR_TURN');
    expect(errorCode(s, { type: 'end_turn', player: 0 })).toBe('WRONG_PHASE');
    s = roll(s, 6).state;
    expect(errorCode(s, { type: 'roll_dice', player: 0 })).toBe('WRONG_PHASE');
    expect(errorCode(s, { type: 'end_turn', player: 2 })).toBe('NOT_YOUR_TURN');
    const e = must(s, { type: 'end_turn', player: 0 });
    expect(e.state.current).toBe(1);
    expect(e.state.phase).toBe('roll');
    expect(e.state.turnNumber).toBe(2);
    expect(e.state.lastRoll).toBeNull();
  });

  it('seven with nobody over 7 cards goes straight to move_robber', () => {
    const r = roll(inPhase(productionBoard(), 'roll'), 7);
    expect(r.state.phase).toBe('move_robber');
    expect(r.state.discardsOwed).toEqual([0, 0, 0, 0]);
  });
});

describe('robber flow', () => {
  const rich = hand({ wood: 3, brick: 3, wool: 2, grain: 1 }); // 9 cards -> owes 4

  it('players with more than 7 cards discard half (rounded down)', () => {
    let s = setHand(setHand(productionBoard(), 1, rich), 2, hand({ wood: 7 }));
    s = roll(s, 7).state;
    expect(s.phase).toBe('discard');
    expect(s.discardsOwed).toEqual([0, 4, 0, 0]);
    expect(errorCode(s, { type: 'discard', player: 2, cards: hand({ wood: 1 }) })).toBe(
      'BAD_DISCARD',
    );
    expect(errorCode(s, { type: 'discard', player: 1, cards: hand({ wood: 3 }) })).toBe(
      'BAD_DISCARD',
    );
    expect(errorCode(s, { type: 'discard', player: 1, cards: hand({ ore: 4 }) })).toBe(
      'BAD_DISCARD',
    );
    const d = must(s, { type: 'discard', player: 1, cards: hand({ wood: 3, grain: 1 }) });
    expect(d.state.players[1]?.hand).toEqual(hand({ brick: 3, wool: 2 }));
    expect(d.state.bank.wood).toBe(22);
    expect(d.state.phase).toBe('move_robber');
    expect(errorCode(d.state, { type: 'discard', player: 1, cards: hand() })).toBe('WRONG_PHASE');
  });

  it('waits until every owing player has discarded', () => {
    let s = setHand(setHand(productionBoard(), 1, rich), 2, hand({ wood: 8 }));
    s = roll(s, 7).state;
    s = must(s, { type: 'discard', player: 2, cards: hand({ wood: 4 }) }).state;
    expect(s.phase).toBe('discard');
    s = must(s, { type: 'discard', player: 1, cards: hand({ wood: 3, grain: 1 }) }).state;
    expect(s.phase).toBe('move_robber');
  });

  it('robber must move to another hex; steal takes a random card from an adjacent opponent', () => {
    let s = inPhase(productionBoard(), 'move_robber');
    s = build(s, hexVerts(0)[0] as number, 1);
    s = setHand(s, 1, hand({ ore: 2 }));
    expect(errorCode(s, { type: 'move_robber', player: 1, hex: 0 })).toBe('NOT_YOUR_TURN');
    expect(errorCode(s, { type: 'move_robber', player: 0, hex: 18 })).toBe('BAD_ROBBER_MOVE');
    expect(errorCode(s, { type: 'move_robber', player: 0, hex: 99 })).toBe('INVALID_ACTION');
    s = must(s, { type: 'move_robber', player: 0, hex: 0 }).state;
    expect(s.robber).toBe(0);
    expect(s.phase).toBe('steal');
    expect(errorCode(s, { type: 'steal', player: 0, victim: 2 })).toBe('BAD_VICTIM');
    expect(errorCode(s, { type: 'steal', player: 0, victim: 0 })).toBe('BAD_VICTIM');
    expect(errorCode(s, { type: 'steal', player: 1, victim: 1 })).toBe('NOT_YOUR_TURN');
    const t = must(s, { type: 'steal', player: 0, victim: 1 });
    expect(t.state.players[0]?.hand.ore).toBe(1);
    expect(t.state.players[1]?.hand.ore).toBe(1);
    expect(t.state.phase).toBe('main');
    expect(errorCode(t.state, { type: 'steal', player: 0, victim: 1 })).toBe('WRONG_PHASE');
  });

  it('steal picks proportionally across resource types and skips empty victims', () => {
    let s = inPhase(productionBoard(), 'move_robber');
    s = build(s, hexVerts(0)[0] as number, 1);
    s = build(s, hexVerts(0)[3] as number, 2);
    s = setHand(s, 1, hand({ wood: 1, brick: 1, wool: 1, grain: 1, ore: 1 }));
    const moved = must(s, { type: 'move_robber', player: 0, hex: 0 }).state;
    expect(moved.phase).toBe('steal'); // player 2 has no cards so only player 1 is a victim
    expect(errorCode(moved, { type: 'steal', player: 0, victim: 2 })).toBe('BAD_VICTIM');
    const seen = new Set<string>();
    for (let rng = 0; rng < 60; rng++) {
      const t = must({ ...moved, rng }, { type: 'steal', player: 0, victim: 1 });
      for (const r of RESOURCES) if (t.state.players[0]?.hand[r] === 1) seen.add(r);
    }
    expect(seen.size).toBe(5);
  });

  it('with no stealable victim the robber move goes straight to main', () => {
    const s = inPhase(productionBoard(), 'move_robber');
    expect(must(s, { type: 'move_robber', player: 0, hex: 5 }).state.phase).toBe('main');
  });
});

describe('victory', () => {
  const ten = (s: GameState, p: PlayerId): GameState => {
    let x = s;
    const vs = [0, 2, 4, 6, 8, 10];
    vs.slice(0, 4).forEach((v) => (x = build(x, v + 20, p, 'city')));
    vs.slice(4).forEach((v) => (x = build(x, v + 30, p)));
    return x;
  };

  it("counts 10 points and ends the game only on the active player's action", () => {
    const base = ten(createGame({ seed: 1 }), 1);
    expect(victoryPoints(base, 1)).toBe(10);
    const offTurn = { ...base, phase: 'main' as const, current: 0 as const };
    expect(must(offTurn, { type: 'end_turn', player: 0 }).state.phase).toBe('roll');
    const turn1 = must(offTurn, { type: 'end_turn', player: 0 }).state; // player 1 now active
    const won = must(rigRoll(turn1, 6), { type: 'roll_dice', player: 1 });
    expect(won.state.phase).toBe('game_over');
    expect(won.state.winner).toBe(1);
    expect(won.events).toContainEqual({ type: 'game_won', player: 1 });
    expect(errorCode(won.state, { type: 'end_turn', player: 1 })).toBe('GAME_OVER');
  });
});
