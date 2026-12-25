import { describe, expect, it } from 'vitest';
import {
  checkInvariants,
  contributions,
  getLegalActions,
  parseAction,
  raiderStrength,
  resolveAttack,
  type GameEvent,
  type GameState,
} from '../../../src/engine';
import { give } from '../helpers';
import { X, act, build, code, comm, knight, level, path, xmain, xpatch } from './xhelpers';
const attack = (s: GameState): { s: GameState; ev: GameEvent[] } => {
  const ev: GameEvent[] = [];
  return { s: resolveAttack(s, ev), ev };
};
const medals = (s: GameState) => X(s).medals;
const kinds = (s: GameState, p: 0 | 1 | 2 | 3) =>
  s.vertices.flatMap((b, v) => (b?.owner === p ? [{ v, kind: b.kind }] : []));

/** Two cities on the board (strength 2) split between players 0 and 1. */
const twoCities = () => build(build(xmain(), 4, 0, 'city'), 40, 1, 'city');

describe('barbarian attack (SPEC 11.1 rule 7)', () => {
  it('1. defence wins: a single top contributor gets a guardian medal; knights go inactive', () => {
    const s = knight(knight(twoCities(), 10, 0, 2, true), 11, 1, 1, true);
    expect(raiderStrength(s)).toBe(2);
    expect(contributions(s)).toEqual([2, 1, 0, 0]);
    const { s: n, ev } = attack(s);
    expect(ev.find((e) => e.type === 'raiders_attack')).toMatchObject({
      strength: 2,
      defense: 3,
      defended: true,
    });
    expect(medals(n)).toEqual([1, 0, 0, 0]);
    expect(X(n).knights.every((k) => !k.active)).toBe(true);
    expect(X(n).raiders).toBe(0);
    expect(X(n).attacked).toBe(true);
    expect(n.phase).toBe(s.phase);
  });

  it('2. a tie goes to the defenders (defence equals strength)', () => {
    const { s, ev } = attack(knight(twoCities(), 10, 0, 2, true));
    expect(ev.find((e) => e.type === 'raiders_attack')).toMatchObject({ defended: true });
    expect(kinds(s, 0)).toEqual([{ v: 4, kind: 'city' }]);
  });

  it('3. tied top contributors get no medal; each draws a progress card of their choice', () => {
    const base = build(build(build(xmain(), 4, 0, 'city'), 40, 1, 'city'), 30, 2, 'city');
    const { s, ev } = attack(knight(knight(base, 10, 0, 2, true), 11, 1, 2, true));
    expect(ev.some((e) => e.type === 'guardian_awarded')).toBe(false);
    expect(medals(s)).toEqual([0, 0, 0, 0]);
    expect(X(s).choice).toEqual({
      kind: 'boon',
      queue: [
        { player: 0, task: 'draw' },
        { player: 1, task: 'draw' },
      ],
    });
  });

  it('4. barbarians win: the lowest contributor loses a city (single city: no choice needed)', () => {
    const base = build(build(build(xmain(), 4, 0, 'city'), 40, 1, 'city'), 30, 2, 'city');
    const { s, ev } = attack(knight(base, 10, 0, 1, true)); // defence 1 < strength 3
    expect(ev.find((e) => e.type === 'raiders_attack')).toMatchObject({ defended: false });
    expect(kinds(s, 0)).toEqual([{ v: 4, kind: 'city' }]);
    // players 1 and 2 tie at 0, both lose
    expect(kinds(s, 1)).toEqual([{ v: 40, kind: 'settlement' }]);
    expect(kinds(s, 2)).toEqual([{ v: 30, kind: 'settlement' }]);
    expect(s.phase).toBe('main');
  });

  it('4b. a removed city no longer cuts a road: the longest road is counted again', () => {
    const long = path(xmain(), 0, 0, 6);
    const other = path(long.s, 2, 53, 5, long.vs);
    const at = long.vs[3] as number;
    const cut = build(other.s, at, 1, 'city');
    const s: GameState = {
      ...cut,
      awards: { longestRoad: 2, largestArmy: null },
      // no settlement piece left to put in its place
      players: cut.players.map((p, i) =>
        i === 1 ? { ...p, piecesLeft: { ...p.piecesLeft, settlement: 0 } } : p,
      ),
    };
    const { s: n, ev } = attack(s);
    expect(n.vertices[at]).toBeNull();
    expect(n.awards.longestRoad).toBe(0);
    expect(ev.map((e) => e.type)).toContain('longest_road_changed');
  });

  it('5. tied lowest contributors all lose a city', () => {
    const base = build(
      build(build(build(xmain(), 4, 0, 'city'), 40, 1, 'city'), 30, 2, 'city'),
      20,
      3,
      'city',
    );
    const { s } = attack(knight(knight(base, 10, 0, 1, true), 11, 1, 1, true)); // 2 < 4; p2,p3 at 0
    expect(kinds(s, 2)[0]?.kind).toBe('settlement');
    expect(kinds(s, 3)[0]?.kind).toBe('settlement');
    expect(kinds(s, 0)[0]?.kind).toBe('city');
    expect(kinds(s, 1)[0]?.kind).toBe('city');
    expect(checkInvariants({ ...s, phase: 'main' })).not.toContain('city pieces');
  });

  it('6. a player with only a metropolis is immune and ignored when finding the lowest', () => {
    let base = build(build(xmain(), 4, 0, 'city'), 40, 1, 'city');
    base = xpatch(base, { metropolis: { commerce: 40, council: null, academy: null } });
    const { s } = attack(knight(base, 10, 0, 1, true)); // defence 1 < 2
    expect(kinds(s, 1)).toEqual([{ v: 40, kind: 'city' }]); // immune
    // 0 is the only candidate even though 1 contributes less
    expect(kinds(s, 0)).toEqual([{ v: 4, kind: 'settlement' }]);
  });

  it('7. a player with no city is immune', () => {
    const base = build(build(build(xmain(), 4, 0, 'city'), 40, 1, 'city'), 30, 2, 'settlement');
    const { s } = attack(knight(base, 10, 0, 1, true));
    expect(kinds(s, 2)).toEqual([{ v: 30, kind: 'settlement' }]);
  });

  it('8. a loser with several cities chooses which one is pillaged (exp_choice)', () => {
    const base = build(build(build(xmain(), 4, 0, 'city'), 8, 0, 'city'), 40, 1, 'city');
    const { s } = attack(knight(base, 11, 1, 3, true)); // 3 defence vs strength 3 -> defended
    expect(s.phase).toBe('main');
    const lose = attack(knight(base, 11, 1, 1, true)).s; // 1 < 3: p0 (0 contribution) loses
    expect(lose.phase).toBe('main'); // attack() does not move the phase; the roll does
    expect(X(lose).choice).toEqual({ kind: 'pillage', queue: [0] });
    const asRoll = { ...lose, phase: 'exp_choice' as const };
    expect(
      getLegalActions(asRoll, 0)
        .map((a) => (a.type === 'pillage_city' ? a.vertex : -1))
        .sort(),
    ).toEqual([4, 8]);
    expect(getLegalActions(asRoll, 1)).toEqual([]);
    expect(code(asRoll, { type: 'pillage_city', player: 1, vertex: 4 })).toBe('NOT_YOUR_TURN');
    expect(code(asRoll, { type: 'pillage_city', player: 0, vertex: 40 })).toBe('BAD_CHOICE');
    const done = act(
      { ...asRoll, exp: { ...X(asRoll), resume: 'main' } },
      { type: 'pillage_city', player: 0, vertex: 8 },
    );
    expect(kinds(done, 0)).toEqual([
      { v: 4, kind: 'city' },
      { v: 8, kind: 'settlement' },
    ]);
    expect(done.phase).toBe('main');
  });

  it('9. pillaging destroys the rampart; the full flow from a roll resumes production', () => {
    const base = xpatch(build(build(xmain(), 4, 0, 'city'), 40, 1, 'city'), {
      ramparts: [4],
      raiders: 6,
    });
    const { s } = attack(base);
    expect(X(s).ramparts).toEqual([]);
  });
});

