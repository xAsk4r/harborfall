import { describe, expect, it, vi } from 'vitest';
import {
  createBot,
  createBotRng,
  decideSync,
  nextActor,
  DIFFICULTIES,
  type Bot,
  type BotRng,
} from '../../src/bots';
import { makeCtx, missingCount, pickGoal } from '../../src/bots/heuristic/goal';
import { DEFAULT_WEIGHTS } from '../../src/bots/heuristic/weights';
import { determinize } from '../../src/bots/lookahead/determinize';
import {
  applyAction,
  createGame,
  getLegalActions,
  topologyFor,
  viewFor,
  MAP_IDS,
  type Action,
  type GameMode,
  type GameState,
} from '../../src/engine';

const MODES: readonly GameMode[] = ['base', 'expansion'];
const COMBOS = MAP_IDS.flatMap((map) => MODES.map((mode) => [map, mode] as const));

function drive(
  start: GameState,
  make: () => Bot,
  turns: number,
  maxActions = Infinity,
  seen: (s: GameState, a: Action) => void = () => {},
) {
  let s = start;
  const bots = [0, 1, 2, 3].map(make);
  const rngs = [0, 1, 2, 3].map((p) => createBotRng(31 + p));
  let fallbacks = 0;
  for (let n = 0; s.phase !== 'game_over' && s.turnNumber <= turns && n < maxActions; n++) {
    const who = nextActor(s);
    const d = decideSync(
      bots[who] as Bot,
      viewFor(s, who),
      getLegalActions(s, who),
      rngs[who] as BotRng,
    );
    if (d.fallback) fallbacks++;
    const r = applyAction(s, d.action);
    if (!r.ok) throw new Error(r.error.message);
    seen(s, d.action);
    s = r.state;
  }
  return { s, fallbacks };
}

