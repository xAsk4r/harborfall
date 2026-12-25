/**
 * The pieces both modes are built from. Each returns elements with class names only: colours and
 * materials are in parts.css, and where a piece sits is the business of the screen.
 */
import {
  COMMODITIES,
  RESOURCES,
  TRACK_COMMODITY,
  type Card,
  type Commodity,
  type Resource,
  type Track,
} from '../engine';
import { ART_IMAGES } from '../render/artManifest';
import { DEFAULT_THEME, EMBLEMS } from '../render/theme';
import { h } from './dom';
import { cardName, t } from './i18n';
import { icon, type IconId } from './icons';
import { MS } from './motion';
import { drawing } from './svg';

import './parts.css';

export { icon, type IconId } from './icons';

// ---------- buttons ----------
/** A round of the same button: an icon with its name for people who cannot see the icon. */
export function iconButton(
  id: IconId,
  label: string,
  onClick: () => void,
  opts: { readonly cls?: string; readonly attrs?: Readonly<Record<string, string>> } = {},
): HTMLButtonElement {
  return h(
    'button',
    {
      cls: `btn icon-btn ${opts.cls ?? ''}`.trim(),
      aria: label,
      attrs: { type: 'button', title: label, ...opts.attrs },
      on: { click: onClick },
    },
    icon(id),
  );
}

/** A button with an icon in front of its words. */
export function labelled(id: IconId, b: HTMLButtonElement): HTMLButtonElement {
  b.prepend(icon(id));
  return b;
}

/**
 * Greys an action out without killing it: it keeps its place in the tab order, its tooltip says why
 * it is off, and `guarded` says the same when it is pressed.
 */
export function explain(b: HTMLElement, why: string | null): void {
  if (why === null) {
    if (b.hasAttribute('aria-disabled')) b.title = b.dataset['tip'] ?? '';
    b.removeAttribute('aria-disabled');
  } else {
    if (!b.hasAttribute('aria-disabled')) b.dataset['tip'] = b.title;
    b.setAttribute('aria-disabled', 'true');
    b.title = why;
  }
}

/** Runs `run` unless the button is explained away; then `say` gets the reason. */
export const guarded =
  (run: () => void, say: (why: string) => void) =>
  (e: Event): void => {
    const b = e.currentTarget as HTMLElement;
    if (b.getAttribute('aria-disabled') === 'true') {
      if (b.title) say(b.title);
    } else run();
  };

// ---------- players ----------
/** Drawn inside a 40-unit disc: emblem and cloth say the seat without its colour. */
const CLOTH = {
  plain: '',
  stripes: '<path d="M-6 26 26-6M2 34 34 2M10 42 42 10M18 50 50 18"/>',
  dots: '<path stroke-dasharray=".1 7.5" stroke-linecap="round" stroke-width="3" d="M4 5h40M0 12.5h40M4 20h40M0 27.5h40M4 35h40"/>',
  hatch: '<path d="M-4 24 24-4M4 36 36 4M16 44 44 16M16-4l28 28M4 4l32 32M-4 16l28 28"/>',
  waves: '<path d="m0 10 10-6 10 6 10-6 10 6M0 22l10-6 10 6 10-6 10 6M0 34l10-6 10 6 10-6 10 6"/>',
  bands: '<path d="M0 8h40M0 16h40M0 24h40M0 32h40"/>',
} as const;

let seals = 0;
/** The badge of one of the six seats. */
export function seal(seat: number): SVGElement {
  const look = DEFAULT_THEME.players[seat % DEFAULT_THEME.players.length];
  const clip = `seal-${seals++}`;
  const el = drawing(
    'seal',
    '0 0 40 40',
    `<clipPath id="${clip}"><circle cx="20" cy="20" r="17"/></clipPath><circle class="seal-disc" cx="20" cy="20" r="17"/><g class="seal-cloth" clip-path="url(#${clip})">${CLOTH[look?.pattern ?? 'plain']}</g><circle class="seal-rim" cx="20" cy="20" r="17.5"/><g class="seal-mark"><path d="${EMBLEMS[look?.emblem ?? 'circle']}"/></g>`,
  );
  el.dataset['seat'] = String(seat);
  return el;
}

