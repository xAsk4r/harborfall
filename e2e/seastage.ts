// Seafaring situations: real seeded bot games, recorded action by action and stopped where the
// human (seat 0) decides. They are opened as saved games, so they survive a reload like any other.
import type { Page } from '@playwright/test';
import { createBot, createBotRng, decideSync, nextActor } from '../src/bots';
import {
  applyAction,
  createGame,
  getLegalActions,
  hashState,
  topologyFor,
  viewFor,
  type Action,
  type GameEvent,
  type GameMode,
  type GameState,
} from '../src/engine';
import { FAST, idle, loadState, type Act } from './helpers';
import { unhurried } from './stage';

export interface Saved {
  readonly seed: number;
  readonly state: GameState;
  readonly actions: readonly Action[];
}
type Pred = (s: GameState, legal: readonly Action[]) => boolean;

/** Seat 0 heads for the fog, which Normal bots seldom reach: the ship or start nearest to it. */
function explore(s: GameState, legal: readonly Action[]): Action | undefined {
  const topo = topologyFor(s.board);
  const steps = topo.vertexPos.map(() => Infinity);
  const queue = viewFor(s, 0).board.hexes.flatMap((x, h) =>
    x.terrain === 'unknown' ? [...(topo.hexVertices[h] ?? [])] : [],
  );
  for (const v of queue) steps[v] = 0;
  for (const v of queue)
    for (const n of topo.vertexNeighbors[v] ?? [])
      if (steps[n] === Infinity) {
        steps[n] = (steps[v] ?? 0) + 1;
        queue.push(n);
      }
  const far = (a: Action): number =>
    a.type === 'place_setup_settlement'
      ? (steps[a.vertex] ?? 0)
      : 'edge' in a
        ? Math.min(...(topo.edgeVertices[a.edge] ?? []).map((v) => steps[v] ?? 0))
        : 0;
  return legal
    .filter((a) => ['place_setup_settlement', 'place_setup_ship', 'build_ship'].includes(a.type))
    .sort((a, b) => far(a) - far(b))[0];
}

/** The first moment of a Normal-bot game where `pred` holds and seat 0 has to act. */
export function recordTo(...of: Parameters<typeof record>): Saved {
  return unhurried(() => record(...of));
}
function record(
  map: string,
  mode: GameMode,
  pred: Pred,
  { explorer = false, seeds = [3, 4, 5, 6, 7, 8] as readonly number[], maxSteps = 4000 } = {},
): Saved {
  for (const seed of seeds) {
    let s = createGame({ seed, mode, map });
    const actions: Action[] = [];
    const bots = [0, 1, 2, 3].map(() => createBot('normal'));
    const rngs = [0, 1, 2, 3].map((p) => createBotRng(seed * 7 + p));
    for (let i = 0; i < maxSteps && s.phase !== 'game_over'; i++) {
      const a = nextActor(s);
      const legal = getLegalActions(s, a);
      if (a === 0 && pred(s, legal)) return { seed, state: s, actions };
      const action =
        (explorer && a === 0 && explore(s, legal)) ||
        decideSync(bots[a] as never, viewFor(s, a), legal, rngs[a] as never).action;
      const r = applyAction(s, action);
      if (!r.ok) throw new Error(r.error.message);
      s = r.state;
      actions.push(action);
    }
  }
  throw new Error(`situation not found on ${map} (${mode})`);
}

export const has =
  (...types: Action['type'][]): Pred =>
  (_, legal) =>
    types.every((t) => legal.some((a) => a.type === t));

/** The events `a` causes in `s`, or none when the engine refuses it. */
export function eventsOf(s: GameState, a: Action): readonly GameEvent[] {
  const r = applyAction(s, a);
  return r.ok ? r.events : [];
}

/** Opens a moment as it would be with `edit` applied: a card in hand, the pirate elsewhere. */
export async function openPatched(
  page: Page,
  g: Saved,
  edit: (s: GameState & Record<string, never>) => void,
): Promise<void> {
  const state = JSON.parse(JSON.stringify(g.state)) as GameState & Record<string, never>;
  edit(state);
  // saves are replayed and checked, so an edited state goes in through the test hook instead
  await openSaved(page, g);
  await loadState(page, state);
  await idle(page);
}

/** Puts the save in the browser and continues it from the menu. */
export async function openSaved(page: Page, g: Saved, fast = true): Promise<void> {
  const file = {
    v: 4,
    config: { levels: ['normal', 'normal', 'normal', 'normal'] },
    seed: g.seed,
    mode: g.state.mode ?? 'base',
    map: g.state.board.map,
    actions: g.actions,
    state: g.state,
    hash: hashState(g.state),
  };
  await page.goto('/?dev=1');
  await page.evaluate(
    ([save, settings]) => {
      localStorage.setItem('harborfall.save.v1', save as string);
      localStorage.setItem('harborfall.settings.v1', settings as string);
    },
    [JSON.stringify(file), fast ? FAST : JSON.stringify({ speed: 'normal', skip: false })],
  );
  await resume(page);
}

/** Reloads the page and continues the saved game. */
export async function resume(page: Page): Promise<void> {
  await page.goto('/?dev=1');
  await page.click('#btn-continue');
  await page.waitForFunction(() => Boolean(window.__hf));
  await idle(page);
}

export const legalOf = (page: Page, type: string): Promise<Act[]> =>
  page.evaluate((t) => window.__hf.legal().filter((a) => a.type === t), type);
