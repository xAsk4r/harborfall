// Animations stay decoration: they obey every "less motion" switch, never take a click, and leave
// nothing behind. Pictures of them mid-flight are written only when SHOTS names a folder.
import { expect, test, type Page } from '@playwright/test';
import { applyAction, type GameState } from '../src/engine';
import { clickSpot, idle, loadState, perform, startGame, type Act } from './helpers';
import {
  afterSetup,
  giveHand,
  hand,
  inMain,
  longestRoadDuel,
  onePointFromWin,
  rollsSeven,
} from './stage';
import { raidReady, raidRoll, scan } from './xstage';

const SEED = 7;
const base = afterSetup(SEED);
const SHOTS = process.env['SHOTS'];
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const settle = async (page: Page) => {
  await idle(page);
  await page.waitForTimeout(200);
};
const running = (page: Page) =>
  page.evaluate(() => ({
    // names, so a failure says what moved
    css: document.getAnimations().map((a) => {
      const el = (a.effect as KeyframeEffect).target;
      const what = a as Animation & { animationName?: string; transitionProperty?: string };
      return `${el?.className}: ${what.animationName ?? what.transitionProperty}`;
    }),
    fx: document.querySelectorAll('.hud-fx > *, .leaving, .confetti').length,
  }));
const NONE = { css: [] as string[], fx: 0 };
/** Plays at normal speed with a stage of our own, then slows the board for pictures. */
const stageAt = async (page: Page, s: unknown, speed = 1) => {
  await startGame(page, SEED, { fast: false });
  await idle(page);
  await loadState(page, s);
  await settle(page);
  await page.evaluate((x) => {
    (window.__hf as unknown as { renderer: { speed: number } }).renderer.speed = x;
  }, speed);
};
/** A roll that pays the human: found by trying RNG values. */
const payingRoll = (() => {
  for (let i = 0; i < 20_000; i++) {
    const s = { ...base, rng: (base.rng + i) >>> 0 };
    const r = applyAction(s, { type: 'roll_dice', player: 0 });
    if (r.ok && r.events.some((e) => e.type === 'resources_produced' && e.player === 0)) return s;
  }
  throw new Error('no paying roll');
})();
const suggest = async (page: Page) => (await page.evaluate(() => window.__hf.suggest())) as Act;

