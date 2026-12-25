import type { Page } from '@playwright/test';
import { intentOf, stepsOf, type IntentId } from '../src/app/intent';
import type { Action } from '../src/engine';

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
  intent(): { id: string; chosen: number } | null;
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

/**
 * Scenes that close by themselves stay open much longer, so that a busy computer does not miss them.
 * Call it before the page opens.
 */
export const holdScenes = (page: Page): Promise<void> =>
  page.addInitScript(() => {
    const real = window.setTimeout.bind(window);
    window.setTimeout = ((run: () => void, ms = 0) =>
      real(run, ms > 2000 ? ms * 8 : ms)) as typeof window.setTimeout;
  });

export const FAST = JSON.stringify({ speed: 'fast', skip: true });

export interface StartOptions {
  readonly mode?: 'base' | 'expansion';
  /** A map id switches the seafaring module on. */
  readonly map?: string;
  /** Difficulty for the three bot seats, picked in the menu. */
  readonly levels?: readonly ('easy' | 'normal' | 'hard')[];
  /** False keeps full animations (for screenshots of the dice and the raid). */
  readonly fast?: boolean;
}

export async function startGame(page: Page, seed: number, o: StartOptions = {}): Promise<void> {
  const settings = o.fast === false ? JSON.stringify({ speed: 'normal', skip: false }) : FAST;
  await page.addInitScript((s) => localStorage.setItem('harborfall.settings.v1', s), settings);
  await page.goto('/?dev=1');
  await page.check('#play-bots');
  // the seed and the level of each opponent are advanced options
  await page.locator('details.bots > summary').click();
  await page.fill('#seed', String(seed));
  if (o.mode) await page.check(`#mode-${o.mode}`);
  if (o.map) {
    await page.check('#sea');
    await page.check(`#map-${o.map}`);
  }
  for (const [i, l] of (o.levels ?? []).entries()) await page.check(`#lvl${i + 1}-${l}`);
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

export async function clickSpot(page: Page, kind: string, id: number): Promise<void> {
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
    case 'place_setup_ship':
    case 'build_road':
    case 'build_ship': {
      const setup = a.type.startsWith('place');
      const piece = a.type.endsWith('ship') ? 'ship' : 'road';
      if (!setup && phase !== 'road_building') await act(piece).click();
      const types = await page.evaluate(
        (edge) => window.__hf.legal().flatMap((l) => (l['edge'] === edge ? [l.type] : [])),
        a['edge'],
      );
      await clickSpot(page, 'edge', a['edge'] as number);
      // a free edge that takes either piece asks which one
      const other = a.type.replace(piece, piece === 'ship' ? 'road' : 'ship');
      if ((setup || phase === 'road_building') && types.includes(other))
        await act(`opt-piece:${piece}`).click();
      return;
    }
    case 'build_settlement':
      await act('settlement').click();
      return clickSpot(page, 'vertex', a['vertex'] as number);
    case 'build_city':
      await act('city').click();
      return clickSpot(page, 'vertex', a['vertex'] as number);
    case 'move_robber':
      if (await page.evaluate(() => 'sea' in window.__hf.state()))
        await act('opt-piece:robber').click();
      return clickSpot(page, 'hex', a['hex'] as number);
    case 'steal':
      return void (await act(`steal-${a['victim']}`).click());
    case 'give_cards':
    case 'take_cards':
    case 'discard': {
      const cards = { ...(a['cards'] as object), ...((a['commodities'] as object) ?? {}) };
      for (const [r, n] of Object.entries(cards as Record<string, number>))
        await bump(page, `.stepper[data-res="${r}"]`, n);
      return void (await act('discard-confirm').click());
    }
    case 'bank_trade':
      await act('trade').click();
      await act(`bank-give-${a['give']}`).click();
      await act(`bank-get-${a['receive']}`).click();
      return void (await act('bank-do').click());
    case 'exchange':
      await act('trade').click();
      await page.locator('[data-tab="exchange"]').click();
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
    default: {
      const id = intentOf(a as unknown as Action, phase);
      if (id) return performIntent(page, a, id);
      throw new Error(`no UI script for ${a.type}`);
    }
  }
}

/** Opens the expansion choice for `a`, then answers each step: an option button or a board spot. */
async function performIntent(page: Page, a: Act, id: IntentId): Promise<void> {
  const act = (name: string) => page.locator(`[data-act="${name}"]`);
  const before = await page.evaluate(() => window.__hf.actions());
  const moved = async () => (await page.evaluate(() => window.__hf.actions())) > before;
  const steps = stepsOf(a as unknown as Action);
  let from = 0;
  if (id === 'improve') {
    await act(`improve-${a['track']}`).click();
    from = 1;
  } else if (id.startsWith('knight_')) {
    await act('x-knights').click();
    await act(`opt-intent:${id}`).click();
  } else if (id === 'move_ship') await act('moveShip').click();
  else if (id === 'rampart') await act('x-rampart').click();
  else if (id === 'discard_boon') await act('x-discardBoon').click();
  else if (id.startsWith('boon:')) await page.locator(`[data-boon="${a['card']}"]`).first().click();
  else await page.locator('#hud-choice').waitFor({ state: 'visible' });
  for (const s of steps.slice(from)) {
    if (await moved()) return;
    if (s.kind === 'opt') await act(`opt-${s.key}`).click();
    else await clickSpot(page, s.kind, s.id);
  }
  if (!(await moved()) && (await act('opt-done').isVisible())) await act('opt-done').click();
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
    const before = await page.evaluate(() => window.__hf.actions());
    await perform(page, a);
    // every UI step must reach the engine; fail fast instead of looping on a dead click
    await page
      .waitForFunction((n) => window.__hf.actions() > n, before, { timeout: 15_000 })
      .catch(() => {
        throw new Error(`UI did not apply ${JSON.stringify(a)}`);
      });
    if (step % 100 === 0) {
      const turn = await page.evaluate(
        () => (window.__hf.state() as { turnNumber: number }).turnNumber,
      );
      console.log(`step ${step}, turn ${turn}`);
    }
  }
  throw new Error('game did not finish');
}
