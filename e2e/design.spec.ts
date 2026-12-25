// Every screen of both modes at the four sizes of the acceptance list: a picture in
// docs/screenshots/design and the checks of looks.ts.
import { expect, type Page } from '@playwright/test';
import { SIZES, look, test } from './looks';
import { arrange, endTable, newTable, nextTurn, setSeat, type Table } from '../src/ui/table/model';

const problems = (page: Page): string[] => {
  const list: string[] = [];
  page.on('pageerror', (e) => list.push(e.message));
  return list;
};
const MENU = { apart: '.brand h1, .sheet, .util .btn, .actions:not([hidden]) .btn' };

// ---------- table mode ----------
const NAMES = ['سارة', 'فهد', 'نورة', 'خالد', 'ليان', 'ناصر'];
const seeded = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
/** A session in the middle: points, levels and cards entered, the raiders on their way. */
function session(players: number, mode: Table['mode'], islands: boolean, change: object): Table {
  let t = newTable(NAMES.slice(0, players), mode, seeded(11), islands);
  const vps = [6, 4, 9, 5, 7, 3];
  const levels = [
    [3, 1, 2],
    [1, 0, 2],
    [2, 4, 1],
    [0, 2, 2],
    [2, 2, 0],
    [1, 1, 0],
  ];
  for (let i = 0; i < players; i++) {
    const [commerce = 0, council = 0, academy = 0] = levels[i] ?? [];
    t = setSeat(t, i, { vp: vps[i] ?? 0 });
    if (mode === 'expansion')
      t = setSeat(t, i, {
        levels: { commerce, council, academy },
        boons: ['canal_works', 'envoy', 'trade_winds'],
      });
    else
      t = setSeat(t, i, {
        dev: [
          { card: 'knight', bought: 1, used: true, played: 2 },
          { card: 'victory_point', bought: 2, used: false },
          { card: 'monopoly', bought: 3, used: false },
        ],
      });
  }
  return { ...t, turn: 13, raiders: mode === 'expansion' ? 5 : 0, ...change };
}
const rolled = (a: number, b: number, event: 'sail' | 'council' | null) => ({
  dice: { a, b, event },
});
async function seat(page: Page, t: Table): Promise<void> {
  await page.goto('/');
  await page.evaluate((v) => localStorage.setItem('harborfall.table.v1', v), JSON.stringify(t));
  await page.reload();
  await page.locator('#btn-continue-table').click();
}
const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const TABLE = {
  main: '.tb .main',
  apart:
    '.place, .side-btn, .util .btn, .status, .tb .main, .tb .total, .tb .far, .tb .die, .tb .whole',
};

