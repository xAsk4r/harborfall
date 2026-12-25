// 30 s scripted table at normal speed, with everything that moves there: throws, turns, cards dealt,
// the longship, points, sheets, private screens and the folding strip. Passes when at most 5% of
// frames take longer than 16.7 ms.
import { expect, test, type Page } from '@playwright/test';
import { newTable, setSeat, type Table } from '../src/ui/table/model';

// real GPU instead of the software renderer the functional tests use
test.use({ launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] } });

const RUN = 30_000;
const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Six around the table, every gate open: the most that one roll can bring. */
function full(): Table {
  let t = newTable(['سارة', 'فهد', 'نورة', 'خالد', 'ليلى', 'عمر'], 'expansion', seeded(4));
  for (let i = 0; i < 6; i++)
    t = setSeat(t, i, { levels: { commerce: 3, council: 3, academy: 3 }, vp: 3 });
  return { ...t, raiders: 5, around: true };
}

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
    await page.addInitScript(
      (v) => localStorage.setItem('harborfall.table.v1', v),
      JSON.stringify(full()),
    );
    await page.goto('/');
    await page.click('#btn-continue-table');
    await page.locator('.tb').waitFor();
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
    const played: string[] = [];
    const roll = async () => {
      await act(page, 'tb-roll').click();
      await expect(act(page, 'tb-next')).not.toHaveAttribute('aria-disabled', 'true');
      // cards on their way, the longship
      await page.waitForTimeout(900);
      played.push('roll');
    };
    const extras: (() => Promise<void>)[] = [
      async () => {
        await act(page, 'tb-develop').click();
        await page.locator('.develop [data-step="vp"] button').last().click();
        await page.waitForTimeout(500);
        await act(page, 'tb-develop').click();
        played.push('points');
      },
      async () => {
        await act(page, `tb-seat-${played.length % 6}`).click();
        await act(page, 'tb-cards').click();
        await page.waitForTimeout(500);
        // a full hand draws nothing, and that is fine here
        await act(page, 'tb-draw-council').click({ force: true });
        await page.waitForTimeout(600);
        await act(page, 'tb-close').click();
        await page.waitForTimeout(400);
        played.push('cards');
      },
      async () => {
        for (let i = 0; i < 2; i++) {
          await act(page, 'tb-panel').click();
          await page.waitForTimeout(500);
        }
        played.push('fold');
      },
    ];
    for (let i = 0; Date.now() < end - 5000; i++) {
      await roll();
      await (extras[i % extras.length] as () => Promise<void>)();
      await act(page, 'tb-next').click();
      await page.waitForTimeout(700);
    }
    const perf = await measuring;
    console.log('perf', JSON.stringify(perf), played.join(' '));
    expect(new Set(played).size).toBe(4);
    expect(perf.frames).toBeGreaterThan(600);
    expect(perf.over16_7).toBeLessThanOrEqual(0.05);
  });
