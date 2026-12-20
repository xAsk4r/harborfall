import { describe, expect, it } from 'vitest';
import { canonicalJson, createGame, hashState } from '../../src/engine';
import { play } from './helpers';

describe('determinism', () => {
  it('same seed + same choices => identical final state hash across 100 seeds', () => {
    const hashes = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      const a = play(seed, 120, true);
      const b = play(seed, 120);
      expect(hashState(a)).toBe(hashState(b));
      expect(a).toEqual(b);
      hashes.add(hashState(a));
    }
    expect(hashes.size).toBe(100);
  });

  it('hash is key-order independent and sensitive to change', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe('{"a":[2,{"c":2,"d":1}],"b":1}');
    expect(canonicalJson(undefined)).toBe('null');
    expect(hashState({ a: 1, b: 2 })).toBe(hashState({ b: 2, a: 1 }));
    expect(hashState({ a: 1 })).not.toBe(hashState({ a: 2 }));
    expect(hashState(createGame({ seed: 1 }))).not.toBe(hashState(createGame({ seed: 2 })));
  });
});
