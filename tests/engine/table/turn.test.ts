import { describe, expect, it } from 'vitest';
import {
  applyAction,
  checkInvariants,
  getLegalActions,
  topologyFor,
  victoryPoints,
  type Action,
  type GameState,
  type PlayerId,
  type Terrain,
} from '../../../src/engine';
import { errorCode, must, rigRoll } from '../helpers';
import { corners, legalTypes, ofType, put, started, table } from './helpers';

/** Seat 0 on hex 0, seat 1 with a city on hex 0 and a settlement on hex 2, no other pieces. */
function paying(terrain: Terrain, token = 8, robber = 18): GameState {
  const s = table({ seats: 2 });
  const hexes = s.board.hexes.map((h, i) =>
    i === 0 || i === 2
      ? { terrain, token }
      : i === 18
        ? { terrain: 'desert' as const, token: null }
        : { terrain: 'fields' as const, token: 3 },
  );
  const at = (h: number, k: number) => corners(s, h)[k] as number;
  let next: GameState = {
    ...s,
    board: { ...s.board, hexes },
    robber,
    phase: 'roll',
    turnNumber: 1,
  };
  next = put(next, 0, { settlements: [at(0, 0)] });
  return put(next, 1, { cities: [at(0, 3)], settlements: [at(2, 0)] });
}

const roll = (s: GameState, total: number) =>
  must(rigRoll(s, total), { type: 'roll_dice', player: s.current });

describe('building at a table', () => {
  it('never asks for cards, and returns the price of each paid piece', () => {
    let s = started({ seats: 3, islands: true });
    const price = (type: Action['type']) => {
      const a = getLegalActions(s, 0).find((x) => x.type === type);
      if (a === undefined) throw new Error(`no ${type}`);
      const r = must(s, a);
      s = r.state;
      return ofType(r.events, 'payment_due')[0];
    };
    expect(price('build_road')).toEqual({
      type: 'payment_due',
      player: 0,
      cards: { wood: 1, brick: 1 },
    });
    expect(price('build_city')?.cards).toEqual({ grain: 2, ore: 3 });
    expect(s.players[0]?.hand.wood).toBe(0);
    expect(s.bank.wood).toBe(19);
    // walk until a settlement fits, then a ship from the coast
    for (let i = 0; i < 12 && !legalTypes(s, 0).has('build_settlement'); i++) {
      const road = getLegalActions(s, 0).filter((a) => a.type === 'build_road');
      s = must(s, road[road.length - 1] as Action).state;
    }
    expect(price('build_settlement')?.cards).toEqual({ wood: 1, brick: 1, wool: 1, grain: 1 });
    expect(checkInvariants(s)).toEqual([]);
  });

  it('still refuses what the map forbids, and trades nothing', () => {
    const s = started({ seats: 2 });
    const own = s.edges.findIndex((e) => e === 0);
    expect(errorCode(s, { type: 'build_road', player: 0, edge: own })).toBe('OCCUPIED');
    expect(errorCode(s, { type: 'build_settlement', player: 0, vertex: 0 })).not.toBe('');
    for (const a of [
      { type: 'buy_dev_card', player: 0 },
      { type: 'bank_trade', player: 0, give: 'wood', receive: 'ore' },
      { type: 'propose_trade', player: 0, give: noCards, want: { ...noCards, ore: 1 } },
    ])
      expect(errorCode(s, a)).toBe('CARDS_OUTSIDE');
    const types = legalTypes(s, 0);
    for (const t of ['buy_dev_card', 'bank_trade', 'propose_trade'])
      expect(types.has(t)).toBe(false);
  });

  it('gives a free road no price', () => {
    let s = started({ seats: 2 });
    s = must(s, { type: 'play_road_building', player: 0 }).state;
    expect(s.phase).toBe('road_building');
    const r = must(s, getLegalActions(s, 0)[0] as Action);
    expect(ofType(r.events, 'payment_due')).toEqual([]);
    expect(errorCode({ ...r.state, phase: 'main' }, { type: 'play_knight', player: 0 })).toBe(
      'DEV_CARD_RULE',
    );
  });
});

const noCards = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };

