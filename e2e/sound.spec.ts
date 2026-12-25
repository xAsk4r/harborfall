// What cannot be seen in the source: that nothing is fetched before a tap, that a knock comes with its
// bounce, and that a table without any audio plays on as if nothing were missing.
import { expect, test, type Page } from '@playwright/test';
import { played, ready, resume, tableOf, tapSpot } from './tablestage';

// this measures time, which the software renderer of the others stretches
test.use({ launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] } });

const act = (page: Page, name: string) => page.locator(`[data-act="${name}"]`);
const audioOf = (page: Page) => {
  const asked: { url: string; bytes: number }[] = [];
  page.on('response', async (r) => {
    if (!/\.m4a/.test(r.url())) return;
    const url = r.url();
    const bytes = (await r.body().catch(() => Buffer.alloc(0))).length;
    asked.push({ url, bytes });
  });
  return asked;
};

declare global {
  interface Window {
    __sfx: string[];
    __sfxAt: number[];
    /** Every sound that started: when it was asked for, and when it leaves the speakers. */
    __started: { at: number; heard: number; loop: boolean }[];
  }
}
const watch = (page: Page) =>
  page.addInitScript(() => {
    window.__started = [];
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (when = 0, from = 0, ...rest) {
      const ctx = this.context as AudioContext;
      const x = this.buffer?.getChannelData(0) ?? new Float32Array();
      // from where it starts to where it can be heard
      const first = x.findIndex((v, i) => i >= from * ctx.sampleRate && Math.abs(v) > 0.02);
      const wait = Math.max(0, when - ctx.currentTime) + first / ctx.sampleRate - from;
      window.__started.push({
        at: performance.now(),
        heard: performance.now() + (wait + ctx.baseLatency) * 1000,
        loop: this.loop,
      });
      return start.call(this, when, from, ...rest);
    };
  });

/** Throws once and answers whatever is asked, up to the next player. */
async function turn(page: Page): Promise<void> {
  await act(page, 'tb-roll').click();
  for (let i = 0; i < 12; i++) {
    await ready(page);
    if (await act(page, 'tb-shared').isVisible()) await act(page, 'tb-shared').click();
    await ready(page);
    if ((await tableOf(page)).state.phase === 'main') break;
    if (!(await tapSpot(page))) await page.locator('.hud-choice .btn').first().click();
  }
  await act(page, 'tb-next').click();
  await ready(page);
}

test('nothing is asked for before the first tap, and each knock comes with its bounce', async ({
  page,
}) => {
  const asked = audioOf(page);
  await watch(page);
  await page.goto('/?dev=1');
  await page.waitForTimeout(1500);
  expect(asked).toEqual([]);

  await resume(page, played({ seats: 4 }, 5, 'roll'));
  await page.waitForLoadState('networkidle');
  const bytes = asked.reduce((n, a) => n + a.bytes, 0);
  expect(asked.length).toBe(63);
  expect(bytes).toBeLessThanOrEqual(1.2 * 1024 * 1024);

  for (let i = 0; i < 10; i++) await turn(page);
  const late = await page.evaluate(() => {
    const hits = [0.34, 0.66, 0.86, 1];
    const all: number[] = [];
    let thrown = 0;
    window.__sfx.forEach((id, i) => {
      const at = window.__sfxAt[i] as number;
      if (id === 'dice') thrown = at;
      const hit = /^knock(\d)$/.exec(id)?.[1];
      if (!hit) return;
      const s = window.__started.find((x) => Math.abs(x.at - at) < 3);
      all.push((s?.heard ?? Infinity) - (thrown + (hits[Number(hit) - 1] as number) * 1000));
    });
    return all;
  });
  expect(late.length).toBe(40);
  const sorted = [...late].sort((a, b) => a - b).map((x) => Math.round(x));
  console.log(
    `knock after bounce, ms: least ${sorted[0]}, middle ${sorted[20]}, most ${sorted[39]}; audio ${Math.round(bytes / 1024)} KB`,
  );
  expect(Math.max(...late.map(Math.abs))).toBeLessThanOrEqual(50);
});

for (const broken of ['files', 'context'] as const)
  test(`a table goes on in silence without ${broken}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    if (broken === 'files') await page.route(/\.m4a/, (r) => r.abort());
    else await page.addInitScript(() => Reflect.deleteProperty(window, 'AudioContext'));
    await resume(page, played({ seats: 4, mode: 'expansion' }, 5, 'roll'));
    await turn(page);
    await act(page, 'tb-undo').isVisible();
    expect((await tableOf(page)).state.phase).toBe('roll');
    expect(errors).toEqual([]);
  });

test('the settings switch the sound off, set its volume and keep both', async ({ page }) => {
  await resume(page, played({ seats: 4 }, 5));
  await act(page, 'settings').click();
  const volume = page.locator('#opt-volume');
  await expect(volume).toHaveValue('70');
  await volume.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(volume).not.toHaveValue('70');
  const kept = await volume.inputValue();
  await page.locator('.switch[for="opt-sound"]').click();
  await expect(volume).toBeDisabled();
  await expect(page.locator('#opt-sea')).toBeDisabled();
  await page.screenshot({ path: 'test-results/settings-sound.png' });
  const saved = await page.evaluate(() => localStorage.getItem('harborfall.settings.v1'));
  expect(JSON.parse(saved ?? '{}')).toMatchObject({
    sound: false,
    volume: Number(kept),
    sea: true,
  });
});
