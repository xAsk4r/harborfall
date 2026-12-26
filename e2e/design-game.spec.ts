// The bot game and all its dialogs at the four sizes of the acceptance list: a picture of every row
// of docs/design/screens.md, the checks of looks.ts, and the board kept clear of the HUD.
import { expect, type Page } from '@playwright/test';
import { applyAction, getLegalActions, type GameState } from '../src/engine';
import { clickSpot, holdScenes, idle, loadState, startGame } from './helpers';
import { SIZES, look, test, type Rules } from './looks';
import { has, openSaved, recordTo } from './seastage';
import { afterSetup, giveDev, giveHand, hand, inMain, onePointFromWin, rollsSeven } from './stage';
import {
  capitalDuel,
  deckCards,
  giveBoons,
  mainAt,
  raidReady,
  raidRoll,
  rollAt,
  scan,
} from './xstage';

const SEED = 7;
/** Situations found by playing take a while; each worker looks for one only once. */
const once = <T>(find: () => T): (() => NonNullable<T>) => {
  let found: T | undefined;
  return () => {
    found ??= find();
    if (found === null || found === undefined) throw new Error('situation not found');
    return found;
  };
};
const base = once(() => afterSetup(SEED));
const rich = once(() =>
  inMain(base(), (m) => {
    giveHand(m, 0, hand({ wood: 3, brick: 2, wool: 2, grain: 4, ore: 3 }));
    giveDev(m, 0, ['knight', 'monopoly', 'year_of_plenty', 'road_building']);
  }),
);
/** The robber lands beside at least two opponents: seat 0 must choose whom to rob. */
const robbing = once(() => {
  const robber = inMain(base(), (m) => {
    m.phase = 'move_robber';
    for (const p of [1, 2, 3] as const) giveHand(m, p, hand({ wood: 2, ore: 1 }));
  });
  for (const a of getLegalActions(robber, 0)) {
    const r = applyAction(robber, a);
    if (r.ok && r.state.phase === 'steal' && getLegalActions(r.state, 0).length > 1)
      return { robber, steal: r.state };
  }
  return null;
});
const offered = once(() =>
  inMain(base(), (m) => {
    m.current = 1;
    giveHand(m, 0, hand({ wood: 1, brick: 2 }));
    giveHand(m, 1, hand({ grain: 2, ore: 1 }));
    m.trade = {
      from: 1,
      give: hand({ grain: 1 }),
      want: hand({ brick: 1 }),
      responses: [null, null, 'reject', 'reject'],
    } as unknown as GameState['trade'];
  }),
);
const xMain = once(() => mainAt(SEED, 14));
const xFull = once(() => giveBoons(xMain(), deckCards(xMain(), 5)));
const xLate = once(() => {
  for (let seed = SEED; seed < SEED + 6; seed++) {
    const s = mainAt(seed, 26);
    const duel = s && capitalDuel(s);
    if (duel) return duel;
  }
  return null;
});
const xRoll = once(() => rollAt(SEED, 14));
const xRaid = once(() =>
  scan(SEED, (s) => s.phase === 'roll' && s.turnNumber >= 10 && raidReady(s)),
);
const xGive = once(() => scan(SEED, (_s, l) => l.some((a) => a.type === 'give_cards')));
const seaMain = once(() => recordTo('great_isle', 'base', has('move_ship')));
const seaX = once(() => recordTo('great_isle', 'expansion', has('move_ship')));
const seaRobber = once(() => recordTo('great_isle', 'base', has('move_robber', 'move_pirate')));

const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const BARS =
  '.hud-opp > *, .hud-meter, .hud-turn, .hud-tools .btn, .hud-status, .hud-choice, .hud-me, .fan, .dice, .arm-btn, .fit-btn, .hud-actions .btn, .hud-main .btn, .hud-log, .hud-chart, .boon-warn';
const PLAY: Rules = { main: '.hud-main .btn:not([hidden])', apart: BARS, mayCut: '.log-list' };
const ASK: Rules = { ...PLAY, main: '.hud-choice .btn' };

/** The board must stay clear of everything that floats above it, and fill its share of the height. */
async function board(page: Page, name: string, fill = 0): Promise<void> {
  const facts = await page.evaluate((bars) => {
    const hook = window.__hf as unknown as { renderer: { boardOnScreen(): DOMRect } };
    const b = hook.renderer.boardOnScreen();
    const over = [...document.querySelectorAll<HTMLElement>(bars)].flatMap((e) => {
      if (!e.checkVisibility({ visibilityProperty: true })) return [];
      const r = e.getBoundingClientRect();
      const w = Math.min(r.right, b.x + b.width) - Math.max(r.left, b.x);
      const h = Math.min(r.bottom, b.y + b.height) - Math.max(r.top, b.y);
      return w > 1 && h > 1 ? [`${e.className} ${Math.round(w)}x${Math.round(h)}`] : [];
    });
    return { over, share: b.height / innerHeight };
  }, BARS);
  expect.soft(facts.over, `${name}: on the board`).toEqual([]);
  expect.soft(facts.share, `${name}: share of the height`).toBeGreaterThanOrEqual(fill);
}