describe('what a roll pays', () => {
  it('names the cards of each seat and holds none', () => {
    const r = roll(paying('forest'), 8);
    expect(ofType(r.events, 'resources_produced')).toEqual([
      { type: 'resources_produced', player: 0, resource: 'wood', amount: 1 },
      { type: 'resources_produced', player: 1, resource: 'wood', amount: 3 },
    ]);
    expect(r.state.phase).toBe('main');
    expect(r.state.players[1]?.hand.wood).toBe(0);
    expect(checkInvariants(r.state)).toEqual([]);
  });

  it('says who lost what under the robber', () => {
    const r = roll(paying('forest', 8, 0), 8);
    expect(ofType(r.events, 'resources_produced')).toEqual([
      { type: 'resources_produced', player: 1, resource: 'wood', amount: 1 },
    ]);
    expect(ofType(r.events, 'land_blocked')).toEqual([
      { type: 'land_blocked', hex: 0, reason: 'robber', player: 0, cards: { wood: 1 }, gold: 0 },
      { type: 'land_blocked', hex: 0, reason: 'robber', player: 1, cards: { wood: 2 }, gold: 0 },
    ]);
  });

  it('counts gold picks and waits for none', () => {
    const s = table({ seats: 6, hexes: 19, islands: true });
    const gold = s.board.hexes.findIndex((h) => h.terrain === 'gold');
    const token = s.board.hexes[gold]?.token as number;
    const alone: GameState = {
      ...s,
      board: {
        ...s.board,
        hexes: s.board.hexes.map((h, i) => (i === gold ? h : { ...h, token: null })),
      },
      phase: 'roll',
      turnNumber: 1,
      current: 4,
    };
    let at = put(alone, 5, { cities: [corners(s, gold)[0] as number] });
    at = put(at, 4, { settlements: [corners(s, gold)[2] as number] });
    const r = roll(at, token);
    expect(ofType(r.events, 'gold_due')).toEqual([
      { type: 'gold_due', player: 4, count: 1 },
      { type: 'gold_due', player: 5, count: 2 },
    ]);
    expect(r.state.phase).toBe('main');
    const under = roll({ ...at, robber: gold }, token);
    expect(ofType(under.events, 'gold_due')).toEqual([]);
    expect(ofType(under.events, 'land_blocked').map((e) => [e.player, e.gold])).toEqual([
      [4, 1],
      [5, 2],
    ]);
  });
});

describe('a 7', () => {
  it('states the limits, moves the robber, names the victims and goes on', () => {
    const rolled = roll(paying('forest'), 7);
    expect(ofType(rolled.events, 'discard_limits')).toEqual([
      { type: 'discard_limits', limits: [7, 7] },
    ]);
    expect(rolled.state.phase).toBe('move_robber');
    const moved = must(rolled.state, { type: 'move_robber', player: 0, hex: 0 });
    expect(ofType(moved.events, 'rob_due')).toEqual([
      { type: 'rob_due', player: 0, victims: [1], each: false },
    ]);
    expect(moved.state.phase).toBe('main');
    const empty = must(rolled.state, { type: 'move_robber', player: 0, hex: 10 });
    expect(ofType(empty.events, 'rob_due')).toEqual([]);
  });

  it('a knight counts for the army and returns to the roll', () => {
    let s = paying('forest');
    for (let turn = 0; turn < 3; turn++) {
      s = must({ ...s, phase: 'roll', devPlayed: false }, { type: 'play_knight', player: 0 }).state;
      s = must(s, { type: 'move_robber', player: 0, hex: turn % 2 === 0 ? 5 : 6 }).state;
      expect(s.phase).toBe('roll');
    }
    expect(s.awards.largestArmy).toBe(0);
    expect(victoryPoints(s, 0)).toBe(3);
  });

  it('robs ship owners when the pirate moves', () => {
    const s = table({ seats: 3, islands: true });
    const topo = topologyFor(s.board);
    const sea = s.board.hexes.findIndex((h, i) => h.terrain === 'sea' && i !== s.sea?.pirate);
    const edge = topo.edgeHexes.findIndex((hs) => hs.includes(sea));
    const at: GameState = {
      ...s,
      phase: 'move_robber',
      turnNumber: 1,
      sea: {
        ...(s.sea as NonNullable<typeof s.sea>),
        ships: s.edges.map((_, e) => (e === edge ? 2 : null)),
      },
    };
    const r = must(at, { type: 'move_pirate', player: 0, hex: sea });
    expect(ofType(r.events, 'rob_due')).toEqual([
      { type: 'rob_due', player: 0, victims: [2], each: false },
    ]);
    expect(r.state.phase).toBe('main');
  });
});