/** The CSS variables that dress an element in a seat's colours. */
export const seatVars = (seat: number): Record<string, string> => ({
  '--c': `var(--seat-${seat})`,
  '--l': `var(--seat-${seat}-l)`,
  '--d': `var(--seat-${seat}-d)`,
  '--fill': `var(--seat-${seat}-f)`,
  '--on': `var(--seat-${seat}-on)`,
});

/** An icon with a number, for the small facts beside a player. */
export const stat = (id: IconId, n: number | string, label: string, cls = ''): HTMLElement =>
  h(
    'span',
    { cls: `stat ${cls}`.trim(), attrs: { title: label } },
    icon(id),
    h('b', { text: String(n) }),
  );

// ---------- goods ----------
export const goods = (id: Card): HTMLElement =>
  h('img', { cls: 'goods', attrs: { src: ART_IMAGES[`icon-${id}`], alt: '' } });

export type Price = Readonly<Partial<Record<Card, number>>>;
const CARDS: readonly (Resource | Commodity)[] = [...RESOURCES, ...COMMODITIES];

/**
 * What something costs, in pictures of the goods with their numbers. With `have`, what the player
 * lacks is drawn hollow, so "why not" can be seen.
 */
export function price(need: Price, have?: Price): HTMLElement {
  const parts = CARDS.filter((id) => (need[id] ?? 0) > 0);
  return h(
    'span',
    {
      cls: 'price',
      aria: parts.map((id) => `${need[id] ?? 0} ${cardName(id)}`).join(t('log.sep')),
      attrs: { role: 'img' },
    },
    ...parts.map((id) => {
      const n = need[id] ?? 0;
      const lack = have !== undefined && (have[id] ?? 0) < n;
      return h(
        'span',
        { cls: lack ? 'need lack' : 'need' },
        n > 1 ? h('b', { text: String(n) }) : null,
        goods(id),
      );
    }),
  );
}

// ---------- city tracks ----------
const TRACK_PICTURE = {
  commerce: 'ui-track-coins',
  council: 'ui-track-shield',
  academy: 'ui-track-gear',
} as const;

export const trackPicture = (k: Track): HTMLElement =>
  h(
    'span',
    { cls: `track-pic ${k}`, attrs: { 'aria-hidden': 'true' } },
    h('img', { attrs: { src: ART_IMAGES[TRACK_PICTURE[k]], alt: '' } }),
  );

/** Five discs; the fourth is turned, because it brings the capital. */
export function levels(n: number, k: Track): HTMLElement {
  const el = h(
    'span',
    { cls: `levels ${k}`, attrs: { role: 'img' } },
    ...[1, 2, 3, 4, 5].map((i) => h('i', { cls: i === 4 ? 'cap' : '' })),
  );
  setLevels(el, n);
  return el;
}
export function setLevels(el: HTMLElement, n: number): void {
  el.setAttribute('aria-label', t('x.level', { n }));
  [...el.children].forEach((disc, i) => disc.classList.toggle('on', i < n));
}

export const goodsOf = (k: Track): Commodity => TRACK_COMMODITY[k];

// ---------- dice ----------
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
const DIE =
  '<rect class="die-side" x="3" y="6" width="42" height="40" rx="9"/><rect class="die-top" x="3" y="2.5" width="42" height="40" rx="9"/>';

export const die = (n: number, red = false): SVGElement => {
  const el = drawing(
    red ? 'die red' : 'die',
    '0 0 48 48',
    DIE +
      (PIPS[n] ?? [])
        .map(([x, y]) => `<circle class="die-pip" cx="${x * 12}" cy="${y * 11 + 0.5}" r="4.2"/>`)
        .join(''),
  );
  el.dataset['n'] = String(n);
  return el;
};

/** The event die of the expansion: the raiders' ship, or the gate of one city track. */
export function eventDie(face: Track | 'sail'): HTMLElement {
  const gate =
    face === 'sail'
      ? ''
      : `<path class="gate ${face}" d="M13 36V22a11 11 0 0 1 22 0v14h-6V23a5 5 0 0 0-10 0v13z"/>`;
  return h(
    'span',
    { cls: 'die event', attrs: { 'data-face': face } },
    drawing('', '0 0 48 48', DIE + gate),
    face === 'sail' ? h('img', { attrs: { src: ART_IMAGES['longship'], alt: '' } }) : null,
  );
}

