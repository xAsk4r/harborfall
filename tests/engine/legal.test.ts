import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createGame,
  getLegalActions,
  parseAction,
  redactEvent,
  viewFor,
  type Action,
  type PlayerId,
} from '../../src/engine';
import {
  actingPlayer,
  build,
  deepFreeze,
  finishSetup,
  hand,
  hexVerts,
  inPhase,
  must,
  productionBoard,
  rigRoll,
  setHand,
} from './helpers';

describe('getLegalActions', () => {
  it('every legal action applies successfully along random playthroughs', () => {
    for (let seed = 1; seed <= 15; seed++) {
      let s = createGame({ seed });
      let n = 0;
      let rng = seed;
      while (s.phase !== 'game_over' && n++ < 250) {
        const who = actingPlayer(s);
        const legal = getLegalActions(s, who);
        expect(legal.length).toBeGreaterThan(0);
        for (const a of legal) expect(applyAction(s, a).ok).toBe(true);
        rng = (rng * 1103515245 + 12345) >>> 0;
        s = must(s, legal[rng % legal.length] as Action).state;
      }
    }
  });

  it('is empty for players who cannot act, and after game over', () => {
    const s = createGame({ seed: 2 });
    expect(getLegalActions(s, 1)).toEqual([]);
    expect(getLegalActions({ ...s, phase: 'game_over' }, 0)).toEqual([]);
    expect(getLegalActions(inPhase(s, 'roll'), 0)).toEqual([{ type: 'roll_dice', player: 0 }]);
    expect(getLegalActions(inPhase(s, 'main'), 0)).toEqual([{ type: 'end_turn', player: 0 }]);
  });

  it('setup: 54 settlement spots at the start, then only edges of the pending settlement', () => {
    const s = createGame({ seed: 4 });
    expect(getLegalActions(s, 0)).toHaveLength(54);
    const a = must(s, { type: 'place_setup_settlement', player: 0, vertex: 0 }).state;
    expect(getLegalActions(a, 0).every((x) => x.type === 'place_setup_road')).toBe(true);
    expect(getLegalActions(a, 0)).toHaveLength(2); // vertex 0 is a coastal corner with 2 edges
  });

  it('robber phases list hexes and victims; discard lists every exact-size hand', () => {
    let s = inPhase(productionBoard(), 'move_robber');
    expect(getLegalActions(s, 0)).toHaveLength(18);
    s = build(s, hexVerts(0)[0] as number, 1);
    s = setHand(s, 1, hand({ ore: 1 }));
    const st = must(s, { type: 'move_robber', player: 0, hex: 0 }).state;
    expect(getLegalActions(st, 0)).toEqual([{ type: 'steal', player: 0, victim: 1 }]);
    const d = must(
      rigRoll(setHand(productionBoard(), 2, hand({ wood: 2, brick: 2, wool: 2, grain: 2 })), 7),
      { type: 'roll_dice', player: 0 },
    ).state;
    const opts = getLegalActions(d, 2);
    expect(opts.length).toBeGreaterThan(1);
    for (const o of opts) {
      if (o.type !== 'discard') throw new Error('unexpected');
      expect(Object.values(o.cards).reduce((a, b) => a + b, 0)).toBe(4);
    }
    expect(getLegalActions(d, 0)).toEqual([]);
  });
});

describe('parseAction', () => {
  it('rejects malformed input without throwing', () => {
    const junk: unknown[] = [
      undefined,
      5,
      'x',
      [],
      {},
      { type: 'discard', player: 0, cards: { wood: -1, brick: 0, wool: 0, grain: 0, ore: 0 } },
      { type: 'discard', player: 0, cards: { wood: 1 } },
      {
        type: 'discard',
        player: 0,
        cards: { gold: 1, wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 },
      },
      { type: 'discard', player: 0, cards: [] },
      { type: 'steal', player: 0, victim: 9 },
      { type: 'move_robber', player: 0, hex: 19 },
      { type: 'move_robber', player: 1.5, hex: 1 },
    ];
    for (const j of junk) expect(parseAction(j).ok).toBe(false);
    expect(parseAction({ type: 'steal', player: 0, victim: 1 }).ok).toBe(true);
    expect(parseAction({ type: 'discard', player: 0, cards: hand({ wood: 2 }) }).ok).toBe(true);
  });
});

describe('viewFor', () => {
  it('hides other hands, deck order and rng; keeps own hand', () => {
    let s = createGame({ seed: 8 });
    s = setHand(setHand(s, 0, hand({ wood: 3 })), 1, hand({ ore: 2, wool: 1 }));
    const v = viewFor(s, 0);
    expect(v.me.hand).toEqual(hand({ wood: 3 }));
    expect(v.others).toHaveLength(3);
    expect(v.others.find((o) => o.id === 1)?.handCount).toBe(3);
    expect(v.devDeckCount).toBe(25);
    const json = JSON.stringify(v);
    expect('devDeck' in v).toBe(false);
    expect('rng' in v).toBe(false);
    expect(json).not.toContain('"ore":2');
    expect(JSON.parse(json)).toEqual(v);
  });

  it('redacts stolen card for bystanders only', () => {
    const ev = { type: 'card_stolen', thief: 0, victim: 1, resource: 'ore' } as const;
    expect(redactEvent(ev, 2 as PlayerId)).toEqual({ ...ev, resource: null });
    expect(redactEvent(ev, 0)).toEqual(ev);
    expect(redactEvent(ev, 1)).toEqual(ev);
    expect(redactEvent({ type: 'turn_started', player: 0 }, 2)).toEqual({
      type: 'turn_started',
      player: 0,
    });
  });
});

describe('immutability', () => {
  it('applyAction never mutates a deeply frozen input', () => {
    const s = deepFreeze(finishSetup(createGame({ seed: 6 })));
    const r = applyAction(s, { type: 'roll_dice', player: 0 });
    expect(r.ok).toBe(true);
    expect(s.phase).toBe('roll');
  });
});
