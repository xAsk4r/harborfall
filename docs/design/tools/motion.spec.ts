// Contact sheets of every movement: each row is one of them at 0, 25, 50, 75 and 100 %.
import { test, type Page } from '@playwright/test';
import { newTable, setSeat, type Table } from '../../../src/ui/table/model';
import { film } from './film';

const OUT = 'docs/design/motion';
const SIZE = { width: 1366, height: 768 };
const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const NAMES = ['سارة', 'فهد', 'نورة', 'خالد'];
const store = (page: Page, table: Table) =>
  page.addInitScript(
    ([v]) => localStorage.setItem('harborfall.table.v1', v as string),
    [JSON.stringify(table)],
  );
test.use({ viewport: SIZE });

test('table screens', async ({ page }) => {
  const f = await film(page);
  await page.goto('/');
  await page.waitForTimeout(1200);
  await f.shoot('menu: to the setup of a table', 260, () => page.check('#play-table'));
  await f.shoot('setup to table', 400, () => act(page, 'tb-start').click());
  await f.shoot('opening', 1600, async () => undefined, [0, 0.2, 0.4, 0.6, 0.8, 1]);
  await page.waitForTimeout(500);
  await f.shoot('back to the menu', 400, () => act(page, 'home').click());
  await page.waitForTimeout(500);
  await f.shoot('on with a saved table', 400, () => page.click('#btn-continue-table'));
  await f.sheet(`${OUT}/table-screens.jpg`, 1500);
});

test('computer game screens', async ({ page }) => {
  const f = await film(page);
  await page.goto('/?dev=1');
  await page.uncheck('#tut');
  await page.waitForTimeout(1200);
  await f.shoot('menu to loading', 400, () => page.click('#btn-new'));
  // the clock stands from the moment the game is ready
  await page.waitForFunction(() => document.querySelector('.stage:not(.building)') !== null);
  await f.shoot('opening', 1600, async () => undefined, [0, 0.2, 0.4, 0.6, 0.8, 1]);
  await page.waitForTimeout(800);
  await f.shoot('back to the menu', 400, () => act(page, 'home').click());
  await f.sheet(`${OUT}/game-screens.jpg`, 1500);
});
