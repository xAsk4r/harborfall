// One SVG board for both directions. It draws from plain data; every colour is a CSS variable, so
// a direction restyles it from its tokens file.
import { ART_ATLASES, ART_IMAGES } from '../../../src/render/artManifest';
import { t } from '../../../src/ui/i18n';

type Pt = { readonly x: number; readonly y: number };
export interface BoardData {
  readonly hexes: readonly (Pt & { terrain: string; token: number })[];
  readonly harbors: readonly (Pt & { a: Pt; b: Pt; type: string })[];
  readonly robber?: Pt | undefined;
  readonly roads?: readonly { a: Pt; b: Pt; seat: number }[];
  readonly buildings?: readonly (Pt & {
    kind: string;
    seat: number;
    wall: boolean;
    capital: string | null;
  })[];
  readonly knights?: readonly (Pt & { seat: number; level: number; active: boolean })[];
  /** Total just rolled: those hexes light up and the others step back. */
  readonly rolled?: number;
  /** Places the pressed tile may build on. */
  readonly spots?: readonly Pt[];
  readonly links?: readonly { a: Pt; b: Pt }[];
}
type Atlas = keyof typeof ART_ATLASES;
const SIZE: Readonly<Record<Atlas, readonly [number, number]>> = {
  core: [972, 836],
  expansion: [1002, 569],
  sea: [947, 742],
};
interface Frame {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly ax: number;
  readonly ay: number;
  readonly scale: number;
}
const frameOf = (atlas: Atlas, id: string): Frame =>
  (ART_ATLASES[atlas].frames as Readonly<Record<string, Frame>>)[id] as Frame;

/** A painted sprite standing on (x, y), `k` times its size on the board. */
export function sprite(atlas: Atlas, id: string, x: number, y: number, k = 1): string {
  const f = frameOf(atlas, id);
  const [w, h] = [f.w * f.scale * k, f.h * f.scale * k];
  const [W, H] = SIZE[atlas];
  return `<svg x="${x - f.ax * w}" y="${y - f.ay * h}" width="${w}" height="${h}" viewBox="${f.x} ${f.y} ${f.w} ${f.h}"><image href="${ART_ATLASES[atlas].url}" width="${W}" height="${H}"/></svg>`;
}
/** The same sprite as a stand-alone picture for buttons and panels. */
export function picture(atlas: Atlas, id: string, cls = 'pic'): string {
  const f = frameOf(atlas, id);
  const [W, H] = SIZE[atlas];
  return `<svg class="${cls}" viewBox="${f.x} ${f.y} ${f.w} ${f.h}" aria-hidden="true"><image href="${ART_ATLASES[atlas].url}" width="${W}" height="${H}"/></svg>`;
}

const R = 100;
const hexPath = (c: Pt, r: number): string =>
  `M${Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3;
    return `${(c.x + r * Math.cos(a)).toFixed(1)} ${(c.y + r * Math.sin(a)).toFixed(1)}`;
  }).join('L')}Z`;

/** `underline`: on a table a 6 read from the far side is a 9, so both carry a bar. */
function token(c: Pt, n: number, underline: boolean): string {
  const hot = n === 6 || n === 8;
  const pips = 6 - Math.abs(7 - n);
  const dots = Array.from(
    { length: pips },
    (_, i) => `<circle cx="${c.x + (i - (pips - 1) / 2) * 9}" cy="${c.y + 24}" r="3.3"/>`,
  ).join('');
  const bar =
    underline && (n === 6 || n === 9)
      ? `<rect x="${c.x - 13}" y="${c.y + 13}" width="26" height="3.4" rx="1.5"/>`
      : '';
  return `<g class="token${hot ? ' hot' : ''}"><ellipse class="cast" cx="${c.x + 4}" cy="${c.y + 6}" rx="38" ry="37"/><circle class="disc" cx="${c.x}" cy="${c.y}" r="38"/><circle class="ring" cx="${c.x}" cy="${c.y}" r="32.5"/><text x="${c.x}" y="${c.y + 11}">${n}</text>${bar}${dots}</g>`;
}

