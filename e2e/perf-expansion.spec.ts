// 30 s scripted demo of the expansion's heaviest moments: event-die rolls and the raider attack.
// Passes when at most 5% of frames take longer than 16.7 ms (60 fps).
import { expect, test } from '@playwright/test';
import { idle, loadState, startGame } from './helpers';
import { raidReady, raidRoll, rollAt, scan, withOmen } from './xstage';
import type { GameState } from '../src/engine';

// real GPU instead of the software renderer the functional tests use
test.use({ launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] } });

const SEED = 7;
const roll = rollAt(SEED, 14) as GameState;
const ready = scan(
  SEED,
  (s) => s.phase === 'roll' && s.turnNumber >= 10 && raidReady(s),
) as GameState;
const SCENES: GameState[] = [
  raidRoll(ready, true),
  withOmen(roll, 'commerce', (m) => {
    const imp = m.exp?.improvements[0] as Record<string, number>;
    for (const k of ['commerce', 'council', 'academy']) imp[k] = 3;
  }),
  raidRoll(ready, false),
  withOmen(roll, 'sail'),
];

interface Perf {
  frames: number;
  over16_7: number;
  avg: number;
  p95: number;
}

test('60 fps during raider attacks and event-die rolls (30 s)', async ({ page }) => {
  await startGame(page, SEED, { mode: 'expansion', fast: false });
  await idle(page);
  const measuring = page.evaluate(
    () =>
      (
        window.__hf as unknown as { renderer: { measure(ms: number): Promise<unknown> } }
      ).renderer.measure(30_000) as Promise<Perf>,
  );
  const end = Date.now() + 30_000;
  for (let i = 0; Date.now() < end - 3000; i++) {
    await loadState(page, SCENES[i % SCENES.length]);
    await idle(page);
    await page.locator('[data-act="roll"]').click();
    await idle(page);
  }
  const perf = (await measuring) as Perf;
  const share = perf.over16_7; // already a fraction of all frames
  console.log('perf', JSON.stringify({ ...perf, share }));
  expect(perf.frames).toBeGreaterThan(600);
  expect(share).toBeLessThanOrEqual(0.05);
});
