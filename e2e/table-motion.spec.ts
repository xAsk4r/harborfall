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

test('the dice go from the middle of the map to their place', async ({ page }) => {
  await resume(page, played({ seats: 4, mode: 'expansion' }, 5, 'roll'));
  const way = await page.evaluate(
    () =>
      new Promise<{ x: number; y: number; w: number }[]>((done) => {
        const seen: { x: number; y: number; w: number }[] = [];
        document.querySelector<HTMLElement>('[data-act="tb-roll"]')?.click();
        const end = performance.now() + 2500;
        const look = () => {
          const die = document.querySelector('.dock .dice:not(.rolling) > .die');
          if (die) {
            const r = die.getBoundingClientRect();
            seen.push({ x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width });
          }
          if (performance.now() < end) requestAnimationFrame(look);
          else done(seen);
        };
        requestAnimationFrame(look);
      }),
  );
  const view = page.viewportSize() ?? { width: 0, height: 0 };
  const [first] = way;
  const last = way.at(-1);
  expect(Math.abs((first?.x ?? 0) - view.width / 2)).toBeLessThan(150);
  expect(Math.abs((first?.y ?? 0) - view.height / 2)).toBeLessThan(80);
  expect(last?.y).toBeGreaterThan(view.height * 0.85);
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
