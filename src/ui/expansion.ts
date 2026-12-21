import {
  TRACK_COMMODITY,
  type BoonId,
  type Commodity,
  type CommodityHand,
  type PlayerId,
  type Track,
} from '../engine';
import { DEFAULT_THEME, css } from '../render/theme';
import { button, clear, h } from './dom';
import { boonName, boonText, comName, playerName, t, trackName } from './i18n';

const TRACKS: readonly Track[] = ['commerce', 'council', 'academy'];
const COMS: readonly Commodity[] = ['fabric', 'scroll', 'ingot'];

export interface TrackRow {
  readonly track: Track;
  readonly level: number;
  readonly owner: PlayerId | null;
  /** Commodities the next level costs (already discounted); 0 at level 5. */
  readonly cost: number;
  readonly can: boolean;
}

export interface BoonView {
  readonly id: BoonId;
  readonly deck: Track;
  readonly playable: boolean;
}

/** Expansion facts the HUD shows; the app derives them from the view and the legal list. */
export interface ExpHudModel {
  readonly raiders: number;
  readonly strength: number;
  readonly defense: number;
  readonly tracks: readonly TrackRow[];
  readonly commodities: CommodityHand;
  readonly boons: readonly BoonView[];
  /** Progress cards a player may hold at the end of a turn. */
  readonly boonLimit: number;
  readonly vpCards: number;
  readonly can: {
    readonly knights: boolean;
    readonly rampart: boolean;
    readonly exchange: boolean;
    readonly discardBoon: boolean;
  };
}

export interface ChoiceOption {
  readonly key: string;
  readonly label: string;
  readonly aria?: string;
}

/** A step of a multi-step choice (progress cards, knights, prompts). */
export interface ChoiceModel {
  readonly title: string;
  readonly help: string;
  readonly options: readonly ChoiceOption[];
  /** Board spots are highlighted for this step. */
  readonly board: boolean;
  readonly finish: boolean;
  readonly cancel: boolean;
}

export interface ExpHandlers {
  improve(track: Track): void;
  knights(): void;
  rampart(): void;
  exchange(): void;
  discardBoon(): void;
  boon(id: BoonId): void;
  choose(key: string): void;
  done(): void;
  cancel(): void;
}

const tc = (k: Track) => DEFAULT_THEME.tracks[k];

/** Raider ship track plus strength against defense; always on screen in expansion games. */
export function renderMeter(box: HTMLElement, m: ExpHudModel): void {
  clear(box);
  const safe = m.defense >= m.strength;
  box.setAttribute('aria-label', t('x.meterAria', { pos: m.raiders, s: m.strength, d: m.defense }));
  const track = h('ol', { cls: 'm-track', attrs: { 'aria-hidden': 'true' } });
  for (let i = 0; i <= 7; i++)
    track.append(
      h('li', {
        cls: `${i === m.raiders ? 'ship' : ''}${i === 7 ? ' end' : ''}${i < m.raiders ? ' past' : ''}`,
      }),
    );
  box.append(
    h('b', { cls: 'm-title', text: t('x.meter'), attrs: { 'aria-hidden': 'true' } }),
    track,
    h(
      'div',
      { cls: `m-vs ${safe ? 'safe' : 'danger'}`, attrs: { 'aria-hidden': 'true' } },
      h('span', { cls: 'm-s', text: t('x.strength', { n: m.strength }) }),
      h(
        'i',
        { cls: 'm-bar' },
        h('i', {
          style: { '--d': String(Math.min(1, m.defense / Math.max(1, m.strength))) },
        }),
      ),
      h('span', { cls: 'm-d', text: t('x.defense', { n: m.defense }) }),
    ),
  );
  box.classList.toggle('danger', !safe && m.raiders >= 4);
}

