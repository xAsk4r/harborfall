import { expect, test } from '@playwright/test';
import { playToEnd, startGame } from './helpers';

for (const seed of [11, 22, 33]) {
  test(`plays a full seeded game to game over (seed ${seed})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await startGame(page, seed);
    const used = await playToEnd(page);
    expect(await page.evaluate(() => window.__hf.phase())).toBe('game_over');
    await expect(page.locator('[role="dialog"] .stats')).toBeVisible();
    await expect(page.locator('[data-act="victory-again"]')).toBeVisible();
    // the save is cleared once the game is over, so the menu offers no stale game
    expect(await page.evaluate(() => localStorage.getItem('harborfall.save.v1'))).toBeNull();
    console.log(`seed ${seed}: human actions`, JSON.stringify(used));
    expect(errors).toEqual([]);
  });
}
