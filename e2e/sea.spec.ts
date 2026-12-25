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
      // the end table has a column for each player and the two seafaring rows
      await expect(page.locator('table.stats thead th')).toHaveCount(4);
      await expect(page.locator('table.stats tbody tr')).toHaveCount(8);
      // whether seat 0 sails is up to the seed, but somebody did
      const fleet = await page.evaluate(
        () =>
          (window.__hf.state() as { sea: { ships: unknown[] } }).sea.ships.filter((o) => o !== null)
            .length,
      );
      expect(fleet).toBeGreaterThan(0);
      expect(errors).toEqual([]);
    });