// ---------- the raiders ----------
/** Stone discs of the painted sea as fractions of its size; spot 0 is where the longship waits. */
const SEA_SPOTS = [
  [0.105, 0.67],
  [0.171, 0.513],
  [0.276, 0.374],
  [0.406, 0.347],
  [0.505, 0.503],
  [0.609, 0.655],
  [0.733, 0.638],
  [0.813, 0.447],
] as const;
export const RAID_STEPS = 7;

export interface RaidTrack {
  readonly el: HTMLElement;
  set(position: number): void;
}

/**
 * The painted sea road with the longship, and the same road as seven discs. The elements stay, so
 * the ship glides; a missing picture leaves the discs.
 */
export function raidTrack(): RaidTrack {
  const ship = h('img', { cls: 'longship', attrs: { src: ART_IMAGES['longship'], alt: '' } });
  const sea = h('img', { attrs: { src: ART_IMAGES['track-scene'], alt: '' } });
  // as large as the sea itself, so its own percentages are places on the sea
  const course = h('div', { cls: 'course' }, ship);
  const scene = h('div', { cls: 'scene' }, sea, course);
  const steps = h('ol', { cls: 'steps' });
  for (let i = 1; i <= RAID_STEPS; i++) steps.append(h('li'));
  const el = h('div', { cls: 'raid-track', attrs: { 'aria-hidden': 'true' } }, scene, steps);
  for (const img of [ship, sea]) img.addEventListener('error', () => scene.remove());
  return {
    el,
    set(position) {
      const at = Math.min(RAID_STEPS, Math.max(0, position));
      const [x, y] = SEA_SPOTS[at] as readonly [number, number];
      course.style.translate = `${x * 100}% ${y * 100}%`;
      el.dataset['at'] = String(at);
      [...steps.children].forEach((li, i) => {
        li.className = i + 1 < at ? 'past' : i + 1 === at ? 'now' : '';
      });
    },
  };
}

// ---------- controls ----------
export interface Stepper {
  readonly el: HTMLElement;
  set(value: number, max?: number): void;
}

/** `−  n  +`. The buttons stay focusable at the ends of the range. */
export function stepper(o: {
  readonly name: string;
  readonly value: number;
  readonly max: number;
  readonly less: string;
  readonly more: string;
  readonly onChange: (n: number) => void;
  readonly lead?: readonly Node[];
  readonly attrs?: Readonly<Record<string, string>>;
}): Stepper {
  let value = o.value;
  let max = o.max;
  const out = h('output', { cls: 'sval' });
  const change = (by: number) => () => {
    const next = value + by;
    if (next < 0 || next > max) return;
    o.onChange(next);
  };
  const less = iconButton('minus', o.less, change(-1));
  const more = iconButton('plus', o.more, change(1));
  const set = (n: number, top = max) => {
    value = n;
    max = top;
    out.textContent = String(n);
    out.setAttribute('aria-label', `${o.name}: ${n}`);
    less.toggleAttribute('data-end', n <= 0);
    more.toggleAttribute('data-end', n >= max);
    less.setAttribute('aria-disabled', String(n <= 0));
    more.setAttribute('aria-disabled', String(n >= max));
  };
  set(value);
  return {
    el: h('div', { cls: 'stepper', attrs: { ...o.attrs } }, ...(o.lead ?? []), less, out, more),
    set,
  };
}

export interface Options<T extends string> {
  readonly el: HTMLElement;
  value(): T;
  /** Changes the choice without calling `onChange`. */
  set(v: T | null): void;
}

/**
 * A radio group as a fieldset, so arrow keys move between the options. `card` shows a sentence under
 * each name, `segment` is a row of short names.
 */