function harbor(h: BoardData['harbors'][number]): string {
  const len = Math.hypot(h.b.x - h.a.x, h.b.y - h.a.y);
  let [nx, ny] = [(h.b.y - h.a.y) / len, -(h.b.x - h.a.x) / len];
  if (nx * h.x + ny * h.y < 0) [nx, ny] = [-nx, -ny];
  const p = { x: h.x + nx * 62, y: h.y + ny * 62 };
  const pier = [h.a, h.b]
    .map((v) => {
      const end = { x: p.x + (v.x - h.x) * 0.3, y: p.y + (v.y - h.y) * 0.3 };
      return `<path class="pier-ink" d="M${v.x} ${v.y}L${end.x} ${end.y}"/><path class="pier" d="M${v.x} ${v.y}L${end.x} ${end.y}"/>`;
    })
    .join('');
  const any = h.type === 'generic';
  const sign = any
    ? `<text class="ratio big" x="${p.x}" y="${p.y + 10}">${t('table.ratio3')}</text>`
    : `<image href="${ART_IMAGES[`icon-${h.type}` as 'icon-wood']}" x="${p.x - 19}" y="${p.y - 34}" width="38" height="38"/><text class="ratio" x="${p.x}" y="${p.y + 27}">${t('table.ratio2')}</text>`;
  return `<g class="harbor">${pier}<g class="plate" style="transform-origin:${p.x}px ${p.y}px"><circle class="cast" cx="${p.x + 4}" cy="${p.y + 6}" r="39"/><circle class="sign" cx="${p.x}" cy="${p.y}" r="39"/>${sign}</g></g>`;
}

/** Seats five and six have no paintings yet: another seat's piece, recoloured by a filter. */
const LENT: Readonly<Record<number, number>> = { 4: 0, 5: 1 };
function piece(atlas: Atlas, kind: string, seat: number, rest: string, p: Pt, k: number): string {
  const lent = LENT[seat];
  const art = sprite(atlas, `${kind}.${lent ?? seat}${rest}`, p.x, p.y, k);
  return lent === undefined ? art : `<g class="lent-${seat}">${art}</g>`;
}
/** A low ring of stone around the foot of a walled city. */
const wall = (p: Pt): string =>
  `<path class="rampart" d="M${p.x - 50} ${p.y - 6}v16q50 26 100 0v-16l-9 5v-7h-11v11q-7 2-13 2v-8h-12v9h-10v-9h-12v8q-7 0-13-2v-11h-11v7z"/>`;

const RING = { commerce: 'coins', council: 'shield', academy: 'gear' } as const;

