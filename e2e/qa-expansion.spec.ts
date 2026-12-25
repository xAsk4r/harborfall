// Expansion QA checklist (docs/QA.md): stages real situations and saves the screenshots it cites.
import { expect, test, type Page } from '@playwright/test';
import { holdScenes, idle, loadState, perform, startGame, type Act } from './helpers';
import {
  capitalDuel,
  deckCards,
  displacing,
  giveBoons,
  mainAt,
  raidReady,
  raidRoll,
  rollAt,
  scan,
  withOmen,
} from './xstage';
import { TERRAIN_RESOURCE, type GameState } from '../src/engine';

const DIR = 'docs/screenshots/qa-x';
const shot = (page: Page, name: string) => page.screenshot({ path: `${DIR}/${name}.png` });
const SEED = 7;
const need = <T>(x: T | null): T => {
  if (x === null) throw new Error('situation not found');
  return x;
};
const roll = need(rollAt(SEED, 14));
const main = need(mainAt(SEED, 20));

async function stage(page: Page, s: GameState, fast = true): Promise<void> {
  await startGame(page, SEED, { mode: 'expansion', fast });
  await idle(page);
  await loadState(page, s);
  await idle(page);
}
const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);

test('menu: mode and per-seat difficulty are remembered', async ({ page }) => {
  await page.goto('/');
  await page.check('#play-bots');
  await page.check('#mode-expansion');
  await page.locator('details.bots > summary').click();
  await page.check('#lvl1-hard');
  await page.check('#lvl3-easy');
  await shot(page, 'x01-menu-difficulty');
  await page.uncheck('#tut');
  await page.click('#btn-new');
  await page.waitForSelector('#hud-meter');
  await page.goto('/');
  await page.locator('details.bots > summary').click();
  await expect(page.locator('#lvl1-hard')).toBeChecked();
  await expect(page.locator('#lvl3-easy')).toBeChecked();
  await expect(page.locator('#mode-expansion')).toBeChecked();
  await shot(page, 'x02-menu-remembered');
});

for (const face of ['sail', 'commerce', 'council', 'academy'] as const) {
  test(`event die: ${face}`, async ({ page }) => {
    // level 3 everywhere, so a gate face hands the human a progress card too
    const s = withOmen(
      roll,
      face,
      (m) => {
        const imp = m.exp?.improvements[0] as Record<string, number>;
        for (const k of ['commerce', 'council', 'academy']) imp[k] = 3;
      },
      (ev) => face === 'sail' || ev.some((e) => e.type === 'boon_drawn' && e.player === 0),
    );
    await stage(page, s, false);
    await act(page, 'roll').click();
    await page.waitForTimeout(650);
    await shot(page, `x03-omen-${face}-roll`);
    await page.waitForTimeout(1100);
    await shot(page, `x03-omen-${face}-outcome`);
    await idle(page);
    const st = await page.evaluate(() => window.__hf.state() as unknown as GameState);
    expect(st.exp?.lastOmen).toBe(face);
  });
}

for (const defended of [true, false]) {
  test(`raider attack: ${defended ? 'defended' : 'lost'}`, async ({ page }) => {
    const ready = need(scan(SEED, (s) => s.phase === 'roll' && s.turnNumber >= 10 && raidReady(s)));
    await holdScenes(page);
    await stage(page, raidRoll(ready, defended), false);
    await act(page, 'roll').click();
    await page.locator('#raid').waitFor();
    await page.waitForTimeout(2600);
    await shot(page, `x04-raid-${defended ? 'won' : 'lost'}`);
    await expect(page.locator('#raid .raid-result')).toHaveClass(defended ? /won/ : /lost/);
    await act(page, 'raid-skip').click();
    await expect(page.locator('#raid')).toHaveCount(0);
    await page.waitForTimeout(600);
    await shot(page, `x04-raid-${defended ? 'won' : 'lost'}-after`);
  });
}

