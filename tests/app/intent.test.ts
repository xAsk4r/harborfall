import { describe, expect, it } from 'vitest';
import type { Action } from '../../src/engine';
import { intentOf, narrow, stepsOf } from '../../src/app/intent';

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
