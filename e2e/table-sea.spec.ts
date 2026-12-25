// What only a table with islands has: ships that are laid and moved, the pirate, and gold. The dice
// of a table depend on its seed alone, so the moment is looked for with the engine and then played.
import { expect, test, type Page } from '@playwright/test';
import {
  getLegalActions,
  stepTable,
  topologyFor,
  type Action,
  type GameEvent,
  type TableSession,
} from '../src/engine';
import { played, ready, resume, step, tableOf, tapSpot } from './tablestage';

const SEA = { seats: 4, islands: true } as const;
const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const legal = (t: TableSession): readonly Action[] => getLegalActions(t.state, t.state.current);

/** The first of many tables where the moment has come, after `change` if there is any. */
function find(
  phase: 'roll' | 'main',
  is: (t: TableSession) => boolean,
  change: (t: TableSession) => TableSession = (t) => t,
): TableSession {
  for (let seed = 1; seed < 80; seed++)
    for (const turn of [9, 14, 21]) {
      const t = change(played({ ...SEA, seed }, turn, phase));
      if (is(t)) return t;
    }
  throw new Error('no such moment');
}
/** What the next throw brings. */
const thrown = (t: TableSession): GameEvent[] => {
  const next = step(t, { type: 'roll_dice', player: t.state.current });
  return next.log.slice(t.log.length).flatMap((e) => ('events' in e ? e.events : []));
};
/** Settles the player on turn beside every gold land, as a correction may. */
function besideGold(t: TableSession): TableSession {
  const { board, current } = t.state;
  const { hexVertices } = topologyFor(board);
  return board.hexes.reduce((now, hex, i) => {
    if (hex.terrain !== 'gold') return now;
    for (const vertex of hexVertices[i] ?? []) {
      const fix = { what: 'building', vertex, kind: 'settlement' } as const;
      const r = stepTable(now, { type: 'correct', player: current, fix });
      if (r.ok) return r.session;
    }
    return now;
  }, t);
}
/** Taps a hex of the map, lit for the pirate or the robber. */
async function tapHex(page: Page, id: number): Promise<void> {
  // the spots answer from the frame after they are lit
  const at = await page.evaluate(async (hex) => {
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    return window.__tb.spot({ kind: 'hex', id: hex });
  }, id);
  await page.mouse.click(at.x, at.y);
  await ready(page);
}

test('a ship is laid and another one moved', async ({ page }) => {
  const from = find('main', (t) =>
    ['build_ship', 'move_ship'].every((type) => legal(t).some((a) => a.type === type)),
  );
  await resume(page, from, '/?dev=1&still=1');
  if (await act(page, 'tb-shared').isVisible()) await act(page, 'tb-shared').click();
  const ships = async () => (await tableOf(page)).state.sea?.ships ?? [];
  const count = (list: readonly unknown[]) => list.filter((o) => o !== null).length;

  const before = await ships();
  await act(page, 'tb-moveShip').click();
  await expect(page.locator('.hud-choice')).toContainText('اختر السفينة');
  await tapSpot(page);
  await expect(page.locator('.hud-choice')).toContainText('وجهتها');
  await tapSpot(page);
  const moved = await ships();
  expect(moved).not.toEqual(before);
  expect(count(moved)).toBe(count(before));

  await act(page, 'tb-ship').click();
  await tapSpot(page);
  // a coast takes a road or a ship
  const ask = page.locator('.hud-choice .opt').filter({ hasText: 'سفينة' });
  if (await ask.isVisible()) await ask.click();
  await ready(page);
  expect(count(await ships())).toBe(count(before) + 1);
  await expect(page.locator('.pay')).toBeVisible();
});

test('a seven may move the pirate instead of the robber', async ({ page }) => {
  const from = find('roll', (t) => {
    if (!thrown(t).some((e) => e.type === 'discard_limits')) return false;
    const next = step(t, { type: 'roll_dice', player: t.state.current });
    return legal(next).some((a) => a.type === 'move_pirate');
  });
  await resume(page, from, '/?dev=1&still=1');
  await act(page, 'tb-roll').click();
  await ready(page);
  await act(page, 'tb-shared').click();
  await ready(page);
  await page.locator('.hud-choice .opt').filter({ hasText: 'القرصان' }).click();
  await ready(page);
  const now = await tableOf(page);
  const { robber, sea } = now.state;
  const lit = await page.evaluate(() => window.__tb.targets().hexes);
  const goals = legal(now).flatMap((a) => (a.type === 'move_pirate' ? [a.hex] : []));
  expect(goals.every((hex) => lit.includes(hex))).toBe(true);
  await tapHex(page, goals[0] as number);
  const after = (await tableOf(page)).state;
  expect(after.sea?.pirate).toBe(goals[0]);
  expect(after.sea?.pirate).not.toBe(sea?.pirate);
  expect(after.robber).toBe(robber);
  expect(after.phase).toBe('main');
});

test.describe('fingers', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 768, height: 1024 } });

  test('two fingers zoom the map, and one button shows all of it again', async ({ page }) => {
    await resume(page, played(SEA, 9), '/?dev=1&still=1');
    if (await act(page, 'tb-shared').isVisible()) await act(page, 'tb-shared').tap();
    await ready(page);
    const width = () => page.evaluate(() => window.__tb.renderer.boardOnScreen().width);
    const fitted = await width();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', gap = 0) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd'
            ? []
            : [
                { x: 384 - gap, y: 400, id: 1 },
                { x: 384 + gap, y: 400, id: 2 },
              ],
      });
    await touch('touchStart', 40);
    for (const gap of [60, 80, 100]) await touch('touchMove', gap);
    await touch('touchEnd');
    expect(await width()).toBeGreaterThan(fitted * 1.5);
    await act(page, 'whole-map').tap();
    await expect.poll(width).toBeCloseTo(fitted, 0);
  });
});

test('gold tells its owner to take any resource', async ({ page }) => {
  const from = find('roll', (t) => thrown(t).some((e) => e.type === 'gold_due'), besideGold);
  await resume(page, from, '/?dev=1&still=1');
  await act(page, 'tb-roll').click();
  await ready(page);
  await expect(page.locator('.results .any').first()).toContainText('أي مورد تختاره');
});
