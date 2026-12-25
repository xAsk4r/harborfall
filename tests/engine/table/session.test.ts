import { describe, expect, it } from 'vitest';
import {
  canUndo,
  getLegalActions,
  parseTableSession,
  startTable,
  stepTable,
  tableSessionToText,
  undoTable,
  type Action,
  type TableSession,
} from '../../../src/engine';

const text = (x: unknown) => JSON.stringify(x);
const step = (t: TableSession, a: Action): TableSession => {
  const r = stepTable(t, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.message}`);
  return r.session;
};
const first = (t: TableSession, type?: Action['type']): Action =>
  getLegalActions(t.state, t.state.current).find((a) => !type || a.type === type) as Action;
const seated = (names = ['Noura', 'Sami', 'Lina']): TableSession => {
  let t = startTable({ seed: 3, names });
  while (t.state.phase.startsWith('setup')) t = step(t, first(t));
  return t;
};

describe('a table session', () => {
  it('starts with the names of its seats', () => {
    const t = startTable({ seed: 3, mode: 'expansion', islands: true, names: ['a', 'b'] });
    expect([t.names, t.state.players.length, t.state.mode]).toEqual([['a', 'b'], 2, 'expansion']);
    expect(canUndo(t)).toBe(false);
    expect(undoTable(t)).toBeNull();
  });

  it('undoes setup to its start, byte for byte', () => {
    const start = startTable({ seed: 3, names: ['a', 'b'] });
    const seen = [text(start.state)];
    let t = start;
    for (let i = 0; i < 5; i++) seen.push(text((t = step(t, first(t))).state));
    for (let i = 4; i >= 0; i--) {
      t = undoTable(t) as TableSession;
      expect(text(t.state)).toBe(seen[i]);
    }
    expect(canUndo(t)).toBe(false);
  });

  it('undoes across the end of a turn as far as the last roll, never the roll', () => {
    let t = step(seated(), { type: 'roll_dice', player: 0 });
    const rolled = text(t.state);
    if (t.state.phase === 'move_robber') t = step(t, first(t));
    t = step(t, { type: 'add_points', player: 1, amount: 1 });
    t = step(t, {
      type: 'correct',
      player: 2,
      fix: { what: 'army', count: 1 },
    });
    const before = text(t.state);
    t = step(t, { type: 'end_turn', player: 0 });
    t = undoTable(t) as TableSession;
    expect(text(t.state)).toBe(before);
    while (canUndo(t)) t = undoTable(t) as TableSession;
    expect(text(t.state)).toBe(rolled);
    expect(undoTable(t)).toBeNull();
  });

  it('logs every action, correction and undo in order', () => {
    let t = seated();
    const n = t.log.length;
    t = step(t, { type: 'add_points', player: 1, amount: 2 });
    t = step(t, { type: 'correct', player: 1, fix: { what: 'army', count: 2 } });
    t = undoTable(t) as TableSession;
    expect(t.log.slice(n).map((e) => [e.kind, e.action.type])).toEqual([
      ['action', 'add_points'],
      ['action', 'correct'],
      ['undo', 'correct'],
    ]);
    expect(t.log[n]).toMatchObject({ turn: 1, events: [{ type: 'points_added', amount: 2 }] });
  });

  it('reports a refused action and changes nothing', () => {
    const t = seated();
    expect(stepTable(t, { type: 'end_turn', player: 0 })).toMatchObject({
      ok: false,
      error: { code: 'WRONG_PHASE' },
    });
  });

  it('is the same after saving and loading, undo included', () => {
    let t = step(seated(), { type: 'add_points', player: 1, amount: 2 });
    const r = parseTableSession(tableSessionToText(t));
    if (!r.ok) throw new Error(r.reason);
    expect(text(r.session)).toBe(text(t));
    t = undoTable(t) as TableSession;
    expect(text(undoTable(r.session)?.state)).toBe(text(t.state));
  });

  it('never throws on an old or damaged save, and says which it is', () => {
    const good = tableSessionToText(seated());
    const reason = (raw: string) => {
      const r = parseTableSession(raw);
      return r.ok ? 'ok' : r.reason;
    };
    const old = { mode: 'base', board: { hexes: [], harbors: [] }, seats: [], current: 0, turn: 1 };
    expect(reason(text(old))).toBe('old');
    expect(reason(good)).toBe('ok');
    const edit = (patch: object): string => text({ ...(JSON.parse(good) as object), ...patch });
    const { state } = seated();
    const elsewhere = { ...state, board: { ...state.board, map: 'nowhere' } };
    for (const raw of [
      '',
      'null',
      '[]',
      '{"v":2}',
      good.slice(0, 500),
      good.replace('"turnNumber":1', '"turnNumber":2'),
      edit({ log: null }),
      edit({ state: elsewhere }),
      // the right hash on a board this game does not have
      tableSessionToText({ ...seated(), state: elsewhere, from: elsewhere, steps: [] }),
    ])
      expect(reason(raw)).toBe('damaged');
    expect(reason(edit({ v: 3 }))).toBe('old');
  });
});
