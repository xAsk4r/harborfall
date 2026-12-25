// The 16 prototype pictures, with the acceptance checks a person cannot judge by eye.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const SCREENS = ['menu', 'game', 'table', 'private'] as const;
const SIZES = [
  { name: '1366x768', width: 1366, height: 768 },
  { name: '390x844', width: 390, height: 844 },
] as const;

/** Colours have one home per direction: look.css. */
test('no colour outside look.css', () => {
  for (const f of ['base.css', 'a/layout.css', 'a/cards.css', 'b/layout.css', 'b/cards.css']) {
    const css = readFileSync(`docs/design/prototypes/${f}`, 'utf8').replaceAll('#000 ', '');
    expect(css.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [], f).toEqual([]);
  }
});

test('every colour token exists and none points at itself', () => {
  const read = (f: string) => readFileSync(`docs/design/prototypes/${f}`, 'utf8');
  const ts = ['board.ts', 'parts.ts', 'screens.ts', 'main.ts'].map(read).join('');
  for (const dir of ['a', 'b']) {
    const css = ['base.css', `${dir}/look.css`, `${dir}/layout.css`, `${dir}/cards.css`]
      .map(read)
      .join('');
    const known = new Set([...(css + ts).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const used = [...css.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]);
    expect([...new Set(used.filter((v) => !known.has(v)))], `${dir}: missing`).toEqual([]);
    expect(css.match(/(--[\w-]+):\s*var\(\1\)/g) ?? [], `${dir}: circular`).toEqual([]);
  }
});

for (const dir of ['a', 'b'] as const)
  for (const size of [
    ...SIZES,
    // a tablet lying on a table: only table mode is drawn for it in this phase
    { name: '1024x768', width: 1024, height: 768 },
  ])
    for (const screen of size.width === 1024 ? (['table'] as const) : SCREENS)
      for (const stress of [false, true])
        test(`${dir}-${screen}-${size.name}${stress ? '-stress' : ''}`, async ({ page }) => {
          const problems: string[] = [];
          page.on(
            'response',
            (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`),
          );
          page.on('pageerror', (e) => problems.push(e.message));
          await page.setViewportSize(size);
          await page.goto(
            `/docs/design/prototypes/?dir=${dir}&screen=${screen}${stress ? '&stress=1' : ''}`,
          );
          await page.waitForSelector('html[data-ready]', { timeout: 20_000 });
          await page.waitForTimeout(300);
          await page.screenshot({
            path: `${stress ? 'test-results/stress' : 'docs/design/prototypes/shots'}/${dir}-${screen}-${size.name}.jpg`,
            type: 'jpeg',
            quality: 88,
          });
          const facts = await page.evaluate(() => {
            const [w, h] = [innerWidth, innerHeight];
            const main = document.querySelector('.primary') as HTMLElement;
            const m = main.getBoundingClientRect();
            const hit = document.elementFromPoint(m.x + m.width / 2, m.y + m.height / 2);
            const island = document.querySelector('#island')?.getBoundingClientRect();
            // text cut by its own box, and text boxes that leave the screen
            const cut = [...document.querySelectorAll<HTMLElement>('body *')].flatMap((e) => {
              if (e.closest('svg') || !e.offsetParent || e.closest('.cards')) return [];
              const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
              if (!own) return [];
              const r = e.getBoundingClientRect();
              const out = r.left < -1 || r.right > w + 1 || r.top < -1 || r.bottom > h + 1;
              // names may end in "…"; everything else must fit
              if (getComputedStyle(e).textOverflow === 'ellipsis' && !out) return [];
              const clipped =
                e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline';
              return out || clipped
                ? [`${e.className || e.tagName}: ${e.textContent?.slice(0, 24)}`]
                : [];
            });
            // on touch sizes everything pressable is at least 44 px high
            const small = [...document.querySelectorAll<HTMLElement>('button, label, summary')]
              .filter((e) => e.offsetParent && !e.closest('.switch'))
              .filter((e) => w <= 1100 && e.offsetHeight < 44)
              .map((e) => `${e.className || e.tagName} ${e.offsetHeight}`);
            // words outside the board are at least 12 px; words on the board scale with it
            const tiny: string[] = [];
            let boardText = 99;
            for (const e of document.querySelectorAll<HTMLElement | SVGTextElement>('body *')) {
              const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
              if (!own || !e.getClientRects().length) continue;
              const px = parseFloat(getComputedStyle(e).fontSize);
              if (e instanceof SVGTextElement)
                boardText = Math.min(boardText, px * (e.getScreenCTM()?.a ?? 1));
              else if (px < 12) tiny.push(`${e.className || e.tagName} ${px}`);
            }
            // the title, options and tools of the menu never overlap
            const box = (q: string) => document.querySelector(q)?.getBoundingClientRect();
            const hits = (
              [
                ['.brand', '.options'],
                ['.brand h1', '.util'],
                ['.options', '.dock'],
                ['.far .place', '.raid'],
                ['.growth', '.hold'],
                ['.head h1', '.points'],
              ] as const
            ).flatMap(([p, q]) => {
              const [x, y] = [box(p), box(q)];
              if (!x || !y || !x.width || !y.width) return [];
              const apart =
                x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top;
              return apart ? [] : [`${p} over ${q}`];
            });
            return {
              tiny: [...new Set(tiny)],
              boardText: Math.round(boardText * 10) / 10,
              small,
              hits,
              scroll: [
                document.documentElement.scrollWidth - w,
                document.documentElement.scrollHeight - h,
              ],
              main:
                m.top >= 0 && m.left >= 0 && m.bottom <= h && m.right <= w && main.contains(hit),
              island: island
                ? { top: island.top, bottom: island.bottom, share: island.height / h }
                : null,
              cut,
            };
          });
          console.log(`${dir}-${screen}-${size.name}`, JSON.stringify(facts));
          expect(problems).toEqual([]);
          expect(facts.small, 'large enough to press').toEqual([]);
          expect(facts.tiny, 'large enough to read').toEqual([]);
          expect(facts.hits, 'nothing overlaps').toEqual([]);
          expect(facts.cut, 'no text is cut or off screen').toEqual([]);
          expect(facts.main, 'the main action is on screen and not covered').toBe(true);
          expect(facts.scroll).toEqual([0, 0]);
          if (screen === 'game' && size.width === 1366)
            expect(facts.island?.share ?? 0).toBeGreaterThanOrEqual(0.65);
        });
