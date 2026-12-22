// 30 s scripted demo on the largest map: ships placed and sailing, fog lifting, the pirate moving
// and an island bonus, at normal speed. Passes when at most 5% of frames exceed 16.7 ms.
import { expect, test } from '@playwright/test';
import type { Action, GameState } from '../src/engine';
import { idle, loadState, perform, type Act } from './helpers';
import { eventsOf, has, openSaved, recordTo } from './seastage';

// real GPU instead of the software renderer the functional tests use
test.use({ launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] } });

const MAP = 'fog_reach';
const causes = (s: GameState, legal: readonly Action[], type: string): Action | undefined =>
  legal.find(
    (a) => a.type.startsWith('build_') && eventsOf(s, a).some((e) => (e.type as string) === type),
  );

interface Perf {
  frames: number;
  over16_7: number;
  avg: number;
  p95: number;
}

test('60 fps on the largest map with every seafaring animation (30 s)', async ({ page }) => {
  const scenes: { state: GameState; pick(legal: readonly Action[]): Action | undefined }[] = [];
  for (const type of ['hex_revealed', 'island_bonus']) {
    const g = recordTo(MAP, 'base', (s, l) => !!causes(s, l, type), { explorer: true });
    scenes.push({ state: g.state, pick: (l) => causes(g.state, l, type) });
  }
  for (const type of ['move_ship', 'move_pirate'] as const) {
    const g = recordTo(MAP, 'base', has(type), { explorer: true });
    scenes.push({ state: g.state, pick: (l) => l.find((a) => a.type === type) });
  }
  const first = recordTo(MAP, 'base', has('move_ship'), { explorer: true });
  await openSaved(page, first, false);
  const measuring = page.evaluate(
    () =>
      (
        window.__hf as unknown as { renderer: { measure(ms: number): Promise<unknown> } }
      ).renderer.measure(30_000) as Promise<Perf>,
  );
  const end = Date.now() + 30_000;
  const played: string[] = [];
  for (let i = 0; Date.now() < end - 4000; i++) {
    const scene = scenes[i % scenes.length] as (typeof scenes)[number];
    await idle(page);
    await loadState(page, scene.state);
    await idle(page);
    const legal = (await page.evaluate(() => window.__hf.legal())) as unknown as Action[];
    const a = scene.pick(legal) as unknown as Act;
    await perform(page, a);
    played.push(a.type);
    await page.waitForTimeout(1200);
  }
  const perf = (await measuring) as Perf;
  console.log('perf', JSON.stringify(perf), played.join(' '));
  expect(new Set(played).size).toBeGreaterThanOrEqual(3);
  expect(perf.frames).toBeGreaterThan(600);
  expect(perf.over16_7).toBeLessThanOrEqual(0.05);
});
