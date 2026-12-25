/**
 * Stops the clock of a page and steps through a movement, so a picture of "50%" is exactly that,
 * however slow the computer is. Timers and frames come from Playwright's clock; styles and web
 * animations are paused and moved along with it.
 */
import type { Page } from '@playwright/test';

/** Small steps between two pictures, so chains of effects start when they should. */
const STEP = 20;

export interface Film {
  /**
   * Pictures at these shares of `ms`, after `start` has set things going. A selector is pressed inside
   * the page, so not a single moment passes before the first picture.
   */
  shoot(
    name: string,
    ms: number,
    start: string | (() => Promise<unknown>),
    shares?: readonly number[],
  ): Promise<void>;
  /** Lets the page run on by itself. */
  play(ms: number): Promise<void>;
  /** Everything filmed so far on one sheet: a row for each movement. */
  sheet(path: string, width: number): Promise<void>;
}

export async function film(page: Page): Promise<Film> {
  await page.clock.install();
  const rows: {
    readonly name: string;
    readonly ms: number;
    readonly shares: readonly number[];
    readonly shots: string[];
  }[] = [];

  const forward = async (ms: number): Promise<void> => {
    for (let left = ms; left > 0; left -= STEP) {
      const dt = Math.min(STEP, left);
      await page.clock.runFor(dt);
      await page.evaluate((d) => {
        for (const a of document.getAnimations()) {
          const at = Number(a.currentTime ?? 0);
          const end = Number(a.effect?.getComputedTiming().endTime ?? 0);
          if (a.playState !== 'paused') a.pause();
          if (at + d >= end && Number.isFinite(end)) a.finish();
          else a.currentTime = at + d;
        }
      }, dt);
    }
  };
  const hold = () =>
    page.evaluate(() => {
      for (const a of document.getAnimations()) a.pause();
    });

  return {
    async shoot(name, ms, start, shares = [0, 0.25, 0.5, 0.75, 1]) {
      await page.clock.pauseAt(await page.evaluate(() => Date.now() + 50));
      if (typeof start === 'string')
        await page.evaluate((selector) => {
          document.querySelector<HTMLElement>(selector)?.click();
          for (const a of document.getAnimations()) {
            a.pause();
            a.currentTime = 0;
          }
        }, start);
      else {
        await start();
        // a transition between screens needs real frames to take its two pictures
        await page.waitForTimeout(60);
        await hold();
      }
      const shots: string[] = [];
      let at = 0;
      for (const s of shares) {
        await forward(ms * s - at);
        at = ms * s;
        shots.push((await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'));
      }
      rows.push({ name, ms, shares, shots });
      await page.evaluate(() => {
        for (const a of document.getAnimations()) if (a.playState === 'paused') a.play();
      });
      await page.clock.resume();
    },
    async play(ms) {
      await page.waitForTimeout(ms);
    },
    async sheet(path, width) {
      const out = await page.context().newPage();
      await out.setViewportSize({ width, height: 600 });
      await out.setContent(
        `<style>body{margin:0;padding:12px;background:#222;color:#eee;font:600 15px sans-serif;width:${width}px;box-sizing:border-box}
         .r{display:flex;gap:6px;margin:4px 0 14px}.r figure{margin:0;flex:1;min-width:0}.r img{width:100%;display:block}figcaption{font-size:12px;opacity:.7}</style>` +
          rows
            .map(
              (r) =>
                `<div>${r.name} (${r.ms} ms)</div><div class="r">${r.shots
                  .map(
                    (s, i) =>
                      `<figure><img src="data:image/jpeg;base64,${s}"><figcaption>${Math.round((r.shares[i] ?? 0) * 100)}%</figcaption></figure>`,
                  )
                  .join('')}</div>`,
            )
            .join(''),
      );
      await out.waitForTimeout(100);
      await out.screenshot({ path, type: 'jpeg', quality: 80, fullPage: true });
      await out.close();
      rows.length = 0;
    },
  };
}