const quiet = {
  skip: async () => undefined,
  'reduced motion': async (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' }),
} as const;

for (const [name, prepare] of Object.entries(quiet)) {
  test(`nothing moves with ${name}`, async ({ page }) => {
    await prepare(page);
    await startGame(page, SEED, { fast: name === 'skip' });
    await idle(page);
    await loadState(page, onePointFromWin(base));
    await idle(page);
    // a card under the pointer lifts, a rule that is older than motion.css
    await page.locator('.rcard').first().hover();
    expect(await running(page)).toEqual(NONE);
    await page.locator('[data-act="trade"]').click();
    expect(await running(page)).toEqual(NONE);
    await page.keyboard.press('Escape');
    expect(await running(page)).toEqual(NONE);
    await perform(page, await suggest(page));
    await page.locator('.victory').waitFor();
    expect(await running(page)).toEqual(NONE);
  });
}

test('?still turns the page still from the menu on', async ({ page }) => {
  await page.goto('/?still=1&dev=1');
  await page.locator('.menu').waitFor();
  expect(await running(page)).toEqual(NONE);
  // and in the game, whatever the saved settings say
  await page.uncheck('#tut');
  await page.click('#btn-new');
  await page.waitForFunction(() => Boolean(window.__hf));
  await idle(page);
  await loadState(page, inMain(base));
  await idle(page);
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await page.locator('.rcard').first().hover();
  await page.locator('[data-act="trade"]').click();
  expect(await running(page)).toEqual(NONE);
});

/** Waits for a new table, which is laid first unless nothing may move. */
const openTable = async (page: Page) => {
  await page.check('#play-table');
  await page.check('#mode-expansion');
  await page.locator('[data-act="tb-start"]').click();
  await page.locator('.tb').waitFor();
};
for (const [name, prepare] of Object.entries({
  skip: (page: Page) =>
    page.addInitScript(() =>
      localStorage.setItem(
        'harborfall.settings.v1',
        JSON.stringify({ speed: 'normal', skip: true }),
      ),
    ),
  'reduced motion': (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' }),
  '?still': async () => undefined,
}))
  test(`table mode shows every end state at once with ${name}`, async ({ page }) => {
    const act = (id: string) => page.locator(`[data-act="${id}"]`);
    await prepare(page);
    await page.goto(name === '?still' ? '/?still=1' : '/');
    expect(await running(page)).toEqual(NONE);
    await openTable(page);
    // nothing waits: the interface stands in the same moment
    expect(await page.evaluate(() => document.querySelectorAll('.opening, .bare').length)).toBe(0);
    expect(await running(page)).toEqual(NONE);
    for (let i = 0; i < 4; i++) {
      await act('tb-roll').click();
      expect(await act('tb-next').getAttribute('aria-disabled')).toBeNull();
      await expect(page.locator('.total')).toBeVisible();
      expect(await running(page)).toEqual(NONE);
      await act('tb-next').click();
      expect(await running(page)).toEqual(NONE);
    }
    await act('tb-raid').click();
    expect(await running(page)).toEqual(NONE);
    await act('tb-seat-0').click();
    await act('tb-cards').click();
    await act('tb-draw-council').click();
    expect(await running(page)).toEqual(NONE);
    await act('tb-close').click();
    expect(await running(page)).toEqual(NONE);
    await act('home').click();
    await page.locator('.menu').waitFor();
    expect(await running(page)).toEqual(NONE);
  });

test('one tap ends the opening of a table and of a computer game', async ({ page }) => {
  await page.goto('/?dev=1');
  await openTable(page);
  await expect(page.locator('.tb.opening')).toBeAttached();
  await expect(page.locator('.dock')).toBeHidden();
  await page.mouse.click(683, 330);
  await expect(page.locator('.opening')).toHaveCount(0);
  await expect(page.locator('.dock')).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('.tb')?.className)).toBe('tb');
  await page.locator('[data-act="home"]').click();
  await page.check('#play-bots');
  await page.uncheck('#tut');
  await page.click('#btn-new');
  await page.locator('.hud.opening').waitFor();
  expect(await page.evaluate(() => window.__hf.busy())).toBe(true);
  await page.mouse.click(683, 330);
  await expect(page.locator('.opening')).toHaveCount(0, { timeout: 500 });
  await expect(page.locator('.hud-bottom')).toBeVisible();
});

test('a banner never blocks the board', async ({ page }) => {
  const { state, next } = longestRoadDuel(base);
  // enough for two more roads: the second is placed while the first one's banner still hangs
  const rich = { ...state, players: state.players.map((p) => ({ ...p })) };
  giveHand(rich, 0, hand({ wood: 2, brick: 2 }));
  await stageAt(page, rich);
  await page.locator('[data-act="road"]').click();
  await clickSpot(page, 'edge', next);
  await page.locator('.award-banner').waitFor();
  await idle(page);
  await page.locator('[data-act="road"]').click();
  const more = await page.evaluate(
    () => window.__hf.legal().find((a) => a.type === 'build_road')?.['edge'] as number,
  );
  const before = await page.evaluate(() => window.__hf.actions());
  await clickSpot(page, 'edge', more);
  await expect(page.locator('.award-banner')).toHaveCount(1);
  expect(await page.evaluate(() => window.__hf.actions())).toBe(before + 1);
  await expect(page.locator('.hud-fx > *')).toHaveCount(0);
});

test('the turn banner greets the player, not the bots', async ({ page }) => {
  await startGame(page, SEED, { fast: false });
  await idle(page);
  await loadState(page, inMain(base));
  await settle(page);
  await page.locator('[data-act="endTurn"]').click();
  const turn = page.locator('.banner:not(.award-banner)');
  // three bots play first; they may ask for a trade or make the player discard
  for (;;) {
    await idle(page);
    const s = await page.evaluate(() => window.__hf.state() as { current: number });
    if (s.current === 0) break;
    await expect(turn).toHaveCount(0);
    await perform(page, await suggest(page));
  }
  await expect(turn).toBeVisible();
  await page.waitForTimeout(350);
  await shot(page, 'turn-0');
});

test('a tap on the board hurries the animation along', async ({ page }) => {
  const time = async (tap: boolean) => {
    await stageAt(page, base, 0.5);
    await page.locator('[data-act="roll"]').click();
    const start = Date.now();
    await page.waitForTimeout(250);
    if (tap) await page.mouse.click(683, 330);
    await page.waitForFunction(() => !window.__hf.busy(), null, { timeout: 60_000 });
    return Date.now() - start;
  };
  const slow = await time(false);
  expect(await time(true)).toBeLessThan(slow * 0.7);
});

