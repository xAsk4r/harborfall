// Tables in the middle of a game for the browser tests: played by the real engine, always the same.
import type { Page } from '@playwright/test';
import {
  choiceActor,
  getLegalActions,
  startTable,
  stepTable,
  tableSessionToText,
  type Action,
  type TableSession,
} from '../src/engine';

export const TABLE_KEY = 'harborfall.table.v2';
export const NAMES = ['سارة', 'فهد', 'نورة', 'خالد', 'ليان', 'ناصر'];

export const step = (t: TableSession, a: Action): TableSession => {
  const r = stepTable(t, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.message}`);
  return r.session;
};

const GROW = [
  'build_settlement',
  'build_city',
  'build_knight',
  'activate_knight',
  'improve',
  'build_rampart',
];
const REACH = ['build_road', 'build_ship'];

const whoChooses = (s: TableSession['state']) =>
  s.phase === 'exp_choice' ? (choiceActor(s) ?? s.current) : s.current;

export interface Shape {
  readonly seats: number;
  readonly mode?: 'base' | 'expansion';
  readonly islands?: boolean;
  readonly seed?: number;
  readonly names?: readonly string[];
}

/** Plays by chance until `turn` is reached in `phase`; turn 0 stops after the setup's first steps. */
export function played(shape: Shape, turn: number, phase: 'roll' | 'main' = 'main'): TableSession {
  const { seats, mode = 'base', islands = false, seed = 11, names = NAMES } = shape;
  let chance = seed;
  const next = () => (chance = (chance * 48271) % 2147483647) / 2147483647;
  const pick = (from: readonly Action[]) => from[Math.floor(next() * from.length)] as Action;
  let t = startTable({ seed, names: names.slice(0, seats), mode, islands });
  for (let i = 0; i < 5000; i++) {
    const { state } = t;
    if (turn === 0 ? i === seats * 2 + 1 : state.turnNumber >= turn && state.phase === phase)
      return t;
    const legal = getLegalActions(state, whoChooses(state)).filter(
      (a) => !['declare_win', 'play_by_hand', 'move_ship'].includes(a.type),
    );
    const end = legal.find((a) => a.type === 'end_turn');
    const grow = legal.filter((a) => GROW.includes(a.type));
    const reach = legal.filter((a) => REACH.includes(a.type));
    const roll = next();
    t = step(
      t,
      !end
        ? pick(legal)
        : roll < 0.3 && grow.length > 0
          ? pick(grow)
          : roll < 0.5 && reach.length > 0
            ? pick(reach)
            : end,
    );
  }
  throw new Error('this table never gets there');
}

/** Goes on with `t`, unless this page has saved something newer. */
export async function resume(page: Page, t: TableSession, url = '/?dev=1'): Promise<void> {
  await page.addInitScript(
    ([k, v]) => localStorage.getItem(k as string) ?? localStorage.setItem(k as string, v as string),
    [TABLE_KEY, tableSessionToText(t)],
  );
  await page.goto(url);
  await page.click('#btn-continue-table');
  await ready(page);
}

interface Hook {
  busy(): boolean;
  table(): TableSession;
  targets(): Record<'vertices' | 'edges' | 'hexes', readonly number[]>;
  spot(p: { kind: string; id: number }): { x: number; y: number };
  commit(a: Action): boolean;
  readonly renderer: { boardOnScreen(): { readonly width: number } };
}
declare global {
  interface Window {
    __tb: Hook;
  }
}

/** Waits until the board stands still and takes the next step. */
export const ready = (page: Page) => page.waitForFunction(() => window.__tb && !window.__tb.busy());
export const tableOf = (page: Page): Promise<TableSession> =>
  page.evaluate(() => window.__tb.table()) as Promise<TableSession>;

/** Taps one of the lit spots, and confirms it where a finger has to. False when nothing is lit. */
export async function tapSpot(page: Page, touch = false, part = 0.4): Promise<boolean> {
  const at = await page.evaluate(async (k) => {
    // the spots answer from the frame after they are lit
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    const { vertices, edges, hexes } = window.__tb.targets();
    const all = [
      ...vertices.map((id) => ({ kind: 'vertex', id })),
      ...edges.map((id) => ({ kind: 'edge', id })),
      ...hexes.map((id) => ({ kind: 'hex', id })),
    ];
    const one = all[Math.floor(all.length * k)];
    return one ? window.__tb.spot(one) : null;
  }, part);
  if (!at) return false;
  if (touch) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
  const ask = page.locator('[data-act="confirm-spot"]');
  if (touch && (await ask.isVisible())) await ask.tap();
  await ready(page);
  return true;
}
