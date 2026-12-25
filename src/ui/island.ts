/**
 * An island drawn in SVG from plain data: the board of table mode and the picture on the menu. Units
 * are the board's own, 100 to a hex corner. Colours come from the theme through island.css.
 */
import type { HarborType } from '../engine';
import { ART_ATLASES, ART_IMAGES } from '../render/artManifest';
import { t } from './i18n';
import { s, sprite, type Atlas } from './svg';

import './island.css';

export interface Pt {
  readonly x: number;
  readonly y: number;
}
export interface IslandHex extends Pt {
  /** `sea` cells are drawn as thin outlines, so ships find their places. */
  readonly terrain:
    'forest' | 'hills' | 'pasture' | 'fields' | 'mountains' | 'desert' | 'gold' | 'sea';
  /** 0 when the hex has no number. */
  readonly token: number;
}
/** A harbor on the side from `a` to `b`; `x` and `y` are the middle of that side. */
export interface IslandHarbor extends Pt {
  readonly a: Pt;
  readonly b: Pt;
  readonly type: HarborType;
}
export interface IslandPieces {
  readonly roads: readonly { readonly a: Pt; readonly b: Pt; readonly seat: number }[];
  readonly buildings: readonly (Pt & {
    readonly kind: 'settlement' | 'city';
    readonly seat: number;
  })[];
  readonly knights: readonly (Pt & {
    readonly seat: number;
    readonly level: number;
    readonly active: boolean;
  })[];
  readonly robber?: Pt;
}
export interface Island {
  readonly svg: SVGElement;
  /** Lights the hexes with this number and darkens the others; 0 puts everything back. */
  light(total: number): void;
}

const R = 100;
const H = (R * Math.sqrt(3)) / 2;
const n1 = (v: number): string => v.toFixed(1);
const corners = (c: Pt, r: number): Pt[] =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3;
    return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) };
  });
const hexPath = (c: Pt, r: number): string =>
  `M${corners(c, r)
    .map((p) => `${n1(p.x)} ${n1(p.y)}`)
    .join('L')}Z`;

/** Slow waves that push a shoreline point about: the same point always moves the same way. */
const wave = (p: Pt, k: number): Pt => ({
  x: p.x + 5 * Math.sin(p.y * 0.052 + k) + 3 * Math.sin(p.x * 0.11 + p.y * 0.07 + 2 * k),
  y: p.y + 5 * Math.sin(p.x * 0.047 + 2.1 * k) + 3 * Math.sin(p.x * 0.09 - p.y * 0.12 + k),
});

/** The outline of the land as closed lines, one for each island. */
function shoreline(land: readonly Pt[]): Pt[][] {
  const key = (p: Pt) => `${Math.round(p.x / 10)},${Math.round(p.y / 10)}`;
  const next = new Map<string, { from: Pt; to: Pt }>();
  for (const h of land) {
    const c = corners(h, R);
    c.forEach((from, i) => {
      const to = c[(i + 1) % 6] as Pt;
      const over = { x: from.x + to.x - h.x, y: from.y + to.y - h.y };
      if (!land.some((o) => Math.hypot(o.x - over.x, o.y - over.y) < 20))
        next.set(key(from), { from, to });
    });
  }
  const loops: Pt[][] = [];
  while (next.size > 0) {
    const loop: Pt[] = [];
    let at = [...next.keys()][0];
    for (let e = at && next.get(at); at && e; e = next.get(at)) {
      next.delete(at);
      const { from, to } = e;
      for (let i = 0; i < 8; i++)
        loop.push({ x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 });
      at = key(to);
    }
    loops.push(loop);
  }
  return loops;
}

function coast(land: readonly Pt[]): SVGElement {
  const loops = shoreline(land);
  const line = (k: number) =>
    loops
      .map(
        (l) =>
          `M${l
            .map((p) => wave(p, k))
            .map((p) => `${n1(p.x)} ${n1(p.y)}`)
            .join('L')}Z`,
      )
      .join('');
  const shore = line(1);
  return s(
    'g',
    { class: 'coast' },
    // pale shallows in steps instead of a blur, so zooming stays cheap
    ...[250, 215, 180, 145, 112].map((w) =>
      s('path', { class: 'shelf', d: shore, 'stroke-width': w }),
    ),
    s('path', { class: 'foam', d: line(2.4) }),
    s('path', { class: 'shore', d: shore }),
    s('path', { class: 'beach', d: shore }),
  );
}

function tile(h: IslandHex): SVGElement {
  const box = { x: h.x - R * 0.985, y: h.y - H * 0.985, width: R * 1.97, height: H * 1.97 };
  if (h.terrain === 'gold')
    return s('image', { href: ART_IMAGES['tile-gold'], ...box, preserveAspectRatio: 'none' });
  return sprite('core', `tile.${h.terrain}`, { box });
}