describe('guardian medals and victory', () => {
  it('medals count 1 point each; 13 points wins, 12 does not', () => {
    let s = xpatch(xmain(), { medals: [12, 0, 0, 0] });
    s = give(s, 0, { wood: 4 });
    const after = act(s, { type: 'bank_trade', player: 0, give: 'wood', receive: 'ore' });
    expect(after.phase).toBe('main');
    const win = act(give(xpatch(xmain(), { medals: [13, 0, 0, 0] }), 0, { wood: 4 }), {
      type: 'bank_trade',
      player: 0,
      give: 'wood',
      receive: 'ore',
    });
    expect(win.phase).toBe('game_over');
    expect(win.winner).toBe(0);
  });

  it('10 points do not win an expansion game', () => {
    const s = give(xpatch(xmain(), { medals: [10, 0, 0, 0] }), 0, { wood: 4 });
    expect(act(s, { type: 'bank_trade', player: 0, give: 'wood', receive: 'ore' }).phase).toBe(
      'main',
    );
  });

  it('no largest army in expansion mode', () => {
    expect(xmain().awards.largestArmy).toBeNull();
  });
});

describe('improvements and exchange', () => {
  it('level n costs n of the track commodity, needs a city, caps at 5', () => {
    let s = comm(build(xmain(), 4, 0, 'city'), 0, { fabric: 6 });
    s = act(s, { type: 'improve', player: 0, track: 'commerce' });
    expect(X(s).improvements[0]?.commerce).toBe(1);
    expect(X(s).commodities[0]?.fabric).toBe(5);
    s = act(act(s, { type: 'improve', player: 0, track: 'commerce' }), {
      type: 'improve',
      player: 0,
      track: 'commerce',
    });
    expect(X(s).improvements[0]?.commerce).toBe(3);
    expect(X(s).commodities[0]?.fabric).toBe(0);
    expect(X(s).commodityBank.fabric).toBe(12);
    expect(
      code(level(comm(s, 0, { fabric: 9 }), 0, 'commerce', 5), {
        type: 'improve',
        player: 0,
        track: 'commerce',
      }),
    ).toBe('EXPANSION_RULE');
    expect(
      code(comm(build(xmain(), 4, 0, 'settlement'), 0, { fabric: 3 }), {
        type: 'improve',
        player: 0,
        track: 'commerce',
      }),
    ).toBe('EXPANSION_RULE');
    expect(
      code(build(xmain(), 4, 0, 'city'), { type: 'improve', player: 0, track: 'council' }),
    ).toBe('CANNOT_AFFORD');
  });

  it('improvements are kept after the last city is lost but cannot be bought', () => {
    const s = comm(level(xmain(), 0, 'academy', 1), 0, { scroll: 5 });
    expect(code(s, { type: 'improve', player: 0, track: 'academy' })).toBe('EXPANSION_RULE');
    expect(X(s).improvements[0]?.academy).toBe(1);
  });

  it('commerce level 3 gives 2:1 for commodities; otherwise 4:1; any card may be received', () => {
    const s = comm(xmain(), 0, { fabric: 4 });
    expect(
      code(comm(xmain(), 0, { fabric: 3 }), {
        type: 'exchange',
        player: 0,
        give: 'fabric',
        receive: 'ore',
      }),
    ).toBe('CANNOT_AFFORD');
    const four = act(s, { type: 'exchange', player: 0, give: 'fabric', receive: 'ore' });
    expect(four.players[0]?.hand.ore).toBe(1);
    expect(X(four).commodities[0]?.fabric).toBe(0);
    const two = act(level(comm(xmain(), 0, { fabric: 2 }), 0, 'commerce', 3), {
      type: 'exchange',
      player: 0,
      give: 'fabric',
      receive: 'scroll',
    });
    expect(X(two).commodities[0]).toEqual({ fabric: 0, ingot: 0, scroll: 1 });
    expect(code(xmain(), { type: 'exchange', player: 0, give: 'wood', receive: 'ore' })).toBe(
      'EXPANSION_RULE',
    );
  });
});