/** Three improvement tracks with level cells, the level-3 ability and the capital holder. */
export function renderChart(box: HTMLElement, m: ExpHudModel, on: ExpHandlers): void {
  const list = box.querySelector('.chart-rows') ?? h('div', { cls: 'chart-rows' });
  if (!list.parentElement) box.append(list);
  clear(list);
  for (const r of m.tracks) {
    const com = comName(TRACK_COMMODITY[r.track]);
    const owner =
      r.owner === null ? t('x.capitalNone') : t('x.capitalOf', { name: playerName(r.owner) });
    const cells = h('ol', { cls: 'cells', attrs: { 'aria-hidden': 'true' } });
    for (let i = 1; i <= 5; i++)
      cells.append(
        h('li', {
          cls: `${i <= r.level ? 'on' : ''}${i === 3 ? ' ability' : ''}${i >= 4 ? ' cap' : ''}`,
        }),
      );
    const row = h(
      'section',
      {
        cls: `track t-${r.track}`,
        attrs: { role: 'group', 'data-track': r.track },
        aria:
          r.level >= 5
            ? t('x.trackMax', { track: trackName(r.track), owner })
            : t('x.trackAria', { track: trackName(r.track), n: r.level, owner, cost: r.cost, com }),
        style: { '--tc': css(tc(r.track).color), '--td': css(tc(r.track).dark) },
      },
      h('b', { cls: 'tname', text: trackName(r.track), attrs: { 'aria-hidden': 'true' } }),
      cells,
      h('small', {
        cls: 'ability',
        text: t(`trackAbility.${r.track}`),
        attrs: { 'aria-hidden': 'true' },
      }),
      h('small', { cls: 'owner', text: owner, attrs: { 'aria-hidden': 'true' } }),
    );
    if (r.level < 5) {
      const b = button(
        `${t('x.improve')} · ${t('x.cost', { cost: r.cost, com })}`,
        () => on.improve(r.track),
        'btn small',
        { attrs: { 'data-act': `improve-${r.track}` } },
      );
      b.setAttribute(
        'aria-label',
        t('x.improveAria', { track: trackName(r.track), cost: r.cost, com }),
      );
      b.disabled = !r.can;
      row.append(b);
    }
    list.append(row);
  }
}

/** Commodity cards: dark parchment with a wax seal, so they never read as resources. */
export function renderCommodities(box: HTMLElement, m: ExpHudModel): void {
  clear(box);
  const held = COMS.filter((c) => m.commodities[c] > 0);
  box.setAttribute('aria-label', t('x.commodities'));
  held.forEach((c, i) => {
    const mid = (held.length - 1) / 2;
    box.append(
      h(
        'div',
        {
          cls: `rcard ccard com-${c}`,
          aria: t('x.comAria', { n: m.commodities[c], com: comName(c) }),
          attrs: { role: 'img', 'data-com': c },
          style: { '--rot': `${(i - mid) * 7}deg`, '--lift': `${Math.abs(i - mid) * 3}px` },
        },
        h('span', { cls: 'seal', attrs: { 'aria-hidden': 'true' } }),
        h('b', { cls: 'n', text: String(m.commodities[c]), attrs: { 'aria-hidden': 'true' } }),
        h('span', { cls: 'nm', text: comName(c), attrs: { 'aria-hidden': 'true' } }),
      ),
    );
  });
}

/** Progress cards in hand, with the hand-limit warning. */
export function renderBoons(
  box: HTMLElement,
  warn: HTMLElement,
  m: ExpHudModel,
  on: ExpHandlers,
): void {
  clear(box);
  const n = m.boons.length;
  box.setAttribute('aria-label', `${t('x.boons')}: ${t('x.boonCount', { n, max: m.boonLimit })}`);
  m.boons.forEach((b, i) => {
    const mid = (n - 1) / 2;
    const el = h('button', {
      cls: `rcard boon d-${b.deck}${b.playable ? ' playable' : ''}`,
      aria: t('x.boonAria', {
        deck: trackName(b.deck),
        name: boonName(b.id),
        text: boonText(b.id),
      }),
      attrs: {
        type: 'button',
        'data-boon': b.id,
        ...(b.playable ? {} : { 'aria-disabled': 'true' }),
      },
      style: {
        '--rot': `${(i - mid) * 6}deg`,
        '--lift': `${Math.abs(i - mid) * 3}px`,
        '--tc': css(tc(b.deck).color),
        '--td': css(tc(b.deck).dark),
      },
      on: { click: () => b.playable && on.boon(b.id) },
    });
    el.append(
      h('b', { cls: 'nm', text: boonName(b.id), attrs: { 'aria-hidden': 'true' } }),
      h('span', { cls: 'ds', text: boonText(b.id), attrs: { 'aria-hidden': 'true' } }),
    );
    box.append(el);
  });
  const over = n > m.boonLimit;
  warn.hidden = n < m.boonLimit;
  warn.textContent = over
    ? t('x.boonOver', { n, max: m.boonLimit })
    : n === m.boonLimit
      ? t('x.boonFull', { max: m.boonLimit })
      : '';
  warn.classList.toggle('over', over);
}

