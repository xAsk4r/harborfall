// Seafaring QA: every map at three sizes, and each new choice at the moment it is asked.
import { expect, test, type Page } from '@playwright/test';
import { applyAction, getLegalActions, topologyFor } from '../src/engine';
import type { Action, GameState } from '../src/engine';
import { clickSpot, idle, perform, type Act } from './helpers';
import { eventsOf, has, legalOf, openSaved, openPatched, recordTo } from './seastage';

const MAPS = ['great_isle', 'scattered_keys', 'fog_reach'] as const;
const SIZES = [
  [1366, 768],
  [1920, 1080],
  [390, 844],
] as const;

const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const shot = (page: Page, name: string) =>
  page.screenshot({ path: `docs/screenshots/qa-sea/${name}.png` });
/** Hides the `?dev=1` read-out, which players never see. */
const settle = async (page: Page) => {
  await page.addStyleTag({ content: '.hud-dev { display: none }' });
  await page.waitForTimeout(500);
};

/** The panels and rows of controls that must never cover each other or the board. */
const PARTS = [
  '.hud-opp > *',
  '.hud-meter',
  '.hud-bank',
  '.hud-turn',
  '.hud-tools',
  '.hud-status',
  '.hud-choice',
  '.hud-me',
  '.fan',
  '.dice',
  '.arm-btn',
  '.fit-btn',
  '.hud-actions',
  '.hud-log',
  '.hud-costs',
  '.hud-chart',
];

