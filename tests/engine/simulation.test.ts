import { describe, expect, it } from 'vitest';
import { createBotRng, createRandomBot, decideSync, nextActor } from '../../src/bots';
import { type Bot, type BotRng } from '../../src/bots';
import {
  applyAction,
  checkInvariants,
  createGame,
  getLegalActions,
  redactEvent,
  viewFor,
  type Action,
} from '../../src/engine';

describe('RandomBot + invariants', () => {
  it('plays whole games; every legal action applies; invariants hold after every action', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let s = createGame({ seed });
      const bots = [0, 1, 2, 3].map(() => createRandomBot());
      const rngs = [0, 1, 2, 3].map((p) => createBotRng(seed + p));
      let steps = 0;
      while (s.phase !== 'game_over' && s.turnNumber < 500 && steps++ < 6000) {
        const who = nextActor(s);
        const legal = getLegalActions(s, who);
        if (steps % 7 === 0) for (const a of legal) expect(applyAction(s, a).ok).toBe(true);
        const view = viewFor(s, who);
        const d = decideSync(bots[who] as Bot, view, legal, rngs[who] as BotRng);
        expect(d.fallback).toBe(false);
        const choice = d.action;
        expect(legal).toContainEqual(choice);
        const r = applyAction(s, choice);
        if (!r.ok) throw new Error(`${choice.type}: ${r.error.message}`);
        s = r.state;
        expect(checkInvariants(s)).toEqual([]);
      }
    }
    // six whole games: over the default 5 s under coverage instrumentation
  }, 60_000);

  it('RandomBot refuses an empty legal list and is deterministic per seed', () => {
    const view = viewFor(createGame({ seed: 1 }), 0);
    expect(() => createRandomBot().chooseAction(view, [], createBotRng(1))).toThrow();
    const legal: Action[] = Array.from({ length: 30 }, (_, i) => ({
      type: 'move_robber',
      player: 0,
      hex: i % 19,
    }));
    const a = createRandomBot();
    const b = createRandomBot();
    const ra = createBotRng(9);
    const rb = createBotRng(9);
    for (let i = 0; i < 10; i++)
      expect(a.chooseAction(view, legal, ra)).toEqual(b.chooseAction(view, legal, rb));
  });

  it('checkInvariants catches broken states', () => {
    const s = createGame({ seed: 1 });
    expect(checkInvariants({ ...s, bank: { ...s.bank, wood: 18 } })).toContain(
      'resource wood total 18 != 19',
    );
    expect(checkInvariants({ ...s, awards: { ...s.awards, longestRoad: 2 } })).toContain(
      'longest road holder invalid',
    );
    expect(checkInvariants({ ...s, awards: { ...s.awards, largestArmy: 1 } })).toContain(
      'largest army holder invalid',
    );
    expect(checkInvariants({ ...s, winner: 1 })).toContain('winner/phase mismatch');
    expect(checkInvariants({ ...s, robber: 99 })).toContain('robber off board');
    const v = s.vertices.map((b, i) =>
      i === 3 ? { owner: 0 as const, kind: 'city' as const } : b,
    );
    expect(checkInvariants({ ...s, vertices: v }).join()).toContain('city pieces');
  });

  it('hides a bought dev card from other players', () => {
    const ev = { type: 'dev_card_bought', player: 1, card: 'knight' } as const;
    expect(redactEvent(ev, 0)).toEqual({ ...ev, card: null });
    expect(redactEvent(ev, 1)).toEqual(ev);
  });
});
