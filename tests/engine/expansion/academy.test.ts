import { describe, expect, it } from 'vitest';
import { getLegalActions } from '../../../src/engine';
import { X, act, xmain, xpatch } from './xhelpers';

describe('academy queue', () => {
  it('ends when the pick empties the bank, so the next player is never left without an action', () => {
    const base = xmain();
    const s = xpatch(
      {
        ...base,
        phase: 'exp_choice',
        bank: { wood: 1, brick: 0, wool: 0, grain: 0, ore: 0 },
      },
      { choice: { kind: 'academy', queue: [0, 1] }, resume: 'main' },
    );
    const after = act(s, { type: 'academy_pick', player: 0, resource: 'wood' });
    expect(X(after).choice).toBeNull();
    expect(after.phase).toBe('main');
    expect(getLegalActions(after, after.current).length).toBeGreaterThan(0);
  });
});