const collisions = (page: Page): Promise<string[]> =>
  page.evaluate((parts) => {
    const board = (
      window.__hf as unknown as { renderer: { boardOnScreen(): DOMRect } }
    ).renderer.boardOnScreen();
    const boxes = parts.flatMap((sel) =>
      [...document.querySelectorAll(sel)]
        .filter((e) => (e as HTMLElement).checkVisibility())
        .map((e) => ({ sel, el: e as Element | null, r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.height > 0),
    );
    boxes.push({
      sel: 'board',
      el: null,
      r: new DOMRect(board.x, board.y, board.width, board.height),
    });
    const bad: string[] = [];
    for (const [i, a] of boxes.entries()) {
      if (
        a.r.left < -1 ||
        a.r.top < -1 ||
        a.r.right > innerWidth + 1 ||
        a.r.bottom > innerHeight + 1
      )
        bad.push(`${a.sel} leaves the screen`);
      for (const b of boxes.slice(i + 1)) {
        if (a.el && b.el && (a.el.contains(b.el) || b.el.contains(a.el))) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 1 && h > 1) bad.push(`${a.sel} x ${b.sel} (${Math.round(w)}x${Math.round(h)})`);
      }
    }
    return bad;
  }, PARTS);

for (const mode of ['base', 'expansion'] as const)
  for (const map of MAPS)
    test(`${mode} on ${map}: nothing overlaps and the whole board shows`, async ({ page }) => {
      const g = recordTo(
        map,
        mode,
        (s) => s.phase === 'main' && s.current === 0 && !s.trade && s.turnNumber > 28,
      );
      for (const [w, h] of SIZES) {
        await page.setViewportSize({ width: w, height: h });
        await openSaved(page, g);
        await settle(page);
        await shot(page, `${map}-${mode}-${w}x${h}`);
        expect.soft(await collisions(page), `${w}x${h}`).toEqual([]);
      }
    });

const pieceOption = (page: Page, p: string) => act(page, `opt-piece:${p}`);
const played = (page: Page) => page.evaluate(() => window.__hf.actions());

test('menu: the module switch, the map cards and what they remember', async ({ page }) => {
  await page.goto('/');
  await page.check('#play-bots');
  await expect(page.locator('#maps')).toBeHidden();
  await page.check('#sea');
  await page.check('#map-fog_reach');
  await expect(page.locator('#maps')).toBeVisible();
  await shot(page, 'menu-1366x768');
  await page.check('#mode-expansion');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#maps').scrollIntoViewIfNeeded();
  await shot(page, 'menu-390x844');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBeLessThanOrEqual(390);
  await page.uncheck('#tut');
  await page.click('#btn-new');
  await page.locator('canvas').first().waitFor();
  await page.goto('/');
  await expect(page.locator('#sea')).toBeChecked();
  await expect(page.locator('#map-fog_reach')).toBeChecked();
});

test('setup edge that takes a road or a ship asks which one', async ({ page }) => {
  const both = (legal: readonly { type: string }[]): number | undefined => {
    const on = (t: string) =>
      legal.flatMap((a) => (a.type === t ? [(a as unknown as { edge: number }).edge] : []));
    return on('place_setup_road').find((e) => on('place_setup_ship').includes(e));
  };
  const g = recordTo('great_isle', 'base', (_, l) => both(l) !== undefined);
  await openSaved(page, g);
  const legal = await page.evaluate(() => window.__hf.legal());
  await clickSpot(page, 'edge', both(legal) as number);
  await expect(pieceOption(page, 'ship')).toBeVisible();
  await expect(pieceOption(page, 'road')).toBeVisible();
  await settle(page);
  await shot(page, 'choice-road-or-ship');
  expect(await collisions(page)).toEqual([]);
  const n = await played(page);
  await act(page, 'opt-cancel').click();
  expect(await played(page)).toBe(n);
  await clickSpot(page, 'edge', both(legal) as number);
  await pieceOption(page, 'ship').click();
  await expect.poll(() => played(page)).toBeGreaterThan(n);
});

test('moving a ship: choose it, cancel, choose again, sail', async ({ page }) => {
  await openSaved(page, recordTo('scattered_keys', 'base', has('move_ship')));
  await settle(page);
  const move = (await legalOf(page, 'move_ship'))[0] as unknown as { from: number; to: number };
  const n = await played(page);
  await act(page, 'moveShip').click();
  await shot(page, 'move-ship-1-choose');
  await clickSpot(page, 'edge', move.from);
  await shot(page, 'move-ship-2-destination');
  expect(await collisions(page)).toEqual([]);
  await act(page, 'opt-cancel').click();
  expect(await played(page)).toBe(n);
  await act(page, 'moveShip').click();
  await clickSpot(page, 'edge', move.from);
  await clickSpot(page, 'edge', move.to);
  await expect.poll(() => played(page)).toBeGreaterThan(n);
});

test('a 7 offers the robber or the pirate, and the pirate steals', async ({ page }) => {
  const thefts = (s: GameState, l: readonly Action[]) =>
    l.find((a) => {
      const r = a.type === 'move_pirate' ? applyAction(s, a) : null;
      return r?.ok && r.state.phase === 'steal';
    });
  const g = recordTo('great_isle', 'base', (s, l) => has('move_robber')(s, l) && !!thefts(s, l));
  const raid = thefts(g.state, getLegalActions(g.state, 0));
  await openSaved(page, g);
  await settle(page);
  await shot(page, 'robber-or-pirate');
  expect(await collisions(page)).toEqual([]);
  const n = await played(page);
  await pieceOption(page, 'pirate').click();
  await shot(page, 'pirate-destinations');
  await clickSpot(page, 'hex', (raid as { hex: number }).hex);
  await expect.poll(() => played(page)).toBeGreaterThan(n);
  await expect(page.locator('[data-act^="steal-"]').first()).toBeVisible();
  await shot(page, 'pirate-steal');
  await page.locator('[data-act^="steal-"]').first().click();
  await expect.poll(() => page.evaluate(() => window.__hf.phase())).toBe('main');
});

for (const [w, h] of [SIZES[0], SIZES[2]])
  test(`gold asks for a resource at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await openSaved(page, recordTo('great_isle', 'base', has('pick_gold')));
    await settle(page);
    await shot(page, `gold-${w}x${h}`);
    const boxes = await page
      .locator('#hud-choice .btn')
      .evaluateAll((bs) =>
        bs.map((b) => b.getBoundingClientRect()).map((r) => [r.width, r.height]),
      );
    for (const [bw, bh] of boxes) {
      expect(bw).toBeGreaterThanOrEqual(44);
      expect(bh).toBeGreaterThanOrEqual(44);
    }
    expect(await collisions(page)).toEqual([]);
  });

test('road building places a ship as a free route', async ({ page }) => {
  const g = recordTo('great_isle', 'base', (s) => s.phase === 'main' && s.turnNumber > 8);
  await openPatched(page, g, (s) => {
    const me = s.players[0] as unknown as { devCards: string[] };
    me.devCards = ['road_building'];
  });
  await page.locator('[data-dev="road_building"]').first().click();
  await expect.poll(() => page.evaluate(() => window.__hf.phase())).toBe('road_building');
  await settle(page);
  await shot(page, 'free-routes');
  const n = await played(page);
  await perform(page, (await legalOf(page, 'build_ship'))[0] as Act);
  await expect.poll(() => played(page)).toBeGreaterThan(n);
});

test('a knight chases the pirate away', async ({ page }) => {
  const beside = (s: GameState) => {
    const topo = topologyFor(s.board);
    for (const k of s.exp?.knights ?? [])
      if (k.owner === 0 && k.active && !k.locked)
        for (const h of topo.vertexHexes[k.vertex] ?? [])
          if (s.board.hexes[h]?.terrain === 'sea') return h;
    return -1;
  };
  const g = recordTo(
    'scattered_keys',
    'expansion',
    (s) => s.phase === 'main' && s.current === 0 && !!s.exp?.attacked && beside(s) >= 0,
  );
  await openPatched(page, g, (s) => {
    (s.sea as unknown as { pirate: number }).pirate = beside(s);
  });
  const chase = (await legalOf(page, 'chase_pirate'))[0] as Act;
  await perform(page, chase);
  await expect
    .poll(() =>
      page.evaluate(() => (window.__hf.state() as { sea: { pirate: number } }).sea.pirate),
    )
    .toBe(chase['hex']);
});

test('exploring lifts the fog, and a landing pays the island bonus', async ({ page }) => {
  const causes = (s: GameState, legal: Parameters<Parameters<typeof recordTo>[2]>[1], ev: string) =>
    legal.find(
      (a) => a.type.startsWith('build_') && eventsOf(s, a).some((e) => (e.type as string) === ev),
    );
  for (const [ev, button, kind] of [
    ['hex_revealed', 'ship', 'edge'],
    ['island_bonus', 'settlement', 'vertex'],
  ] as const) {
    const g = recordTo(
      'fog_reach',
      'base',
      (s, l) => causes(s, l, ev)?.type === `build_${button}`,
      { explorer: true },
    );
    await openSaved(page, g, false);
    await settle(page);
    await shot(page, `${ev}-1-before`);
    const legal = await page.evaluate(() => window.__hf.legal());
    const a = causes(g.state, legal as never, ev) as unknown as Record<string, number>;
    await act(page, button).click();
    await clickSpot(page, kind, a[kind] as number);
    await page.waitForTimeout(650);
    await shot(page, `${ev}-2-moment`);
    await idle(page);
    await page.waitForTimeout(900);
    await shot(page, `${ev}-3-after`);
  }
  await expect(page.locator('.hud-costs')).toContainText('جزر جديدة');
});

test('ships, fog, pirate and island bonus are animated, and still when motion is reduced', async ({
  page,
}) => {
  const causing = (ev: string) => (s: GameState, l: readonly Action[]) =>
    l.find((a) => /^(build|move)_/.test(a.type) && eventsOf(s, a).some((e) => e.type === ev));
  const slow = (speed: number) =>
    page.evaluate((v) => {
      (window.__hf as unknown as { renderer: { speed: number } }).renderer.speed = v;
    }, speed);
  for (const [ev, wait] of [
    ['ship_built', 900],
    ['ship_moved', 1400],
    ['hex_revealed', 4100],
    ['pirate_moved', 1400],
    ['island_bonus', 3000],
  ] as const) {
    const find = causing(ev);
    const g = recordTo('fog_reach', 'base', (s, l) => !!find(s, l), { explorer: true });
    const a = find(g.state, getLegalActions(g.state, 0)) as unknown as Act;
    await openSaved(page, g, false);
    await settle(page);
    await slow(0.25);
    await perform(page, a);
    await page.waitForTimeout(wait);
    expect(await page.evaluate(() => window.__hf.busy()), ev).toBe(true);
    await shot(page, `motion-${ev}`);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openSaved(page, g, false);
    await perform(page, a);
    await page.waitForTimeout(150);
    const still = await page.evaluate(
      () => !(window.__hf as unknown as { renderer: { animating: boolean } }).renderer.animating,
    );
    expect(still, `${ev} with reduced motion`).toBe(true);
    await page.emulateMedia({ reducedMotion: null });
  }
});

test('the guide has a seafaring section', async ({ page }) => {
  await page.goto('/');
  await page.check('#play-bots');
  await page.check('#sea');
  await page.check('#tut');
  await page.click('#btn-new');
  const done = act(page, 'tut-done');
  for (let i = 0; i < 12 && !(await page.locator('.tutorial').innerText()).includes('القرصان'); i++)
    await act(page, 'tut-next').click();
  await shot(page, 'guide');
  for (let i = 0; i < 12 && !(await done.isVisible()); i++) await act(page, 'tut-next').click();
  await done.click();
  await expect(page.locator('.tutorial')).toHaveCount(0);
});

test('keyboard alone moves a ship', async ({ page }) => {
  await openSaved(page, recordTo('scattered_keys', 'base', has('move_ship')));
  const n = await played(page);
  await act(page, 'moveShip').focus();
  await page.keyboard.press('Enter');
  await page.locator('canvas').first().focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__hf.intent()?.chosen)).toBe(1);
  await page.locator('canvas').first().focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => played(page)).toBeGreaterThan(n);
});

test('the keyboard ring appears on arrows, not on a mouse click', async ({ page }) => {
  await openSaved(page, recordTo('great_isle', 'base', has('place_setup_settlement')));
  await settle(page);
  const board = page.locator('canvas').first();
  const look = async () => {
    await page.waitForTimeout(120);
    return board.evaluate((c) => c.matches(':focus-visible'));
  };
  await page.mouse.click(300, 600);
  expect(await look()).toBe(false);
  await page.keyboard.press('ArrowRight');
  expect(await look()).toBe(true);
  await shot(page, 'keyboard-ring');
});

test.describe('fingers', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('a tap on a small spot asks to confirm; pinch and the whole-map button', async ({
    page,
  }) => {
    await openSaved(page, recordTo('fog_reach', 'base', has('place_setup_settlement')));
    await settle(page);
    const n = await played(page);
    const spot = (await legalOf(page, 'place_setup_settlement'))[0] as unknown as {
      vertex: number;
    };
    const at = await page.evaluate((id) => window.__hf.spot({ kind: 'vertex', id }), spot.vertex);
    await page.touchscreen.tap(at.x, at.y);
    await expect(act(page, 'confirm-spot')).toBeVisible();
    expect(await played(page)).toBe(n);
    await shot(page, 'touch-confirm');
    expect(await collisions(page)).toEqual([]);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('.hud button')].flatMap((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && (r.width < 43.5 || r.height < 43.5) ? [b.textContent] : [];
      }),
    );
    expect(small).toEqual([]);

    const zoom = () =>
      page.evaluate(
        () =>
          (
            window.__hf as unknown as { renderer: { boardOnScreen(): DOMRect } }
          ).renderer.boardOnScreen().width,
      );
    const fitted = await zoom();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: string, gap: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type: type as 'touchStart',
        touchPoints:
          type === 'touchEnd'
            ? []
            : [
                { x: 195 - gap, y: 350, id: 1 },
                { x: 195 + gap, y: 350, id: 2 },
              ],
      });
    await touch('touchStart', 40);
    for (const gap of [60, 80, 100, 120]) await touch('touchMove', gap);
    await touch('touchEnd', 0);
    expect(await zoom()).toBeGreaterThan(fitted * 1.5);
    await shot(page, 'touch-zoomed');
    await act(page, 'whole-map').tap();
    await expect.poll(zoom).toBeCloseTo(fitted, 0);

    const again = await page.evaluate(
      (id) => window.__hf.spot({ kind: 'vertex', id }),
      spot.vertex,
    );
    // the spot is still armed, so a second tap on it confirms
    await page.touchscreen.tap(again.x, again.y);
    await expect.poll(() => played(page)).toBeGreaterThan(n);
    const owner = await page.evaluate(
      (v) => (window.__hf.state() as { vertices: ({ owner: number } | null)[] }).vertices[v]?.owner,
      spot.vertex,
    );
    expect(owner).toBe(0);
  });
});
