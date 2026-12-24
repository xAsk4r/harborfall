// One picture of every screen and state as the game looks today, at both reference sizes.
import { expect, test, type Page } from '@playwright/test';
import type { GameState } from '../../../src/engine';
import {
  buyDev,
  newTable,
  nextTurn,
  roll,
  setSeat,
  type Rng,
  type Table,
} from '../../../src/ui/table/model';
import { idle, loadState, startGame } from '../../../e2e/helpers';
import {
  afterSetup,
  giveDev,
  giveHand,
  hand,
  inMain,
  onePointFromWin,
  rollsSeven,
} from '../../../e2e/stage';
import { has, openSaved, recordTo } from '../../../e2e/seastage';
import { deckCards, giveBoons, mainAt, raidReady, raidRoll, scan } from '../../../e2e/xstage';

const SIZES = [
  { name: '1366x768', width: 1366, height: 768 },
  { name: '390x844', width: 390, height: 844 },
] as const;
const SEED = 7;

const richMain = (base: GameState): GameState =>
  inMain(base, (m) => {
    giveHand(m, 0, hand({ wood: 3, brick: 2, wool: 2, grain: 4, ore: 3 }));
    giveDev(m, 0, ['knight', 'monopoly', 'year_of_plenty', 'road_building']);
  });

