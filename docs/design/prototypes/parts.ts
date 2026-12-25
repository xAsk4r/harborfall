// The components both modes share. Each returns markup with class names only: no colours, no sizes.
import type { BoonId, Track } from '../../../src/engine';
import { BOONS } from '../../../src/engine';
import { ART_IMAGES } from '../../../src/render/artManifest';
import { boonName, boonText, cardName, t, trackName } from '../../../src/ui/i18n';
import { art, picture } from './board';

/** Interface icons: 24-unit grid, one ink weight, round joins. They replace the Unicode glyphs. */
const ICONS = {
  cards:
    '<rect x="8.5" y="3.5" width="11" height="15" rx="1.6"/><path d="M8.5 6 5 7.2a1.6 1.6 0 0 0-1 2l3.3 10a1.6 1.6 0 0 0 2 1l5-1.7"/>',
  boon: '<path d="M7 4h11v13a3 3 0 0 0 3 3H9a3 3 0 0 1-3-3V6.5A2.5 2.5 0 0 0 3.5 4H7M9.5 8.5h5M9.5 12.5h5"/>',
  shield:
    '<path d="M12 3c2.5 1.7 5 2.5 8 2.5 0 7-1.5 12-8 15.5-6.5-3.5-8-8.5-8-15.5C7 5.5 9.5 4.7 12 3zM12 3v18"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/><circle cx="12" cy="12" r="6.6"/>',
  help: '<path d="M8 9a4 4 0 1 1 5.8 3.6c-1.2.6-1.8 1.4-1.8 2.9M12 19.5v.1"/>',
  log: '<path d="M4 5.5C7 4 10 4 12 6c2-2 5-2 8-.5V19c-3-1.5-6-1.5-8 .5-2-2-5-2-8-.5zM12 6v13.5"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  home: '<path d="M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-5.5h4V20"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  crown: '<path d="M4 18h16l1-10-5 4-4-7-4 7-5-4z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  pen: '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14.5 6l3.5 3.5"/>',
  hammer: '<path d="M4 8.5C6 5 9 4 13 4v3.5h3l3 2-2.5 3-3-2H13v0M10.5 7.5 13 10v10.5h-3V10z"/>',
  sword:
    '<path d="M19.5 4.5 9 15M19.5 4.5l-.6 4L10.5 17 7 13.5 15.5 5.1zM5.5 12 12 18.5M8 16l-4 4"/>',
  bridge:
    '<path d="M2.5 9h19M2.5 9v10M21.5 9v10M6 19v-3a6 6 0 0 1 12 0v3M8 9V5.5M16 9V5.5M12 9V5.5"/>',
  book: '<path d="M6 3.5h12.5v17H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM4 18.5a2 2 0 0 1 2-2h12.5M9 8h6M9 11.5h4"/>',
  undo: '<path d="M8.5 5 4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-4"/>',
  ship: '<path d="M3 15h18l-3 5H6zM12 15V3M12 4c4 1.5 6 4.5 6 8h-6M10 7c-2 1.3-3.5 3-4 5h4"/>',
} as const;
export type Icon = keyof typeof ICONS;
export const icon = (id: Icon): string =>
  `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>`;

/** Six seat identities: a colour, a cloth pattern and an emblem, the same in both modes. */
export const EMBLEMS = [
  '<circle cx="20" cy="20" r="8"/>',
  '<path d="M20 11 29.5 27.5h-19z"/>',
  '<path d="M12.5 12.5h15v15h-15z"/>',
  '<path d="M20 9.5 30.5 20 20 30.5 9.5 20z"/>',
  '<path d="m20 9 3.2 7.3 7.9.8-5.9 5.3 1.7 7.8-6.9-4-6.9 4 1.7-7.8-5.9-5.3 7.9-.8z"/>',
  '<path d="M9.5 17.5 20 10.5l10.5 7v5L20 15.5l-10.5 7zM9.5 26 20 19l10.5 7v4.5L20 24l-10.5 6.5z"/>',
];
const CLOTH = [
  '',
  '<path d="M-6 26 26-6M2 34 34 2M10 42 42 10M18 50 50 18"/>',
  '<path stroke-dasharray=".1 7.5" stroke-linecap="round" stroke-width="3" d="M4 5h40M0 12.5h40M4 20h40M0 27.5h40M4 35h40"/>',
  '<path d="M-4 24 24-4M4 36 36 4M16 44 44 16M16-4l28 28M4 4l32 32M-4 16l28 28"/>',
  '<path d="m0 10 10-6 10 6 10-6 10 6M0 22l10-6 10 6 10-6 10 6M0 34l10-6 10 6 10-6 10 6"/>',
  '<path d="M0 8h40M0 16h40M0 24h40M0 32h40"/>',
];
export const seal = (seat: number): string =>
  `<svg class="seal" viewBox="0 0 40 40" style="--c:var(--seat-${seat});--l:var(--seat-${seat}-l);--d:var(--seat-${seat}-d)" aria-hidden="true"><clipPath id="s${seat}"><circle cx="20" cy="20" r="17"/></clipPath><circle class="seal-disc" cx="20" cy="20" r="17"/><g class="seal-cloth" clip-path="url(#s${seat})">${CLOTH[seat] ?? ''}</g><circle class="seal-rim" cx="20" cy="20" r="17.5"/><g class="seal-mark">${EMBLEMS[seat] ?? ''}</g></svg>`;

