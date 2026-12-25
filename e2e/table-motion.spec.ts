// What table mode shows while things move: a roll stays secret until the dice lie still, a tap hurries
// them, effects turn to whoever is on turn, and a private screen never leaks to the table.
import { expect, test, type Page } from '@playwright/test';
import { newTable, setSeat, type Table } from '../src/ui/table/model';

const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const NAMES = ['سارة', 'فهد', 'نورة', 'خالد'];
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const heard = (page: Page) =>
  page.evaluate(() => (window as unknown as { __sfx: string[] }).__sfx.splice(0));

/** Goes on with `table`; the next throws show `faces`. */
async function open(page: Page, table: Table, ...faces: readonly number[]): Promise<void> {
  await page.addInitScript(
    ([v, next]) => {
      localStorage.setItem('harborfall.table.v1', v as string);
      // the table takes Math.random when it opens, so it is replaced before that; looks may ask for
      // chance as well, hence only while a throw is being decided
      const real = Math.random.bind(Math);
      const queue = JSON.parse(next as string) as number[];
      const w = window as unknown as { __throw: boolean };
      Math.random = () =>
        w.__throw && queue.length > 0 ? ((queue.shift() as number) - 0.5) / 6 : real();
    },
    [JSON.stringify(table), JSON.stringify(faces)],
  );
  await page.goto('/?dev=1');
  await page.click('#btn-continue-table');
  await page.locator('.tb').waitFor();
}
/** What the table tells its players about the roll, in the same moment the button is pressed. */
const throwAndLook = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { __throw: boolean }).__throw = true;
    document.querySelector<HTMLElement>('[data-act="tb-roll"]')?.click();
    (window as unknown as { __throw: boolean }).__throw = false;
    const seen = (el: Element) => {
      const c = getComputedStyle(el);
      return c.visibility !== 'hidden' && c.display !== 'none' && Number(c.opacity) > 0;
    };
    return {
      total: [...document.querySelectorAll('.total, .far')].filter(seen).length,
      lit: document.querySelectorAll('.glows.on, .token.on').length,
      status: document.querySelector('.status')?.textContent ?? '',
      raiders: document.querySelector('.badge')?.textContent ?? '',
      got: [...document.querySelectorAll('.got')].filter(seen).length,
    };
  });

const expansion = (): Table => {
  let t = newTable(NAMES, 'expansion', seeded(4));
  t = setSeat(t, 1, { levels: { commerce: 0, council: 0, academy: 3 }, vp: 3 });
  return { ...t, raiders: 6 };
};

test('the roll stays secret until the dice lie still, then everything is told', async ({
  page,
}) => {
  // the third die shows the longship
  await open(page, expansion(), 2, 3, 1);
  const before = await page.locator('.status').textContent();
  expect(await throwAndLook(page)).toEqual({
    total: 0,
    lit: 0,
    status: before,
    raiders: '6/7',
    got: 0,
  });
  expect(await heard(page)).toEqual(['dice']);
  await expect(page.locator('.total')).toBeVisible();
  await expect(page.locator('.total')).toHaveText('5');
  await expect(page.locator('.badge')).toHaveText('7/7');
  await expect(page.locator('.glows.on .glow.on').first()).toBeAttached();
  await expect(page.locator('.landfall')).toBeAttached();
  expect(await heard(page)).toEqual(['robber']);
  // nothing of it stays, and nothing of it can be pressed
  await expect(page.locator('.hud-fx > *')).toHaveCount(0);
});

test('a tap hurries the dice along', async ({ page }) => {
  await open(page, expansion());
  const time = async (tap: boolean) => {
    const start = Date.now();
    await throwAndLook(page);
    if (tap) await page.mouse.click(683, 330);
    await page.waitForFunction(
      () => document.querySelector('[data-act="tb-next"]')?.getAttribute('aria-disabled') === null,
      null,
      { polling: 20 },
    );
    const ms = Date.now() - start;
    await act(page, 'tb-next').click();
    return ms;
  };
  const slow = await time(false);
  expect(slow).toBeGreaterThan(700);
  expect(await time(true)).toBeLessThan(slow * 0.75);
});

test('turns and rising points face the player across the table', async ({ page }) => {
  await open(page, { ...expansion(), around: true, dice: { a: 2, b: 3, event: null } });
  const banner = page.locator('.hud-fx .view');
  await act(page, 'tb-next').click();
  await expect(banner).toHaveClass(/flip/);
  await expect(banner).toContainText('فهد');
  await expect(banner).toHaveCount(0);
  await throwAndLook(page);
  await expect(act(page, 'tb-next')).not.toHaveAttribute('aria-disabled', 'true');
  await act(page, 'tb-next').click();
  await expect(banner).toContainText('نورة');
  await expect(banner).not.toHaveClass(/flip/);
});

for (const [who, winner, flipped] of [
  ['someone across the table', 1, true],
  ['someone on this side', 0, false],
  ['nobody', null, false],
] as const)
  test(`the closing screen faces the winner: ${who}`, async ({ page }) => {
    await open(page, {
      ...expansion(),
      around: true,
      dice: { a: 2, b: 3, event: null },
      closing: { winner },
    });
    const dialog = page.locator('.modal.victory');
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate((e) => e.classList.contains('flip'))).toBe(flipped);
  });

test('a private screen is covered before it goes, and tells the table nothing', async ({
  page,
}) => {
  const t = setSeat(newTable(NAMES, 'base', seeded(4)), 0, { vp: 4 });
  await open(page, { ...t, dice: { a: 2, b: 3, event: null } });
  const table = () => page.locator('.tb .places, .tb .status').allTextContents();
  await act(page, 'tb-seat-0').click();
  await act(page, 'tb-cards').click();
  const before = await table();
  await act(page, 'tb-reveal').click();
  await act(page, 'tb-buy').click();
  expect(await heard(page)).toEqual(['card']);
  // a new card is face down first
  await expect(page.locator('.card-grid .card')).toHaveCount(1);
  expect(await table()).toEqual(before);
  await expect(page.locator('.hud-fx > *')).toHaveCount(0);
  await expect(page.locator('.card-back')).toHaveCount(0);
  // closing: from the middle on, the cover hides everything, and the picture is out of reach
  const half = await page.evaluate(() => {
    document.querySelector<HTMLElement>('[data-act="tb-close"]')?.click();
    const g = document.querySelector<HTMLElement>('.leaving');
    const panel = g?.querySelector('.modal.secret');
    if (!g || !panel) return null;
    for (const a of g.getAnimations({ subtree: true })) {
      a.pause();
      a.currentTime = Number(a.effect?.getComputedTiming().endTime) * 0.55;
    }
    const cover = getComputedStyle(panel, '::after');
    return {
      inert: g.inert,
      hidden: g.getAttribute('aria-hidden'),
      cover: Number(cover.opacity),
      dialogs: document.querySelectorAll('[role="dialog"]').length,
    };
  });
  expect(half).toEqual({ inert: true, hidden: 'true', cover: 1, dialogs: 0 });
  await expect(page.locator('.leaving')).toHaveCount(0);
  expect(await page.locator('.card').count()).toBe(0);
});
