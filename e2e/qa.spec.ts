// Drives the QA checklist (docs/QA.md) through the real UI and saves the screenshots it cites.
import { expect, test, type Page } from '@playwright/test';
import {
  afterSetup,
  giveDev,
  giveHand,
  hand,
  inMain,
  largestArmyDuel,
  longestRoadDuel,
  onePointFromWin,
  rollsSeven,
} from './stage';
import { idle, loadState, perform, startGame, type Act } from './helpers';

const DIR = 'docs/screenshots/qa';
const shot = (page: Page, name: string) => page.screenshot({ path: `${DIR}/${name}.png` });
const SEED = 7;
const base = afterSetup(SEED);
interface Snap {
  awards: { longestRoad: number | null; largestArmy: number | null };
  players: { hand: Record<string, number>; devCards: string[]; knightsPlayed: number }[];
}
const state = (page: Page) => page.evaluate(() => window.__hf.state() as unknown as Snap);
const suggestion = async (page: Page): Promise<Act> => {
  const a = await page.evaluate(() => window.__hf.suggest());
  if (!a) throw new Error('no suggestion');
  return a;
};
const stage = async (page: Page, s: unknown) => {
  await startGame(page, SEED);
  await idle(page);
  await loadState(page, s);
  await idle(page);
};
const humanAct = async (page: Page, type: string) => {
  await idle(page);
  const a = await suggestion(page);
  expect(a.type).toBe(type);
  await perform(page, a);
};

test('RTL layout', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => [document.dir, document.documentElement.lang])).toEqual([
    'rtl',
    'ar',
  ]);
  await shot(page, '01-menu-rtl');
  await startGame(page, SEED);
  await idle(page);
  const box = async (sel: string) => {
    const b = await page.locator(sel).first().boundingBox();
    if (!b) throw new Error(`${sel} not visible`);
    return b;
  };
  // opponents and the log are inline-start (right in RTL); the tools are inline-end (left)
  expect((await box('.hud-log')).x).toBeGreaterThan((await box('.hud-tools')).x);
  await shot(page, '02-game-rtl-1366');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await shot(page, '03-game-rtl-mobile');
});

test('trade flow: bank, and player offer with bot responses', async ({ page }) => {
  const s = inMain(base, (m) => giveHand(m, 0, hand({ wood: 4, brick: 2, wool: 1 })));
  await stage(page, s);
  await page.locator('[data-act="trade"]').click();
  await shot(page, '04-trade-bank');
  await page.locator('[data-act="bank-give-wood"]').click();
  await page.locator('[data-act="bank-get-ore"]').click();
  await page.locator('[data-act="bank-do"]').click();
  expect(((await state(page)).players[0].hand as Record<string, number>).ore).toBe(1);
  await idle(page);

  await page.locator('[data-act="trade"]').click();
  await page.locator('[data-tab="players"]').click();
  await page.locator('.give [data-res="brick"] button:last-of-type').click();
  await page.locator('.want [data-res="grain"] button:last-of-type').click();
  await shot(page, '05-trade-players-compose');
  await page.locator('[data-act="propose"]').click();
  await page.waitForTimeout(2500);
  await shot(page, '06-trade-bot-answers');
  await page.keyboard.press('Escape');
});

test('rolling a 7: discard, robber, steal', async ({ page }) => {
  await stage(page, rollsSeven(base));
  await page.locator('[data-act="roll"]').click();
  await page.locator('[data-act="discard-confirm"]').waitFor();
  await shot(page, '07-seven-discard');
  const a = await suggestion(page);
  expect(a.type).toBe('discard');
  await perform(page, a);
  await idle(page);
  expect(await page.evaluate(() => window.__hf.phase())).toBe('move_robber');
  await shot(page, '08-seven-move-robber');
  await humanAct(page, 'move_robber');
  await idle(page);
  if ((await page.evaluate(() => window.__hf.phase())) === 'steal') {
    await shot(page, '09-seven-steal');
    await humanAct(page, 'steal');
  }
  await idle(page);
  expect(await page.evaluate(() => window.__hf.phase())).toBe('main');
});

for (const kind of ['knight', 'road_building', 'year_of_plenty', 'monopoly'] as const) {
  test(`dev card: ${kind}`, async ({ page }) => {
    const s = inMain(base, (m) => {
      giveDev(m, 0, [kind]);
      giveHand(m, 0, hand({}));
    });
    await stage(page, s);
    await shot(page, `10-dev-${kind}-hand`);
    await page.locator(`[data-dev="${kind}"]`).first().click();
    if (kind === 'monopoly' || kind === 'year_of_plenty') {
      await shot(page, `11-dev-${kind}-dialog`);
      if (kind === 'monopoly') await page.locator('[data-act="monopoly-ore"]').click();
      else {
        await page.locator('[data-act="plenty-brick"]').click();
        await page.locator('[data-act="plenty-ore"]').click();
        await page.locator('[data-act="plenty-confirm"]').click();
      }
      await idle(page);
      expect((await state(page)).players[0].devCards).toEqual([]);
    } else if (kind === 'road_building') {
      await idle(page);
      expect(await page.evaluate(() => window.__hf.phase())).toBe('road_building');
      await shot(page, `11-dev-${kind}-place`);
      await humanAct(page, 'build_road');
      await humanAct(page, 'build_road');
      await idle(page);
      expect(await page.evaluate(() => window.__hf.phase())).toBe('main');
    } else {
      await idle(page);
      expect(await page.evaluate(() => window.__hf.phase())).toBe('move_robber');
      await humanAct(page, 'move_robber');
      await idle(page);
      if ((await page.evaluate(() => window.__hf.phase())) === 'steal')
        await humanAct(page, 'steal');
      await idle(page);
      expect((await state(page)).players[0].knightsPlayed).toBe(1);
    }
  });
}

test('Longest Road transfers', async ({ page }) => {
  const { state: s, next } = longestRoadDuel(base);
  await stage(page, s);
  expect((await state(page)).awards.longestRoad).toBe(1);
  await shot(page, '12-longest-road-before');
  await perform(page, { type: 'build_road', player: 0, edge: next });
  await idle(page);
  expect((await state(page)).awards.longestRoad).toBe(0);
  await shot(page, '13-longest-road-after');
});

test('Largest Army transfers', async ({ page }) => {
  await stage(page, largestArmyDuel(base));
  expect((await state(page)).awards.largestArmy).toBe(1);
  await shot(page, '14-largest-army-before');
  await page.locator('[data-dev="knight"]').first().click();
  await idle(page);
  await humanAct(page, 'move_robber');
  await idle(page);
  if ((await page.evaluate(() => window.__hf.phase())) === 'steal') await humanAct(page, 'steal');
  await idle(page);
  expect((await state(page)).awards.largestArmy).toBe(0);
  await shot(page, '15-largest-army-after');
});

test('victory screen', async ({ page }) => {
  await stage(page, onePointFromWin(base));
  const a = await suggestion(page);
  expect(a.type).toBe('build_city');
  await perform(page, a);
  await page.locator('[data-act="victory-again"]').waitFor();
  expect(await page.evaluate(() => window.__hf.phase())).toBe('game_over');
  await shot(page, '16-victory');
});
