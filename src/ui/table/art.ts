/** The tabletop board and dice, drawn with the same painted art as the on-screen game. */
import type { Resource } from '../../engine';
import { ART_ATLASES, ART_IMAGES } from '../../render/artManifest';
import { h } from '../dom';
import { t } from '../i18n';
import type { Board, Dice, TableHex, Terrain } from './model';

const SVG = 'http://www.w3.org/2000/svg';
/** Hex corner radius, for centres 100 apart. */
const R = 100 / Math.sqrt(3);
const TILE: Readonly<Partial<Record<Terrain, string>>> = {
  wood: 'tile.forest',
  brick: 'tile.hills',
  wool: 'tile.pasture',
  grain: 'tile.fields',
  ore: 'tile.mountains',
  desert: 'tile.desert',
};
const DECOR = ['sea.serpent', 'sea.shipwreck', 'sea.lighthouse'] as const;

function s(
  tag: string,
  attrs: Readonly<Record<string, string | number>>,
  text?: string,
): SVGElement {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

const sheets = new Map<string, HTMLImageElement>();

/** One painted frame of an atlas, fitted into the given box. */
function frame(
  atlas: keyof typeof ART_ATLASES,
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
): SVGElement {
  const { url, frames } = ART_ATLASES[atlas];
  const f = (frames as Readonly<Record<string, { x: number; y: number; w: number; h: number }>>)[
    id
  ];
  const box = s('svg', {
    x,
    y,
    width,
    height,
    viewBox: `${f?.x ?? 0} ${f?.y ?? 0} ${f?.w ?? 1} ${f?.h ?? 1}`,
  });
  const image = s('image', { href: url });
  let sheet = sheets.get(url);
  if (!sheet) sheets.set(url, (sheet = Object.assign(new Image(), { src: url })));
  const size = () => {
    image.setAttribute('width', String(sheet.naturalWidth));
    image.setAttribute('height', String(sheet.naturalHeight));
  };
  if (sheet.complete && sheet.naturalWidth > 0) size();
  else sheet.addEventListener('load', size);
  box.append(image);
  return box;
}

const flat = (cx: number, cy: number, r: number): string =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3;
    return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
  }).join(' ');

/** The model's pointy rows are shown as flat-topped columns, the way the painted tiles are cut. */
const at = (hex: { x: number; y: number }): [number, number] => [hex.y * 100, hex.x * 100];

function ground(hex: TableHex): SVGElement[] {
  const [cx, cy] = at(hex);
  const [left, top] = [cx - R, cy - 50];
  if (hex.terrain === 'sea')
    return [
      s('image', {
        href: ART_IMAGES['tile-sea-plain'],
        x: left,
        y: top,
        width: R * 2,
        height: 100,
      }),
    ];
  if (hex.terrain === 'gold')
    return [
      s('image', { href: ART_IMAGES['tile-gold'], x: left, y: top, width: R * 2, height: 100 }),
    ];
  return [frame('core', TILE[hex.terrain] as string, left, top, R * 2, 100)];
}

/** The paper number disc with its odds dots, as on the game board. */
function token(cx: number, cy: number, n: number): SVGElement {
  const hot = n === 6 || n === 8;
  const pips = 6 - Math.abs(7 - n);
  const g = s('g', { class: hot ? 'tb-token hot' : 'tb-token' });
  g.append(
    s('ellipse', { cx: cx + 2, cy: cy + 3, rx: 22, ry: 21, class: 'tb-shadow' }),
    s('circle', { cx, cy, r: 22, fill: 'url(#tb-paper)', class: 'tb-disc' }),
    s('circle', { cx, cy, r: 18.5, class: 'tb-inner' }),
    s('text', { x: cx, y: cy + 5, class: 'tb-num' }, String(n)),
  );
  for (let i = 0; i < pips; i++)
    g.append(
      s('circle', { cx: cx + (i - (pips - 1) / 2) * 5, cy: cy + 13, r: 1.8, class: 'tb-pip' }),
    );
  return g;
}

/** A wooden pier sign with the goods it trades. */
function harbor(px: number, py: number, res: Resource | null): SVGElement[] {
  const sign = s('rect', {
    x: px - 19,
    y: py - 21,
    width: 38,
    height: 42,
    rx: 6,
    class: 'tb-sign',
  });
  if (res === null)
    return [sign, s('text', { x: px, y: py + 6, class: 'tb-ratio' }, t('table.ratio3'))];
  return [
    sign,
    s('image', { href: ART_IMAGES[`icon-${res}`], x: px - 11, y: py - 18, width: 22, height: 22 }),
    s('text', { x: px, y: py + 16, class: 'tb-ratio' }, t('table.ratio2')),
  ];
}