export function options<T extends string>(o: {
  readonly name: string;
  readonly legend: string;
  readonly values: readonly T[];
  /** Null when nothing is chosen yet. */
  readonly value: T | null;
  readonly label: (v: T) => string;
  readonly text?: (v: T) => string;
  readonly kind?: 'card' | 'segment';
  readonly onChange?: (v: T) => void;
}): Options<T> {
  const kind = o.kind ?? 'card';
  const inputs = o.values.map((v) => {
    const input = h('input', {
      aria: `${o.legend}: ${o.label(v)}`,
      attrs: {
        type: 'radio',
        name: o.name,
        value: v,
        id: `${o.name}-${v}`,
        ...(o.text ? { 'aria-describedby': `${o.name}-${v}-d` } : {}),
        ...(v === o.value ? { checked: '' } : {}),
      },
    });
    input.addEventListener('change', () => input.checked && o.onChange?.(v));
    return input;
  });
  const el = h(
    'fieldset',
    { cls: `choice-set ${kind}s`, attrs: { 'data-group': o.name } },
    h('legend', { cls: 'lbl', text: o.legend }),
    h(
      'div',
      { cls: 'choices' },
      ...o.values.map((v, i) =>
        h(
          'label',
          { cls: kind === 'card' ? 'choice' : 'segment', attrs: { for: `${o.name}-${v}` } },
          inputs[i] as HTMLElement,
          h('b', { text: o.label(v) }),
          o.text ? h('small', { text: o.text(v), attrs: { id: `${o.name}-${v}-d` } }) : null,
        ),
      ),
    ),
  );
  return {
    el,
    value: () => (inputs.find((x) => x.checked)?.value ?? o.value ?? o.values[0]) as T,
    set: (v) => inputs.forEach((x) => (x.checked = x.value === v)),
  };
}

/** An on/off option with a sentence under it. */
export function toggle(o: {
  readonly id: string;
  readonly label: string;
  readonly text?: string;
  readonly on: boolean;
  readonly attrs?: Readonly<Record<string, string>>;
  readonly onChange?: (on: boolean) => void;
}): { readonly el: HTMLElement; readonly input: HTMLInputElement } {
  const input = h('input', {
    attrs: {
      type: 'checkbox',
      id: o.id,
      ...(o.text ? { 'aria-describedby': `${o.id}-d` } : {}),
      ...o.attrs,
      ...(o.on ? { checked: '' } : {}),
    },
  });
  input.addEventListener('change', () => o.onChange?.(input.checked));
  const el = h(
    'label',
    { cls: 'switch', attrs: { for: o.id } },
    input,
    h('span', { cls: 'knob', attrs: { 'aria-hidden': 'true' } }, icon('check')),
    h('b', { text: o.label }),
    o.text ? h('small', { text: o.text, attrs: { id: `${o.id}-d` } }) : null,
  );
  return { el, input };
}

/** A share from 0 to 100, set by dragging. `onChange` comes once the hand lets go. */
export function slider(o: {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly onChange: (v: number) => void;
}): { readonly el: HTMLElement; readonly input: HTMLInputElement } {
  const input = h('input', {
    attrs: { type: 'range', id: o.id, min: '0', max: '100', step: '5', value: String(o.value) },
  });
  const out = h('output', { attrs: { for: o.id } });
  const show = () => {
    out.textContent = `${input.value}%`;
    input.style.setProperty('--part', `${input.value}%`);
  };
  show();
  input.addEventListener('input', show);
  input.addEventListener('change', () => o.onChange(Number(input.value)));
  const el = h(
    'label',
    { cls: 'slider', attrs: { for: o.id } },
    h('b', { text: o.label }),
    input,
    out,
  );
  return { el, input };
}

/** A line that says something for a moment: news, or why a button does nothing now. */
export function toaster(): {
  readonly el: HTMLElement;
  say(text: string, kind?: 'error' | 'info'): void;
} {
  const el = h('p', { cls: 'toast panel solid', attrs: { role: 'status' } });
  let timer = 0;
  return {
    el,
    say(text, kind = 'error') {
      el.replaceChildren(icon(kind === 'error' ? 'close' : 'flag'), h('span', { text }));
      el.classList.toggle('bad', kind === 'error');
      el.classList.add('show');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => el.classList.remove('show'), MS.toast);
    },
  };
}

/** The three buttons every screen of both modes has in the same corner. */
export function tools(on: {
  readonly home?: () => void;
  readonly help: () => void;
  readonly settings: () => void;
}): HTMLElement {
  return h(
    'div',
    { cls: 'util' },
    on.home
      ? iconButton('home', t('settings.menu'), on.home, { attrs: { 'data-act': 'home' } })
      : null,
    iconButton('help', t('tut.title'), on.help, { attrs: { 'data-act': 'help' } }),
    iconButton('gear', t('hud.settings'), on.settings, { attrs: { 'data-act': 'settings' } }),
  );
}