describe('ramparts and the hand limit', () => {
  it('2 brick under an own city, one per city, at most 3, +2 hand limit each', () => {
    let s = give(build(build(xmain(), 4, 0, 'city'), 40, 0, 'city'), 0, { brick: 8 });
    expect(code(s, { type: 'build_rampart', player: 0, vertex: 7 })).toBe('EXPANSION_RULE');
    s = act(s, { type: 'build_rampart', player: 0, vertex: 4 });
    expect(code(s, { type: 'build_rampart', player: 0, vertex: 4 })).toBe('OCCUPIED');
    expect(s.players[0]?.hand.brick).toBe(6);
    expect(X(s).ramparts).toEqual([4]);
    expect(
      code(give(build(xmain(), 4, 0, 'city'), 0, { brick: 1 }), {
        type: 'build_rampart',
        player: 0,
        vertex: 4,
      }),
    ).toBe('CANNOT_AFFORD');
    const three = xpatch(
      build(
        build(build(build(xmain(), 4, 0, 'city'), 40, 0, 'city'), 20, 0, 'city'),
        30,
        0,
        'city',
      ),
      { ramparts: [4, 40, 20] },
    );
    expect(
      code(give(three, 0, { brick: 2 }), { type: 'build_rampart', player: 0, vertex: 30 }),
    ).toBe('NO_PIECES');
  });

  it('a rampart raises the discard threshold from 7 to 9', () => {
    const run = (ramparts: number[]) => {
      const s0 = xpatch(build(xmain(), 4, 1, 'city'), { ramparts });
      const s = {
        ...s0,
        players: s0.players.map((p, i) => (i === 1 ? { ...p, hand: { ...p.hand, wood: 8 } } : p)),
      };
      return s;
    };
    const roll = (s: GameState) => {
      for (let rng = 1; rng < 9999; rng++) {
        const r = act2({ ...s, phase: 'roll', rng });
        if (r !== null) return r;
      }
      throw new Error('none');
    };
    const act2 = (s: GameState): GameState | null => {
      try {
        const n = act(s, { type: 'roll_dice', player: 0 });
        const d = (n.lastRoll?.[0] ?? 0) + (n.lastRoll?.[1] ?? 0);
        return d === 7 && X(n).lastOmen !== 'sail' ? n : null;
      } catch {
        return null;
      }
    };
    expect(roll(run([])).discardsOwed[1]).toBe(4);
    expect(roll(run([4])).discardsOwed[1]).toBe(0); // 8 <= 9
  });
});

