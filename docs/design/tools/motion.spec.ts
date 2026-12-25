// Contact sheets of every movement: each row is one of them at 0, 25, 50, 75 and 100 %.
import { test, type Page } from '@playwright/test';
import { newTable, setSeat, type Table } from '../../../src/ui/table/model';
import { applyAction, topologyFor, type GameState } from '../../../src/engine';
import { idle, loadState, startGame } from '../../../e2e/helpers';
import { afterSetup, giveDev, giveHand, hand, inMain, onePointFromWin } from '../../../e2e/stage';
import { raidReady, raidRoll, scan } from '../../../e2e/xstage';
import { film } from './film';

const OUT = 'docs/design/motion';
const SIZE = { width: 1366, height: 768 };
const on = (name: string) => `[data-act="${name}"]`;
const act = (page: Page, name: string) => page.locator(on(name));
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const NAMES = ['سارة', 'فهد', 'نورة', 'خالد'];
const store = (page: Page, table: Table) =>
  page.addInitScript(
    ([v]) => localStorage.setItem('harborfall.table.v1', v as string),
    [JSON.stringify(table)],
  );
test.use({ viewport: SIZE });

test('table screens', async ({ page }) => {
  const f = await film(page);
  await page.goto('/');
  await page.waitForTimeout(1200);
  await f.shoot('menu: to the setup of a table', 260, () => page.check('#play-table'));
  await f.shoot('setup to table', 400, () => act(page, 'tb-start').click());
  await f.shoot('opening', 1600, async () => undefined, [0, 0.2, 0.4, 0.6, 0.8, 1]);
  await page.waitForTimeout(500);
  await f.shoot('back to the menu', 400, () => act(page, 'home').click());
  await page.waitForTimeout(500);
  await f.shoot('on with a saved table', 400, () => page.click('#btn-continue-table'));
  await f.sheet(`${OUT}/table-screens.jpg`, 1500);
});

test('computer game screens', async ({ page }) => {
  const f = await film(page);
  await page.goto('/?dev=1');
  await page.uncheck('#tut');
  await page.waitForTimeout(1200);
  await f.shoot('menu to loading', 400, () => page.click('#btn-new'));
  // the clock stands from the moment the game is ready
  await page.waitForFunction(() => document.querySelector('.stage:not(.building)') !== null);
  await f.shoot('opening', 1600, async () => undefined, [0, 0.2, 0.4, 0.6, 0.8, 1]);
  await page.waitForTimeout(800);
  await f.shoot('back to the menu', 400, () => act(page, 'home').click());
  await f.sheet(`${OUT}/game-screens.jpg`, 1500);
});

/** Math.random was handed over when the table opened, so it is replaced before that. */
const loaded = (page: Page) =>
  page.addInitScript(() => {
    const real = Math.random.bind(Math);
    const w = window as unknown as { __dice: number[] };
    w.__dice = [];
    Math.random = () => w.__dice.shift() ?? real();
  });
const dice = (page: Page, ...faces: readonly number[]) =>
  page.evaluate((f) => {
    (window as unknown as { __dice: number[] }).__dice.push(...f.map((n) => (n - 0.5) / 6));
  }, faces);

async function open(page: Page, table: Table): Promise<void> {
  await loaded(page);
  await store(page, table);
  await page.goto('/');
  await page.click('#btn-continue-table');
  await page.locator('.tb').waitFor();
  await page.waitForTimeout(700);
}

