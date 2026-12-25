import { beforeEach, describe, expect, it } from 'vitest';
import { startTable } from '../../src/engine';
import { loadTableSession, saveTableSession } from '../../src/app/save';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  } as Storage;
});

describe('the stored table', () => {
  it('comes back as it was', () => {
    expect(loadTableSession()).toEqual({ session: null, problem: null });
    const t = startTable({ seed: 5, names: ['a', 'b', 'c'], islands: true });
    expect(saveTableSession(t)).toBe(true);
    expect(loadTableSession()).toEqual({ session: t, problem: null });
  });

  it('reports a table of the older screen, or a damaged one, instead of opening it', () => {
    store.set('harborfall.table.v1', '{"mode":"base","seats":[]}');
    expect(loadTableSession()).toEqual({ session: null, problem: 'old' });
    store.set('harborfall.table.v2', '{"v":2');
    expect(loadTableSession()).toEqual({ session: null, problem: 'damaged' });
  });
});