const COM: Readonly<Record<Track, string>> = {
  commerce: 'fabric',
  council: 'ingot',
  academy: 'scroll',
};
export const goods = (id: string): string =>
  `<img class="goods" src="${ART_IMAGES[`icon-${id}` as 'icon-wood']}" alt="">`;

/** A price in goods icons. What the player lacks is drawn hollow, so "why not" is visible. */
export function price(
  need: Readonly<Record<string, number>>,
  have?: Readonly<Record<string, number>>,
): string {
  const all = Object.entries(need)
    .map(([id, n]) => {
      const lack = have ? Math.max(0, n - (have[id] ?? 0)) : 0;
      return `<span class="need${lack ? ' lack' : ''}">${n > 1 ? `<b>${n}</b>` : ''}${goods(id)}</span>`;
    })
    .join('');
  return `<span class="price">${all}</span>`;
}

export const stat = (i: Icon, n: number | string, label: string): string =>
  `<span class="stat" title="${label}">${icon(i)}<b>${n}</b></span>`;

export const levels = (n: number, track: Track): string =>
  `<span class="levels ${track}" aria-label="${t('x.level', { n })}">${[1, 2, 3, 4, 5]
    .map((i) => `<i class="${i <= n ? 'on' : ''}${i === 4 ? ' cap' : ''}"></i>`)
    .join('')}</span>`;

// ---------- cards: faces are styled in <direction>/cards.css only ----------
export const goodsCard = (id: string, n: number): string =>
  `<div class="card goods-card ${id}" role="img" aria-label="${t('hud.cardAria', { n, res: cardName(id as 'wood') })}"><span class="face">${goods(id)}</span><b class="count">${n}</b><span class="name">${cardName(id as 'wood')}</span></div>`;

/** Which painted emblem a progress card carries; new art drops in here. */
const PICTURE: Readonly<Partial<Record<BoonId, string>>> = {
  canal_works: 'track-globe',
  envoy: 'track-crown',
  trade_winds: 'track-scales',
};
const FALLBACK: Readonly<Record<Track, string>> = {
  commerce: 'track-coins',
  council: 'track-shield',
  academy: 'track-gear',
};
const deck = (id: BoonId): Track => BOONS.find((b) => b.id === id)?.deck ?? 'commerce';

export const boonCard = (id: BoonId, foot = ''): string => {
  const d = deck(id);
  return `<article class="card boon-card ${d}"><span class="face"><img src="${art(PICTURE[id] ?? FALLBACK[d])}" alt=""></span><h3 class="name">${boonName(id)}</h3><p class="text">${boonText(id)}</p>${foot}</article>`;
};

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
export const die = (n: number, red = false): string =>
  `<svg class="die${red ? ' red' : ''}" viewBox="0 0 48 48" aria-hidden="true"><rect class="die-side" x="3" y="6" width="42" height="40" rx="9"/><rect class="die-top" x="3" y="2.5" width="42" height="40" rx="9"/>${(PIPS[n] ?? []).map(([x, y]) => `<circle class="die-pip" cx="${x * 12}" cy="${y * 11 + 0.5}" r="4.2"/>`).join('')}</svg>`;