test('the HUD keeps the roll secret until the dice land', async ({ page }) => {
  await stageAt(page, base, 0.4);
  await page.locator('[data-act="roll"]').click();
  await expect(page.locator('.dice')).toHaveClass(/rolling/);
  await expect(page.locator('.dice')).not.toHaveClass(/rolling/);
  await expect(page.locator('.dice .die').first()).toBeVisible();
});

test('the panels tell a roll when the dice lie still, and a raid when it was played', async ({
  page,
}) => {
  const ready = scan(
    SEED,
    (s) => s.phase === 'roll' && s.turnNumber >= 10 && raidReady(s),
  ) as GameState;
  await startGame(page, SEED, { mode: 'expansion', fast: false });
  await idle(page);
  await loadState(page, raidRoll(ready, true));
  await settle(page);
  await page.evaluate(() => {
    (window.__hf as unknown as { renderer: { speed: number } }).renderer.speed = 0.4;
  });
  const told = () =>
    page.evaluate(() => {
      const text = (q: string) => [...document.querySelectorAll(q)].map((e) => e.textContent);
      return {
        points: text('.vp'),
        panels: text('.player .stats'),
        hand: text('.hud-hands'),
        log: text('.log-list'),
        ship: document.querySelector<HTMLElement>('.raid-track .course')?.style.translate,
      };
    });
  const before = await told();
  await page.locator('[data-act="roll"]').click();
  await expect(page.locator('.dice')).toHaveClass(/rolling/);
  expect(await told()).toEqual(before);
  await expect(page.locator('.dice')).not.toHaveClass(/rolling/);
  // down: the dice and the ship may be known, but not how the raid ends
  const landed = await told();
  expect(landed.ship).not.toBe(before.ship);
  expect({ ...landed, ship: before.ship }).toEqual(before);
  await page.locator('#raid').waitFor();
  expect((await told()).points).toEqual(before.points);
  await page.locator('[data-act="raid-skip"]').click();
  await idle(page);
  expect((await told()).points).not.toEqual(before.points);
});

test('pictures of every animation', async ({ page }) => {
  test.skip(!SHOTS, 'set SHOTS to a folder');
  const reel = async (name: string, times: readonly number[]) => {
    let at = 0;
    for (const t of times) {
      await page.waitForTimeout(Math.max(0, t - at));
      at = t;
      await shot(page, `${name}-${t}`);
    }
  };
  await page.goto('/');
  await reel('menu', [80, 500]);
  await stageAt(page, payingRoll, 0.2);
  await page.locator('[data-act="roll"]').click();
  await reel('roll', [1500, 5600, 6600, 8000, 9000, 10000, 11000, 12500]);
  await stageAt(
    page,
    inMain(base, (m) => giveHand(m, 0, hand({ grain: 2, ore: 3 }))),
    0.2,
  );
  await perform(page, await suggest(page));
  await reel('city', [600, 1500, 1900, 2300]);
  const { state, next } = longestRoadDuel(base);
  await stageAt(page, state, 0.25);
  await page.locator('[data-act="road"]').click();
  await clickSpot(page, 'edge', next);
  await reel('route', [600, 1000, 2200, 3200, 4200]);
  await stageAt(page, rollsSeven(base));
  await page.locator('[data-act="roll"]').click();
  await reel('seven', [1300, 1500]);
  await page.locator('[data-act="discard-confirm"]').waitFor();
  await reel('dialog', [30, 200]);
  await perform(page, await suggest(page));
  await settle(page);
  await page.evaluate(() => {
    (window.__hf as unknown as { renderer: { speed: number } }).renderer.speed = 0.2;
  });
  await perform(page, await suggest(page));
  await reel('robber', [1500, 3200, 3700, 4500]);
  await page.setViewportSize({ width: 390, height: 844 });
  await stageAt(page, state);
  await page.locator('[data-act="road"]').click();
  await clickSpot(page, 'edge', next);
  await reel('phone-route', [700, 1100]);
  await stageAt(page, onePointFromWin(base), 0.5);
  await perform(page, await suggest(page));
  await reel('phone-win', [1500, 2200, 3500, 5000]);
  await page.setViewportSize({ width: 1366, height: 768 });
  await stageAt(page, onePointFromWin(base), 0.5);
  await perform(page, await suggest(page));
  await reel('win', [1500, 2200, 3300, 4300, 5500]);
});