/** The board; `rolled` hexes glow so the cards are easy to hand out. */
export function boardSvg(board: Board, rolled: number): SVGElement {
  // a painted sea frames a board that has none of its own
  const ringed: TableHex[] = [];
  const has = (x: number, y: number) =>
    [...board.hexes, ...ringed].some((o) => Math.hypot(o.x - x, o.y - y) < 0.2);
  if (!board.hexes.some((x) => x.terrain === 'sea'))
    for (const hex of board.hexes)
      for (let side = 0; side < 6; side++) {
        const a = (side * Math.PI) / 3;
        const [x, y] = [hex.x + Math.cos(a), hex.y + Math.sin(a)];
        if (!has(x, y)) ringed.push({ x, y, terrain: 'sea', token: 0 });
      }
  const all = [...ringed, ...board.hexes];
  const xs = all.map((x) => at(x)[0]);
  const ys = all.map((x) => at(x)[1]);
  const [minX, maxX] = [Math.min(...xs) - R - 6, Math.max(...xs) + R + 6];
  const [minY, maxY] = [Math.min(...ys) - 56, Math.max(...ys) + 56];
  const svg = s('svg', {
    viewBox: `${minX} ${minY} ${maxX - minX} ${maxY - minY}`,
    class: 'tb-board',
    role: 'img',
    'aria-label': t('table.board'),
  });
  const paper = s('radialGradient', { id: 'tb-paper', cx: '0.38', cy: '0.35', r: '0.65' });
  paper.append(
    s('stop', { offset: 0, 'stop-color': '#fffaf0' }),
    s('stop', { offset: 0.7, 'stop-color': '#f4ead2' }),
    s('stop', { offset: 1, 'stop-color': '#dccfae' }),
  );
  const defs = s('defs', {});
  defs.append(paper);
  svg.append(defs);
  let sea = 0;
  for (const hex of all) {
    const [cx, cy] = at(hex);
    svg.append(...ground(hex));
    if (hex.terrain !== 'sea')
      svg.append(s('polygon', { points: flat(cx, cy, R - 1), class: 'tb-shore' }));
    else {
      sea++;
      if (sea % 11 === 4)
        svg.append(frame('sea', DECOR[sea % DECOR.length] as string, cx - 32, cy - 32, 64, 64));
    }
  }
  const desert = board.hexes.find((x) => x.terrain === 'desert');
  for (const hex of board.hexes) {
    const [cx, cy] = at(hex);
    if (hex.token === rolled && rolled !== 0)
      svg.append(s('polygon', { points: flat(cx, cy, R - 4), class: 'tb-hot' }));
    if (hex.token !== 0) svg.append(token(cx, cy, hex.token));
  }
  for (const port of board.harbors) {
    const a = (port.side * Math.PI) / 3;
    const [cx, cy] = at(port);
    const [px, py] = [cx + Math.sin(a) * 82, cy + Math.cos(a) * 82];
    for (const turn of [-1, 1]) {
      const c = a + (turn * Math.PI) / 6;
      svg.append(
        s('line', {
          x1: px,
          y1: py,
          x2: cx + Math.sin(c) * R,
          y2: cy + Math.cos(c) * R,
          class: 'tb-pier',
        }),
      );
    }
    svg.append(...harbor(px, py, port.res));
  }
  // where the robber starts; the real piece replaces it on the table
  if (desert && 'robber' in ART_ATLASES.core.frames) {
    const [cx, cy] = at(desert);
    svg.append(frame('core', 'robber', cx - 24, cy - 30, 48, 58));
  }
  return svg;
}

const PIPS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[2, 2]],
  2: [
    [1, 1],
    [3, 3],
  ],
  3: [
    [1, 1],
    [2, 2],
    [3, 3],
  ],
  4: [
    [1, 1],
    [3, 1],
    [1, 3],
    [3, 3],
  ],
  5: [
    [1, 1],
    [3, 1],
    [2, 2],
    [1, 3],
    [3, 3],
  ],
  6: [
    [1, 1],
    [3, 1],
    [1, 2],
    [3, 2],
    [1, 3],
    [3, 3],
  ],
};

const die = (n: number, cls: string): HTMLElement =>
  h(
    'span',
    { cls },
    ...(PIPS[n] ?? []).map(([col, row]) =>
      h('i', { style: { 'grid-column': String(col), 'grid-row': String(row) } }),
    ),
  );

/** The two number dice and, in the expansion, the event face. */
export function diceRow(d: Dice): HTMLElement {
  const red = d.event !== null;
  return h(
    'div',
    { cls: 'tb-faces', aria: t('table.rolled', { n: d.a + d.b }), attrs: { role: 'img' } },
    die(d.a, red ? 'die red' : 'die'),
    die(d.b, 'die'),
    d.event === null
      ? null
      : h(
          'span',
          { cls: `die omen ${d.event}` },
          d.event === 'sail'
            ? h('img', { attrs: { src: ART_IMAGES['longship'], alt: '' } })
            : h('b'),
        ),
  );
}

/** Stone discs of the painted sea as fractions of its size; spot 0 is where the longship waits. */
const SPOTS = [
  [0.105, 0.67],
  [0.171, 0.513],
  [0.276, 0.374],
  [0.406, 0.347],
  [0.505, 0.503],
  [0.609, 0.655],
  [0.733, 0.638],
  [0.813, 0.447],
] as const;

export function raiderTrack(position: number, label: string): HTMLElement {
  const [x, y] = SPOTS[Math.min(7, position)] as readonly [number, number];
  return h(
    'div',
    { cls: 'tb-raid', aria: label, attrs: { role: 'img' } },
    h('img', { cls: 'scene', attrs: { src: ART_IMAGES['track-scene'], alt: '' } }),
    h('img', {
      cls: 'ship',
      attrs: { src: ART_IMAGES['longship'], alt: '' },
      style: { left: `${x * 100}%`, top: `${y * 100}%` },
    }),
  );
}
