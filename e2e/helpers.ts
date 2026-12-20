import type { Page } from '@playwright/test';

/** Minimal shape of the dev hook (`?dev=1`) that the tests use. */
export interface Hook {
  over(): boolean;
  busy(): boolean;
  toAct(): boolean;
  phase(): string;
  hash(): string;
  actions(): number;
  state(): Record<string, unknown>;
  legal(): Act[];
  suggest(): Act | null;
  spot(p: { kind: string; id: number }): { x: number; y: number };
  load(state: unknown): void;
}
export type Act = Record<string, unknown> & { type: string };

declare global {
  interface Window {
    __hf: Hook;
  }
}

export async function loadState(page: Page, state: unknown): Promise<void> {
  await page.evaluate((s) => window.__hf.load(s), state);
}

export const FAST = JSON.stringify({ speed: 'fast', skip: true });

export async function startGame(page: Page, seed: number): Promise<void> {
  await page.addInitScript((s) => localStorage.setItem('harborfall.settings.v1', s), FAST);
  await page.goto('/?dev=1');
  await page.fill('#seed', String(seed));
  await page.uncheck('#tut');
  await page.click('#btn-new');
  await page.waitForFunction(() => Boolean(window.__hf));
}

export const idle = (page: Page) =>
  page.waitForFunction(
    () => window.__hf.over() || (window.__hf.toAct() && !window.__hf.busy()),
    null,
    { timeout: 90_000 },
  );

async function clickSpot(page: Page, kind: string, id: number): Promise<void> {
  const p = await page.evaluate(
    ([k, i]) => window.__hf.spot({ kind: k as string, id: i as number }),
    [kind, id],
  );
  // Pixi needs a hover (pointerover) before the press, as with a real mouse; a bare click is flaky.
  await page.mouse.move(p.x, p.y, { steps: 4 });
  await page.waitForTimeout(60);
  await page.mouse.down();
  await page.mouse.up();
}

const bump = async (page: Page, sel: string, n: number) => {
  for (let i = 0; i < n; i++) await page.locator(`${sel} button:last-of-type`).click();
};

/** Performs one human action through the real UI (buttons, dialogs, canvas clicks). */
export async function perform(page: Page, a: Act): Promise<void> {
  const phase = await page.evaluate(() => window.__hf.phase());
  const act = (name: string) => page.locator(`[data-act="${name}"]`);
  switch (a.type) {
    case 'roll_dice':
      return void (await act('roll').click());
    case 'end_turn':
      return void (await act('endTurn').click());
    case 'buy_dev_card':
      return void (await act('buyDev').click());
    case 'place_setup_settlement':
      return clickSpot(page, 'vertex', a['vertex'] as number);
    case 'place_setup_road':
      return clickSpot(page, 'edge', a['edge'] as number);
    case 'build_road':
      if (phase !== 'road_building') await act('road').click();
      return clickSpot(page, 'edge', a['edge'] as number);
    case 'build_settlement':
      await act('settlement').click();
      return clickSpot(page, 'vertex', a['vertex'] as number);
    case 'build_city':
      await act('city').click();
      return clickSpot(page, 'vertex', a['vertex'] as number);
    case 'move_robber':
      return clickSpot(page, 'hex', a['hex'] as number);
    case 'steal':
      return void (await act(`steal-${a['victim']}`).click());
    case 'discard': {
      const cards = a['cards'] as Record<string, number>;
      for (const [r, n] of Object.entries(cards)) await bump(page, `.stepper[data-res="${r}"]`, n);
      return void (await act('discard-confirm').click());
    }
    case 'bank_trade':
      await act('trade').click();
      await act(`bank-give-${a['give']}`).click();
      await act(`bank-get-${a['receive']}`).click();
      return void (await act('bank-do').click());
    case 'play_knight':
      return void (await page.locator('[data-dev="knight"]').first().click());
    case 'play_road_building':
      return void (await page.locator('[data-dev="road_building"]').first().click());
    case 'play_monopoly':
      await page.locator('[data-dev="monopoly"]').first().click();
      return void (await act(`monopoly-${a['resource']}`).click());
    case 'play_year_of_plenty': {
      await page.locator('[data-dev="year_of_plenty"]').first().click();
      for (const r of a['resources'] as string[]) await act(`plenty-${r}`).click();
      return void (await act('plenty-confirm').click());
    }
    case 'propose_trade': {
      await act('trade').click();
      await page.locator('[data-tab="players"]').click();
      for (const [r, n] of Object.entries(a['give'] as Record<string, number>))
        await bump(page, `.give [data-res="${r}"]`, n);
      for (const [r, n] of Object.entries(a['want'] as Record<string, number>))
        await bump(page, `.want [data-res="${r}"]`, n);
      return void (await act('propose').click());
    }
    case 'confirm_trade':
    case 'cancel_trade': {
      const name = a.type === 'cancel_trade' ? 'cancel-trade' : `confirm-trade-${a['partner']}`;
      if (!(await act(name).isVisible())) await act('trade').click();
      return void (await act(name).click());
    }
    case 'accept_trade':
      return void (await act('accept').click());
    case 'reject_trade':
      return void (await act('reject').click());
    case 'counter_trade': {
      const legal = await page.evaluate(() => window.__hf.legal());
      const counters = legal.filter((l) => l.type === 'counter_trade');
      const i = counters.findIndex((c) => JSON.stringify(c) === JSON.stringify(a));
      return void (await act(`counter-${Math.max(0, i)}`).click());
    }
    default:
      throw new Error(`no UI script for ${a.type}`);
  }
}

/** Plays the human seat to the end of the game with the heuristic bot's choices, via the UI. */
export async function playToEnd(page: Page, maxSteps = 6000): Promise<Record<string, number>> {
  const used: Record<string, number> = {};
  for (let step = 0; step < maxSteps; step++) {
    await idle(page);
    if (await page.evaluate(() => window.__hf.over())) return used;
    const a = await page.evaluate(() => window.__hf.suggest());
    if (!a) throw new Error('no legal action for the human');
    used[a.type] = (used[a.type] ?? 0) + 1;
    await perform(page, a);
  }
  throw new Error('game did not finish');
}
