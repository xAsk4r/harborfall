import { expect, test, type Page } from '@playwright/test';
import { clickSpot, perform } from './helpers';
import { has, legalOf, openSaved, recordTo, resume } from './seastage';

const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const mark = (page: Page) =>
  page.evaluate(() => ({ hash: window.__hf.hash(), n: window.__hf.actions() }));

test('reloading in the middle of a ship move', async ({ page }) => {
  await openSaved(page, recordTo('scattered_keys', 'base', has('move_ship')));
  const before = await mark(page);
  const move = (await legalOf(page, 'move_ship'))[0] as { from: number; to: number; type: string };
  await act(page, 'moveShip').click();
  await clickSpot(page, 'edge', move.from);
  // the ship is chosen and its destination is not
  await expect
    .poll(() => page.evaluate(() => window.__hf.intent()))
    .toEqual({
      id: 'move_ship',
      chosen: 1,
    });
  await resume(page);
  expect(await mark(page)).toEqual(before);
  expect(await page.evaluate(() => window.__hf.intent())).toBeNull();
  await perform(page, move);
  await expect.poll(async () => (await mark(page)).n).toBeGreaterThan(before.n);
});

test('reloading while a gold resource is owed', async ({ page }) => {
  await openSaved(page, recordTo('great_isle', 'base', has('pick_gold')));
  await expect(page.locator('#hud-choice')).toBeVisible();
  const before = await mark(page);
  await resume(page);
  expect(await mark(page)).toEqual(before);
  await expect(page.locator('#hud-choice')).toBeVisible();
  const pick = (await legalOf(page, 'pick_gold'))[0] as { type: string };
  await perform(page, pick);
  await expect.poll(async () => (await mark(page)).n).toBeGreaterThan(before.n);
});

test('reloading between robber or pirate and its hex', async ({ page }) => {
  await openSaved(page, recordTo('great_isle', 'base', has('move_robber', 'move_pirate')));
  const before = await mark(page);
  await act(page, 'opt-piece:pirate').click();
  expect(await page.evaluate(() => window.__hf.intent())).toEqual({ id: 'blockade', chosen: 1 });
  await resume(page);
  expect(await mark(page)).toEqual(before);
  // the question is asked again from the start
  await expect(act(page, 'opt-piece:robber')).toBeVisible();
  const pirate = (await legalOf(page, 'move_pirate'))[0] as { type: string };
  await perform(page, pirate);
  await expect.poll(async () => (await mark(page)).n).toBeGreaterThan(before.n);
});
