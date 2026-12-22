import { expect, test } from '@playwright/test';
import { playToEnd, startGame } from './helpers';
import { MAP_IDS } from '../src/engine';

/** One seeded game per map and mode, chosen in the menu and played through the UI. */
for (const map of MAP_IDS)
  for (const mode of ['base', 'expansion'] as const)
    test(`full ${mode} game on ${map}`, async ({ page }) => {
      test.setTimeout(25 * 60_000);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await startGame(page, 11, { mode, map });
      expect(
        await page.evaluate(() => (window.__hf.state() as { board: { map: string } }).board.map),
      ).toBe(map);
      const used = await playToEnd(page);
      console.log(map, mode, JSON.stringify(used));
      await expect(page.locator('.victory')).toBeVisible();
      // the end table has the two seafaring columns
      await expect(page.locator('table.stats thead th')).toHaveCount(10);
      expect((used['build_ship'] ?? 0) + (used['place_setup_ship'] ?? 0)).toBeGreaterThan(0);
      expect(errors).toEqual([]);
    });
