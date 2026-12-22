import { MAP_IDS, SEA_MAPS, buildTopology, type SeaMap } from '../engine';
import { createLayout } from '../render/layout';
import { DEFAULT_THEME, css } from '../render/theme';
import { mapName, t } from './i18n';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag: string, attrs: Readonly<Record<string, string>>): SVGElement => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

export { MAP_IDS };

/**
 * A small picture of a map, turned like the board. It reads the public map file only, where
 * unexplored hexes are `unknown`, so it is the same for every seed and gives nothing away.
 */
export function mapPreview(id: string): SVGElement {
  const map = SEA_MAPS[id] as SeaMap;
  const R = 10;
  const L = createLayout(R, buildTopology(map.hexes));
  const { x, y, width, height } = L.bounds;
  const svg = el('svg', {
    viewBox: `${x - 1} ${y - 1} ${width + 2} ${height + 2}`,
    role: 'img',
    'aria-label': t('menu.mapPreview', { name: mapName(id) }),
    class: 'map-preview',
  });
  const hex = (h: number, k: number) => {
    const c = L.hex(h);
    const pts = L.hexCorners(k).map((v, i) => (v + (i % 2 ? c.y : c.x)).toFixed(1));
    return `M${pts.join(' ')}z`;
  };
  // one path per colour keeps the menu's DOM small; beaches go under the land
  const layers = new Map<string, string[]>();
  const add = (fill: string, d: string) => layers.set(fill, [...(layers.get(fill) ?? []), d]);
  const land = map.tiles.flatMap((x, h) =>
    x.terrain === 'sea' || x.terrain === 'unknown' ? [] : [h],
  );
  map.tiles.forEach((x, h) => {
    if (x.terrain === 'sea' || x.terrain === 'unknown')
      add(css(DEFAULT_THEME.terrain[x.terrain].base), hex(h, 0.97));
  });
  for (const h of land) add(css(DEFAULT_THEME.sea.beach), hex(h, 1.18));
  for (const h of land)
    add(
      css(DEFAULT_THEME.terrain[(map.tiles[h] as { terrain: 'gold' }).terrain].base),
      hex(h, 0.92),
    );
  for (const [fill, ds] of layers) svg.append(el('path', { d: ds.join(''), fill }));
  for (const h of map.hidden) {
    // a wisp of mist on every unexplored hex
    const c = L.hex(h);
    svg.append(
      el('path', {
        d: `M${(c.x - 5).toFixed(1)} ${(c.y + 1).toFixed(1)}q2.5-4 5 0t5 0`,
        fill: 'none',
        stroke: css(DEFAULT_THEME.terrain.unknown.accent),
        'stroke-width': '1.5',
      }),
    );
  }
  return svg;
}
