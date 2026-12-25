/** The window that says who takes which real cards after a throw, or after the setup. */
import type { Card, Track } from '../../engine';
import { button, h } from '../dom';
import { t, trackName } from '../i18n';
import { icon } from '../icons';
import { die, eventDie, goods, seal } from '../parts';
import { amount, tinted } from './faces';
import { DECK_COLOR } from './links';
import { setNumber } from './numbers';
import type { Gain, Results } from './view';

type Name = (p: number) => string;

const who = (p: number, name: Name, ...more: readonly (Node | null)[]): HTMLElement =>
  h('span', { cls: 'who-tag' }, seal(p), h('b', { text: name(p) }), ...more);

const cardsOf = (g: Gain): HTMLElement[] => [
  ...Object.entries(g.cards).map(([card, n]) => amount(card as Card, n, goods(card as Card))),
  ...(g.any > 0
    ? [h('span', { cls: 'any', text: g.any > 1 ? t('table.anyN', { n: g.any }) : t('table.any') })]
    : []),
];

/** What the raid means for one player: their share of the defence, and what they win or lose. */
function raidNotes(r: Results, p: number): { share: Node | null; note: Node | null } {
  const { raid } = r;
  if (!raid) return { share: null, note: null };
  const [cls, text] = raid.lost.includes(p as 0)
    ? (['loss', t('table.cityLost')] as const)
    : raid.guardian === p
      ? (['thanks', t('table.guardian')] as const)
      : raid.tied.includes(p as 0)
        ? (['thanks', t('table.tied')] as const)
        : (['', null] as const);
  return {
    share: h(
      'span',
      { cls: 'share', attrs: { title: t('table.army') } },
      icon('sword'),
      h('b', { text: String(raid.shares[p] ?? 0) }),
    ),
    note: text === null ? null : h('small', { cls, text }),
  };
}

/** Every player has a line, so nobody has to ask whether they were forgotten. */
const playerRows = (r: Results, name: Name): HTMLElement =>
  h(
    'ul',
    { cls: 'gains' },
    ...[...r.gains, ...r.none.map((player): Gain => ({ player, cards: {}, any: 0 }))].map((g) => {
      const { share, note } = raidNotes(r, g.player);
      const cards = cardsOf(g);
      return h(
        'li',
        { cls: cards.length === 0 ? 'empty' : '' },
        who(g.player, name, share),
        ...(cards.length > 0 ? cards : [h('span', { text: t('table.nothing') })]),
        note,
      );
    }),
  );

/** What the robber kept from people, named by the land he stands on. */
const keptRows = (r: Results, name: Name): HTMLElement =>
  h(
    'section',
    { cls: 'kept' },
    h('h3', { text: t('table.kept', { land: t(`land.${r.held ?? 'desert'}`) }) }),
    h(
      'ul',
      { cls: 'gains' },
      ...r.blocked.map((g) => h('li', {}, who(g.player, name), ...cardsOf(g))),
    ),
  );

/** The raiders came: who won. What it means for whom stands in the players' lines. */
const raidPart = (r: NonNullable<Results['raid']>): HTMLElement =>
  h(
    'section',
    { cls: `attack ${r.defended ? 'won' : 'lost'}` },
    h('b', { cls: 'verdict', text: t(r.defended ? 'table.raidWon' : 'table.raidLost') }),
    h('span', { text: t('table.raidEven', { s: r.strength, d: r.defense }) }),
    h('small', { text: t('table.rest') }),
  );

/** A gate brought cards of its colour. */
function gatePart(track: Track, players: readonly number[], name: Name): HTMLElement {
  if (players.length === 0)
    return h('p', { cls: 'none', text: t('table.noDraw', { track: trackName(track) }) });
  return h(
    'section',
    { cls: `gate-row ${track}` },
    tinted(DECK_COLOR[track], null),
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

/** The throw itself, for whoever looks it up later or skips the movement. */
function thrown(dice: readonly [number, number], omen: Results['omen']): HTMLElement {
  const sum = h('b', { cls: 'sum' });
  setNumber(sum, dice[0] + dice[1]);
  return h(
    'header',
    {},
    sum,
    h(
      'span',
      { cls: 'dice' },
      die(dice[0], omen !== null),
      die(dice[1]),
      omen === null ? null : eventDie(omen),
    ),
  );
}

export interface ResultsWindow {
  readonly el: HTMLElement;
  /** `lying`: the dice are on the map beside it, so it need not repeat them. */
  show(r: Results, lying: boolean): void;
  hide(): void;
}

export function resultsWindow(name: Name, done: () => void): ResultsWindow {
  const el = h('section', {
    cls: 'window results panel solid',
    attrs: { role: 'dialog', 'data-act': 'tb-window' },
  });
  el.hidden = true;
  const ok = button(t('table.shared'), done, 'btn primary', { attrs: { 'data-act': 'tb-shared' } });
  return {
    el,
    hide() {
      el.hidden = true;
    },
    show(r, lying) {
      el.setAttribute('aria-label', t(r.dice ? 'table.resultsTitle' : 'table.startCards'));
      const { limits } = r;
      ok.textContent = t(limits === null ? 'table.shared' : 'choice.done');
      const told = r.raid !== null || r.gains.length > 0;
      const kept = limits === null && r.blocked.length > 0;
      // a big table with more to say gets a second column, so that nobody has to scroll
      el.classList.toggle('wide', r.gains.length + r.none.length > 4 && (kept || r.gate !== null));
      el.replaceChildren(
        ...(r.dice === null
          ? [h('header', {}, h('h2', { text: t('table.startCards') }))]
          : lying
            ? []
            : [thrown(r.dice, r.omen)]),
        h(
          'div',
          { cls: 'window-body' },
          r.raid ? raidPart(r.raid) : null,
          r.gate ? gatePart(r.gate.track, r.gate.players, name) : null,
          limits === null
            ? h(
                'div',
                { cls: 'cards' },
                h('h3', { text: t(r.gains.length > 0 ? 'table.take' : 'table.nobody') }),
                told ? playerRows(r, name) : null,
              )
            : sevenPart(r, name),
          kept ? keptRows(r, name) : null,
        ),
        ok,
      );
      el.hidden = false;
      ok.focus({ preventScroll: true });
    },
  };
}
