// The prototype pictures, with the acceptance checks a person cannot judge by eye.
import { readFileSync } from 'node:fs';
import { expect, test as base, type BrowserContext } from '@playwright/test';
import { checkLinks } from './links-check';

// one browser context per worker: the paintings are fetched once and then come from its cache
const test = base.extend<object, { readonly shared: BrowserContext }>({
  shared: [
    async ({ browser }, use, info) => {
      const context = await browser.newContext({ baseURL: info.project.use.baseURL });
      await use(context);
      await context.close();
    },
    { scope: 'worker' },
  ],
  page: async ({ shared }, use) => {
    const page = await shared.newPage();
    await use(page);
    await page.close();
  },
});

/** Colours have one home per direction: look.css. */
test('no colour outside look.css', () => {
  for (const f of [
    'base.css',
    'a/layout.css',
    'a/cards.css',
    'a/live.css',
    'b/layout.css',
    'b/cards.css',
  ]) {
    const css = readFileSync(`docs/design/prototypes/${f}`, 'utf8').replaceAll('#000 ', '');
    expect(css.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [], f).toEqual([]);
  }
});

test('every colour token exists and none points at itself', () => {
  const read = (f: string) => readFileSync(`docs/design/prototypes/${f}`, 'utf8');
  const ts = ['board.ts', 'parts.ts', 'screens.ts', 'table.ts', 'live.ts', 'main.ts']
    .map(read)
    .join('');
  for (const dir of ['a', 'b']) {
    const css = ['base.css', ...['look', 'layout', 'cards'].map((f) => `${dir}/${f}.css`)]
      .concat(dir === 'a' ? ['a/live.css'] : [])
      .map(read)
      .join('');
    const known = new Set([...(css + ts).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const used = [...css.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]);
    expect([...new Set(used.filter((v) => !known.has(v)))], `${dir}: missing`).toEqual([]);
    expect(css.match(/(--[\w-]+):\s*var\(\1\)/g) ?? [], `${dir}: circular`).toEqual([]);
  }
});

test('every card of the game has its real cards, each face standing for one card only', () => {
  const { problems, totals } = checkLinks();
  expect(problems).toEqual([]);
  expect(totals).toEqual({ green: 18, blue: 18, yellow: 18, red: 25 });
});

const DESK = { name: '1366x768', width: 1366, height: 768 } as const;
const PHONE = { name: '390x844', width: 390, height: 844 } as const;
// a tablet lying on a table: only table mode is drawn for it in this phase
const TABLET = { name: '1024x768', width: 1024, height: 768 } as const;
const LARGE = { name: '1920x1080', width: 1920, height: 1080 } as const;
interface Shot {
  readonly dir: 'a' | 'b';
  readonly screen: 'menu' | 'game' | 'table' | 'private' | 'live';
  readonly size: { readonly name: string; readonly width: number; readonly height: number };
  /** Part of the picture's name, and what it adds to the address. */
  readonly state?: string;
  readonly query?: string;
}
const SHOTS: readonly Shot[] = [
  ...(['a', 'b'] as const).flatMap((dir) => [
    ...(['menu', 'game', 'table', 'private'] as const).flatMap((screen) =>
      [DESK, PHONE].map((size) => ({ dir, screen, size })),
    ),
    { dir, screen: 'table' as const, size: TABLET },
  ]),
  // direction A after the owner's notes: every sheet open once, folded, and six players
  ...(
    [
      ['raid', 'open=raid'],
      ['costs', 'open=costs'],
      ['cards', 'open=cards'],
      ['player', 'open=player'],
      ['develop', 'open=develop'],
      ['fold', 'fold=1'],
      ['six', 'seats=6'],
    ] as const
  ).flatMap(([state, query]) =>
    [DESK, PHONE].map((size) => ({
      dir: 'a' as const,
      screen: 'table' as const,
      size,
      state,
      query,
    })),
  ),
  { dir: 'a', screen: 'table', size: TABLET, state: 'six', query: 'seats=6' },
  { dir: 'a', screen: 'table', size: TABLET, state: 'develop', query: 'open=develop' },
  ...[DESK, TABLET, PHONE].map(
    (size) => ({ dir: 'a', screen: 'table', size, state: 'around', query: 'around=1' }) as const,
  ),
  // the tightest cases: six names across the table, and six in the folded strip
  ...[TABLET, PHONE].flatMap(
    (size) =>
      [
        { dir: 'a', screen: 'table', size, state: 'six-around', query: 'seats=6&around=1' },
        { dir: 'a', screen: 'table', size, state: 'six-fold', query: 'seats=6&fold=1' },
      ] as const,
  ),
  // table mode with its pieces (TABLE-PLAN.md): six players on 30 hexes
  ...(['setup', 'turn', 'gain', 'raid', 'prep', 'blue'] as const).flatMap((view) =>
    [DESK, LARGE, PHONE].map(
      (size) => ({ dir: 'a', screen: 'live', size, state: view, query: `view=${view}` }) as const,
    ),
  ),
];

for (const { dir, screen, size, state, query } of SHOTS)
  for (const stress of screen === 'live' ? [false] : [false, true]) {
    const name = [dir, screen, state, size.name].filter(Boolean).join('-');
    test(`${name}${stress ? '-stress' : ''}`, async ({ page }) => {
      const problems: string[] = [];
      page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
      page.on('pageerror', (e) => problems.push(e.message));
      await page.setViewportSize(size);
      await page.goto(
        `/docs/design/prototypes/?dir=${dir}&screen=${screen}&${query ?? ''}${stress ? '&stress=1' : ''}`,
      );
      await page.waitForSelector('html[data-ready]', { timeout: 8_000 });
      await page.waitForTimeout(300);
      await page.screenshot({
        path: `${stress ? 'test-results/stress' : 'docs/design/prototypes/shots'}/${name}.jpg`,
        type: 'jpeg',
        quality: 88,
      });
      const facts = await page.evaluate(() => {
        const [w, h] = [innerWidth, innerHeight];
        const main = document.querySelector(
          '.live .window .primary, .live .shut-book, .live.v-setup .undo-btn, body:not(.live) .primary, .live.v-turn .primary',
        ) as HTMLElement;
        const m = main.getBoundingClientRect();
        const hit = document.elementFromPoint(m.x + m.width / 2, m.y + m.height / 2);
        const island = document.querySelector('#island')?.getBoundingClientRect();
        // text cut by its own box, and text boxes that leave the screen
        const cut = [...document.querySelectorAll<HTMLElement>('body *')].flatMap((e) => {
          if (e.closest('svg') || !e.offsetParent || e.closest('.cards')) return [];
          // a page of the notebook scrolls on a phone
          if (w < 700 && e.closest('.book')) return [];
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
        // floating things may cover sea, never a hex or a harbor sign; an open sheet may on small screens
        const parts = [...document.querySelectorAll('#island .edge, #island .plate')].map((e) => {
          const r = e.getBoundingClientRect();
          // the corners of a hex's box are empty
          const cut = e.matches('.edge') ? r.width * 0.14 : r.width * 0.1;
          return { l: r.left + cut, r: r.right - cut, t: r.top + 2, b: r.bottom - 2 };
        });
        const floats = [
          ...document.querySelectorAll(
            '.a.live:not(.v-prep, .v-blue) :is(.util .btn, .side .btn, .status, .place, .total, .dock .dice, .tiles, .dock .primary, .order, .undo-btn), .a.table :is(.util .btn, .side .btn, .status, .place, .grow, .total, .dice, .primary)' +
              (w > 1100 ? ', .a.table .drawer:not(.deck)' : ''),
          ),
        ].filter((e) => (e as HTMLElement).getClientRects().length);
        const covered = floats.flatMap((e) => {
          const r = e.getBoundingClientRect();
          const n = parts.filter(
            (p) => r.left < p.r && r.right > p.l && r.top < p.b && r.bottom > p.t,
          );
          return n.length ? [`${e.className} covers ${n.length}`] : [];
        });
        // and they never cover each other
        const clash = floats.flatMap((e, i) =>
          floats.slice(i + 1).flatMap((f) => {
            if (e.contains(f) || f.contains(e)) return [];
            const [x, y] = [e.getBoundingClientRect(), f.getBoundingClientRect()];
            return x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top
              ? []
              : [`${e.className} on ${f.className}`];
          }),
        );
        // board parts stay on the screen
        const off = parts.filter((p) => p.l < 0 || p.r > w || p.t < -4 || p.b > h).length;

        return {
          covered,
          clash,
          off,
          tiny: [...new Set(tiny)],
          boardText: Math.round(boardText * 10) / 10,
          small,
          hits,
          scroll: [
            document.documentElement.scrollWidth - w,
            document.documentElement.scrollHeight - h,
          ],
          main: m.top >= 0 && m.left >= 0 && m.bottom <= h && m.right <= w && main.contains(hit),
          island: island
            ? { top: island.top, bottom: island.bottom, share: island.height / h }
            : null,
          cut,
        };
      });
      console.log(name, JSON.stringify(facts));
      expect(problems).toEqual([]);
      expect(facts.small, 'large enough to press').toEqual([]);
      expect(facts.tiny, 'large enough to read').toEqual([]);
      expect(facts.hits, 'nothing overlaps').toEqual([]);
      expect(facts.cut, 'no text is cut or off screen').toEqual([]);
      if (dir === 'a' && (screen === 'table' || screen === 'live')) {
        expect(facts.covered, 'the map stays free').toEqual([]);
        expect(facts.clash, 'nothing lies on anything else').toEqual([]);
        expect(facts.off, 'the whole island is on screen').toBe(0);
      }
      expect(facts.main, 'the main action is on screen and not covered').toBe(true);
      expect(facts.scroll).toEqual([0, 0]);
      if (dir === 'a' && screen === 'table' && size.width === 1366 && !state)
        expect(facts.island?.share ?? 0, 'no smaller than before the notes').toBeGreaterThanOrEqual(
          0.8,
        );
      if (screen === 'game' && size.width === 1366)
        expect(facts.island?.share ?? 0).toBeGreaterThanOrEqual(0.65);
    });
  }