test('table roll', async ({ page }) => {
  const f = await film(page);
  let t = newTable(NAMES, 'expansion', seeded(4));
  t = setSeat(t, 1, { levels: { commerce: 0, council: 0, academy: 3 }, vp: 3 });
  t = setSeat(t, 0, { levels: { commerce: 0, council: 0, academy: 2 }, vp: 4 });
  await open(page, { ...t, raiders: 6 });
  await dice(page, 1, 5, 6);
  await f.shoot('throw', 600, on('tb-roll'));
  await f.sheet(`${OUT}/table-roll-1.jpg`, 1900);
});
test('table roll, home and cards', async ({ page }) => {
  const f = await film(page);
  let t = newTable(NAMES, 'expansion', seeded(4));
  t = setSeat(t, 1, { levels: { commerce: 0, council: 0, academy: 3 }, vp: 3 });
  t = setSeat(t, 0, { levels: { commerce: 0, council: 0, academy: 2 }, vp: 4 });
  await open(page, { ...t, raiders: 6 });
  await dice(page, 1, 5, 6);
  await f.shoot('home, cards', 1800, on('tb-roll'), [0.34, 0.42, 0.51, 0.7, 1]);
  await f.shoot('next turn', 320, on('tb-next'));
  await f.sheet(`${OUT}/table-roll-2.jpg`, 1900);
});
test('table raid', async ({ page }) => {
  const f = await film(page);
  const t = newTable(NAMES, 'expansion', seeded(4));
  await open(page, { ...t, raiders: 6, around: true, current: 1 });
  await act(page, 'tb-raid').click();
  await page.waitForTimeout(400);
  await dice(page, 3, 5, 1);
  await f.shoot('raid (far seat)', 4000, on('tb-roll'), [0.1, 0.23, 0.35, 0.6, 1]);
  await f.shoot('turn to the near side', 700, on('tb-next'));
  await f.sheet(`${OUT}/table-raid.jpg`, 1900);
});
test('table private screen', async ({ page }) => {
  const f = await film(page);
  const t = newTable(NAMES, 'base', seeded(4));
  await open(page, { ...t, dice: { a: 2, b: 3, event: null } });
  await f.shoot('sheet opens', 260, on('tb-seat-0'));
  await act(page, 'tb-cards').click();
  await page.waitForTimeout(500);
  await f.shoot('private screen turns over', 380, on('tb-reveal'));
  await page.waitForTimeout(300);
  await f.shoot('a card is drawn', 380, on('tb-buy'));
  await page.waitForTimeout(300);
  await f.shoot('covers itself and closes', 380, on('tb-close'));
  await f.sheet(`${OUT}/table-private.jpg`, 1900);
});

/** Waits for the roll, and it will be one that pays: no seven, and more than one card. */
function pays(): GameState {
  for (let seed = 7; seed < 60; seed++) {
    const s = inMain(afterSetup(seed), (m) => {
      m.phase = 'roll';
      m.lastRoll = null;
    });
    const r = applyAction(s, { type: 'roll_dice', player: s.current });
    if (r.ok && r.events.filter((e) => e.type === 'resources_produced').length > 2) return s;
  }
  throw new Error('no roll that pays');
}

