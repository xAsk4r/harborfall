// Table mode as a group of players goes through it: setup, turns, undo, corrections, the end.
import { expect, test, type Page } from '@playwright/test';
import { played, ready, resume, step, TABLE_KEY, tableOf, tapSpot } from './tablestage';

const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const phase = async (page: Page) => (await tableOf(page)).state.phase;

/** Answers whatever the table asks until the player on turn is free to build. */
async function settle(page: Page, touch: boolean): Promise<void> {
  for (let i = 0; i < 15; i++) {
    await ready(page);
    const shared = act(page, 'tb-shared');
    if (await shared.isVisible()) await shared.click();
    else if (await page.locator('.hud-choice').isVisible()) {
      if (!(await tapSpot(page, touch))) await page.locator('.hud-choice .btn').first().click();
    } else if (['roll', 'main'].includes(await phase(page))) return;
    else await tapSpot(page, touch);
  }
  throw new Error('the table keeps asking');
}

for (const [seats, mode, islands, touch] of [
  [2, 'base', false, false],
  [4, 'expansion', true, true],
  [6, 'expansion', false, false],
] as const)
  test.describe(`${seats} players, ${mode}${islands ? ', islands' : ''}`, () => {
    test.use({ hasTouch: touch });
    test(`setup and three rounds by ${touch ? 'touch' : 'mouse'}`, async ({ page }) => {
      await page.goto('/?dev=1&still=1');
      // table mode is what the menu opens on
      await page.check(`#tb-count-${seats}`);
      await page.check(`#mode-${mode}`);
      if (islands) await page.check('#sea');
      await act(page, 'tb-start').click();
      await ready(page);
      await expect(page.locator('.place')).toHaveCount(seats);
      while ((await phase(page)).startsWith('setup')) {
        if (await page.locator('.hud-choice').isVisible())
          await page.locator('.hud-choice .opt').first().click();
        else await tapSpot(page, touch);
        await ready(page);
      }
      for (let turn = 0; turn < seats * 3; turn++) {
        await settle(page, touch);
        await act(page, 'tb-roll').click();
        await settle(page, touch);
        await act(page, 'tb-road').click();
        if (await tapSpot(page, touch)) await expect(page.locator('.pay')).toBeVisible();
        await settle(page, touch);
        await page.keyboard.press('Escape');
        await act(page, 'tb-next').click();
      }
      expect((await tableOf(page)).state.turnNumber).toBe(seats * 3 + 1);
    });
  });

test('a reload in the setup or in a turn brings back the same table', async ({ page }) => {
  for (const t of [played({ seats: 4 }, 0), played({ seats: 6, mode: 'expansion' }, 9)]) {
    await page.goto('/?dev=1&still=1');
    await page.evaluate(() => localStorage.clear());
    await resume(page, t, '/?dev=1&still=1');
    await settle(page, false).catch(() => undefined);
    const before = await tableOf(page);
    await page.reload();
    await page.click('#btn-continue-table');
    await ready(page);
    expect(await tableOf(page)).toEqual(before);
    await page.evaluate(() => localStorage.clear());
  }
});

test('undo takes a piece back, and a correction may put it anywhere', async ({ page }) => {
  await resume(page, played({ seats: 3 }, 4), '/?dev=1&still=1');
  await settle(page, false);
  await expect(act(page, 'tb-undo')).toHaveAttribute('aria-disabled', 'true');
  const roads = async () => (await tableOf(page)).state.edges.filter((e) => e !== null).length;
  const n = await roads();
  await act(page, 'tb-road').click();
  await tapSpot(page);
  expect(await roads()).toBe(n + 1);
  await act(page, 'tb-undo').click();
  await ready(page);
  expect(await roads()).toBe(n);
  await expect(page.locator('.pay')).toBeHidden();

  await act(page, 'settings').click();
  await act(page, 'tb-fix').click();
  await act(page, 'tb-seat-2').click();
  await expect(page.locator('.fix-panel h2')).toContainText('نورة');
  await tapSpot(page);
  expect(await roads()).toBe(n + 1);
  await act(page, 'fix-undo').click();
  await ready(page);
  expect(await roads()).toBe(n);
  await act(page, 'fix-done').click();
  await expect(page.locator('.tiles')).toBeVisible();
});

test('a win is asked, declared, and taken back; parts of the screen can be hidden', async ({
  page,
}) => {
  let t = played({ seats: 3 }, 4);
  const { current } = t.state;
  for (let i = 0; i < 2; i++) t = step(t, { type: 'add_points', player: current, amount: 5 });
  await resume(page, t, '/?dev=1&still=1');
  await settle(page, false);
  await act(page, 'tb-win').click();
  await act(page, 'tb-win-yes').click();
  await expect(page.locator('.victory .standings > li')).toHaveCount(3);
  await act(page, 'tb-resume').click();
  await ready(page);
  await expect(page.locator('.victory')).toHaveCount(0);
  expect(await phase(page)).toBe('main');

  await act(page, 'settings').click();
  await page.uncheck('#tb-show-log');
  await page.check('#tb-around-around');
  await page.keyboard.press('Escape');
  await expect(act(page, 'tb-log')).toBeHidden();
  await expect(page.locator('.opposite .place')).toHaveCount(1);
  await page.reload();
  await page.click('#btn-continue-table');
  await expect(act(page, 'tb-log')).toBeHidden();
  await expect(page.locator('.opposite .place')).toHaveCount(1);
});

