// What a table shows while things move: a throw stays secret until the dice lie still, a tap hurries
// them, and what is said turns to whoever is on turn.
import { expect, test, type Page } from '@playwright/test';
import { played, ready, resume } from './tablestage';

// these tests measure time, which the software renderer of the others stretches
test.use({ launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] } });

const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);

test('a throw tells nothing until the dice lie still', async ({ page }) => {
  await resume(page, played({ seats: 4, mode: 'expansion' }, 5, 'roll'));
  const told = () =>
    page.evaluate(() => ({
      total: document.querySelector('.total')?.textContent,
      status: document.querySelector('.status')?.textContent,
      raiders: document.querySelector('.badge')?.textContent,
      window: document.querySelector('.window:not([hidden])') !== null,
      main: document.querySelector('.main')?.getAttribute('data-act'),
    }));
  const before = await told();
  await act(page, 'tb-roll').click();
  await page.waitForTimeout(250);
  expect(await told()).toEqual(before);
  await expect(act(page, 'tb-roll')).toHaveAttribute('aria-disabled', 'true');
  await ready(page);
  await expect(act(page, 'tb-next')).toBeVisible();
  await expect(page.locator('.result.old, .result.rolling')).toHaveCount(0);
});

test('the dice lie on the map until the window closes, then go to their place', async ({
  page,
}) => {
  // a throw that pays somebody: with nothing to tell no window opens
  await resume(page, played({ seats: 4, mode: 'expansion', seed: 1 }, 9, 'roll'));
  await act(page, 'tb-roll').click();
  await expect(act(page, 'tb-shared')).toBeVisible();
  await ready(page);
  await expect(page.locator('.result .dice.rolling')).toHaveCount(1);
  const way = await page.evaluate(
    () =>
      new Promise<{ x: number; y: number }[]>((done) => {
        const seen: { x: number; y: number }[] = [];
        document.querySelector<HTMLElement>('[data-act="tb-shared"]')?.click();
        const end = performance.now() + 900;
        const look = () => {
          const die = document.querySelector('.dock .dice:not(.rolling) > .die');
          if (die) {
            const r = die.getBoundingClientRect();
            seen.push({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
          }
          if (performance.now() < end) requestAnimationFrame(look);
          else done(seen);
        };
        requestAnimationFrame(look);
      }),
  );
  const view = page.viewportSize() ?? { width: 0, height: 0 };
  const [first] = way;
  // above the window, over the free sea
  const room = await page.locator('.hud-room').boundingBox();
  const middle = (room?.x ?? 0) + (room?.width ?? 0) / 2;
  expect(Math.abs((first?.x ?? 0) - middle)).toBeLessThan(150);
  expect(first?.y).toBeLessThan(view.height / 2);
  expect(way.at(-1)?.y).toBeGreaterThan(view.height * 0.85);
  expect(new Set(way.map((p) => Math.round(p.y))).size).toBeGreaterThan(5);
});

test('a tap hurries the dice along', async ({ page }) => {
  await resume(page, played({ seats: 3 }, 4, 'roll'));
  const time = async (tap: boolean) => {
    const start = Date.now();
    await act(page, 'tb-roll').click();
    if (tap) await page.mouse.click(683, 330);
    await page.waitForFunction(() => !document.querySelector('.result.rolling, .result.old'));
    const ms = Date.now() - start;
    await page.reload();
    return ms;
  };
  const slow = await time(false);
  await page.evaluate(() => localStorage.clear());
  await resume(page, played({ seats: 3 }, 4, 'roll'));
  expect(await time(true)).toBeLessThan(slow * 0.75);
});

test('what is said faces the player across the table', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('harborfall.table.view.v1', '{"around":true,"hidden":["results"]}'),
  );
  // seat 0 is on turn; the next one sits across
  await resume(page, played({ seats: 4 }, 5));
  const banner = page.locator('.hud-fx .view');
  await expect(page.locator('.tb.turned')).toHaveCount(0);
  await act(page, 'tb-next').click();
  await expect(banner).toHaveClass(/flip/);
  await expect(banner).toContainText('فهد');
  await expect(page.locator('.tb.turned')).toHaveCount(1);
});