for (const size of SIZES) {
  const shot = (name: string) => `${name}-${size.name}`;
  test.describe(size.name, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize(size);
    });

    test('menu', async ({ page }) => {
      const errors = problems(page);
      await page.goto('/');
      await look(page, shot('menu-1-bots'), { ...MENU, main: '#btn-new' });
      await page.locator('#mode-expansion').check();
      await page.locator('#sea').check();
      await look(page, shot('menu-2-sea'), { ...MENU, main: '#btn-new' });
      await page.locator('details.bots > summary').click();
      await page.locator('#seed').scrollIntoViewIfNeeded();
      await look(page, shot('menu-3-options'), { ...MENU, main: '#btn-new' });
      await page.locator('#play-table').check();
      await page.locator('#tb-count-6').check();
      await look(page, shot('menu-4-table'), { ...MENU, main: '[data-act="tb-start"]' });
      await page.locator('[data-act="settings"]').click();
      await look(page, shot('menu-5-settings'), { main: '.modal-x' });
      await page.keyboard.press('Escape');
      await page.locator('[data-act="help"]').click();
      await look(page, shot('menu-6-help'), { main: '[data-act="tut-next"]' });
      if (errors.length > 0) throw new Error(errors.join('\n'));
    });

    test('menu notices', async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem('harborfall.save.v1', '{"v":4}');
        localStorage.setItem('harborfall.table.v1', '{"seats":3}');
      });
      await page.route(/\/assets\/game-/, (r) => r.abort());
      await page.goto('/');
      await page.locator('#tut').uncheck();
      await page.locator('#btn-new').click();
      await page.locator('[data-act="reload"]').waitFor();
      await look(page, shot('menu-7-errors'), { ...MENU, main: '#btn-new' });
    });

    test('loading', async ({ page }) => {
      await page.route(/\/assets\/game-/, () => undefined);
      await page.goto('/');
      await page.locator('#btn-new').click();
      await page.locator('.loading').waitFor();
      await look(page, shot('loading'));
    });

    test('table', async ({ page }) => {
      const errors = problems(page);
      const four = session(4, 'expansion', false, rolled(2, 6, 'sail'));
      await seat(page, four);
      await look(page, shot('table-1'), TABLE);
      for (const id of ['raid', 'costs', 'reference', 'develop']) {
        await act(page, `tb-${id}`).click();
        await look(page, shot(`table-2-${id}`), { main: TABLE.main });
      }
      await page.keyboard.press('Escape');
      await act(page, 'tb-seat-2').click();
      await look(page, shot('table-3-player'), { main: TABLE.main });
      await act(page, 'tb-cards').click();
      await look(page, shot('table-4-cards'), { main: '[data-act="tb-close"]' });
      await act(page, 'tb-close').click();
      await act(page, 'tb-panel').click();
      await look(page, shot('table-5-fold'), TABLE);
      await act(page, 'tb-panel').click();
      await act(page, 'settings').click();
      await look(page, shot('table-6-settings'), { main: '[data-act="tb-end"]' });
      await page.keyboard.press('Escape');
      await seat(page, nextTurn(four));
      await look(page, shot('table-7-before-roll'), TABLE);
      await seat(page, { ...four, raiders: 7 });
      await look(page, shot('table-8-raid'), TABLE);
      await seat(page, endTable(four, 2));
      await look(page, shot('table-9-end'), { main: '[data-act="tb-again"]' });
      if (errors.length > 0) throw new Error(errors.join('\n'));
    });

    test('table, base game', async ({ page }) => {
      await seat(page, session(3, 'base', false, rolled(3, 4, null)));
      await look(page, shot('table-base-1-seven'), TABLE);
      await act(page, 'tb-costs').click();
      await look(page, shot('table-base-2-costs'), { main: TABLE.main });
      await act(page, 'tb-seat-1').click();
      await look(page, shot('table-base-3-player'), { main: TABLE.main });
      await act(page, 'tb-cards').click();
      await look(page, shot('table-base-4-cover'), { main: '[data-act="tb-reveal"]' });
      await act(page, 'tb-reveal').click();
      await look(page, shot('table-base-5-cards'), { main: '[data-act="tb-close"]' });
    });

    test('table, six players', async ({ page }) => {
      const six = session(6, 'expansion', false, { ...rolled(3, 6, 'council'), got: [2, 3] });
      await seat(page, six);
      await look(page, shot('table-six-1'), TABLE);
      await act(page, 'tb-panel').click();
      await look(page, shot('table-six-2-fold'), TABLE);
      await seat(page, arrange(six, true));
      await look(page, shot('table-six-3-around'), TABLE);
      await act(page, 'tb-seat-1').click();
      await look(page, shot('table-six-4-turned'), { main: TABLE.main });
      await seat(page, nextTurn(session(6, 'expansion', true, rolled(3, 6, 'council'))));
      await look(page, shot('table-six-5-islands'), TABLE);
      const long = { ...six, seats: six.seats.map((s) => ({ ...s, name: 'القبطان عبدالملك' })) };
      await seat(page, long);
      await look(page, shot('table-six-6-names'), TABLE);
    });
  });
}

// between the four sizes the title has other heights, and the island has to start below it
test('the island of the menu starts below the title', async ({ page }) => {
  const gap = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      const signs = [...document.querySelectorAll('.menu .hero svg circle')]
        .map((c) => c.getBoundingClientRect())
        .filter((r) => r.width > 20);
      const line = document.querySelector('.menu .tagline')?.getBoundingClientRect();
      return Math.min(...signs.map((r) => r.top)) - (line?.bottom ?? Infinity);
    });
  await page.goto('/');
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [555, 734],
    [768, 1024],
    [1024, 1366],
  ] as const) {
    await page.setViewportSize({ width, height });
    expect.soft(await gap(), `${width}x${height}`).toBeGreaterThanOrEqual(0);
  }
  // a longer name of the game takes two lines on a phone
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.menu h1').evaluate((e) => {
    e.textContent = `${e.textContent} ${e.textContent}`;
    e.classList.replace('t1', 't2');
  });
  expect.soft(await gap(), 'a long title').toBeGreaterThanOrEqual(0);
});

// table mode is played on laptops with a browser bar, big screens and tablets held either way
for (const [width, height, share] of [
  [1366, 650, 0.09],
  [1536, 730, 0.09],
  [1920, 950, 0.08],
  [2560, 1300, 0.08],
  [1024, 700, 0.08],
  [820, 1180, 0.1],
  [844, 390, 0.1],
] as const)
  test(`the table at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const cut = () =>
      page
        .locator('.place .who')
        .evaluateAll((all) =>
          all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent),
        );
    const four = session(4, 'expansion', false, rolled(2, 6, 'sail'));
    await seat(page, four);
    await look(page, `table-${width}x${height}-1`, TABLE);
    expect(await cut(), 'names cut off').toEqual([]);
    const dock = await page.locator('.tb .dock').boundingBox();
    expect(dock?.height, 'controls grow with the screen').toBeGreaterThanOrEqual(height * share);
    await seat(
      page,
      setSeat(session(6, 'expansion', true, rolled(3, 6, 'council')), 3, { name: 'عبدالله' }),
    );
    await look(page, `table-${width}x${height}-2-six`, TABLE);
    expect(await cut(), 'names of six players cut off').toEqual([]);
    await act(page, 'tb-panel').click();
    await look(page, `table-${width}x${height}-3-six-folded`, TABLE);
  });
