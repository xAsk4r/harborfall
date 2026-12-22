import { describe, expect, it } from 'vitest';
import type { Action } from '../../src/engine';
import { intentOf, narrow, nextSteps, stepsOf, type Step } from '../../src/app/intent';

const fm = (vertices: number[]): Action => ({
  type: 'play_boon',
  player: 0,
  card: 'forge_master',
  vertices,
});

describe('intent narrowing', () => {
  it('groups actions by the button they come from', () => {
    expect(intentOf({ type: 'build_knight', player: 0, vertex: 3 }, 'main')).toBe('knight_build');
    expect(intentOf({ type: 'discard_boon', player: 0, card: 'rally' }, 'main')).toBe(
      'discard_boon',
    );
    expect(intentOf({ type: 'discard_boon', player: 0, card: 'rally' }, 'exp_choice')).toBe(
      'prompt',
    );
    expect(intentOf(fm([1]), 'main')).toBe('boon:forge_master');
    expect(intentOf({ type: 'end_turn', player: 0 }, 'main')).toBeNull();
  });

  it('offers only prefixes of legal actions, with a finish option for shorter ones', () => {
    const legal = [fm([1]), fm([2]), fm([1, 2]), fm([2, 1])];
    const first = narrow(legal, []);
    expect(first.next.map((s) => (s.kind === 'vertex' ? s.id : -1))).toEqual([1, 2]);
    const after = narrow(legal, stepsOf(fm([1])));
    expect(after.finish).toEqual(fm([1]));
    expect(after.next).toEqual([{ kind: 'vertex', id: 2 }]);
    expect(narrow(legal, stepsOf(fm([1, 2]))).done).toEqual(fm([1, 2]));
  });

  it('commits at once when a single action is left', () => {
    const one: Action = { type: 'play_boon', player: 0, card: 'rally' };
    expect(narrow([one], []).done).toEqual(one);
    const moves: Action[] = [
      { type: 'move_knight', player: 0, from: 4, to: 9 },
      { type: 'move_knight', player: 0, from: 4, to: 11 },
      { type: 'move_knight', player: 0, from: 7, to: 9 },
    ];
    expect(narrow(moves, [{ kind: 'vertex', id: 7 }]).done).toEqual(moves[2]);
  });
});

describe('seafaring intents', () => {
  const move = (from: number, to: number): Action => ({ type: 'move_ship', player: 0, from, to });

  it('asks for a ship, then a destination, and never sails without the second pick', () => {
    expect(intentOf(move(1, 2), 'main')).toBe('move_ship');
    const legal = [move(1, 2), move(4, 9), move(4, 11)];
    expect(nextSteps(legal, []).next).toEqual([
      { kind: 'edge', id: 1 },
      { kind: 'edge', id: 4 },
    ]);
    const one = nextSteps(legal, [{ kind: 'edge', id: 1 }]);
    expect(one).toEqual({ done: null, next: [{ kind: 'edge', id: 2 }], finish: null });
    expect(nextSteps(legal, stepsOf(move(1, 2))).done).toEqual(move(1, 2));
  });

  it('asks robber or pirate before the hex, only when the pirate may move', () => {
    const robber: Action = { type: 'move_robber', player: 0, hex: 3 };
    const pirate: Action = { type: 'move_pirate', player: 0, hex: 7 };
    expect(intentOf(robber, 'move_robber')).toBeNull();
    expect(intentOf(robber, 'move_robber', true)).toBe('blockade');
    expect(intentOf(pirate, 'move_robber', true)).toBe('blockade');
    const first = nextSteps([robber, pirate], []);
    expect(first.next).toEqual([
      { kind: 'opt', key: 'piece:robber' },
      { kind: 'opt', key: 'piece:pirate' },
    ]);
    // one hex left is still picked by the player
    expect(nextSteps([robber, pirate], [first.next[1] as Step]).next).toEqual([
      { kind: 'hex', id: 7 },
    ]);
  });

  it('offers gold as a prompt and the pirate among the knight chases', () => {
    const gold: Action = { type: 'pick_gold', player: 0, resource: 'ore' };
    expect(intentOf(gold, 'gold')).toBe('prompt');
    expect(stepsOf(gold)).toEqual([{ kind: 'opt', key: 'res:ore' }]);
    const chase: Action = { type: 'chase_pirate', player: 0, from: 4, hex: 7 };
    expect(intentOf(chase, 'main')).toBe('knight_chase');
    expect(stepsOf(chase)).toEqual([
      { kind: 'vertex', id: 4 },
      { kind: 'hex', id: 7 },
    ]);
  });

  it('still confirms the first target when a single action is offered', () => {
    const only: Action = { type: 'build_knight', player: 0, vertex: 3 };
    expect(nextSteps([only], []).next).toEqual([{ kind: 'vertex', id: 3 }]);
  });
});
