/** The window that says who takes which real cards after a throw, or after the setup. */
import type { Track } from '../../engine';
import { button, h } from '../dom';
import { cardName, t, trackName } from '../i18n';
import { icon } from '../icons';
import { die, eventDie, goods, raidTrack, seal } from '../parts';
import { setNumber } from './numbers';
import type { Gain, Results } from './view';

type Name = (p: number) => string;

const who = (p: number, name: Name, ...more: readonly (Node | null)[]): HTMLElement =>
  h('span', { cls: 'who-tag' }, seal(p), h('b', { text: name(p) }), ...more);

const cardsOf = (g: Gain): HTMLElement[] => [
  ...Object.entries(g.cards).map(([card, n]) =>
    h(
      'span',
      { cls: 'got-n' },
      h('b', { text: String(n) }),
      goods(card as keyof Gain['cards']),
      h('small', { text: cardName(card as keyof Gain['cards']) }),
    ),
  ),
  ...(g.any > 0
    ? [h('span', { cls: 'any', text: g.any > 1 ? t('table.anyN', { n: g.any }) : t('table.any') })]
    : []),
];

const row = (g: Gain, name: Name, label?: string): HTMLElement =>
  h(
    'li',
    {},
    label === undefined ? who(g.player, name) : h('span', { cls: 'none', text: label }),
    ...cardsOf(g),
  );

/** The raiders came: both strengths, and what it means for whom. */
function raidPart(r: NonNullable<Results['raid']>, name: Name): HTMLElement {
  const track = raidTrack();
  track.set(7);
  const note = (p: number): string | null =>
    r.lost.includes(p as 0) ? t('table.cityLost') : r.guardian === p ? t('table.guardian') : null;
  return h(
    'section',
    { cls: `attack ${r.defended ? 'won' : 'lost'}` },
    h('p', { cls: 'verdict', text: t(r.defended ? 'table.raidWon' : 'table.raidLost') }),
    h('p', { cls: 'versus', text: t('table.raidEven', { s: r.strength, d: r.defense }) }),
    h(
      'ul',
      { cls: 'names' },
      ...r.shares.map((n, p) => {
        const text = note(p);
        return h(
          'li',
          { cls: r.lost.includes(p as 0) ? 'loss' : '' },
          who(p, name, h('span', { cls: 'share' }, icon('sword'), h('b', { text: String(n) }))),
          text === null ? null : h('small', { text }),
        );
      }),
    ),
    r.tied.length === 0
      ? null
      : h(
          'p',
          { cls: 'tied' },
          h('b', { text: t('table.tied') }),
          ...r.tied.map((p) => who(p, name)),
        ),
    h('p', { cls: 'hint', text: t('table.rest') }),
  );
}

/** A gate brought cards of its colour. */
function gatePart(track: Track, players: readonly number[], name: Name): HTMLElement {
  if (players.length === 0)
    return h('p', { cls: 'none', text: t('table.noDraw', { track: trackName(track) }) });
  return h(
    'section',
    { cls: `gate-row ${track}` },
    h('span', { cls: 'gate-card' }, icon('boon')),
    h(
      'p',
      {},
      h('b', { text: t(`table.draw.${track}`) }),
      h('small', { text: t('table.drawMax') }),
    ),
    h('p', { cls: 'names' }, ...players.map((p) => who(p, name))),
  );
}

/** A seven: how many cards each may keep, and what the robber does. */
function sevenPart(r: Results, name: Name): HTMLElement {
  return h(
    'section',
    { cls: 'seven' },
    h('h3', { text: t('table.sevenTitle') }),
    h(
      'ul',
      { cls: 'names' },
      ...(r.limits ?? []).map((n, p) =>
        h('li', {}, who(p, name, h('span', { cls: 'share', text: t('table.limit', { n }) }))),
      ),
    ),
    h('p', { cls: 'hint', text: t('table.sevenHalf') }),
    h('p', {
      cls: 'any',
      text:
        r.robber === 'waits' ? t('table.robberWaits') : t('table.robberNext', { name: name(r.by) }),
    }),
  );
}

export interface ResultsWindow {
  readonly el: HTMLElement;
  show(r: Results): void;
  hide(): void;
}

export function resultsWindow(name: Name, done: () => void): ResultsWindow {
  const el = h('section', {
    cls: 'window panel solid',
    attrs: { role: 'dialog', 'data-act': 'tb-window' },
  });
  el.hidden = true;
  const ok = button(t('table.shared'), done, 'btn primary', { attrs: { 'data-act': 'tb-shared' } });
  return {
    el,
    hide() {
      el.hidden = true;
    },
    show(r) {
      const sum = h('b', { cls: 'sum' });
      if (r.dice) setNumber(sum, r.dice[0] + r.dice[1]);
      el.setAttribute('aria-label', t(r.dice ? 'table.resultsTitle' : 'table.startCards'));
      const { limits } = r;
      el.replaceChildren(
        h(
          'header',
          {},
          ...(r.dice
            ? [
                sum,
                h(
                  'span',
                  { cls: 'dice' },
                  die(r.dice[0], r.omen !== null),
                  die(r.dice[1]),
                  r.omen === null ? null : eventDie(r.omen),
                ),
              ]
            : [h('h2', { text: t('table.startCards') })]),
        ),
        h(
          'div',
          { cls: 'window-body' },
          r.raid ? raidPart(r.raid, name) : null,
          r.gate ? gatePart(r.gate.track, r.gate.players, name) : null,
          limits === null
            ? h('h3', { text: t(r.gains.length > 0 ? 'table.take' : 'table.nobody') })
            : sevenPart(r, name),
          limits === null && r.gains.length > 0
            ? h('ul', { cls: 'gains' }, ...r.gains.map((g) => row(g, name)))
            : null,
          limits === null && r.gains.length > 0 && r.none.length > 0
            ? h('p', {
                cls: 'none',
                text: t('table.none', { names: r.none.map(name).join(t('log.sep')) }),
              })
            : null,
          r.blocked.length > 0
            ? h(
                'ul',
                { cls: 'gains kept' },
                ...r.blocked.map((g) => row(g, name, t('table.blocked', { name: name(g.player) }))),
              )
            : null,
        ),
        ok,
      );
      el.hidden = false;
      ok.focus({ preventScroll: true });
    },
  };
}