const close = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
};
/** The strip with test numbers and its crosses on the map are for developers; players never see them. */
const plain = (page: Page) => page.keyboard.press('d');
const show = async (page: Page, state: GameState) => {
  await loadState(page, state);
  await idle(page);
};

for (const size of SIZES) {
  const shot = (name: string) => `${name}-${size.name}`;
  // DESIGN section 7: 65 % on a desktop; a tablet needs a second row of buttons below the map
  const share = size.width > 1100 ? 0.65 : size.width > 700 ? 0.6 : 0;
  test.describe(size.name, () => {
    test.beforeEach(async ({ page }) => {
      test.setTimeout(240_000);
      page.setDefaultTimeout(30_000);
      await page.setViewportSize(size);
    });
    const start = async (page: Page, mode: 'base' | 'expansion') => {
      await startGame(page, SEED, { mode });
      await plain(page);
      await idle(page);
    };

    test('base game', async ({ page }) => {
      await start(page, 'base');
      await look(page, shot('game-01-setup'), PLAY);
      await show(page, base());
      await look(page, shot('game-02-before-roll'), PLAY);
      await board(page, shot('game-02'), share);
      await show(page, rich());
      await look(page, shot('game-03-main'), PLAY);
      await act(page, 'road').click();
      await look(page, shot('game-04-placing'), PLAY);
      // a built road gives the log something to say
      const [edge] = await page.evaluate(() => window.__hf.targets().edges);
      await clickSpot(page, 'edge', edge as number);
      await idle(page);
      await page.locator('.hud-me').click();
      await look(page, shot('game-05-points'), { mayCut: '.log-list' });
      await page.locator('#hud-costs .shut').click();
      await page.locator('[aria-controls="hud-log"]:visible').first().click();
      await look(page, shot('game-06-log'), { mayCut: '.log-list' });
      await page.locator('#hud-log .shut').click();
      await show(page, robbing().robber);
      await look(page, shot('game-07-robber'), PLAY);
    });

    test('base game dialogs', async ({ page }) => {
      await start(page, 'base');
      await show(page, rich());
      await act(page, 'trade').click();
      await look(page, shot('dialog-01-bank'), { main: '[data-act="bank-do"]' });
      await page.locator('[data-tab="players"]').click();
      await page.locator('.give [data-res="grain"] button:last-of-type').click();
      await page.locator('.want [data-res="brick"] button:last-of-type').click();
      await look(page, shot('dialog-02-players'), { main: '[data-act="propose"]' });
      await act(page, 'propose').click();
      await expect(act(page, 'cancel-trade')).toBeVisible();
      await look(page, shot('dialog-03-answers'), { main: '[data-act="cancel-trade"]' });
      await act(page, 'cancel-trade').click();
      await show(page, rich());
      await page.locator('[data-dev="monopoly"]').click();
      await look(page, shot('dialog-04-monopoly'), { main: '[data-act="monopoly-wood"]' });
      await close(page);
      await page.locator('[data-dev="year_of_plenty"]').click();
      await look(page, shot('dialog-05-plenty'), { main: '[data-act="plenty-confirm"]' });
      await close(page);
      await act(page, 'settings').click();
      await look(page, shot('dialog-06-settings'), { main: '.modal-x' });
      await close(page);
      await show(page, rollsSeven(base()));
      await act(page, 'roll').click();
      await act(page, 'discard-confirm').waitFor();
      await look(page, shot('dialog-07-discard'), { main: '[data-act="discard-confirm"]' });
      await loadState(page, robbing().steal);
      await page.locator('[data-act^="steal-"]').first().waitFor();
      await look(page, shot('dialog-08-steal'), { main: '[data-act^="steal-"]' });
      await loadState(page, offered());
      await act(page, 'accept').waitFor();
      await look(page, shot('dialog-09-offer'), { main: '[data-act="accept"]' });
      await act(page, 'own-counter').click();
      await look(page, shot('dialog-10-counter'), { main: '[data-act="send-counter"]' });
    });

    test('results', async ({ page }) => {
      await start(page, 'base');
      await show(page, onePointFromWin(base()));
      const spot = await page.evaluate(() =>
        window.__hf.legal().find((a) => a.type === 'build_city'),
      );
      await act(page, 'city').click();
      await clickSpot(page, 'vertex', spot?.['vertex'] as number);
      await page.locator('.victory').waitFor();
      await look(page, shot('results-01-won'), { main: '.victory .btn.primary' });
    });

    test('expansion', async ({ page }) => {
      await start(page, 'expansion');
      await show(page, xRoll());
      await look(page, shot('expansion-01-before-roll'), PLAY);
      await show(page, xMain());
      await look(page, shot('expansion-02-main'), PLAY);
      await board(page, shot('expansion-02'), share);
      await show(page, xFull());
      await look(page, shot('expansion-03-over-limit'), PLAY);
      await show(page, xLate());
      await look(page, shot('expansion-04-late'), PLAY);
      for (const id of ['hud-meter', 'hud-chart']) {
        await page.locator(`[aria-controls="${id}"]`).click();
        await look(page, shot(`expansion-05-${id}`), { mayCut: '.log-list' });
        await page.locator(`#${id} :is(.shut, .peek):visible`).first().click();
      }
      await show(page, xMain());
      await act(page, 'x-knights').click();
      await look(page, shot('expansion-06-knights'), ASK);
      await board(page, shot('expansion-06'));
      await act(page, 'opt-cancel').click();
      await loadState(page, xGive());
      await act(page, 'discard-confirm').waitFor();
      await look(page, shot('dialog-11-give'), { main: '[data-act="discard-confirm"]' });
    });

    test('raid', async ({ page }) => {
      await holdScenes(page);
      await startGame(page, SEED, { mode: 'expansion', fast: false });
      await plain(page);
      // at normal speed an opponent takes long enough for a picture
      await loadState(page, { ...xMain(), current: 1, phase: 'roll', lastRoll: null });
      await expect(page.locator('.hud-status')).toContainText('يلعب');
      await look(page, shot('expansion-07-opponent'), PLAY);
      for (const won of [true, false]) {
        await show(page, raidRoll(xRaid(), won));
        await act(page, 'roll').click();
        await page.locator('#raid .raid-result').waitFor({ timeout: 20_000 });
        await look(page, shot(`raid-${won ? 'won' : 'lost'}`), { main: '[data-act="raid-skip"]' });
        await act(page, 'raid-skip').click();
        await expect(page.locator('#raid')).toHaveCount(0);
      }
    });

    test('sea', async ({ page }) => {
      await openSaved(page, seaMain());
      await plain(page);
      await look(page, shot('sea-01-main'), PLAY);
      await board(page, shot('sea-01'), share);
      await openSaved(page, seaX());
      await plain(page);
      await look(page, shot('sea-02-expansion'), PLAY);
      await board(page, shot('sea-02'), share);
      await openSaved(page, seaRobber());
      await plain(page);
      await look(page, shot('sea-03-robber-or-pirate'), ASK);
      await board(page, shot('sea-03'));
    });

    test('cards, notices and the map', async ({ page }) => {
      await start(page, 'expansion');
      await show(page, giveBoons(xMain(), ['trade_winds']));
      // a button that cannot be used now says why
      await act(page, 'x-rampart').dispatchEvent('click');
      await page.locator('.toast').waitFor();
      await look(page, shot('card-1-notice'), PLAY);
      await page.locator('.toast.show').waitFor({ state: 'hidden' });
      const middle = await page.locator('.toast').evaluate((e) => {
        const r = e.getBoundingClientRect();
        return (r.left + r.right) / 2;
      });
      expect(Math.abs(middle - size.width / 2)).toBeLessThan(2);
      // a finger opens the card first, a mouse reads it by pointing at it
      const mine = page.locator('[data-boon="trade_winds"]').first();
      if (size.width > 700) {
        await mine.hover();
        await look(page, shot('card-2-read'), { mayCut: '.log-list' });
        await mine.click();
      } else {
        await mine.dispatchEvent('pointerdown', { pointerType: 'touch' });
        await mine.dispatchEvent('click');
        await look(page, shot('card-2-read'), { main: '[data-act="card-play"]' });
        await act(page, 'card-play').click();
      }
      // the question with the most answers: five resources and three commodities
      await expect(page.locator('.hud-choice .opt')).toHaveCount(8);
      await look(page, shot('card-3-choice'), ASK);
      await board(page, shot('card-3'));
      await act(page, 'opt-cancel').click();
      // answers without a picture: the names of seven cards, too many for one hand
      await show(page, giveBoons(xMain(), deckCards(xMain(), 7)));
      await act(page, 'x-discardBoon').click();
      await expect(page.locator('.hud-choice .opt')).toHaveCount(7);
      await look(page, shot('card-3-names'), ASK);
      await act(page, 'opt-cancel').click();
      await show(page, giveBoons(xMain(), ['trade_winds']));
      await page.mouse.move(size.width / 2, size.height * 0.4);
      await page.mouse.wheel(0, -900);
      await act(page, 'whole-map').waitFor();
      await look(page, shot('card-4-zoomed'), PLAY);
      await act(page, 'whole-map').click();
      await expect(act(page, 'whole-map')).toBeHidden();
    });

    test('guides', async ({ page }) => {
      await page.goto('/?dev=1');
      await page.evaluate(() => {
        for (const k of Object.keys(localStorage))
          if (k.startsWith('harborfall.tutorial') || k === 'harborfall.save.v1')
            localStorage.removeItem(k);
      });
      await page.reload();
      await page.locator('#play-bots').check();
      await page.locator('#mode-expansion').check();
      await page.locator('#tut').check();
      await page.locator('#btn-new').click();
      await page.locator('#xtut').waitFor();
      await plain(page);
      await look(page, shot('guide-1-expansion'), { main: '[data-act="xtut-ok"]' });
      await page.goto('/');
      await page.locator('#mode-base').check();
      await page.locator('#sea').check();
      await page.locator('#tut').check();
      await page.locator('#btn-new').click();
      await page.locator('.tutorial').waitFor();
      await look(page, shot('guide-2-sea'), { main: '[data-act="tut-next"]' });
    });
  });
}
