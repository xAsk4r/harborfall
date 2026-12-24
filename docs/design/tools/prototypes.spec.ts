// The 16 prototype pictures, with the acceptance checks a person cannot judge by eye.
import { expect, test } from '@playwright/test';

const SCREENS = ['menu', 'game', 'table', 'private'] as const;
const SIZES = [
  { name: '1366x768', width: 1366, height: 768 },
  { name: '390x844', width: 390, height: 844 },
] as const;

for (const dir of ['a', 'b'] as const)
  for (const size of [
    ...SIZES,
    // a tablet lying on a table: only table mode is drawn for it in this phase
    { name: '1024x768', width: 1024, height: 768 },
  ])
    for (const screen of size.width === 1024 ? (['table'] as const) : SCREENS)
      test(`${dir}-${screen}-${size.name}`, async ({ page }) => {
        const problems: string[] = [];
        page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
        page.on('pageerror', (e) => problems.push(e.message));
        await page.setViewportSize(size);
        await page.goto(`/docs/design/prototypes/?dir=${dir}&screen=${screen}`);
        await page.waitForSelector('html[data-ready]', { timeout: 20_000 });
        await page.waitForTimeout(300);
        await page.screenshot({
          path: `docs/design/prototypes/shots/${dir}-${screen}-${size.name}.jpg`,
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
            const clipped =
              e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline';
            return out || clipped
              ? [`${e.className || e.tagName}: ${e.textContent?.slice(0, 24)}`]
              : [];
          });
          return {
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
        console.log(`${dir}-${screen}-${size.name}`, JSON.stringify(facts));
        expect(problems).toEqual([]);
        expect(facts.main, 'the main action is on screen and not covered').toBe(true);
        expect(facts.scroll).toEqual([0, 0]);
        if (screen === 'game' && size.width === 1366)
          expect(facts.island?.share ?? 0).toBeGreaterThanOrEqual(0.65);
      });