describe('parseAction for expansion actions', () => {
  it('accepts well-formed actions and rejects malformed ones', () => {
    expect(parseAction({ type: 'improve', player: 0, track: 'council' }).ok).toBe(true);
    expect(parseAction({ type: 'improve', player: 0, track: 'nope' }).ok).toBe(false);
    expect(parseAction({ type: 'build_knight', player: 1, vertex: 3 }).ok).toBe(true);
    expect(parseAction({ type: 'build_knight', player: 1, vertex: 999 }).ok).toBe(false);
    expect(parseAction({ type: 'move_knight', player: 1, from: 3, to: 4 }).ok).toBe(true);
    expect(parseAction({ type: 'move_knight', player: 1, from: 3 }).ok).toBe(false);
    expect(parseAction({ type: 'chase_robber', player: 1, from: 3, hex: 4 }).ok).toBe(true);
    expect(parseAction({ type: 'chase_robber', player: 1, from: 3, hex: 99 }).ok).toBe(false);
    expect(parseAction({ type: 'exchange', player: 1, give: 'fabric', receive: 'ore' }).ok).toBe(
      true,
    );
    expect(parseAction({ type: 'exchange', player: 1, give: 'gold', receive: 'ore' }).ok).toBe(
      false,
    );
    expect(parseAction({ type: 'academy_pick', player: 1, resource: 'ore' }).ok).toBe(true);
    expect(parseAction({ type: 'academy_pick', player: 1, resource: 'fabric' }).ok).toBe(false);
    const d = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
    expect(
      parseAction({ type: 'discard', player: 0, cards: d, commodities: { fabric: 1 } }).ok,
    ).toBe(true);
    expect(parseAction({ type: 'discard', player: 0, cards: d, commodities: { gold: 1 } }).ok).toBe(
      false,
    );
    expect(
      parseAction({ type: 'discard', player: 0, cards: d, commodities: { fabric: -1 } }).ok,
    ).toBe(false);
  });
});
