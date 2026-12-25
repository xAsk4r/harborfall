// Table mode from setup to the closing screen, as a group of players goes through it.
import { expect, test, type Page } from '@playwright/test';
import { newTable, roll, setSeat, type Table } from '../src/ui/table/model';

const KEY = 'harborfall.table.v1';
const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const stored = (page: Page): Promise<Table> =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null') as never, KEY);
/** Opens the menu with a session that waits on this device, and goes on with it. */
async function resume(page: Page, table: object): Promise<void> {
  await page.addInitScript(
    ([k, v]) => localStorage.getItem(k as string) ?? localStorage.setItem(k as string, v as string),
    [KEY, JSON.stringify(table)],
  );
  await page.goto('/');
  await page.click('#btn-continue-table');
  // the table takes the menu's place on the next frame
  await page.locator('.tb').waitFor();
}
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('setup, roll, secret cards, next turn, declared win, reload', async ({ page }) => {
  await page.goto('/');
  await page.check('#play-table');
  await page.check('#tb-count-3');
  await page.check('#mode-base');
  for (const [i, name] of ['سارة', 'فهد', 'نورة'].entries()) await page.fill(`#tb-name-${i}`, name);
  await act(page, 'tb-start').click();
  await expect(page.locator('.place')).toHaveCount(3);
  await expect(page.locator('.place.current')).toContainText('سارة');
  // no raiders and no card reference in the base game
  await expect(act(page, 'tb-raid')).toHaveCount(0);
  await expect(act(page, 'tb-reference')).toHaveCount(0);

  await act(page, 'tb-roll').click();
  // the next turn waits until the dice lie still
  await expect(act(page, 'tb-next')).toHaveAttribute('aria-disabled', 'true');
  await expect(act(page, 'tb-next')).not.toHaveAttribute('aria-disabled', 'true');
  const { dice } = await stored(page);
  const total = (dice?.a ?? 0) + (dice?.b ?? 0);
  await expect(page.locator('.total')).toHaveText(String(total));
  if (total !== 7) await expect(page.locator('.glows.on .glow.on').first()).toBeAttached();

  // a development card: its name is only behind the cover
  await act(page, 'tb-seat-0').click();
  await act(page, 'tb-cards').click();
  await expect(page.locator('[role="dialog"]')).toContainText('سلّم الجهاز إلى سارة');
  await expect(act(page, 'tb-buy')).toHaveCount(0);
  await act(page, 'tb-reveal').click();
  await act(page, 'tb-buy').click();
  await expect(page.locator('[role="dialog"] .card')).toHaveCount(1);
  await act(page, 'tb-close').click();
  await act(page, 'tb-seat-0').click();
  await expect(page.locator('.sheet-seat:visible')).toContainText('بطاقات التطوير1');
  await page.keyboard.press('Escape');
  await expect(page.locator('.sheet-seat:visible')).toHaveCount(0);

  await act(page, 'tb-next').click();
  await expect(page.locator('.place.current')).toContainText('فهد');
  await expect(page.locator('.glows.on')).toHaveCount(0);

  // points are entered by hand; the strip shows them at once
  await act(page, 'tb-develop').click();
  for (let i = 0; i < 3; i++) await page.locator('.develop [data-step="vp"] button').last().click();
  await expect(page.locator('.place.current .score')).toHaveText('3');
  await act(page, 'tb-seat-2').click();
  for (let i = 0; i < 5; i++) await page.locator('.develop [data-step="vp"] button').last().click();
  expect((await stored(page)).seats.map((s) => s.vp)).toEqual([0, 3, 5]);
  await page.keyboard.press('Escape');

  // only the player on turn may declare the win, and the screen asks first
  await act(page, 'tb-seat-2').click();
  await act(page, 'tb-cards').click();
  await act(page, 'tb-reveal').click();
  await expect(act(page, 'tb-win')).toHaveCount(0);
  await act(page, 'tb-close').click();
  await act(page, 'tb-seat-1').click();
  await act(page, 'tb-cards').click();
  await act(page, 'tb-reveal').click();
  await act(page, 'tb-win').click();
  await act(page, 'tb-win-yes').click();
  const places = page.locator('.standings li');
  await expect(page.locator('.victory .modal-title')).toContainText('فهد');
  await expect(places).toHaveCount(3);
  await expect(places.nth(0)).toContainText('فهد');
  await expect(places.nth(1)).toContainText('نورة');

  // a reload brings back the same closing screen, and the game can go on from it
  const before = await stored(page);
  await page.reload();
  await page.click('#btn-continue-table');
  await expect(page.locator('.victory .modal-title')).toContainText('فهد');
  expect(await stored(page)).toEqual(before);
  await act(page, 'tb-resume').click();
  await expect(page.locator('.victory')).toHaveCount(0);
  await expect(act(page, 'tb-roll')).toBeVisible();
  expect((await stored(page)).closing).toBeUndefined();
});

