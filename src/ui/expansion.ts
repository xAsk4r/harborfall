/** What only some games have: the raiders' panel, the city tracks, and the strip that asks. */
import type { BoonId, CommodityHand, PlayerId, Track } from '../engine';
import type { Card } from '../engine';
import { button, h, keyed } from './dom';
import { comName, playerName, t, trackName } from './i18n';
import { icon } from './icons';
import { panelHead, peek } from './panels';
import {
  die,
  explain,
  goods,
  goodsOf,
  guarded,
  iconButton,
  levels,
  price,
  raidTrack,
  seal,
  setLevels,
  trackPicture,
} from './parts';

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
  /** The event die of the last roll. */
  readonly omen: Track | 'sail' | null;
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
  /** The cancel button goes back one question instead of closing the choice. */
  readonly back?: boolean;
}

export interface ExpHandlers {
  improve(track: Track): void;
  knights(): void;
  rampart(): void;
  discardBoon(): void;
  boon(id: BoonId): void;
  choose(key: string): void;
  done(): void;
  cancel(): void;
}

/** A panel of the HUD with the button that opens it. */
export interface HudPanel {
  readonly el: HTMLElement;
  readonly opener: HTMLElement;
}
type Close = () => void;
const shut = (close: Close): HTMLElement =>
  iconButton('close', t('dlg.close'), close, { cls: 'small shut' });

// ---------- raiders ----------
/** Where the longship is, and whether the awake knights are enough. */
export function raidPanel(close: Close): HudPanel & { update(m: ExpHudModel): void } {
  const track = raidTrack();
  const foe = h('span', { cls: 'foe' });
  const ours = h('span', { cls: 'ours' });
  const scale = h('i', { cls: 'scale' });
  const opener = peek(t('x.meter'));
  const el = h(
    'section',
    { cls: 'hud-meter', attrs: { role: 'group', id: 'hud-meter' } },
    panelHead(t('x.meter'), shut(close)),
    track.el,
    h('p', { cls: 'versus', attrs: { 'aria-hidden': 'true' } }, foe, scale, ours),
    opener,
  );
  return {
    el,
    opener,
    update(m) {
      track.set(m.raiders);
      foe.textContent = t('x.strength', { n: m.strength });
      ours.textContent = t('x.defense', { n: m.defense });
      const all = m.strength + m.defense;
      scale.style.setProperty('--part', `${all === 0 ? 50 : (m.defense / all) * 100}%`);
      const safe = m.defense >= m.strength;
      el.classList.toggle('danger', !safe && m.raiders >= 4);
      el.setAttribute(
        'aria-label',
        `${t('x.meterAria', { pos: m.raiders, s: m.strength, d: m.defense })}. ${t(safe ? 'x.safe' : 'x.danger')}`,
      );
    },
  };
}

// ---------- city tracks ----------
/** The viewer's three tracks: how far each is, what the next level costs, who has the capital. */
export function tracksPanel(
  on: Pick<ExpHandlers, 'improve'>,
  close: Close,
  say: (why: string) => void,
): HudPanel & { update(m: ExpHudModel, wait: string | null): void } {
  const rows = h('div', { cls: 'tracks' });
  const opener = peek(t('x.chart'));
  const el = h(
    'aside',
    { cls: 'hud-chart', attrs: { 'aria-label': t('x.chart'), id: 'hud-chart' } },
    panelHead(t('x.chart'), shut(close)),
    rows,
    opener,
  );
  const make = ({ track }: TrackRow): HTMLElement =>
    h(
      'section',
      { cls: `track ${track}`, attrs: { role: 'group', 'data-track': track } },
      trackPicture(track),
      h(
        'b',
        { cls: 'track-name', attrs: { 'aria-hidden': 'true' } },
        trackName(track),
        h('span', { cls: 'capital' }),
      ),
      levels(0, track),
      h('small', { cls: 'ability', text: t(`trackAbility.${track}`) }),
      h(
        'button',
        {
          cls: 'btn small improve',
          attrs: { type: 'button', 'data-act': `improve-${track}` },
          on: { click: guarded(() => on.improve(track), say) },
        },
        h('span', { text: t('x.improve') }),
        h('span', { cls: 'bill' }),
      ),
    );
  return {
    el,
    opener,
    update(m, wait) {
      keyed(
        rows,
        m.tracks,
        (r) => r.track,
        make,
        (row, r) => {
          const good = goodsOf(r.track);
          const com = comName(good);
          const owner =
            r.owner === null ? t('x.capitalNone') : t('x.capitalOf', { name: playerName(r.owner) });
          row.setAttribute(
            'aria-label',
            r.level >= 5
              ? t('x.trackMax', { track: trackName(r.track), owner })
              : t('x.trackAria', {
                  track: trackName(r.track),
                  n: r.level,
                  owner,
                  cost: r.cost,
                  com,
                }),
          );
          setLevels(row.querySelector('.levels') as HTMLElement, r.level);
          const capital = row.querySelector('.capital') as HTMLElement;
          capital.replaceChildren(...(r.owner === null ? [] : [icon('crown'), seal(r.owner)]));
          capital.title = r.owner === null ? '' : owner;
          const b = row.querySelector('.improve') as HTMLButtonElement;
          b.hidden = r.level >= 5;
          b.setAttribute(
            'aria-label',
            t('x.improveAria', { track: trackName(r.track), cost: r.cost, com }),
          );
          row
            .querySelector('.bill')
            ?.replaceChildren(price({ [good]: r.cost }, { [good]: m.commodities[good] }));
          explain(
            b,
            r.can
              ? null
              : (wait ?? t(m.commodities[good] < r.cost ? 'err.CANNOT_AFFORD' : 'x.needsCity')),
          );
        },
      );
    },
  };
}