/** The number disc: 6 and 8 are red. `underline` tells a 6 from a 9 for people sitting opposite. */
function token(h: IslandHex, disc: string, underline: boolean): SVGElement {
  const n = h.token;
  const pips = 6 - Math.abs(7 - n);
  return s(
    'g',
    { class: n === 6 || n === 8 ? 'token hot' : 'token' },
    s('ellipse', { class: 'cast', cx: h.x + 4, cy: h.y + 6, rx: 38, ry: 37 }),
    s('circle', { class: 'disc', cx: h.x, cy: h.y, r: 38, fill: `url(#${disc})` }),
    s('circle', { class: 'ring', cx: h.x, cy: h.y, r: 32.5 }),
    s('text', { x: h.x, y: h.y + 11 }, String(n)),
    ...(underline && (n === 6 || n === 9)
      ? [s('rect', { class: 'pip', x: h.x - 13, y: h.y + 13, width: 26, height: 3.4, rx: 1.5 })]
      : []),
    ...Array.from({ length: pips }, (_, i) =>
      s('circle', { class: 'pip', cx: h.x + (i - (pips - 1) / 2) * 9, cy: h.y + 24, r: 3.3 }),
    ),
  );
}

/** Where the sign of a harbor stands: off its side, away from the land. */
function signAt(h: IslandHarbor, land: readonly Pt[]): Pt {
  const len = Math.hypot(h.b.x - h.a.x, h.b.y - h.a.y);
  const [nx, ny] = [(h.b.y - h.a.y) / len, -(h.b.x - h.a.x) / len];
  const onLand = land.some((o) => Math.hypot(o.x - h.x - nx * H, o.y - h.y - ny * H) < 20);
  const k = onLand ? -62 : 62;
  return { x: h.x + nx * k, y: h.y + ny * k };
}

function harbor(h: IslandHarbor, p: Pt): SVGElement {
  const g = s('g', { class: 'harbor' });
  for (const v of [h.a, h.b]) {
    const d = `M${n1(v.x)} ${n1(v.y)}L${n1(p.x + (v.x - h.x) * 0.3)} ${n1(p.y + (v.y - h.y) * 0.3)}`;
    g.append(s('path', { class: 'pier-ink', d }), s('path', { class: 'pier', d }));
  }
  const plate = s(
    'g',
    { class: 'plate' },
    s('circle', { class: 'cast', cx: p.x + 4, cy: p.y + 6, r: 39 }),
    s('circle', { class: 'sign', cx: p.x, cy: p.y, r: 39 }),
  );
  if (h.type === 'generic')
    plate.append(s('text', { class: 'ratio big', x: p.x, y: p.y + 10 }, t('table.ratio3')));
  else
    plate.append(
      s('image', {
        href: ART_IMAGES[`icon-${h.type}`],
        x: p.x - 19,
        y: p.y - 34,
        width: 38,
        height: 38,
      }),
      s('text', { class: 'ratio', x: p.x, y: p.y + 27 }, t('table.ratio2')),
    );
  g.append(plate);
  return g;
}

/** A painted piece standing on a point, `k` times its size on the board. */
function standing(atlas: Atlas, id: string, x: number, y: number, k: number): SVGElement {
  const f = (
    ART_ATLASES[atlas].frames as Readonly<
      Record<string, { w: number; h: number; ax: number; ay: number; scale: number }>
    >
  )[id];
  const [width, height] = [(f?.w ?? 1) * (f?.scale ?? 1) * k, (f?.h ?? 1) * (f?.scale ?? 1) * k];
  return sprite(atlas, id, {
    box: { x: x - (f?.ax ?? 0) * width, y: y - (f?.ay ?? 0) * height, width, height },
  });
}

function pieces(p: IslandPieces): SVGElement[] {
  const roads = p.roads.map((r) => {
    const [dx, dy] = [(r.b.x - r.a.x) * 0.17, (r.b.y - r.a.y) * 0.17];
    const d = `M${n1(r.a.x + dx)} ${n1(r.a.y + dy)}L${n1(r.b.x - dx)} ${n1(r.b.y - dy)}`;
    return s(
      'g',
      { style: `--c:var(--seat-${r.seat});--l:var(--seat-${r.seat}-l)` },
      s('path', { class: 'road-cast', d, transform: 'translate(3 6)' }),
      s('path', { class: 'road-ink', d }),
      s('path', { class: 'road', d }),
      s('path', { class: 'road-hi', d, transform: 'translate(0 -4)' }),
    );
  });
  const up = [
    ...p.buildings.map((b) => ({
      y: b.y,
      el: standing('core', `${b.kind}.${b.seat}`, b.x, b.y, 0.95),
    })),
    ...p.knights.map((k) => ({
      y: k.y,
      el: standing(
        'expansion',
        `knight.${k.seat}.${k.level}${k.active ? '' : '.off'}`,
        k.x,
        k.y,
        0.92,
      ),
    })),
    ...(p.robber
      ? [
          {
            y: p.robber.y + 20,
            el: standing('core', 'robber', p.robber.x - 34, p.robber.y + 28, 0.9),
          },
        ]
      : []),
  ];
  return [...roads, ...up.sort((a, b) => a.y - b.y).map((x) => x.el)];
}