test('knight displacement', async ({ page }) => {
  let move: Act | null = null;
  const s = need(
    // this bot game reaches a displacement; SEED=7 no longer does
    scan(12, (st, l) => {
      move = displacing(st, l) as Act | null;
      return move !== null;
    }),
  );
  await stage(page, s);
  const a = move as unknown as Act;
  await act(page, 'x-knights').click();
  await act(page, 'opt-intent:knight_move').click();
  await shot(page, 'x05-knight-move-choose');
  await perform(page, a);
  await idle(page);
  await shot(page, 'x05-knight-displaced');
  const log = await page.locator('.log-list').innerText();
  expect(log).toContain('أزاح فارس');
});

test('metropolis (capital) transfer', async ({ page }) => {
  const at = need(
    scan(
      SEED,
      (st) => st.phase === 'main' && st.current === 0 && !st.trade && capitalDuel(st) !== null,
    ),
  );
  const s = need(capitalDuel(at));
  await stage(page, s);
  await shot(page, 'x06-capital-before');
  await act(page, 'improve-council').click();
  await idle(page);
  await shot(page, 'x06-capital-after');
  const st = await page.evaluate(() => window.__hf.state() as unknown as GameState);
  const v = st.exp?.metropolis.council ?? -1;
  expect(st.vertices[v]?.owner).toBe(0);
});

test('merchant (caravan) and its 2:1 trade', async ({ page }) => {
  // a few of every resource, so the trade dialog lists each one with its rate
  const s = JSON.parse(JSON.stringify(giveBoons(main, ['caravan']))) as {
    players: { hand: Record<string, number> }[];
  };
  for (const r of Object.keys(s.players[0]?.hand ?? {}))
    (s.players[0] as { hand: Record<string, number> }).hand[r] = 3;
  await stage(page, s as unknown as GameState);
  await page.locator('[data-boon="caravan"]').click();
  await shot(page, 'x07-caravan-choose');
  const legal = await page.evaluate(() => window.__hf.legal());
  const play = legal.find((l) => l.type === 'play_boon' && l['card'] === 'caravan');
  if (!play) throw new Error('caravan not playable');
  await perform(page, play);
  await idle(page);
  await shot(page, 'x07-caravan-placed');
  const st = await page.evaluate(() => window.__hf.state() as unknown as GameState);
  const hex = st.board.hexes[st.exp?.caravan?.hex ?? -1];
  const res = hex ? TERRAIN_RESOURCE[hex.terrain] : null;
  if (!res) throw new Error('caravan hex has no resource');
  await act(page, 'trade').click();
  await expect(act(page, `bank-give-${res}`)).toHaveAttribute('aria-label', /السعر 2 إلى 1/);
  await shot(page, 'x07-caravan-trade');
});

test('progress-card hand limit', async ({ page }) => {
  await stage(page, giveBoons(main, deckCards(main, 5)));
  await expect(page.locator('.boon-warn.over')).toBeVisible();
  await shot(page, 'x08-boon-limit');
});

for (const [w, h] of [
  [1366, 768],
  [1920, 1080],
  [390, 844],
] as const) {
  test(`expansion layout ${w}x${h}`, async ({ page }) => {
    // a moment with both an awake and a sleeping knight on the board
    const s = need(
      scan(
        SEED,
        (st) =>
          st.phase === 'main' &&
          st.current === 0 &&
          !st.trade &&
          (st.exp?.knights ?? []).some((k) => k.active) &&
          (st.exp?.knights ?? []).some((k) => !k.active),
      ),
    );
    await page.setViewportSize({ width: w, height: h });
    await stage(page, s);
    await expect(page.locator('#hud-meter')).toBeVisible();
    if (w < 1200) {
      await page.waitForTimeout(400);
      await shot(page, `x09-layout-${w}x${h}-board`);
      await page.locator('[aria-controls="hud-chart"]').click();
    }
    await expect(page.locator('#hud-chart')).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page, `x09-layout-${w}x${h}`);
  });
}