/** The event die: the raiders' ship, or the gate of one city track. */
export const eventDie = (face: Track | 'sail' = 'sail'): string =>
  `<span class="die event"><svg viewBox="0 0 48 48" aria-hidden="true"><rect class="die-side" x="3" y="6" width="42" height="40" rx="9"/><rect class="die-top" x="3" y="2.5" width="42" height="40" rx="9"/>${face === 'sail' ? '' : `<path class="gate ${face}" d="M13 36V22a11 11 0 0 1 22 0v14h-6V23a5 5 0 0 0-10 0v13z"/>`}</svg>${face === 'sail' ? `<img src="${ART_IMAGES.longship}" alt="">` : ''}</span>`;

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
/** The painted sea road of the raiders, with the painted longship on its disc. */
export const raidScene = (pos: number): string => {
  const [x, y] = SPOTS[Math.min(7, pos)] ?? SPOTS[0];
  return `<div class="scene"><img src="${ART_IMAGES['track-scene']}" alt=""><img class="longship" src="${ART_IMAGES.longship}" alt="" style="left:${x * 100}%;top:${y * 100}%"></div>`;
};
export const raidSteps = (pos: number): string =>
  `<span class="steps" aria-hidden="true">${[1, 2, 3, 4, 5, 6, 7].map((i) => `<i class="${i < pos ? 'past' : i === pos ? 'now' : ''}">${i === pos ? `<img src="${ART_IMAGES.longship}" alt="">` : ''}</i>`).join('')}</span>`;

export const button = (cls: string, label: string, inner = '', extra = ''): string =>
  `<button type="button" class="btn ${cls}" ${extra}>${inner}<span>${label}</span></button>`;
export const iconButton = (i: Icon, label: string): string =>
  `<button type="button" class="btn icon-btn" aria-label="${label}" title="${label}">${icon(i)}</button>`;

export interface Build {
  readonly id: string;
  readonly label: string;
  readonly pic: string;
  readonly need: Readonly<Record<string, number>>;
}
export const BUILDS: readonly Build[] = [
  {
    id: 'road',
    label: t('hud.costsRoad'),
    pic: `<img class="pic" src="${art('cut-beam-blue')}" alt="">`,
    need: { wood: 1, brick: 1 },
  },
  {
    id: 'settlement',
    label: t('hud.settlement'),
    pic: picture('core', 'settlement.0'),
    need: { wood: 1, brick: 1, wool: 1, grain: 1 },
  },
  { id: 'city', label: t('hud.city'), pic: picture('core', 'city.0'), need: { grain: 2, ore: 3 } },
  {
    id: 'knights',
    label: t('x.knights'),
    pic: picture('expansion', 'knight.0.1'),
    need: { wool: 1, ore: 1 },
  },
  {
    id: 'rampart',
    label: t('x.rampart'),
    pic: '<svg class="pic wall" viewBox="0 0 60 44" aria-hidden="true"><path d="M5 40V13h8v6h7v-6h8v6h7v-6h8v6h7v-6h6v27z"/><path class="line" d="M5 26h51M5 33h51M14 26v7M26 26v7M38 26v7M50 26v7M20 33v7M32 33v7M44 33v7"/></svg>',
    need: { brick: 2 },
  },
  {
    id: 'trade',
    label: t('hud.trade'),
    pic: `<img class="pic" src="${art('cut-crates')}" alt="">`,
    need: {},
  },
];
export const buildTile = (b: Build, have: Readonly<Record<string, number>>): string => {
  const ok = Object.entries(b.need).every(([id, n]) => (have[id] ?? 0) >= n);
  return `<button type="button" class="btn build-tile" ${ok ? '' : 'aria-disabled="true"'}><span class="pic-box">${b.pic}</span><span class="label">${b.label}</span>${price(b.need, have)}</button>`;
};

export const trackPic = (k: Track): string =>
  `<span class="track-pic ${k}"><img src="${art(FALLBACK[k])}" alt=""></span>`;
export const trackRow = (k: Track, level: number, cost: number, have: number): string =>
  `<div class="track ${k}">${trackPic(k)}<b class="track-name">${trackName(k)}</b>${levels(level, k)}<button type="button" class="btn small improve" ${have >= cost ? '' : 'aria-disabled="true"'} aria-label="${t('x.improveAria', { track: trackName(k), cost, com: cardName(COM[k] as 'fabric') })}"><span>${t('x.improve')}</span>${price({ [COM[k]]: cost }, { [COM[k]]: have })}</button></div>`;