test('the screen stays on while a table is open, also after the page was away', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const seen = { asked: 0, held: 0 };
    const request = () => {
      seen.asked += 1;
      seen.held += 1;
      const lock = {
        released: false,
        release: () => {
          if (!lock.released) seen.held -= 1;
          lock.released = true;
          return Promise.resolve();
        },
      };
      Object.assign(window, { __lock: lock });
      return Promise.resolve(lock);
    };
    Object.assign(window, { __awake: seen });
    Object.defineProperty(navigator, 'wakeLock', { value: { request } });
  });
  const awake = () =>
    page.evaluate(
      () => (window as unknown as { __awake: { asked: number; held: number } }).__awake,
    );
  await resume(page, played({ seats: 3 }, 4), '/?dev=1&still=1');
  expect(await awake()).toEqual({ asked: 1, held: 1 });
  // the browser takes it back from a hidden page
  await page.evaluate(async () => {
    await (window as unknown as { __lock: { release(): Promise<void> } }).__lock.release();
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await awake()).toEqual({ asked: 2, held: 1 });
  await settle(page, false);
  await act(page, 'home').click();
  const leave = page.locator('[aria-modal="true"] .btn.primary');
  if (await leave.isVisible()) await leave.click();
  await expect(page.locator('.menu')).toBeVisible();
  expect((await awake()).held).toBe(0);
});

test('an old or damaged table offers a new one and stops nothing', async ({ page }) => {
  for (const [key, value] of [
    ['harborfall.table.v1', '{"seats":[]}'],
    [TABLE_KEY, '{"v":2'],
  ] as const) {
    await page.goto('/?dev=1&still=1');
    await page.evaluate(
      ([k, v]) => {
        localStorage.clear();
        localStorage.setItem(k as string, v as string);
      },
      [key, value],
    );
    await page.reload();
    await expect(page.locator('.notice')).toBeVisible();
    await act(page, 'tb-start').click();
    await ready(page);
    await expect(page.locator('.place')).toHaveCount(4);
  }
});

/** Goes with Tab to the element `target` matches, as somebody without a mouse has to. */
async function tabTo(page: Page, target: string): Promise<void> {
  for (let i = 0; i < 80; i++) {
    if (await page.evaluate((t) => document.activeElement?.matches(t) ?? false, target)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reaches ${target}`);
}

test('the keyboard alone sets up a table, rolls and builds', async ({ page }) => {
  await page.goto('/?dev=1&still=1');
  await tabTo(page, '[data-act="tb-start"]');
  await page.keyboard.press('Enter');
  await ready(page);
  while ((await phase(page)).startsWith('setup')) {
    await tabTo(page, 'canvas');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await ready(page);
  }
  await tabTo(page, '[data-act="tb-roll"]');
  await page.keyboard.press('Enter');
  await ready(page);
  for (let i = 0; i < 10 && (await phase(page)) !== 'main'; i++) {
    const shared = await act(page, 'tb-shared').isVisible();
    await tabTo(
      page,
      shared
        ? '[data-act="tb-shared"]'
        : (await page.locator('.hud-choice .btn').first().isVisible())
          ? '.hud-choice .btn'
          : 'canvas',
    );
    await page.keyboard.press('Enter');
    await ready(page);
  }
  const shared = act(page, 'tb-shared');
  if (await shared.isVisible()) {
    await tabTo(page, '[data-act="tb-shared"]');
    await page.keyboard.press('Enter');
    await ready(page);
  }
  const roads = async () => (await tableOf(page)).state.edges.filter((e) => e !== null).length;
  const before = await roads();
  await tabTo(page, '[data-act="tb-road"]');
  await page.keyboard.press('Enter');
  await tabTo(page, 'canvas');
  await page.keyboard.press('Enter');
  await ready(page);
  expect(await roads()).toBe(before + 1);
  await tabTo(page, '[data-act="tb-next"]');
  await page.keyboard.press('Enter');
  await ready(page);
  expect((await tableOf(page)).state.turnNumber).toBe(2);
});

test('a table stays playable with every image blocked', async ({ page }) => {
  const errors: string[] = [];
  let blocked = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/\.(webp|svg)(\?.*)?$/, (r) => {
    blocked++;
    return r.abort();
  });
  await resume(page, played({ seats: 6, mode: 'expansion', islands: true }, 9), '/?dev=1&still=1');
  await settle(page, false);
  const turn = (await tableOf(page)).state.turnNumber;
  await act(page, 'tb-next').click();
  await settle(page, false);
  await act(page, 'tb-roll').click();
  await settle(page, false);
  expect((await tableOf(page)).state.turnNumber).toBe(turn + 1);
  await page.screenshot({ path: 'docs/screenshots/design/table-blocked-images.jpg' });
  expect(blocked).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('every kind of table, from two to six players, takes a turn', async ({ browser }) => {
  test.setTimeout(240_000);
  for (const mode of ['base', 'expansion'] as const)
    for (const islands of [false, true])
      for (const seats of [2, 3, 4, 5, 6]) {
        const page = await browser.newPage();
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await resume(page, played({ seats, mode, islands }, 6, 'roll'), '/?dev=1&still=1');
        const kind = `${seats} ${mode} ${islands ? 'islands' : ''}`;
        await expect(page.locator('.place'), kind).toHaveCount(seats);
        const turn = (await tableOf(page)).state.turnNumber;
        await act(page, 'tb-roll').click();
        await settle(page, false);
        await act(page, 'tb-next').click();
        await ready(page);
        expect((await tableOf(page)).state.turnNumber, kind).toBe(turn + 1);
        expect(errors, kind).toEqual([]);
        await page.close();
      }
});
