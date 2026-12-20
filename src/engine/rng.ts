/** mulberry32: the whole generator state is one uint32, so it serializes trivially. */
export function nextUint32(state: number): [number, number] {
  const s = (state + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [(t ^ (t >>> 14)) >>> 0, s];
}

/** Uniform integer in [0, n). */
export function nextInt(state: number, n: number): [number, number] {
  if (!Number.isInteger(n) || n <= 0) throw new RangeError('nextInt: n must be a positive integer');
  const [u, s] = nextUint32(state);
  return [Math.floor((u / 4294967296) * n), s];
}

export function rollDie(state: number): [number, number] {
  const [v, s] = nextInt(state, 6);
  return [v + 1, s];
}

/** Fisher–Yates; returns a new array. */
export function shuffle<T>(state: number, items: readonly T[]): [T[], number] {
  const out = items.slice();
  let s = state;
  for (let i = out.length - 1; i > 0; i--) {
    let j: number;
    [j, s] = nextInt(s, i + 1);
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return [out, s];
}

/** Normalizes any integer seed to a uint32 generator state. */
export function seedToState(seed: number): number {
  return seed >>> 0;
}
