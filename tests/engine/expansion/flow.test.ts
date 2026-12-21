import { describe, expect, it } from 'vitest';
import { createBotRng, createRandomBot, decideSync, nextActor } from '../../../src/bots';
import {
  applyAction,
  checkInvariants,
  createGame,
  getLegalActions,
  viewFor,
  type GameState,
} from '../../../src/engine';
import { deepFreeze } from '../helpers';
import { X, act, build, dice, omen, rollWhere, xmain, xpatch } from './xhelpers';

describe('a roll that ends in an attack', () => {
  it('asks the loser to choose a city, then carries on with production and main', () => {
    const s = xpatch(build(build(build(xmain(), 4, 0, 'city'), 8, 0, 'city'), 40, 1, 'city'), {
      raiders: 6,
    });
    const r = rollWhere(s, (e) => omen(e) === 'sail' && dice(e) !== 7);
    // player 0 and 1 both have no knights: lowest tie -> both lose; player 0 must choose
    expect(r.state.phase).toBe('exp_choice');
    expect(X(r.state).choice).toMatchObject({ kind: 'pillage', queue: [0] });
    expect(nextActorOf(r.state)).toBe(0);
    const done = act(r.state, { type: 'pillage_city', player: 0, vertex: 8 });
    expect(done.phase).toBe('main');
    expect(X(done).choice).toBeNull();
  });
});

const nextActorOf = (s: GameState) => nextActor(s);

describe('engine contract in expansion mode', () => {
  it('every legal action applies, inputs are never mutated, invariants hold', () => {
    for (const seed of [2, 7]) {
      let s = createGame({ seed, mode: 'expansion' });
      const bot = createRandomBot();
      const rng = createBotRng(seed);
      for (let i = 0; i < 700 && s.phase !== 'game_over'; i++) {
        deepFreeze(s);
        const who = nextActor(s);
        const legal = getLegalActions(s, who);
        expect(legal.length).toBeGreaterThan(0);
        if (i % 5 === 0) for (const a of legal) expect(applyAction(s, a).ok).toBe(true);
        const a = decideSync(bot, viewFor(s, who), legal, rng).action;
        const r = applyAction(s, a);
        if (!r.ok) throw new Error(`${a.type}: ${r.error.message}`);
        s = r.state;
        expect(checkInvariants(s)).toEqual([]);
      }
      expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    }
  });

  it('every legal progress-card and prompt action applies (each new type is reached)', () => {
    const NEW = new Set([
      'play_boon',
      'draw_boon',
      'discard_boon',
      'give_cards',
      'take_cards',
      'take_boon',
      'surrender_knight',
    ]); // place_capital is rare in random play; boons.test checks its legal list directly
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40 && seen.size < NEW.size; seed++) {
      let s = createGame({ seed, mode: 'expansion' });
      const bot = createRandomBot();
      const rng = createBotRng(seed);
      while (s.phase !== 'game_over' && s.turnNumber <= 600) {
        const who = nextActor(s);
        const legal = getLegalActions(s, who);
        for (const a of legal) {
          if (!NEW.has(a.type)) continue;
          seen.add(a.type);
          expect(applyAction(s, a).ok).toBe(true);
        }
        const r = applyAction(s, decideSync(bot, viewFor(s, who), legal, rng).action);
        if (!r.ok) throw new Error(r.error.message);
        s = r.state;
      }
    }
    expect([...seen].sort()).toEqual([...NEW].sort());
  }, 60_000);
});
