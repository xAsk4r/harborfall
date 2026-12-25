/** How the island of a computer game is laid on the sea. Table mode does the same in motion.css. */
import type { Motion } from './motion';

/** The part of a Pixi object that the opening moves. */
export interface Laid {
  readonly x: number;
  y: number;
  alpha: number;
  readonly scale: { x: number; y: number; set(x: number, y?: number): void };
}

export interface Island {
  readonly land: readonly Laid[];
  readonly numbers: readonly Laid[];
  /** Beach and shallows: there first, for the land to land on. */
  readonly shore: readonly Laid[];
  /** What stands on finished land: rims, harbors, pieces and the robber. */
  readonly late: readonly Laid[];
}

/** Share of the way that a part has gone which starts at `from` and takes `length`. */
const share = (t: number, from: number, length: number): number =>
  Math.min(1, Math.max(0, (t - from) / length));

/**
 * Returns the pose at a time in ms: land comes down from the middle outwards, numbers settle on it
 * in the same order. After the last moment everything stands as it did before.
 */
export function layIsland(o: Island, { ms, ease, go }: Motion): (t: number) => void {
  const mid = { x: 0, y: 0 };
  for (const p of o.land) {
    mid.x += p.x / o.land.length;
    mid.y += p.y / o.land.length;
  }
  const ranked = (list: readonly Laid[]) =>
    [...list]
      .sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y))
      .map((p, i) => ({
        p,
        i: i / Math.max(1, list.length - 1),
        y: p.y,
        s: p.scale.x,
        t: p.scale.y,
      }));
  const land = ranked(o.land);
  const numbers = ranked(o.numbers);
  return (t) => {
    const shore = ease.arrive(share(t, 0, ms.tile));
    for (const p of o.shore) p.alpha = shore;
    for (const { p, i, y, s, t: sy } of land) {
      const u = share(t, i * ms.tiles, ms.tile);
      const k = u === 1 ? 1 : ease.settle(u);
      p.alpha = Math.min(1, u * 3);
      p.y = y - (1 - k) * go.tile;
      p.scale.set(s * (0.4 + 0.6 * k), sy * (0.4 + 0.6 * k));
    }
    for (const { p, i, s, t: sy } of numbers) {
      const u = share(t, ms.numbersAt + i * ms.numbers, ms.number);
      const k = u === 1 ? 0 : 0.7 * (1 - ease.settle(u));
      p.alpha = Math.min(1, u * 3);
      p.scale.set(s * (1 + k), sy * (1 + k));
    }
    const late = ease.arrive(share(t, ms.tiles, ms.tile));
    for (const p of o.late) p.alpha = late;
  };
}