describe('special building with five and six seats', () => {
  const between = (seats: number, mode: 'base' | 'expansion' = 'base') =>
    must(started({ seats }, mode), { type: 'end_turn', player: 0 }).state;

  it('is open to everyone but the player who just finished, until the roll', () => {
    const s = between(5);
    expect([s.phase, s.current]).toEqual(['roll', 1]);
    const who = [0, 1, 2, 3, 4].filter((p) => legalTypes(s, p as PlayerId).has('build_road'));
    expect(who).toEqual([1, 2, 3, 4]);
    const a = getLegalActions(s, 3).find((x) => x.type === 'build_road') as Action;
    const r = must(s, a);
    expect(ofType(r.events, 'payment_due')).toHaveLength(1);
    expect([r.state.phase, r.state.current]).toEqual(['roll', 1]);
    expect(errorCode(s, { type: 'build_road', player: 0, edge: 0 })).toBe('WRONG_PHASE');
    const after = roll(r.state, 8).state;
    expect(errorCode(after, { ...a, player: 3 })).toBe('NOT_YOUR_TURN');
  });

  it('is not there for four seats, nor before the first turn', () => {
    expect(legalTypes(between(4), 2).size).toBe(0);
    const first = { ...started({ seats: 6 }), phase: 'roll' as const, lastRoll: null };
    expect(legalTypes(first, 2).size).toBe(0);
  });

  it('lets no one play a card or move a piece, and what is bought may act next turn', () => {
    let s = between(5, 'expansion');
    for (const t of legalTypes(s, 2))
      expect([
        'build_road',
        'build_settlement',
        'build_city',
        'build_rampart',
        'build_knight',
        'activate_knight',
        'promote_knight',
        'improve',
      ]).toContain(t);
    // roads on both sides, so the knight has somewhere to go
    for (let i = 0; i < 4; i++)
      s = must(s, getLegalActions(s, 1).find((x) => x.type === 'build_road') as Action).state;
    const knight = getLegalActions(s, 1).find((x) => x.type === 'build_knight');
    s = must(s, knight as Action).state;
    s = must(s, { ...(knight as { vertex: number }), type: 'activate_knight', player: 1 }).state;
    const rolled = roll(s, 8).state;
    const moves = { ...rolled, phase: 'main' as const, exp: { ...rolled.exp, choice: null } };
    expect(legalTypes(moves as GameState, 1).has('move_knight')).toBe(true);
  });
});

describe('points and winning', () => {
  it('adds points of real cards for any seat, never below zero', () => {
    const s = started({ seats: 3 });
    const r = must(s, { type: 'add_points', player: 2, amount: 1 });
    expect(victoryPoints(r.state, 2)).toBe(victoryPoints(s, 2) + 1);
    expect(r.events).toContainEqual({ type: 'points_added', player: 2, amount: 1 });
    expect(errorCode(s, { type: 'add_points', player: 2, amount: -1 })).toBe('BAD_CHOICE');
    expect(errorCode(s, { type: 'add_points', player: 2, amount: 0.5 })).toBe('INVALID_ACTION');
    expect(must(r.state, { type: 'add_points', player: 2, amount: -1 }).state).toEqual(s);
  });

  it('asks once when the seat on turn has enough, and ends only when told', () => {
    let s = started({ seats: 2 });
    expect(errorCode(s, { type: 'declare_win', player: 0 })).toBe('NOT_ENOUGH_POINTS');
    s = must(s, { type: 'add_points', player: 1, amount: 5 }).state;
    s = must(s, { type: 'add_points', player: 1, amount: 3 }).state; // 10, but not on turn
    expect(s.phase).toBe('main');
    const turn = must(s, { type: 'end_turn', player: 0 });
    expect(turn.events).toContainEqual({ type: 'win_ready', player: 1 });
    const later = must(turn.state, { type: 'add_points', player: 1, amount: 1 });
    expect(ofType(later.events, 'win_ready')).toEqual([]);
    expect(later.state.phase).toBe('roll');
    expect(legalTypes(later.state, 1).has('declare_win')).toBe(true);
    expect(errorCode(later.state, { type: 'declare_win', player: 0 })).toBe('NOT_YOUR_TURN');
    const won = must(later.state, { type: 'declare_win', player: 1 });
    expect([won.state.phase, won.state.winner]).toEqual(['game_over', 1]);
    expect(won.events).toContainEqual({ type: 'game_won', player: 1 });
    expect(checkInvariants(won.state)).toEqual([]);
  });

  it('pays the island points once, also to seat six', () => {
    const s = table({ seats: 6, islands: true });
    const isle = s.board.hexes.findIndex((h) => h.terrain === 'gold');
    const v = corners(s, isle)[0] as number;
    const edge = (topologyFor(s.board).vertexEdges[v] as readonly number[])[0] as number;
    const at: GameState = {
      ...put(s, 5, { roads: [edge] }),
      phase: 'main',
      current: 5,
      turnNumber: 3,
    };
    const r = must(at, { type: 'build_settlement', player: 5, vertex: v });
    expect(ofType(r.events, 'island_bonus')).toHaveLength(1);
    expect(victoryPoints(r.state, 5)).toBe(3);
  });
});

describe('a bot game', () => {
  it('knows none of the table actions', () => {
    const s = started({ seats: 4 });
    const bot = { ...s };
    delete (bot as { table?: unknown }).table;
    for (const a of [
      { type: 'add_points', player: 0, amount: 1 },
      { type: 'declare_win', player: 0 },
      { type: 'play_by_hand', player: 0, card: 'monopoly' },
    ])
      expect(applyAction(bot, a)).toMatchObject({ error: { code: 'WRONG_PHASE' } });
  });
});