// ---------- the strip that asks ----------
/** A small picture for an answer, from what its key names. */
function pictureOf(key: string): Node | null {
  const [kind, val = ''] = key.split(':') as [string, string | undefined];
  switch (kind) {
    case 'give':
    case 'get':
    case 'res':
    case 'com':
      return goods(val as Card);
    case 'player':
      return seal(Number(val));
    case 'track':
      return trackPicture(val as Track);
    case 'die':
      return die(Number(val));
    case 'piece':
      return val === 'road' || val === 'ship' ? icon(val) : null;
    default:
      return null;
  }
}

export interface ChoiceStrip {
  readonly el: HTMLElement;
  readonly foot: HTMLElement;
  update(c: ChoiceModel | null): void;
}

/** The strip above the hand that asks for the next step of a choice. */
export function choiceStrip(on: Pick<ExpHandlers, 'choose' | 'done' | 'cancel'>): ChoiceStrip {
  const title = h('h2');
  const help = h('p');
  const opts = h('div', { cls: 'opts' });
  const done = button(t('choice.done'), on.done, 'btn primary', {
    attrs: { 'data-act': 'opt-done' },
  });
  const cancel = button('', on.cancel, 'btn', { attrs: { 'data-act': 'opt-cancel' } });
  const foot = h('div', { cls: 'foot' });
  const el = h(
    'section',
    { cls: 'hud-choice panel solid', attrs: { role: 'group', id: 'hud-choice' } },
    h('div', { cls: 'ask' }, title, help),
    opts,
    foot,
  );
  el.hidden = true;
  let shown = '';
  return {
    el,
    foot,
    update(c) {
      const next = c === null ? '' : JSON.stringify(c);
      if (next === shown) return;
      // keyboard users land on the first answer when the strip opens and at every further step
      const focus = shown === '' || el.contains(document.activeElement);
      shown = next;
      el.hidden = c === null;
      if (c === null) return;
      el.setAttribute('aria-label', c.title);
      title.textContent = c.title;
      help.textContent = c.board ? `${c.help} ${t('choice.board')}`.trim() : c.help;
      help.hidden = help.textContent === '';
      opts.replaceChildren(
        ...c.options.map((o) => {
          const pic = pictureOf(o.key);
          const b = h(
            'button',
            {
              cls: pic ? 'btn opt pictured' : 'btn opt',
              aria: o.aria ?? o.label,
              attrs: { type: 'button', 'data-act': `opt-${o.key}`, title: o.aria ?? '' },
              on: { click: () => on.choose(o.key) },
            },
            pic,
            h('span', { text: o.label }),
          );
          return b;
        }),
      );
      cancel.textContent = t(c.back ? 'choice.back' : 'choice.cancel');
      cancel.setAttribute('aria-label', cancel.textContent);
      // the confirm button of the board may stand here too, so only these two come and go
      for (const [b, on] of [
        [done, c.finish],
        [cancel, c.cancel],
      ] as const)
        if (on) foot.append(b);
        else b.remove();
      if (focus) el.querySelector<HTMLElement>('button:not([hidden])')?.focus();
    },
  };
}
