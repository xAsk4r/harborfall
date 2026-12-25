// 30 s scripted table of six with islands at normal speed, with everything that moves there: throws,
// turns, roads, raids, points, sheets and the window about the throw. Passes when at most 5% of
// frames take longer than 16.7 ms.
import { expect, test, type Page } from '@playwright/test';
import { played, ready, resume, tapSpot } from './tablestage';

// real GPU instead of the software renderer the functional tests use
test.use({ launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] } });

const RUN = 30_000;
const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
interface Perf {
  frames: number;
  over16_7: number;
  avg: number;
  p95: number;
  worst: number;
}

for (const size of [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
])
  test(`60 fps at a table of six, ${size.width} px wide (30 s)`, async ({ page }) => {
    await page.setViewportSize(size);
    await resume(page, played({ seats: 6, mode: 'expansion', islands: true }, 30, 'roll'));
    await page.waitForTimeout(800);
    const measuring = page.evaluate(
      (ms) =>
        new Promise<Perf>((resolve) => {
          const times: number[] = [];
          let last = performance.now();
          const end = last + ms;
          const tick = () => {
            const now = performance.now();
            times.push(now - last);
            last = now;
            if (now < end) return void requestAnimationFrame(tick);
            const sorted = [...times].sort((a, b) => a - b);
            resolve({
              frames: times.length,
              over16_7: times.filter((t) => t > 16.7).length / times.length,
              avg: times.reduce((a, b) => a + b, 0) / times.length,
              p95: sorted[Math.floor(sorted.length * 0.95)] as number,
              worst: sorted[sorted.length - 1] as number,
            });
          };
          requestAnimationFrame(tick);
        }),
      RUN,
    );
    const end = Date.now() + RUN;
    const pressed: string[] = [];
    const press = async (id: string) => {
      const b = act(page, id);
      if ((await b.isVisible()) && (await b.getAttribute('aria-disabled')) === null) {
        await b.click();
        pressed.push(id);
        await page.waitForTimeout(350);
      }
    };
    /** Answers what the throw asks. */
    const settle = async () => {
      for (let i = 0; i < 8; i++) {
        await ready(page);
        await press('tb-shared');
        const phase = await page.evaluate(() => window.__tb.table().state.phase);
        if (phase === 'main' || phase === 'roll') return;
        if (!(await tapSpot(page))) await page.locator('.hud-choice .btn').first().click();
      }
    };
    while (Date.now() < end - 5000) {
      await press('tb-roll');
      await settle();
      await press('tb-road');
      await tapSpot(page);
      await settle();
      await page.keyboard.press('Escape');
      await press('tb-growth');
      await press('tb-seat-1');
      await page.keyboard.press('Escape');
      await press('tb-next');
      await settle();
    }
    const perf = await measuring;
    console.log('perf', JSON.stringify(perf), pressed.join(' '));
    expect(new Set(pressed).size).toBeGreaterThan(4);
    expect(perf.frames).toBeGreaterThan(600);
    expect(perf.over16_7).toBeLessThanOrEqual(0.05);
  });