let count = 0;

export function island(
  d: { readonly hexes: readonly IslandHex[]; readonly harbors: readonly IslandHarbor[] },
  o: {
    /** Accessible name; a picture without one is decoration. */
    readonly label?: string;
    readonly underline?: boolean;
    readonly pieces?: IslandPieces;
  } = {},
): Island {
  const land = d.hexes.filter((h) => h.terrain !== 'sea');
  const sea = d.hexes.filter((h) => h.terrain === 'sea');
  const signs = d.harbors.map((h) => ({ h, at: signAt(h, land) }));
  // room for the beach around the land and for the signs of the harbors
  const xs = [
    ...d.hexes.flatMap((h) => [h.x - R - 24, h.x + R + 24]),
    ...signs.flatMap(({ at }) => [at.x - 44, at.x + 44]),
  ];
  const ys = [
    ...d.hexes.flatMap((h) => [h.y - H - 24, h.y + H + 24]),
    ...signs.flatMap(({ at }) => [at.y - 44, at.y + 46]),
  ];
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [x1, y1] = [Math.max(...xs), Math.max(...ys)];
  const disc = `disc-${count++}`;
  // the middle of the land is laid first (0), its edge last (1); see `.opening` in motion.css
  const far = (h: Pt) => Math.hypot(h.x - (x0 + x1) / 2, h.y - (y0 + y1) / 2);
  const order = [...land].sort((a, b) => far(a) - far(b));
  const rank = (h: IslandHex) =>
    `--i:${(order.indexOf(h) / Math.max(1, land.length - 1)).toFixed(3)}`;
  const dims = new Map<IslandHex, SVGElement>();
  const glows = new Map<IslandHex, SVGElement>();
  const discs = new Map<IslandHex, SVGElement>();
  const tiles = land.map((h) => {
    const dim = s('path', { class: 'dim', d: hexPath(h, R * 0.985) });
    dims.set(h, dim);
    return s('g', { class: 'tile', style: rank(h) }, tile(h));
  });
  // each fades as one: a fade per tile would paint the whole map again for every frame
  const shade = s('g', { class: 'dims' }, ...dims.values());
  const rims = land
    .filter((h) => h.token > 0)
    .map((h) => {
      const rim = hexPath(h, R * 0.93);
      const g = s(
        'g',
        { class: 'glow' },
        s('path', { class: 'lit-halo', d: hexPath(h, R * 0.95) }),
        s('path', { class: 'lit-ink', d: rim }),
        s('path', { class: 'lit', d: rim }),
      );
      glows.set(h, g);
      return g;
    });
  const shine = s('g', { class: 'glows' }, ...rims);
  const svg = s(
    'svg',
    {
      class: 'island',
      viewBox: [x0, y0, x1 - x0, y1 - y0].map(n1).join(' '),
      ...(o.label ? { role: 'img', 'aria-label': o.label } : { 'aria-hidden': 'true' }),
    },
    s(
      'defs',
      {},
      s(
        'radialGradient',
        { id: disc, cx: 0.36, cy: 0.3, r: 0.8 },
        s('stop', { offset: 0, class: 'disc-hi' }),
        s('stop', { offset: 0.65, class: 'disc-mid' }),
        s('stop', { offset: 1, class: 'disc-lo' }),
      ),
    ),
    ...(sea.length > 0
      ? [s('path', { class: 'sea-cell', d: sea.map((h) => hexPath(h, R * 0.99)).join('') })]
      : []),
    coast(land),
    ...tiles,
    shade,
    s('path', { class: 'hex-edge', d: land.map((h) => hexPath(h, R * 0.985)).join('') }),
    ...signs.map(({ h, at }) => harbor(h, at)),
    shine,
    ...land
      .filter((h) => h.token > 0)
      .map((h) => {
        const g = token(h, disc, o.underline ?? false);
        g.setAttribute('style', rank(h));
        discs.set(h, g);
        return g;
      }),
    ...(o.pieces ? pieces(o.pieces) : []),
  );
  return {
    svg,
    light(total) {
      const on = total > 0;
      for (const layer of [shade, shine]) layer.classList.toggle('on', on);
      for (const h of land) {
        const won = on && h.token === total;
        discs.get(h)?.classList.toggle('on', won);
        // going out, the layers fade with what they last showed
        if (!on) continue;
        dims.get(h)?.classList.toggle('on', !won);
        glows.get(h)?.classList.toggle('on', won);
      }
    },
  };
}
