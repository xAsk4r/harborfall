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