test('cities and knights: cards lie open, and the game ends without a winner on request', async ({
  page,
}) => {
  let table = newTable(['سارة', 'فهد', 'نورة', 'خالد'], 'expansion', seeded(4));
  table = setSeat(table, 1, { boons: ['canal_works', 'envoy'], vp: 6 });
  // stored by the version before this one: none of the new fields
  await resume(page, table);
  await act(page, 'tb-seat-1').click();
  await act(page, 'tb-cards').click();
  await expect(act(page, 'tb-reveal')).toHaveCount(0);
  await expect(page.locator('[role="dialog"] .card:not(.empty-card)')).toHaveCount(2);
  // off turn a card stays, and the button says why
  await act(page, 'tb-drop').first().click({ force: true });
  await expect(page.locator('.toast.show')).toContainText('في دورك فقط');
  await expect(page.locator('[role="dialog"] .card:not(.empty-card)')).toHaveCount(2);
  await act(page, 'tb-draw-academy').click();
  await expect(page.locator('[role="dialog"] .card:not(.empty-card)')).toHaveCount(3);
  await act(page, 'tb-close').click();

  await act(page, 'tb-raid').click();
  await expect(page.locator('.sheet-raid')).toBeVisible();
  await act(page, 'tb-costs').click();
  await expect(page.locator('.sheet-raid')).toBeHidden();
  await expect(page.locator('.sheet-costs')).toBeVisible();
  await act(page, 'tb-reference').click();
  await act(page, 'tb-ref-academy').click();
  await expect(page.locator('.ref.academy')).toBeVisible();
  await act(page, 'tb-panel').click();
  await expect(page.locator('.sheet-ref')).toBeHidden();
  await expect(act(page, 'tb-raid')).toBeHidden();
  await act(page, 'tb-panel').click();

  await act(page, 'settings').click();
  await page.check('#tb-around-around');
  await expect(page.locator('.tb.around')).toBeAttached();
  await expect(page.locator('.place.odd').first()).toHaveCSS(
    'transform',
    /^matrix\(-1, .*, -1, 0, 0\)$/,
  );
  await act(page, 'tb-end').click();
  await expect(page.locator('.victory .modal-title')).toHaveText('انتهت اللعبة');
  await expect(page.locator('.standings li').first()).toContainText('فهد');
  await act(page, 'tb-again').click();
  await act(page, 'tb-new-yes').click();
  await expect(act(page, 'tb-start')).toBeVisible();
  expect(await stored(page)).toBeNull();
});

test('a change touches the page in place, so nothing loses focus or zoom', async ({ page }) => {
  await resume(page, newTable(['سارة', 'فهد', 'نورة'], 'expansion', seeded(9)));
  await page.evaluate(() => {
    for (const e of document.querySelectorAll('.tb, .tb *')) (e as HTMLElement).dataset['old'] = '';
  });
  await page.locator('.tb-board').hover();
  await page.mouse.wheel(0, -400);
  const view = () => page.locator('.tb-board .island').getAttribute('style');
  const zoomed = await view();
  expect(zoomed).toContain('scale(1.');
  await act(page, 'tb-roll').focus();
  await page.keyboard.press('Enter');
  await expect(act(page, 'tb-next')).toBeFocused();
  expect(await view()).toBe(zoomed);
  await expect(act(page, 'tb-next')).not.toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Enter');
  await expect(act(page, 'tb-roll')).toBeFocused();
  // only the dice are new elements, and they go with the turn
  await expect(page.locator('.tb *:not([data-old])')).toHaveCount(0);
  await act(page, 'whole-map').click();
  expect(await view()).toContain('scale(1)');
});

test('leaving goes back to the menu with the session kept', async ({ page }) => {
  await resume(page, roll(newTable(['سارة', 'فهد'], 'base', seeded(2)), seeded(3)));
  await act(page, 'home').click();
  await expect(page.locator('#btn-continue-table')).toBeVisible();
  await page.click('#btn-continue-table');
  await expect(act(page, 'tb-next')).toBeVisible();
});