/** The docked panel that asks for the next step of a choice. */
export function renderChoice(box: HTMLElement, c: ChoiceModel | null, on: ExpHandlers): void {
  const was = !box.hidden;
  box.hidden = c === null;
  clear(box);
  if (c === null) return;
  box.setAttribute('aria-label', c.title);
  const opts = h('div', { cls: 'opts' });
  for (const o of c.options) {
    const b = button(o.label, () => on.choose(o.key), 'btn', {
      attrs: { 'data-act': `opt-${o.key}` },
    });
    if (o.aria) b.setAttribute('aria-label', o.aria);
    opts.append(b);
  }
  const foot = h('div', { cls: 'foot' });
  if (c.finish)
    foot.append(
      button(t('choice.done'), on.done, 'btn primary', { attrs: { 'data-act': 'opt-done' } }),
    );
  if (c.cancel)
    foot.append(
      button(t('choice.cancel'), on.cancel, 'btn', { attrs: { 'data-act': 'opt-cancel' } }),
    );
  box.append(
    h('h2', { text: c.title }),
    h('p', { text: c.board ? `${c.help} ${t('choice.board')}`.trim() : c.help }),
    opts,
    foot,
  );
  // move focus into the panel when it opens, so keyboard users land on the first option
  if (!was) box.querySelector<HTMLElement>('button')?.focus();
}

export { TRACKS as X_TRACKS };

export interface RaidView {
  readonly strength: number;
  readonly defense: number;
  readonly defended: boolean;
  readonly pillaged: readonly PlayerId[];
  readonly guardians: readonly PlayerId[];
}

/**
 * Full-screen raider attack: ship lands, strengths, result. Resolves on skip, on continue, or
 * by itself after `ms`, so bot-only games never wait on a person.
 */
export function raidOverlay(r: RaidView, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const prev = document.activeElement as HTMLElement | null;
    let timer = 0;
    const close = () => {
      window.clearTimeout(timer);
      root.remove();
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
      resolve();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const names = (ps: readonly PlayerId[]) => ps.map(playerName).join(t('log.sep'));
    const detail = r.defended
      ? r.guardians.length === 1
        ? t('raid.guardian', { name: playerName(r.guardians[0] as PlayerId) })
        : r.guardians.length > 1
          ? t('raid.guardians', { names: names(r.guardians) })
          : ''
      : r.pillaged.length > 0
        ? t('raid.pillaged', { names: names(r.pillaged) })
        : t('raid.noneLost');
    const skip = button(t('raid.skip'), close, 'btn', { attrs: { 'data-act': 'raid-skip' } });
    const root = h(
      'div',
      {
        // short runs (fast or skip settings) show the result at once instead of animating
        cls: ms < 3000 ? 'raid quick' : 'raid',
        attrs: {
          role: 'alertdialog',
          'aria-modal': 'true',
          'aria-label': t('raid.aria'),
          id: 'raid',
        },
      },
      h(
        'div',
        { cls: 'raid-box' },
        h('div', { cls: 'raid-ship', attrs: { 'aria-hidden': 'true' } }),
        h('h2', { text: t('raid.title') }),
        h(
          'div',
          { cls: 'raid-vs' },
          h(
            'div',
            {},
            h('span', { text: t('raid.strength') }),
            h('b', { text: String(r.strength) }),
          ),
          h('span', { text: '⚔', attrs: { 'aria-hidden': 'true' } }),
          h('div', {}, h('span', { text: t('raid.defense') }), h('b', { text: String(r.defense) })),
        ),
        h('p', {
          cls: `raid-result ${r.defended ? 'won' : 'lost'}`,
          text: t(r.defended ? 'raid.won' : 'raid.lost'),
          attrs: { role: 'status' },
        }),
        detail ? h('p', { cls: 'raid-detail', text: detail }) : null,
        skip,
      ),
    );
    document.body.append(root);
    document.addEventListener('keydown', onKey);
    skip.focus();
    timer = window.setTimeout(close, ms);
  });
}

const XTUT = ['xtut.ship', 'xtut.gates', 'xtut.cities', 'xtut.knights', 'xtut.win'] as const;

/** Short Arabic intro to the expansion, shown before the first expansion game. */
export function expansionTutorial(onDone: () => void): HTMLElement {
  const root = h('div', {
    cls: 'raid xtut',
    attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('xtut.title'), id: 'xtut' },
  });
  const ok = button(
    t('xtut.ok'),
    () => {
      root.remove();
      onDone();
    },
    'btn primary',
    { attrs: { 'data-act': 'xtut-ok' } },
  );
  root.append(
    h(
      'div',
      { cls: 'raid-box paper xtut-box' },
      h('h2', { text: t('xtut.title') }),
      h('ul', {}, ...XTUT.map((k) => h('li', { text: t(k) }))),
      ok,
    ),
  );
  document.body.append(root);
  ok.focus();
  return root;
}
