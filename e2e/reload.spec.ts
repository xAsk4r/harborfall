import { expect, test } from '@playwright/test';
import { idle, perform, startGame } from './helpers';

test('reloading mid-game restores the identical state (hash)', async ({ page }) => {
  await startGame(page, 5);
  for (let i = 0; i < 40; i++) {
    await idle(page);
    const a = await page.evaluate(() => window.__hf.suggest());
    if (!a) break;
    await perform(page, a);
  }
  await idle(page);
  const before = await page.evaluate(() => ({
    hash: window.__hf.hash(),
    n: window.__hf.actions(),
  }));
  expect(before.n).toBeGreaterThan(30);

  await page.reload();
  await page.click('#btn-continue');
  await page.waitForFunction(() => Boolean(window.__hf));
  await idle(page);
  const after = await page.evaluate(() => ({ hash: window.__hf.hash(), n: window.__hf.actions() }));
  expect(after).toEqual(before);
});

test('a corrupted save is rejected and the menu stays usable', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('seeded')) {
      localStorage.setItem('seeded', '1');
      localStorage.setItem('harborfall.save.v1', '{"v":1,"seed":5,"actions":[],"hash":"x"');
    }
  });
  await page.goto('/');
  await page.check('#play-bots');
  await expect(page.locator('#btn-continue')).toHaveCount(0);
  await expect(page.locator('#btn-new')).toBeVisible();
});
