import { beforeEach, describe, expect, it } from 'vitest';
import { applyAction, createGame, getLegalActions, hashState, type Action } from '../../src/engine';
import { loadGame, loadMenuPrefs, loadSettings, saveGame, saveMenuPrefs } from '../../src/app/save';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  } as Storage;
});

function play(mode: 'base' | 'expansion', n: number) {
  let s = createGame({ seed: 4, mode });
  const actions: Action[] = [];
  for (let i = 0; i < n; i++) {
    const a = getLegalActions(s, s.current)[0] as Action;
    const r = applyAction(s, a);
    if (!r.ok) throw new Error(r.error.message);
    s = r.state;
    actions.push(a);
  }
  return { s, actions };
}

describe('save file versions', () => {
  it('v2 round-trips an expansion game', () => {
    const { s, actions } = play('expansion', 12);
    saveGame(4, actions, s, { levels: ['normal', 'normal', 'normal', 'normal'] });
    const { restored } = loadGame();
    expect(restored?.state.mode).toBe('expansion');
    expect(hashState(restored?.state)).toBe(hashState(s));
  });

  it('a v1 save (no mode) loads as a base game', () => {
    const { s, actions } = play('base', 12);
    store.set(
      'harborfall.save.v1',
      JSON.stringify({ v: 1, seed: 4, actions, state: s, hash: hashState(s) }),
    );
    const { restored } = loadGame();
    expect(restored).not.toBeNull();
    expect('mode' in (restored?.state ?? {})).toBe(false);
  });
});

describe('save v3 config', () => {
  it('round-trips the per-seat levels and defaults old saves to normal', () => {
    const { s, actions } = play('base', 8);
    saveGame(4, actions, s, { levels: ['normal', 'easy', 'hard', 'normal'] });
    expect(loadGame().restored?.config.levels).toEqual(['normal', 'easy', 'hard', 'normal']);
    const f = JSON.parse(store.get('harborfall.save.v1') as string) as Record<string, unknown>;
    store.set('harborfall.save.v1', JSON.stringify({ ...f, v: 2, config: undefined }));
    expect(loadGame().restored?.config.levels).toEqual(['normal', 'normal', 'normal', 'normal']);
    store.set('harborfall.save.v1', JSON.stringify({ ...f, config: { levels: ['x', 1, 2, 3] } }));
    expect(loadGame().restored?.config.levels).toEqual(['normal', 'normal', 'normal', 'normal']);
  });
});

describe('save v4 (seafaring)', () => {
  it('stores the map and replays a seafaring game', () => {
    let s = createGame({ seed: 4, mode: 'expansion', map: 'fog_reach' });
    const actions: Action[] = [];
    for (let i = 0; i < 40; i++) {
      const a = getLegalActions(s, s.current)[0] as Action;
      const r = applyAction(s, a);
      if (!r.ok) throw new Error(r.error.message);
      s = r.state;
      actions.push(a);
    }
    saveGame(4, actions, s, { levels: ['normal', 'normal', 'normal', 'normal'] });
    const f = JSON.parse(store.get('harborfall.save.v1') as string) as Record<string, unknown>;
    expect(f).toMatchObject({ v: 4, map: 'fog_reach' });
    expect(hashState(loadGame().restored?.state)).toBe(hashState(s));
    store.set('harborfall.save.v1', JSON.stringify({ ...f, map: 'no_such_map' }));
    expect(loadGame()).toEqual({ restored: null, present: true });
  });

  it('writes no map when the module is off', () => {
    const { s, actions } = play('base', 8);
    saveGame(4, actions, s, { levels: ['normal', 'normal', 'normal', 'normal'] });
    const f = JSON.parse(store.get('harborfall.save.v1') as string) as Record<string, unknown>;
    expect(f['v']).toBe(4);
    expect('map' in f).toBe(false);
  });
});

describe('menu choices', () => {
  const levels = ['easy', 'normal', 'hard'] as const;
  it('remembers the map, and omits it when the module is off', () => {
    saveMenuPrefs({ mode: 'expansion', levels, map: 'fog_reach' });
    expect(loadMenuPrefs()).toEqual({ mode: 'expansion', levels, map: 'fog_reach' });
    saveMenuPrefs({ mode: 'base', levels });
    expect('map' in loadMenuPrefs()).toBe(false);
  });

  it('ignores a map it does not know', () => {
    store.set('harborfall.menu.v1', JSON.stringify({ mode: 'base', levels, map: 'atlantis' }));
    expect(loadMenuPrefs()).toEqual({ mode: 'base', levels });
  });
});

describe('settings', () => {
  it('sound at 70% over a quiet sea, also for settings saved before there was any', () => {
    const heard = { sound: true, volume: 70, sea: true };
    expect(loadSettings()).toEqual({ speed: 'normal', skip: false, ...heard });
    const old = { speed: 'fast', skip: true };
    store.set('harborfall.settings.v1', JSON.stringify({ ...old, volume: 900 }));
    expect(loadSettings()).toEqual({ ...old, ...heard });
    const off = { ...old, sound: false, volume: 0, sea: false };
    store.set('harborfall.settings.v1', JSON.stringify(off));
    expect(loadSettings()).toEqual(off);
  });
});
