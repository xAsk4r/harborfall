// One full round of a table with everything a throw can bring: a payout, a 7, the raiders, and a real
// card played by its window. The dice of a table depend on its seed alone, so the round is looked for
// with the engine and then played on the screen.
import { expect, test, type Page } from '@playwright/test';
import {
  choiceActor,
  getLegalActions,
  type Action,
  type GameEvent,
  type TableSession,
} from '../src/engine';
import { played, ready, resume, step, tableOf, tapSpot } from './tablestage';

test.use({ launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] } });

const SEATS = 4;
const WANTED: readonly GameEvent['type'][] = [
  'resources_produced',
  'discard_limits',
  'raiders_attack',
];
const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);

/** The throws of the next round, each player only rolling and answering what is asked. */
function round(from: TableSession): GameEvent[] {
  let t = from;
  for (let turn = 0; turn < SEATS;) {
    const s = t.state;
    const who = s.phase === 'exp_choice' ? (choiceActor(s) ?? s.current) : s.current;
    const legal = getLegalActions(s, who);
    const type = s.phase === 'main' ? 'end_turn' : s.phase === 'roll' ? 'roll_dice' : null;
    t = step(t, (type ? legal.find((a) => a.type === type) : legal[0]) as Action);
    if (type === 'end_turn') turn += 1;
  }
  return t.log.slice(from.log.length).flatMap((e) => ('events' in e ? e.events : []));
}
function find(): TableSession {
  for (let seed = 1; seed < 60; seed++)
    for (let turn = 9; turn < 40; turn += SEATS) {
      const t = played({ seats: SEATS, mode: 'expansion', seed }, turn, 'roll');
      const types = new Set(round(t).map((e) => e.type));
      if (WANTED.every((w) => types.has(w))) return t;
    }
  throw new Error('no such round');
}

test('a full round: payout, seven, raid and a played card', async ({ page }) => {
  await resume(page, find());
  const window = page.locator('.results:not([hidden])');
  const seen = new Set<string>();
  for (let turn = 0; turn < SEATS; turn++) {
    const total = page.locator('.result .total');
    const before = await total.textContent();
    await act(page, 'tb-roll').click();
    await page.waitForTimeout(300);
    // nothing tells the throw while the dice are in the air
    expect(await total.textContent()).toBe(before);
    await expect(window).toBeHidden();
    await expect(page.locator('.result.rolling')).toHaveCount(1);

    let asked = false;
    for (let i = 0; i < 12; i++) {
      await ready(page);
      if (await window.isVisible()) {
        // the dice are still on the map, unless a city had to be chosen there first
        await expect(page.locator('.result .dice.rolling')).toHaveCount(asked ? 0 : 1);
        const share = await page.evaluate(() => {
          const size = (css: string) => {
            const r = document.querySelector(css)?.getBoundingClientRect();
            return (r?.width ?? 0) * (r?.height ?? 0);
          };
          return size('.results') / size('.hud-room');
        });
        expect(share).toBeGreaterThan(0.05);
        expect(share).toBeLessThanOrEqual(0.35);
        await act(page, 'tb-shared').click();
        await expect(window).toBeHidden();
        await ready(page);
        await expect(page.locator('.result .dice.rolling')).toHaveCount(0);
      }
      const { state } = await tableOf(page);
      if (state.phase === 'main') break;
      asked = true;
      if (!(await tapSpot(page))) await page.locator('.hud-choice .btn').first().click();
    }
    const { state, log } = await tableOf(page);
    expect(state.phase).toBe('main');
    for (const e of log.slice(-6)) if ('events' in e) for (const x of e.events) seen.add(x.type);

    if (turn === SEATS - 1) {
      const tokens = state.board.hexes.map((h) => h.token);
      await act(page, 'tb-card').click();
      await act(page, 'card-star_chart').click();
      await act(page, 'card-play').click();
      await tapSpot(page, false, 0.2);
      await expect(page.locator('.hud-choice')).toBeVisible();
      await tapSpot(page, false, 0.8);
      const after = (await tableOf(page)).state.board.hexes.map((h) => h.token);
      expect(after).not.toEqual(tokens);
      expect([...after].sort()).toEqual([...tokens].sort());
    }
    await act(page, 'tb-next').click();
    await ready(page);
    // the last total stays, dimmed, with the seal of whoever threw it, and opens its window again
    await expect(page.locator('.result.old .seal')).toHaveCount(1);
  }
  expect(WANTED.filter((w) => !seen.has(w))).toEqual([]);
  // and all of it was heard, the raid from its horn to its end
  const heard = await page.evaluate(() => (window as unknown as { __sfx: string[] }).__sfx);
  const raid = heard.slice(heard.indexOf('raid'));
  expect(heard.filter((id) => id === 'turn').length).toBe(SEATS);
  for (const id of ['dice', 'knock4', 'total', 'seven', 'deal', 'press'])
    expect(heard).toContain(id);
  expect(raid.slice(0, 2)).toEqual(['raid', 'clash']);
  expect(raid.some((id) => id === 'raidWon' || id === 'raidLost')).toBe(true);
  await act(page, 'tb-results').click();
  await expect(window).toBeVisible();
});

test('the notebook opens and closes with one tap and leaves the map alone', async ({ page }) => {
  await resume(page, played({ seats: 6, mode: 'expansion' }, 14));
  if (await act(page, 'tb-shared').isVisible()) await act(page, 'tb-shared').click();
  await ready(page);
  await page.mouse.move(640, 330);
  await page.mouse.wheel(0, -300);
  const place = () =>
    page.evaluate(() => [0, 9].map((id) => window.__tb.spot({ kind: 'hex', id })));
  await page.waitForTimeout(700);
  const before = await place();
  await act(page, 'tb-book').click();
  await expect(page.locator('.sheet-book')).toBeVisible();
  await act(page, 'page-notes').click();
  await act(page, 'book-notes').fill('لا سرقة في أول دور');
  await page.locator('.sheet-book > .shut').click();
  await expect(page.locator('.sheet-book')).toBeHidden();
  expect(await place()).toEqual(before);
  // the notes outlive a reload
  await page.reload();
  await page.click('#btn-continue-table');
  await ready(page);
  await act(page, 'tb-book').click();
  await act(page, 'page-notes').click();
  await expect(act(page, 'book-notes')).toHaveValue('لا سرقة في أول دور');
});

test('without animations the window still comes, and nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await resume(page, played({ seats: 6, mode: 'expansion', islands: true }, 13, 'roll'));
  await act(page, 'tb-roll').click();
  const window = page.locator('.results:not([hidden])');
  await expect(window).toBeVisible();
  const at = () => window.boundingBox();
  const first = await at();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.waitForTimeout(300);
  expect(await at()).toEqual(first);
  // six players need no scrolling
  expect(await window.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
});
