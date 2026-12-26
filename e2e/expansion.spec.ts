import { expect, test } from '@playwright/test';
import { playToEnd, startGame } from './helpers';

// Full expansion games driven through the real UI; seed 22 also picks a Hard bot in the menu.
const RUNS = [
  { seed: 11, levels: ['normal', 'normal', 'normal'] as const },
  { seed: 22, levels: ['hard', 'normal', 'easy'] as const },
];

for (const { seed, levels } of RUNS) {
  test(`plays a full expansion game to game over (seed ${seed}, bots ${levels.join('/')})`, async ({
    page,
  }) => {
    // Hard bots think ahead on the main thread; a whole 13-point game takes a while
    test.setTimeout(1_800_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await startGame(page, seed, { mode: 'expansion', levels });
    await expect(page.locator('#hud-meter')).toBeVisible();
    const used = await playToEnd(page, 12_000);
    expect(await page.evaluate(() => window.__hf.phase())).toBe('game_over');
    await expect(page.locator('[data-act="victory-again"]')).toBeVisible();
    // the menu remembers the choices for next time
    const prefs = await page.evaluate(() => localStorage.getItem('harborfall.menu.v1'));
    expect(JSON.parse(prefs ?? '{}')).toEqual({
      play: 'bots',
      mode: 'expansion',
      levels: [...levels],
    });
    console.log(`expansion seed ${seed}: human actions`, JSON.stringify(used));
    expect(errors).toEqual([]);
  });
}
