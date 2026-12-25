/** The tabletop board on the shared island drawing. */
import { t } from '../i18n';
import { island, type Island, type IslandHex, type Pt } from '../island';
import type { Board, Terrain } from './model';

/** Centres of neighbouring hexes are this far apart in the drawing, and 1 apart in the model. */
const STEP = 100 * Math.sqrt(3);
/** The model has pointy hexes in rows; the drawing turns them, so rows become columns. */
const at = (p: Pt): Pt => ({ x: p.y * STEP, y: p.x * STEP });

/** More hexes than this, sea included, and the numbers would be hard to read from a chair. */
const MANY = 24;

const LAND: Readonly<Record<Terrain, IslandHex['terrain']>> = {
  wood: 'forest',
  brick: 'hills',
  wool: 'pasture',
  grain: 'fields',
  ore: 'mountains',
  desert: 'desert',
  gold: 'gold',
  sea: 'sea',
};

export function tableIsland(board: Board): Island {
  const map = island(
    {
      hexes: board.hexes.map((x) => ({ ...at(x), terrain: LAND[x.terrain], token: x.token })),
      harbors: board.harbors.map(({ x, y, side, res }) => {
        const c = at({ x, y });
        const a = (side * Math.PI) / 3;
        // the drawing swaps the axes, so the direction swaps too
        const [dx, dy] = [Math.sin(a), Math.cos(a)];
        const mid = { x: c.x + (dx * STEP) / 2, y: c.y + (dy * STEP) / 2 };
        return {
          ...mid,
          a: { x: mid.x - dy * 50, y: mid.y + dx * 50 },
          b: { x: mid.x + dy * 50, y: mid.y - dx * 50 },
          type: res ?? 'generic',
        };
      }),
    },
    { label: t('table.board'), underline: true },
  );
  map.svg.classList.toggle('many', board.hexes.length > MANY);
  return map;
}