test('game roll and drawing', async ({ page }) => {
  await startGame(page, 7, { fast: false });
  const f = await film(page);
  await page.mouse.click(683, 330);
  await loadState(page, pays());
  await page.waitForTimeout(600);
  await f.shoot('roll', 2600, on('roll'), [0, 0.2, 0.38, 0.62, 1]);
  await page.waitForTimeout(2500);
  await loadState(
    page,
    inMain(afterSetup(7), (m) => giveHand(m, 0, hand({ wool: 2, grain: 2, ore: 2 }))),
  );
  await page.waitForTimeout(400);
  await f.shoot('a card is drawn', 1100, on('buyDev'), [0, 0.3, 0.6, 0.75, 1]);
  await f.sheet(`${OUT}/game-roll.jpg`, 1900);
});
test('game played card', async ({ page }) => {
  await startGame(page, 7, { fast: false });
  const f = await film(page);
  await page.mouse.click(683, 330);
  // the robber sits on land of the player on turn, who holds a knight
  await loadState(
    page,
    inMain(afterSetup(7), (m) => {
      m.current = 1;
      giveDev(m, 1, ['knight', 'knight']);
      const own = m.vertices.findIndex((v) => v?.owner === 1);
      const [hex] = topologyFor(m.board).vertexHexes[own] ?? [];
      if (hex !== undefined) m.robber = hex;
    }),
  );
  await page.locator('.played').waitFor({ state: 'attached', timeout: 20_000 });
  await f.shoot('an opponent lays a card', 1300, async () => undefined, [0, 0.12, 0.3, 0.7, 1]);
  await f.sheet(`${OUT}/game-played.jpg`, 1900);
});
test('game raid', async ({ page }) => {
  const ready = scan(
    7,
    (s) => s.phase === 'roll' && s.turnNumber >= 10 && raidReady(s),
  ) as GameState;
  await startGame(page, 7, { fast: false, mode: 'expansion' });
  const f = await film(page);
  await page.mouse.click(683, 330);
  await loadState(page, raidRoll(ready, true));
  await page.waitForTimeout(600);
  await f.shoot('roll, the ship comes', 5000, on('roll'), [0.2, 0.34, 0.48, 0.6, 1]);
  await f.sheet(`${OUT}/game-raid.jpg`, 1900);
});
test('game won', async ({ page }) => {
  await startGame(page, 7, { fast: false });
  const f = await film(page);
  await page.mouse.click(683, 330);
  await loadState(page, onePointFromWin(afterSetup(7)));
  await idle(page);
  const city = (await page.evaluate(() =>
    window.__hf.legal().find((a) => a.type === 'build_city'),
  )) as unknown as { vertex: number };
  await act(page, 'city').click();
  const p = await page.evaluate((id) => window.__hf.spot({ kind: 'vertex', id }), city.vertex);
  await page.mouse.move(p.x, p.y, { steps: 4 });
  await page.waitForTimeout(80);
  await f.shoot(
    'the last piece, the salute, the results',
    3000,
    async () => {
      await page.mouse.down();
      await page.mouse.up();
    },
    [0.08, 0.3, 0.5, 0.62, 1],
  );
  await f.sheet(`${OUT}/game-won.jpg`, 1900);
});
test('table won', async ({ page }) => {
  const f = await film(page);
  let t = newTable(NAMES, 'base', seeded(4));
  for (const [i, vp] of [10, 7, 5, 8].entries()) t = setSeat(t, i, { vp });
  await open(page, { ...t, dice: { a: 2, b: 3, event: null } });
  await act(page, 'tb-seat-0').click();
  await act(page, 'tb-cards').click();
  await act(page, 'tb-reveal').click();
  await act(page, 'tb-win').click();
  await page.waitForTimeout(400);
  await f.shoot('a win is declared', 1200, on('tb-win-yes'), [0, 0.12, 0.3, 0.6, 1]);
  await page.waitForTimeout(200);
  await act(page, 'tb-resume').click();
  await page.waitForTimeout(400);
  await f.shoot('the island takes the room', 320, on('tb-panel'));
  await page.waitForTimeout(300);
  await act(page, 'tb-panel').click();
  await act(page, 'tb-develop').click();
  await page.waitForTimeout(300);
  await f.shoot(
    'points are entered',
    1300,
    '.develop [data-step="vp"] button:last-child',
    [0, 0.1, 0.3, 0.7, 1],
  );
  await f.sheet(`${OUT}/table-won.jpg`, 1900);
});
test('table won across the table', async ({ page }) => {
  const f = await film(page);
  let t = newTable(NAMES, 'base', seeded(4));
  for (const [i, vp] of [7, 10, 5, 8].entries()) t = setSeat(t, i, { vp });
  await open(page, { ...t, around: true, current: 1, dice: { a: 2, b: 3, event: null } });
  await act(page, 'tb-seat-1').click();
  await act(page, 'tb-cards').click();
  await act(page, 'tb-reveal').click();
  await act(page, 'tb-win').click();
  await page.waitForTimeout(400);
  await f.shoot(
    'a win is declared across the table',
    1200,
    on('tb-win-yes'),
    [0, 0.12, 0.3, 0.6, 1],
  );
  await f.sheet(`${OUT}/table-won-far.jpg`, 1900);
});
for (const [name, viewport] of Object.entries({
  screen: { width: 1920, height: 1080 },
  ipad: { width: 1180, height: 820 },
  upright: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
}))
  test(`table elsewhere: ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const f = await film(page);
    let t = newTable(NAMES, 'expansion', seeded(4));
    t = setSeat(t, 1, { levels: { commerce: 0, council: 0, academy: 3 }, vp: 3 });
    await open(page, { ...t, raiders: 6, current: 1, around: name !== 'phone' });
    await dice(page, 1, 5, 6);
    await f.shoot('throw and home', 1600, on('tb-roll'), [0, 0.15, 0.36, 0.5, 1]);
    await page.waitForTimeout(300);
    await f.shoot('next turn', 900, on('tb-next'), [0, 0.12, 0.3, 0.5, 1]);
    await f.sheet(`${OUT}/table-${name}.jpg`, 1900);
  });
