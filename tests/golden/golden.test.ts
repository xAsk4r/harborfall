/**
 * Golden data recorded before Phase 11 (seafaring). With the module off nothing here may change:
 * the games are replayed by the bots themselves, so the order of the legal list is covered too.
 * Regenerate only for an intended rule change: UPDATE_GOLDEN=1 npx vitest run tests/golden
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createBot,
  createBotRng,
  createRandomBot,
  decideSync,
  nextActor,
  type Bot,
  type BotRng,
  type Difficulty,
} from '../../src/bots';
import {
  applyAction,
  createGame,
  getLegalActions,
  hashState,
  viewFor,
  type Action,
  type GameMode,
  type GameState,
} from '../../src/engine';
import { loadGame, saveGame } from '../../src/app/save';

const DIR = 'tests/golden/fixtures';
const UPDATE = process.env['UPDATE_GOLDEN'] === '1';
const MODES: readonly GameMode[] = ['base', 'expansion'];
const TIMEOUT = 900_000;

interface Run {
  readonly actions: number;
  readonly log: string;
  readonly state: string;
}

function drive(
  start: GameState,
  seed: number,
  make: () => Bot,
  maxActions: number,
): { state: GameState; actions: Action[] } {
  let s = start;
  const bots = [0, 1, 2, 3].map(make);
  const rngs = [0, 1, 2, 3].map((p) => createBotRng(seed * 31 + p + 1));
  const actions: Action[] = [];
  const cap = s.mode === 'expansion' ? 600 : 500;
  while (s.phase !== 'game_over' && s.turnNumber <= cap && actions.length < maxActions) {
    const who = nextActor(s);
    const legal = getLegalActions(s, who);
    const a = decideSync(bots[who] as Bot, viewFor(s, who), legal, rngs[who] as BotRng).action;
    const r = applyAction(s, a);
    if (!r.ok) throw new Error(r.error.message);
    s = r.state;
    actions.push(a);
  }
  return { state: s, actions };
}

function run(seed: number, mode: GameMode, make: () => Bot, max = Infinity): Run {
  const g = drive(createGame({ seed, mode }), seed, make, max);
  return { actions: g.actions.length, log: hashState(g.actions), state: hashState(g.state) };
}

function check(name: string, got: unknown): void {
  const file = `${DIR}/${name}.json`;
  if (UPDATE) {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(file, `${JSON.stringify(got, null, 1)}\n`);
    return;
  }
  expect(got).toEqual(JSON.parse(readFileSync(file, 'utf8')));
}

const store = new Map<string, string>();
beforeAll(() => {
  // the heuristic bot stops wide scans after a time budget: freeze the clock so it never does
  vi.spyOn(performance, 'now').mockReturnValue(0);
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  } as Storage;
});
afterAll(() => {
  vi.restoreAllMocks();
});

describe('golden games (module off)', () => {
  it.each(MODES)(
    '50 RandomBot games, %s mode',
    (mode) => {
      const games = Array.from({ length: 50 }, (_, i) => run(i + 1, mode, createRandomBot));
      check(`random-${mode}`, games);
    },
    TIMEOUT,
  );

  // hard is slow (sampled lookahead): fewer seeds and a cap on actions
  const LEVELS: [Difficulty, number, number][] = [
    ['easy', 3, Infinity],
    ['normal', 3, Infinity],
    ['hard', 2, 160],
  ];
  it.each(LEVELS)(
    'bot decisions: %s',
    (level, seeds, max) => {
      const games = MODES.flatMap((mode) =>
        Array.from({ length: seeds }, (_, i) => ({
          mode,
          seed: i + 1,
          ...run(i + 1, mode, () => createBot(level), max),
        })),
      );
      check(`bot-${level}`, games);
    },
    TIMEOUT,
  );

  it.each(MODES)('a %s mid-game save written before Phase 11 loads and continues', (mode) => {
    const file = `${DIR}/save-${mode}.json`;
    const config = { levels: ['normal', 'normal', 'normal', 'normal'] as const };
    if (UPDATE) {
      const g = drive(createGame({ seed: 7, mode }), 7, createRandomBot, 220);
      saveGame(7, g.actions, g.state, config);
      mkdirSync(DIR, { recursive: true });
      writeFileSync(file, store.get('harborfall.save.v1') as string);
    }
    store.set('harborfall.save.v1', readFileSync(file, 'utf8'));
    const restored = loadGame().restored;
    expect(restored).not.toBeNull();
    const next = drive((restored as { state: GameState }).state, 99, createRandomBot, 100);
    check(`resume-${mode}`, {
      loaded: hashState((restored as { state: GameState }).state),
      after: hashState(next.state),
    });
  });
});
