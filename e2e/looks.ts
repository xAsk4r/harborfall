// What a person cannot judge by eye on a picture: overlap, clipping, touch sizes, contrast.
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';

/** One context for each worker: the paintings are fetched once and then come from its cache. */
export const test = base.extend<object, { readonly shared: BrowserContext }>({
  shared: [
    async ({ browser }, use, info) => {
      const context = await browser.newContext({
        baseURL: info.project.use.baseURL,
        // finished pictures, not a moment of an animation
        reducedMotion: 'reduce',
      });
      await use(context);
      await context.close();
    },
    { scope: 'worker' },
  ],
  page: async ({ shared }, use) => {
    const page = await shared.newPage();
    // the cache is shared, a saved game or the last menu choices are not
    await page.addInitScript(() => {
      if (sessionStorage.getItem('fresh')) return;
      sessionStorage.setItem('fresh', '1');
      localStorage.clear();
    });
    await use(page);
    await page.close();
  },
});

export interface Size {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}
export const SIZES: readonly Size[] = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '390x844', width: 390, height: 844 },
];
const DIR = 'docs/screenshots/design';

export interface Rules {
  /** The action the screen waits for; it must be visible and free without scrolling. */
  readonly main?: string;
  /** Pieces that lie on the map or beside each other and must not touch. */
  readonly apart?: string;
  /** Text cut off on purpose, such as the end of the short log. */
  readonly mayCut?: string;
}

/** Saves a picture of the screen and checks the rules every screen has to meet. */
export async function look(page: Page, name: string, o: Rules = {}): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${DIR}/${name}.jpg`, type: 'jpeg', quality: 85 });
  const facts = await page.evaluate(
    ({ main, apart, mayCut }) => {
      const [w, h] = [innerWidth, innerHeight];
      // a dialog covers the page: only what is on top is judged
      const layers = document.querySelectorAll<HTMLElement>('[aria-modal="true"]');
      const top = layers[layers.length - 1] ?? document.body;
      const all = [...top.querySelectorAll<HTMLElement>('*')].filter(
        (e) =>
          !e.closest('.sr-only, [hidden], [inert], .hud-fx, .hud-dev') &&
          getComputedStyle(e).clipPath === 'none' &&
          e.getClientRects().length > 0 &&
          getComputedStyle(e).visibility !== 'hidden',
      );
      const says = (e: Element) =>
        [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
      const label = (e: Element) =>
        `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}: ${(e.textContent ?? '').trim().slice(0, 24)}`;
      /** What is left of a box inside the scrolling boxes around it. */
      const scrolled = (e: Element): boolean => {
        const r = e.getBoundingClientRect();
        for (let p = e.parentElement; p; p = p.parentElement) {
          const s = getComputedStyle(p);
          if (s.overflowY !== 'auto' && s.overflowY !== 'scroll') continue;
          const q = p.getBoundingClientRect();
          if (r.bottom > q.bottom + 1 || r.top < q.top - 1) return true;
        }
        return false;
      };
      const words = all.filter((e) => !e.closest('svg') && says(e));
      const cut = words.flatMap((e) => {
        if (scrolled(e) || (mayCut && e.closest(mayCut))) return [];
        const r = e.getBoundingClientRect();
        const s = getComputedStyle(e);
        const out = r.left < -1 || r.right > w + 1 || r.top < -1 || r.bottom > h + 1;
        if (s.textOverflow === 'ellipsis' && !out) return [];
        const wide = s.display !== 'inline' && e.scrollWidth > e.clientWidth + 1;
        // a row of tabs is pulled sideways
        return (out || wide) && !e.closest('[role="tablist"]') ? [label(e)] : [];
      });
      const tiny = words
        .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12)
        .map((e) => `${label(e)} ${getComputedStyle(e).fontSize}`);
      // a button that sticks out of its sheet sideways cannot be reached by scrolling down
      const beyond = all.flatMap((e) => {
        const sheet = e.matches('button:not([role="tab"])') ? e.closest('.modal, .panel') : null;
        if (!sheet) return [];
        const [r, q] = [e.getBoundingClientRect(), sheet.getBoundingClientRect()];
        return r.left < q.left - 1 || r.right > q.right + 1 ? [label(e)] : [];
      });
      // the label of a hidden radio or checkbox is what a finger meets
      const small = all.flatMap((e) => {
        if (!e.matches('button, a[href], summary, .choice, .segment, .switch, input.field'))
          return [];
        const r = e.getBoundingClientRect();
        return r.width < 43.5 || r.height < 43.5
          ? [`${label(e)} ${Math.round(r.width)}x${Math.round(r.height)}`]
          : [];
      });
      // --- contrast of text on flat colours; pictures and gradients are judged by eye
      const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const lum = (c: readonly number[]) => {
        const [r = 0, g = 0, b = 0] = c.map((v) => {
          const x = v / 255;
          return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const behind = (e: Element): number[] | null => {
        for (let p: Element | null = e; p; p = p.parentElement) {
          const s = getComputedStyle(p);
          const c = rgb(s.backgroundColor);
          if (s.backgroundImage !== 'none' && !p.matches('.panel')) return null;
          if ((c[3] ?? 1) > 0.85) return c.slice(0, 3);
        }
        return null;
      };
      const faint = words.flatMap((e) => {
        const s = getComputedStyle(e);
        const under = behind(e);
        if (!under || s.textShadow !== 'none' || e.closest('[aria-disabled="true"], :disabled'))
          return [];
        const [a, b] = [lum(rgb(s.color).slice(0, 3)), lum(under)];
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        const px = parseFloat(s.fontSize);
        const large = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700);
        return ratio < (large ? 3 : 4.5) ? [`${label(e)} ${ratio.toFixed(2)}`] : [];
      });
      const clash: string[] = [];
      const free = apart ? all.filter((e) => e.matches(apart)) : [];
      free.forEach((e, i) => {
        for (const f of free.slice(i + 1)) {
          if (e.contains(f) || f.contains(e)) continue;
          const [x, y] = [e.getBoundingClientRect(), f.getBoundingClientRect()];
          if (
            x.right > y.left + 1 &&
            y.right > x.left + 1 &&
            x.bottom > y.top + 1 &&
            y.bottom > x.top + 1
          )
            clash.push(`${label(e)} | ${label(f)}`);
        }
      });
      const target = main ? top.querySelector<HTMLElement>(main) : null;
      const m = target?.getBoundingClientRect();
      const hit = m && document.elementFromPoint(m.x + m.width / 2, m.y + m.height / 2);
      const seen =
        !main ||
        (m !== undefined &&
          m.top >= 0 &&
          m.left >= 0 &&
          m.bottom <= h &&
          m.right <= w &&
          Boolean(hit && target?.contains(hit)));
      const page = document.documentElement;
      const list = (what: string, found: readonly string[]) =>
        [...new Set(found)].map((x) => `${what} · ${x}`);
      return [
        ...list('cut or off screen', cut),
        ...list('beyond its sheet', beyond),
        ...list('under 12 px', tiny),
        ...list('under 44 px', small),
        ...list('faint', faint),
        ...list('overlap', clash),
        ...(page.scrollWidth > w || page.scrollHeight > h ? ['the page scrolls'] : []),
        ...(seen ? [] : [`main action hidden · ${main}`]),
      ];
    },
    { main: o.main ?? '', apart: o.apart ?? '', mayCut: o.mayCut ?? '' },
  );
  expect.soft(facts, name).toEqual([]);
}