export function boardSvg(
  d: BoardData,
  o: { underline?: boolean; label: string; box?: string },
): string {
  const coast = d.hexes.map((h) => hexPath(h, R)).join('');
  const lit = (n: number) => d.rolled !== undefined && n === d.rolled;
  const tiles = d.hexes
    .map((h) => {
      const f = sprite('core', `tile.${h.terrain}`, h.x, h.y, 0.985);
      return d.rolled !== undefined && !lit(h.token)
        ? `${f}<path class="dim" d="${hexPath(h, R * 0.985)}"/>`
        : f;
    })
    .join('');
  const glow = d.hexes
    .filter((h) => lit(h.token))
    .map(
      (h) =>
        `<path class="lit-halo" d="${hexPath(h, R * 0.95)}"/><path class="lit-ink" d="${hexPath(h, R * 0.93)}"/><path class="lit" d="${hexPath(h, R * 0.93)}"/>`,
    )
    .join('');
  const roads = (d.roads ?? [])
    .map((r) => {
      const [dx, dy] = [(r.b.x - r.a.x) * 0.17, (r.b.y - r.a.y) * 0.17];
      const line = `M${r.a.x + dx} ${r.a.y + dy}L${r.b.x - dx} ${r.b.y - dy}`;
      return `<g style="--c:var(--seat-${r.seat});--l:var(--seat-${r.seat}-l)"><path class="road-cast" d="${line}" transform="translate(3 6)"/><path class="road-ink" d="${line}"/><path class="road" d="${line}"/><path class="road-hi" d="${line}" transform="translate(0 -4)"/></g>`;
    })
    .join('');
  const standing = [
    ...(d.buildings ?? []).map((b) => ({
      y: b.y,
      svg:
        piece('core', b.kind, b.seat, '', b, 0.95) +
        (b.wall ? wall(b) : '') +
        (b.capital === null
          ? ''
          : `<circle class="capital" cx="${b.x + 34}" cy="${b.y - 52}" r="19"/><image href="${art(`track-${RING[b.capital as 'academy']}`)}" x="${b.x + 18}" y="${b.y - 68}" width="32" height="32" clip-path="circle(15px)"/>`),
    })),
    ...(d.knights ?? []).map((k) => ({
      y: k.y,
      svg: piece('expansion', 'knight', k.seat, `.${k.level}${k.active ? '' : '.off'}`, k, 0.92),
    })),
    ...(d.robber
      ? [
          {
            y: d.robber.y + 20,
            svg: sprite('core', 'robber', d.robber.x - 34, d.robber.y + 28, 0.9),
          },
        ]
      : []),
  ]
    .sort((a, b) => a.y - b.y)
    .map((x) => x.svg)
    .join('');
  return `<svg class="board" viewBox="${o.box ?? '-540 -540 1080 1080'}" role="img" aria-label="${o.label}">
<defs>
<filter id="rough" filterUnits="userSpaceOnUse" x="-800" y="-800" width="1600" height="1600"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="15"/></filter>
<filter id="soft" filterUnits="userSpaceOnUse" x="-800" y="-800" width="1600" height="1600"><feGaussianBlur stdDeviation="17"/></filter>
<filter id="violet" color-interpolation-filters="sRGB"><feColorMatrix in="SourceGraphic" result="tint" values=".5 0 .45 0 0  .25 .6 0 0 -.06  0 0 1 0 0  0 0 0 1 0"/><feColorMatrix in="SourceGraphic" result="blue" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -7 0 7 0 -.2"/><feComposite in="tint" in2="blue" operator="in" result="part"/><feComposite in="part" in2="SourceAlpha" operator="in" result="cut"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="cut"/></feMerge></filter>
<radialGradient id="disc" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="var(--disc-hi)"/><stop offset=".65" stop-color="var(--disc)"/><stop offset="1" stop-color="var(--disc-lo)"/></radialGradient>
</defs>
<g class="coast">
<path class="shelf" d="${coast}" filter="url(#soft)"/>
<g filter="url(#rough)">${[7, 6, 5, 4, 3, 2, 1].map((i) => `<path class="w${i}" d="${coast}"/>`).join('')}<path class="foam" d="${coast}"/><path class="shore" d="${coast}"/><path class="beach" d="${coast}"/></g>
</g>
${tiles}
<g id="island">${d.hexes.map((h) => `<path class="edge" d="${hexPath(h, R * 0.985)}"/>`).join('')}${d.harbors.map(harbor).join('')}</g>
${glow}
${d.hexes
  .filter((h) => h.token > 0)
  .map((h) => token(h, h.token, o.underline ?? false))
  .join('')}
${roads}${(d.links ?? [])
    .map((l) => {
      const [dx, dy] = [(l.b.x - l.a.x) * 0.2, (l.b.y - l.a.y) * 0.2];
      return `<path class="spot-road" d="M${l.a.x + dx} ${l.a.y + dy}L${l.b.x - dx} ${l.b.y - dy}"/>`;
    })
    .join(
      '',
    )}${standing}${(d.spots ?? []).map((p) => `<circle class="spot-ink" cx="${p.x}" cy="${p.y}" r="21"/><circle class="spot" cx="${p.x}" cy="${p.y}" r="17"/>`).join('')}
</svg>`;
}

/** Prototype materials cut or grown by docs/design/tools/kit.ts. */
const KIT = import.meta.glob<string>('./art/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
export const art = (name: string): string => KIT[`./art/${name}.webp`] ?? '';

/** Table mode keeps hex centres in hex widths on pointy rows; both modes share one board here. */
export function fromTable(b: {
  hexes: readonly { x: number; y: number; terrain: string; token: number }[];
  harbors: readonly { x: number; y: number; side: number; res: string | null }[];
}): BoardData {
  const K = 100 * Math.sqrt(3);
  const NAME: Readonly<Record<string, string>> = {
    wood: 'forest',
    brick: 'hills',
    wool: 'pasture',
    grain: 'fields',
    ore: 'mountains',
  };
  const at = (h: Pt) => ({ x: h.y * K, y: h.x * K });
  const hexes = b.hexes.map((h) => ({
    ...at(h),
    terrain: NAME[h.terrain] ?? h.terrain,
    token: h.token,
  }));
  return {
    hexes,
    harbors: b.harbors.map((p) => {
      const c = at(p);
      const a = (p.side * Math.PI) / 3;
      const corner = (turn: number) => ({
        x: c.x + Math.sin(a + (turn * Math.PI) / 6) * R,
        y: c.y + Math.cos(a + (turn * Math.PI) / 6) * R,
      });
      const [v, w] = [corner(-1), corner(1)];
      return { x: (v.x + w.x) / 2, y: (v.y + w.y) / 2, a: v, b: w, type: p.res ?? 'generic' };
    }),
  };
}
