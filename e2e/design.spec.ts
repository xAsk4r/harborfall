// Every screen of both modes at the four sizes of the acceptance list: a picture in
// docs/screenshots/design and the checks of looks.ts.
import { expect, type Page } from '@playwright/test';
import { SIZES, look, test } from './looks';
import { getLegalActions, tableSessionToText, type Action, type TableSession } from '../src/engine';
import { TABLE_KEY, played, ready, step } from './tablestage';

const problems = (page: Page): string[] => {
  const list: string[] = [];
  page.on('pageerror', (e) => list.push(e.message));
  return list;
};
const MENU = { apart: '.brand h1, .sheet, .util .btn, .actions:not([hidden]) .btn' };

// ---------- table mode ----------
/** Opens a table in the middle of a game, and closes the window about the last throw. */
async function seat(page: Page, t: TableSession, look?: object): Promise<void> {
  await page.goto('/');
  await page.evaluate(
    ([k, v, l]) => {
      localStorage.setItem(k as string, v as string);
      localStorage.setItem('harborfall.table.view.v1', l as string);
    },
    [TABLE_KEY, tableSessionToText(t), JSON.stringify(look ?? {})],
  );
  await page.goto('/?dev=1');
  await page.locator('#btn-continue-table').click();
  await ready(page);
}
const share = async (page: Page) => {
  const ok = act(page, 'tb-shared');
  if (await ok.isVisible()) await ok.click();
};
const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const TABLE = {
  main: '.tb .main',
  apart:
    '.place, .side-btn, .util .btn, .status, .build-tile, .fix-panel, .tb .hud-choice, .tb .main, .tb .result, .tb .whole',
  // a long name ends in dots beside its seal, and the badge of the raiders stands over its corner
  mayCut: '.side-btn, .log-list',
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
      await look(page, shot('menu-4-table'), { ...MENU, main: '[data-act="tb-start"]' });
      await page.locator('#play-bots').check();
      await look(page, shot('menu-1-bots'), { ...MENU, main: '#btn-new' });
      await page.locator('#mode-expansion').check();
      await page.locator('#sea').check();
      await look(page, shot('menu-2-sea'), { ...MENU, main: '#btn-new' });
      await page.locator('details.bots > summary').click();
      await page.locator('#seed').scrollIntoViewIfNeeded();
      await look(page, shot('menu-3-options'), { ...MENU, main: '#btn-new' });
      await page.locator('#play-table').check();
      await page.locator('#tb-count-6').check();
      await look(page, shot('menu-4-table-six'), { ...MENU, main: '[data-act="tb-start"]' });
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
      await page.locator('#play-bots').check();
      await page.locator('#tut').uncheck();
      await page.locator('#btn-new').click();
      await page.locator('[data-act="reload"]').waitFor();
      await look(page, shot('menu-7-errors'), { ...MENU, main: '#btn-new' });
    });

    test('loading', async ({ page }) => {
      await page.route(/\/assets\/game-/, () => undefined);
      await page.goto('/');
      await page.locator('#play-bots').check();
      await page.locator('#btn-new').click();
      await page.locator('.loading').waitFor();
      await look(page, shot('loading'));
    });

    test('table, six players', async ({ page }) => {
      const errors = problems(page);
      const six = { seats: 6, mode: 'expansion' } as const;
      await seat(page, played(six, 0));
      await look(page, shot('table-1-setup'), { apart: TABLE.apart });
      await seat(page, played(six, 8));
      await look(page, shot('table-2-window'), { main: '[data-act="tb-shared"]' });
      await share(page);
      await look(page, shot('table-3-early'), TABLE);
      const late = played(six, 50);
      await seat(page, late);
      await share(page);
      await look(page, shot('table-4-late'), TABLE);
      for (const id of ['raid', 'log', 'growth', 'seat-1']) {
        await act(page, `tb-${id}`).click();
        await look(page, shot(`table-5-${id}`), { main: TABLE.main });
      }
      await act(page, 'tb-book').click();
      for (const id of ['prep', 'blue', 'costs', 'seven', 'notes']) {
        await act(page, `page-${id}`).click();
        await look(page, shot(`table-book-${id}`), { main: '.sheet-book > .shut' });
      }
      await page.keyboard.press('Escape');
      await act(page, 'tb-card').click();
      await look(page, shot('table-card-1'), { main: '[data-act="tb-card-window"] .shut' });
      await act(page, 'card-star_chart').click();
      await look(page, shot('table-card-2'), { main: '[data-act="card-play"]' });
      await page.keyboard.press('Escape');
      await act(page, 'tb-panel').click();
      await look(page, shot('table-6-fold'), TABLE);
      await act(page, 'tb-panel').click();
      await act(page, 'settings').click();
      await look(page, shot('table-7-settings'), { main: '[data-act="tb-fix"]' });
      await act(page, 'tb-fix').click();
      await look(page, shot('table-8-fix'), { apart: TABLE.apart });
      await seat(page, late, { around: true });
      await share(page);
      await look(page, shot('table-9-around'), TABLE);
      if (errors.length > 0) throw new Error(errors.join('\n'));
    });

    test('table, islands and the end', async ({ page }) => {
      await seat(page, played({ seats: 6, mode: 'expansion', islands: true }, 30));
      await share(page);
      await look(page, shot('table-sea-1'), TABLE);
      await seat(page, played({ seats: 4, islands: true }, 24, 'roll'));
      await look(page, shot('table-sea-2-before-roll'), TABLE);
      await act(page, 'settings').click();
      await act(page, 'tb-end').click();
      await look(page, shot('table-end'), { main: '[data-act="tb-again"]' });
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

test('the options of six players are seen without scrolling', async ({ page }) => {
  await page.goto('/');
  await page.locator('#tb-count-6').check();
  await page.locator('#mode-expansion').check();
  for (const [width, height] of [
    [1366, 768],
    [1366, 650],
    [1920, 950],
    [2560, 1300],
    [1024, 768],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    const hidden = await page
      .locator('.menu .sheet')
      .evaluate((e) => e.scrollHeight - e.clientHeight);
    expect.soft(hidden, `${width}x${height}`).toBeLessThanOrEqual(1);
  }
});

test('the closing screen of six players needs no scrolling on a laptop', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await seat(page, played({ seats: 6, mode: 'expansion' }, 50));
  await share(page);
  await act(page, 'settings').click();
  await act(page, 'tb-end').click();
  const hidden = await page
    .locator('.victory .modal-body')
    .evaluate((e) => e.scrollHeight - e.clientHeight);
  expect(hidden).toBeLessThanOrEqual(1);
});

// table mode is played on laptops with a browser bar, big screens and tablets held either way
for (const [width, height, share65] of [
  [1366, 650, true],
  [1366, 768, true],
  [1920, 950, true],
  [2560, 1300, true],
  [1024, 700, false],
  [820, 1180, false],
  [844, 390, false],
] as const)
  test(`the table at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seat(page, played({ seats: 6, mode: 'expansion' }, 30));
    await share(page);
    await look(page, `table-${width}x${height}-1`, TABLE);
    // the free sea is as high as the map may be; on a laptop the height is what limits it
    const room = await page.locator('.hud-room').boundingBox();
    if (share65) expect(room?.height).toBeGreaterThanOrEqual(height * 0.65);
    await seat(page, played({ seats: 6, mode: 'expansion', islands: true }, 30));
    await share(page);
    await look(page, `table-${width}x${height}-2-islands`, TABLE);
    // the fullest column: ten tiles and who builds between two turns, then what was built and its price
    const big = { seats: 6, mode: 'expansion', islands: true } as const;
    await seat(page, played(big, 40, 'roll'));
    await expect(page.locator('.builder')).toHaveCount(5);
    await look(page, `table-${width}x${height}-3-builders`, TABLE);
    const free = played(big, 40);
    const road = getLegalActions(free.state, free.state.current).find((a) =>
      ['build_road', 'build_ship'].includes(a.type),
    );
    await seat(page, step(free, road as Action));
    await share(page);
    await expect(page.locator('.pay')).toBeVisible();
    await look(page, `table-${width}x${height}-4-paid`, TABLE);
  });