describe('seafaring bots', () => {
  it.each(COMBOS)(
    'normal bots finish a game on %s (%s), sailing to new islands',
    (map, mode) => {
      const used = new Set<string>();
      const { s, fallbacks } = drive(
        createGame({ seed: 3, map, mode }),
        () => createBot('normal'),
        800,
        Infinity,
        (_, a) => used.add(a.type),
      );
      expect(fallbacks).toBe(0);
      expect(s.phase).toBe('game_over');
      expect(used.has('build_ship')).toBe(true);
      expect(s.sea?.bonus.flat().length).toBeGreaterThan(0);
    },
    60_000,
  );

  it.each(COMBOS)(
    'easy and hard answer legally on %s (%s)',
    (map, mode) => {
      for (const level of ['easy', 'hard'] as const) {
        const start = createGame({ seed: 5, map, mode });
        expect(drive(start, () => createBot(level), 800, 250).fallbacks).toBe(0);
      }
    },
    60_000,
  );

  it.each(MODES)(
    'normal bots turn up unexplored hexes on fog_reach (%s)',
    (mode) => {
      let revealed = 0;
      for (const seed of [1, 2, 3, 4]) {
        const start = createGame({ seed, map: 'fog_reach', mode });
        const { s } = drive(start, () => createBot('normal'), 800);
        revealed += (start.sea?.hidden.length ?? 0) - (s.sea?.hidden.length ?? 0);
      }
      expect(revealed).toBeGreaterThan(0);
    },
    60_000,
  );

  it.each(COMBOS)(
    'never settles on a piece it can pay for but cannot place (%s, %s)',
    (map, mode) => {
      let checked = 0;
      const stuck: string[] = [];
      drive(
        createGame({ seed: 3, map, mode }),
        () => createBot('normal'),
        800,
        600,
        (s) => {
          if (s.phase !== 'main' || s.trade !== null) return;
          const view = viewFor(s, s.current);
          const goal = pickGoal(makeCtx(view, DEFAULT_WEIGHTS, Infinity));
          if (goal === null || missingCount(goal.cost, view.me.hand) > 0) return;
          if (goal.kind === 'city' || goal.kind === 'dev') return;
          const { kind, target, edge } = goal;
          // the pirate may hold the water; that route opens again when it moves
          const hexes = edge === undefined ? [] : topologyFor(view.board).edgeHexes[edge];
          if (kind === 'ship' && hexes?.includes(view.sea?.pirate as number)) return;
          checked++;
          const placeable = getLegalActions(s, s.current).some((a) =>
            kind === 'settlement'
              ? a.type === 'build_settlement' && a.vertex === target
              : a.type === `build_${kind}` && 'edge' in a && a.edge === edge,
          );
          if (!placeable) stuck.push(`turn ${s.turnNumber}: ${kind} ${edge ?? target}`);
        },
      );
      expect(checked).toBeGreaterThan(0);
      expect(stuck).toEqual([]);
    },
    60_000,
  );

  it('decides the same whatever the hidden hexes, the deck and the RNG hold', () => {
    // the planner stops nothing on a clock here, but keep the base parts of the bot frozen too
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const { s } = drive(createGame({ seed: 11, map: 'fog_reach' }), () => createBot('normal'), 25);
    const hidden = s.sea?.hidden ?? [];
    expect(hidden.length).toBeGreaterThan(1);
    const tiles = hidden.map((h) => s.board.hexes[h] as GameState['board']['hexes'][number]);
    const rotated = [...tiles.slice(1), ...tiles.slice(0, 1)];
    const other: GameState = {
      ...s,
      rng: s.rng + 1,
      devDeck: [...s.devDeck].reverse(),
      board: {
        ...s.board,
        hexes: s.board.hexes.map((t, h) =>
          hidden.includes(h) ? (rotated[hidden.indexOf(h)] as typeof t) : t,
        ),
      },
    };
    expect(other.board.hexes).not.toEqual(s.board.hexes);
    const who = nextActor(s);
    for (const level of DIFFICULTIES) {
      const decide = (state: GameState) =>
        decideSync(
          createBot(level),
          viewFor(state, who),
          getLegalActions(state, who),
          createBotRng(1),
        ).action;
      expect(decide(other)).toEqual(decide(s));
    }
    vi.restoreAllMocks();
  });

  it('samples unexplored hexes from the public pool', () => {
    const s = createGame({ seed: 4, map: 'fog_reach' });
    const view = viewFor(s, 0);
    const pool = view.sea?.hiddenPool;
    const deals = [1, 2].map((seed) => {
      const sample = determinize(view, createBotRng(seed));
      const tiles = (s.sea?.hidden ?? []).map(
        (h) => sample.board.hexes[h] as GameState['board']['hexes'][number],
      );
      expect(tiles.map((t) => t.terrain).sort()).toEqual(pool?.terrains);
      expect(
        tiles.flatMap((t) => (t.token === null ? [] : [t.token])).sort((a, b) => a - b),
      ).toEqual(pool?.tokens);
      for (const t of tiles)
        expect(t.token === null).toBe(t.terrain === 'sea' || t.terrain === 'desert');
      return tiles;
    });
    expect(deals[0]).not.toEqual(deals[1]);
  });

  it('takes from gold what its goal is missing', () => {
    const fresh = createGame({ seed: 1, map: 'great_isle' });
    // a settlement to upgrade and everything for a city but one ore
    const vertex = getLegalActions(fresh, 0).find((a) => a.type === 'place_setup_settlement');
    const placed = applyAction(fresh, vertex as Action);
    if (!placed.ok) throw new Error(placed.error.message);
    const s: GameState = {
      ...placed.state,
      phase: 'gold',
      players: placed.state.players.map((p, i) =>
        i === 0 ? { ...p, hand: { wood: 0, brick: 0, wool: 0, grain: 2, ore: 2 } } : p,
      ),
      sea: { ...(placed.state.sea as NonNullable<GameState['sea']>), gold: [0], resume: 'main' },
    };
    const d = decideSync(
      createBot('normal'),
      viewFor(s, 0),
      getLegalActions(s, 0),
      createBotRng(1),
    );
    expect(d.action).toEqual({ type: 'pick_gold', player: 0, resource: 'ore' });
  });
});
