/** The tabletop board on the shared island drawing. */
import { t } from '../i18n';
import { curve, motionMs } from '../motion';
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

export interface TableMap extends Island {
  /** Where the land is on the screen now. */
  place(): DOMRect;
  /** Another room for the map: the island grows or shrinks from where it was. */
  glide(was: DOMRect): void;
}

export function tableIsland(board: Board): TableMap {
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
  const land = map.svg.querySelector('.coast') as SVGElement;
  return {
    ...map,
    place: () => land.getBoundingClientRect(),
    glide(was) {
      const duration = motionMs('slide');
      const now = land.getBoundingClientRect();
      if (duration === 0 || now.width === 0 || was.width === now.width) return;
      const box = map.svg.getBoundingClientRect();
      const origin = getComputedStyle(map.svg).transformOrigin.split(' ').map(parseFloat);
      const k = was.width / now.width;
      /** What is left of the way once the drawing is scaled about its own origin. */
      const rest = (from: number, to: number, o: number) => from - o - k * (to - o);
      const dx = rest(was.x + was.width / 2, now.x + now.width / 2, box.x + (origin[0] ?? 0));
      const dy = rest(was.y + was.height / 2, now.y + now.height / 2, box.y + (origin[1] ?? 0));
      map.svg.animate(
        [
          { translate: `${dx}px ${dy}px`, scale: String(k) },
          { translate: '0 0', scale: '1' },
        ],
        { duration, easing: curve('glide') },
      );
    },
  };
}