for (const size of SIZES) {
  const phone = size.width < 700;
  const shot = (page: Page, name: string) =>
    page.screenshot({
      path: `docs/design/baseline/${name}-${size.name}.jpg`,
      type: 'jpeg',
      quality: 78,
    });
  const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);

  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('menu', async ({ page }) => {
      await page.goto('/');
      await page.waitForSelector('#btn-new');
      await page.waitForTimeout(1200);
      await shot(page, 'menu-01-first-paint');
      await page.check('#sea');
      await page.locator('#maps').scrollIntoViewIfNeeded();
      await shot(page, 'menu-02-maps');
      await page.uncheck('#sea');
      await page.locator('details.bots > summary').click();
      await page.locator('#btn-new').scrollIntoViewIfNeeded();
      await shot(page, 'menu-03-levels-and-start');
      await page.evaluate(() => localStorage.setItem('harborfall.save.v1', '{"v":4,"bad":1}'));
      await page.reload();
      await page.waitForSelector('.menu > .error');
      await page.locator('.menu > .error').scrollIntoViewIfNeeded();
      await shot(page, 'menu-04-corrupt-save');
      // the game chunk never arrives: first the loading line, then the failure
      await page.route('**/app/game.ts*', async (r) => {
        await new Promise((f) => setTimeout(f, 1500));
        await r.abort();
      });
      await page.click('#btn-new');
      await page.waitForSelector('.loading');
      await shot(page, 'menu-05-loading');
      await page.waitForSelector('#btn-new');
      await page.locator('.menu > .error').scrollIntoViewIfNeeded();
      await shot(page, 'menu-06-load-failed');
    });

    test('base game', async ({ page }) => {
      await startGame(page, SEED);
      await idle(page);
      await shot(page, 'base-01-setup');
      const base = afterSetup(SEED);
      await loadState(page, base);
      await idle(page);
      await shot(page, 'base-02-before-roll');
      const rich = richMain(base);
      await loadState(page, rich);
      await idle(page);
      await shot(page, 'base-03-main');
      if (phone) {
        for (const id of ['hud-costs', 'hud-log']) {
          await page.locator(`[aria-controls="${id}"]`).click();
          await shot(page, `base-04-sheet-${id.slice(4)}`);
          await page.locator(`#${id} .sheet-x`).click();
        }
      }
      await act(page, 'road').click();
      await shot(page, 'base-05-placing');
      await act(page, 'road').click();
      await act(page, 'trade').click();
      await shot(page, 'dialog-01-trade-bank');
      await page.locator('[data-tab="players"]').click();
      await shot(page, 'dialog-02-trade-players');
      await page.locator('.give [data-res="grain"] button:last-of-type').click();
      await page.locator('.want [data-res="brick"] button:last-of-type').click();
      await act(page, 'propose').click();
      await expect(act(page, 'cancel-trade')).toBeVisible();
      await shot(page, 'dialog-03-trade-answers');
    });

    test('base game cards and settings', async ({ page }) => {
      await startGame(page, SEED);
      await idle(page);
      const base = afterSetup(SEED);
      await loadState(page, richMain(base));
      await idle(page);
      await page.locator('[data-dev="monopoly"]').click();
      await shot(page, 'dialog-04-monopoly');
      await page.keyboard.press('Escape');
      await page.locator('[data-dev="year_of_plenty"]').click();
      await shot(page, 'dialog-05-plenty');
      await page.keyboard.press('Escape');
      await page.locator('.gear').click();
      await shot(page, 'dialog-06-settings');
      await page.locator('.modal-footer .btn').first().click();
      await shot(page, 'dialog-07-tutorial');
      await act(page, 'tut-skip').click();
      await loadState(page, rollsSeven(base));
      await idle(page);
      await act(page, 'roll').click();
      await page.waitForSelector('[data-act="discard-confirm"]');
      await shot(page, 'dialog-08-discard');
    });

    test('incoming offer, steal and results', async ({ page }) => {
      await startGame(page, SEED);
      await idle(page);
      const base = afterSetup(SEED);
      const offered = inMain(base, (m) => {
        m.current = 1;
        giveHand(m, 0, hand({ wood: 1, brick: 2 }));
        giveHand(m, 1, hand({ grain: 2, ore: 1 }));
        m.trade = {
          from: 1,
          give: hand({ grain: 1 }),
          want: hand({ brick: 1 }),
          responses: [null, null, 'reject', 'reject'],
        } as unknown as GameState['trade'];
      });
      await loadState(page, offered);
      await act(page, 'accept').waitFor({ state: 'visible', timeout: 10_000 });
      await shot(page, 'dialog-09-incoming-offer');
      await loadState(page, onePointFromWin(base));
      await idle(page);
      const city = (await page.evaluate(() =>
        window.__hf.legal().find((a) => a.type === 'build_city'),
      )) as { vertex: number };
      await act(page, 'city').click();
      const p = await page.evaluate((id) => window.__hf.spot({ kind: 'vertex', id }), city.vertex);
      await page.mouse.move(p.x, p.y, { steps: 4 });
      await page.waitForTimeout(80);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForSelector('.victory', { timeout: 20_000 });
      await page.waitForTimeout(400);
      await shot(page, 'results-01');
    });

    test('expansion', async ({ page }) => {
      const main = mainAt(SEED, 14) as GameState;
      await startGame(page, SEED, { mode: 'expansion' });
      await idle(page);
      await loadState(page, main);
      await idle(page);
      await shot(page, 'expansion-01-main');
      await loadState(page, giveBoons(main, deckCards(main, 5)));
      await idle(page);
      await shot(page, 'expansion-02-hand-over-limit');
      if (phone) {
        await page.locator('[aria-controls="hud-chart"]').click();
        await shot(page, 'expansion-03-sheet-chart');
        await page.locator('#hud-chart .sheet-x').click();
      }
      // a skipped picture must fail loudly, so there is no guard here
      await act(page, 'x-knights').click();
      await shot(page, 'expansion-04-choice');
    });

    test('expansion guide and raid', async ({ page }) => {
      await page.addInitScript(() =>
        localStorage.setItem('harborfall.settings.v1', '{"speed":"normal","skip":false}'),
      );
      await page.goto('/?dev=1');
      await page.check('#mode-expansion');
      await page.check('#tut');
      await page.click('#btn-new');
      await page.waitForSelector('#xtut');
      await page.waitForTimeout(500);
      await shot(page, 'expansion-05-guide');
      await act(page, 'xtut-ok').click();
      const ready = scan(
        SEED,
        (s) => s.phase === 'roll' && s.turnNumber >= 10 && raidReady(s),
      ) as GameState;
      for (const won of [true, false]) {
        await loadState(page, raidRoll(ready, won));
        await idle(page);
        await act(page, 'roll').click();
        await page.waitForSelector('#raid', { timeout: 20_000 });
        await page.waitForTimeout(2300);
        await shot(page, `expansion-06-raid-${won ? 'won' : 'lost'}`);
        await act(page, 'raid-skip').click();
      }
    });

    test('sea game', async ({ page }) => {
      const g = recordTo('great_isle', 'base', has('move_ship'));
      await openSaved(page, g);
      await shot(page, 'sea-01-main');
      const x = recordTo('great_isle', 'expansion', has('move_ship'));
      await openSaved(page, x);
      await shot(page, 'sea-02-expansion');
      const robber = recordTo('great_isle', 'base', has('move_robber', 'move_pirate'));
      await openSaved(page, robber);
      await shot(page, 'sea-03-robber-or-pirate');
    });

    test('table mode', async ({ page }) => {
      let s = 11;
      const rng: Rng = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const names = ['سعد', 'نورة', 'فهد', 'ريم', 'علي', 'هند'];
      const open = async (t: Table | null) => {
        await page.goto('/');
        await page.evaluate(
          (x) =>
            x === null
              ? localStorage.removeItem('harborfall.table.v1')
              : localStorage.setItem('harborfall.table.v1', x),
          t === null ? null : JSON.stringify(t),
        );
        await page.reload();
        await page.click('#btn-table');
        await page.waitForTimeout(500);
      };
      const seat = async (i: number, reveal = true) => {
        await act(page, `tb-seat-${i}`).click();
        if (reveal) await act(page, 'tb-reveal').click();
        await page.waitForTimeout(500);
      };
      await open(null);
      await shot(page, 'table-01-setup');
      const base = newTable(names.slice(0, 4), 'base', rng);
      await open(base);
      await shot(page, 'table-02-before-roll');
      let rolled = roll(base, rng);
      while ((rolled.dice?.a ?? 0) + (rolled.dice?.b ?? 0) === 7) rolled = roll(base, rng);
      const ready = {
        ...rolled,
        devDeck: ['knight', 'victory_point', 'monopoly', ...rolled.devDeck],
      } as Table;
      await open(buyDev(buyDev(buyDev(ready, 0), 0), 0));
      await shot(page, 'table-03-rolled');
      await seat(0, false);
      await shot(page, 'table-04-private-cover');
      await act(page, 'tb-reveal').click();
      await shot(page, 'table-05-private-base');
      await open({ ...base, dice: { a: 3, b: 4, event: null } });
      await shot(page, 'table-06-seven');
      const xt = newTable(names.slice(0, 4), 'expansion', rng);
      const cards = setSeat(xt, 0, {
        vp: 6,
        levels: { commerce: 3, council: 1, academy: 2 },
        boons: ['royal_charter', 'canal_works', 'envoy', 'trade_winds', 'rally'],
      });
      const sail = { ...cards, dice: { a: 2, b: 6, event: 'sail' as const }, raiders: 4 };
      await open(sail);
      await shot(page, 'table-07-expansion');
      await seat(0);
      await shot(page, 'table-08-private-expansion');
      await open({ ...sail, raiders: 7 });
      await shot(page, 'table-09-raid-arrives');
      await page.locator('[data-act="tb-panel"]').click();
      await shot(page, 'table-10-panel-hidden');
      const six = newTable(names, 'base', rng, true);
      await open(nextTurn(roll(six, rng)));
      await shot(page, 'table-11-six-players-islands');
      await page.getByText('طاولة جديدة').click();
      await page.waitForTimeout(400);
      await shot(page, 'table-12-new-game-confirm');
    });
  });
}
