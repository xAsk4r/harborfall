// Every screen of both modes at the four sizes of the acceptance list: a picture in
// docs/screenshots/design and the checks of looks.ts.
import type { Page } from '@playwright/test';
import { SIZES, look, test } from './looks';

const problems = (page: Page): string[] => {
  const list: string[] = [];
  page.on('pageerror', (e) => list.push(e.message));
  return list;
};
const MENU = { apart: '.brand h1, .sheet, .util .btn, .actions:not([hidden]) .btn' };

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
  });
}
