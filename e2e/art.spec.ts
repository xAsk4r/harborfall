// Phase 10 acceptance: hit testing on the flat-top board, blocked art, first-load size, base path.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { idle, perform, startGame } from './helpers';

test.use({ launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-gpu'] } });

/** Port of the sub-path server; next to the preview port, so parallel checkouts stay apart. */
const SUB_PORT = Number(process.env['E2E_PORT'] ?? 4174) + 16;
const ART = /\.(webp|svg)(\?.*)?$/;

async function playSetup(page: Page, turns: number): Promise<void> {
  for (let i = 0; i < turns; i++) {
    await idle(page);
    const a = await page.evaluate(() => window.__hf.suggest());
    if (!a) return;
    await perform(page, a);
  }
}

test('clicking each of the 19 hexes, 54 vertices and 72 edges picks that id', async ({ page }) => {
  await startGame(page, 7);
  await idle(page);
  for (const [kind, count] of [
    ['hex', 19],
    ['vertex', 54],
    ['edge', 72],
  ] as const) {
    await page.evaluate(
      ([k, n]) => (window.__hf as unknown as { probe(k: string, n: number): void }).probe(k, n),
      [kind, count] as const,
    );
    const got: number[] = [];
    for (let id = 0; id < count; id++) {
      const p = await page.evaluate(([k, i]) => window.__hf.spot({ kind: k, id: i }), [
        kind,
        id,
      ] as const);
      await page.mouse.move(p.x, p.y, { steps: 2 });
      await page.waitForTimeout(40);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(20);
      got.push(
        await page.evaluate(() => (window as unknown as { __picked: number[] }).__picked.at(-1)),
      );
    }
    expect(got, kind).toEqual(Array.from({ length: count }, (_, i) => i));
  }
});

const GAMES = {
  base: { mode: 'base' },
  expansion: { mode: 'expansion' },
  sea: { mode: 'expansion', map: 'fog_reach' },
} as const;

for (const mode of ['base', 'expansion', 'sea'] as const) {
  test(`${mode}: stays playable with every image blocked`, async ({ page }) => {
    const errors: string[] = [];
    let blocked = 0;
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route(ART, (r) => {
      blocked++;
      return r.abort();
    });
    await startGame(page, 7, GAMES[mode]);
    await playSetup(page, 24);
    expect(blocked).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    await page.screenshot({
      path:
        mode === 'sea'
          ? 'docs/screenshots/qa-sea/blocked-images.png'
          : `docs/screenshots/phase10/${mode}-blocked.png`,
    });
  });

  test(`${mode}: art downloaded on first load is within 4 MB`, async ({ page }) => {
    const sizes = new Map<string, number>();
    page.on('response', (r) => {
      if (ART.test(r.url()))
        void r.body().then((b) => sizes.set(r.url().split('/').pop() ?? '', b.length));
    });
    await startGame(page, 7, GAMES[mode]);
    await playSetup(page, 6);
    const total = [...sizes.values()].reduce((a, b) => a + b, 0);
    console.log(mode, 'art bytes', total, [...sizes.keys()].join(' '));
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThan(4 * 1024 * 1024);
    const names = [...sizes.keys()].join(' ');
    // the seafaring atlas; `ui-sea` is the water behind every screen
    if (mode === 'sea') expect(names).toMatch(/(^| )sea-/);
    else expect(names).not.toMatch(/(^| )sea-/);
    // the island on the menu has knights on it, so their sheet loads in every game; the scenes do not
    if (mode === 'base') expect(names).not.toMatch(/improve-|track-scene|longship/);
  });
}

test('the improvement chart shows all five levels of every track, folded and open on phones', async ({
  page,
}) => {
  await startGame(page, 7, { mode: 'expansion' });
  await playSetup(page, 16);
  const levels = page.locator('#hud-chart .track .levels i:visible');
  await expect(levels).toHaveCount(15);
  await page.setViewportSize({ width: 390, height: 844 });
  // folded on a phone each track shows its level as a number
  await expect(levels).toHaveCount(0);
  const number = page.locator('#hud-chart .track .levels').first();
  expect(await number.evaluate((e) => getComputedStyle(e, '::after').content)).toBe(
    'counter(level)',
  );
  await page.locator('[aria-controls="hud-chart"]').click();
  await expect(levels).toHaveCount(15);
  await expect(page.locator('#hud-chart .improve:visible')).toHaveCount(3);
  await page.screenshot({ path: 'docs/screenshots/phase10/phone-chart.png' });
});

test('production build served under a sub-path has no 404s', async ({ page }) => {
  const types: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
  };
  const server = createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0] ?? '';
    const rest = path.startsWith('/harborfall/') ? path.slice('/harborfall/'.length) : null;
    const file = rest === null ? '' : join('dist', rest || 'index.html');
    if (!file || !existsSync(file) || !statSync(file).isFile())
      return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise<void>((r) => server.listen(SUB_PORT, r));
  const bad: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) bad.push(r.url());
  });
  for (const game of ['mode=base', 'mode=expansion', 'mode=expansion&map=fog_reach']) {
    await page.goto(`http://localhost:${SUB_PORT}/harborfall/?demo=1&seed=7&${game}`);
    await page.waitForTimeout(12_000);
  }
  server.close();
  expect(bad).toEqual([]);
});
