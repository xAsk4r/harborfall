/** Axial coordinates, pointy-top, radius 2 (19 hexes). */
export interface Axial {
  readonly q: number;
  readonly r: number;
}

export const BOARD_RADIUS = 2;

/** Row-major: r = -2..2, q ascending. The index in this list is the hex id. */
export function buildHexList(): Axial[] {
  const out: Axial[] = [];
  for (let r = -BOARD_RADIUS; r <= BOARD_RADIUS; r++) {
    const qMin = Math.max(-BOARD_RADIUS, -BOARD_RADIUS - r);
    const qMax = Math.min(BOARD_RADIUS, BOARD_RADIUS - r);
    for (let q = qMin; q <= qMax; q++) out.push({ q, r });
  }
  return out;
}

export const AXIAL_DIRECTIONS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

/** Integer lattice: hex centre (2q + r, 3r); corners are centre + these offsets. */
export const CORNER_OFFSETS: readonly (readonly [number, number])[] = [
  [0, -2],
  [1, -1],
  [1, 1],
  [0, 2],
  [-1, 1],
  [-1, -1],
];

export function hexCenter(h: Axial): readonly [number, number] {
  return [2 * h.q + h.r, 3 * h.r];
}

export function hexCorner(h: Axial, k: number): readonly [number, number] {
  const [cx, cy] = hexCenter(h);
  const [dx, dy] = CORNER_OFFSETS[k] as readonly [number, number];
  return [cx + dx, cy + dy];
}
