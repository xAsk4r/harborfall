/** The sheets beside the map. Each is built once and then only changes its values. */
import {
  ACTIVATE_COST,
  BUILD_COSTS,
  KNIGHT_COST,
  RAMPART_COST,
  TRACKS,
  type PlayerId,
  type Track,
} from '../../engine';
import { h, keyed } from '../dom';
import { cardName, comName, t, trackName } from '../i18n';
import { icon, type IconId } from '../icons';
import { panelHead } from '../panels';
import {
  explain,
  goods,
  goodsOf,
  guarded,
  iconButton,
  levels,
  price,
  raidTrack,
  seal,
  seatVars,
  setLevels,
  stepper,
  trackPicture,
  type Price,
} from '../parts';
import { setNumber } from './numbers';
import type { SeatView, TableHandlers, TableModel } from './view';
import { seatName } from './words';

/** What this table is played with; it never changes during a game. */
export interface TableKind {
  readonly expansion: boolean;
  readonly sea: boolean;
}

export interface Sheet {
  readonly el: HTMLElement;
  update(m: TableModel): void;
}

const shut = (close: () => void): HTMLElement =>
  iconButton('close', t('dlg.close'), close, { cls: 'small shut' });

const sheet = (cls: string, label: string, ...kids: readonly (Node | null)[]): HTMLElement =>
  h('section', { cls: `solid ${cls}`, attrs: { 'aria-label': label } }, ...kids);

// ---------- raiders ----------
export const sailText = (raiders: number): string => t('table.sail', { n: raiders, max: 7 });

export function raidSheet(close: () => void): Sheet {
  const track = raidTrack();
  const foe = h('span', { cls: 'foe' });
  const ours = h('span', { cls: 'ours' });
  const scale = h('i', { cls: 'scale' });
  const note = h('p', { cls: 'note' });
  return {
    el: sheet(
      'sheet-raid',
      t('x.meter'),
      panelHead(t('x.meter'), shut(close)),
      track.el,
      h('p', { cls: 'versus' }, foe, scale, ours),
      note,
    ),
    update({ raid }) {
      if (!raid) return;
      track.set(raid.step);
      foe.textContent = t('x.strength', { n: raid.strength });
      ours.textContent = t('x.defense', { n: raid.defense });
      const all = raid.strength + raid.defense;
      scale.style.setProperty('--part', `${all === 0 ? 50 : (raid.defense / all) * 100}%`);
      note.textContent = `${sailText(raid.step)}. ${t(raid.defense >= raid.strength ? 'x.safe' : 'x.danger')}`;
    },
  };
}

// ---------- costs ----------
export function costsSheet(kind: TableKind, close: () => void): Sheet {
  const row = (label: string, need: Price) => h('li', {}, h('span', { text: label }), price(need));
  return {
    el: sheet(
      'sheet-costs',
      t('hud.costsTitle'),
      panelHead(t('hud.costsTitle'), shut(close)),
      h(
        'ul',
        { cls: 'cost-list', attrs: { role: 'list' } },
        row(t('hud.costsRoad'), BUILD_COSTS.road),
        kind.sea ? row(t('hud.costsShip'), BUILD_COSTS.ship) : null,
        row(t('hud.costsSettlement'), BUILD_COSTS.settlement),
        row(t('hud.costsCity'), BUILD_COSTS.city),
        ...(kind.expansion
          ? [
              row(t('x.costKnight'), KNIGHT_COST),
              row(t('x.costActivate'), ACTIVATE_COST),
              row(t('x.costRampart'), RAMPART_COST),
            ]
          : [row(t('hud.costsDev'), BUILD_COSTS.dev)]),
      ),
      ...(kind.expansion
        ? [
            h('h3', { text: t('x.chart') }),
            h('p', { cls: 'rule', text: t('table.ladder') }),
            h(
              'ul',
              { cls: 'trio', attrs: { role: 'list' } },
              ...TRACKS.map((k) =>
                h(
                  'li',
                  { cls: k },
                  h('b', { cls: 'track-name', text: trackName(k) }),
                  goods(goodsOf(k)),
                ),
              ),
            ),
          ]
        : []),
    ),
    update: () => undefined,
  };
}

// ---------- the log ----------
/** Older lines stay in the saved table; nobody scrolls through a whole evening. */
const LINES = 80;
export function logSheet(close: () => void): Sheet {
  const list = h('ol', { cls: 'log-list' });
  let shown = -1;
  return {
    el: sheet('sheet-log', t('hud.logTitle'), panelHead(t('hud.logTitle'), shut(close)), list),
    update(m) {
      if (m.log.length === shown) return;
      shown = m.log.length;
      const lines = m.log.map((text, i) => ({ text, i })).slice(-LINES);
      keyed(
        list,
        lines.reverse(),
        (x) => String(x.i),
        (x) => h('li', { text: x.text }),
      );
      list.scrollTop = 0;
    },
  };
}

// ---------- the three tracks ----------
/** What the player who builds now can develop, and how far everyone is. */
export function growthSheet(
  on: Pick<TableHandlers, 'improve'>,
  close: () => void,
  say: (why: string) => void,
): Sheet {
  const badge = h('span', { cls: 'badge-slot' });
  const name = h('b');
  const rows = TRACKS.map((track) => {
    const discs = levels(0, track);
    const bill = h('span', { cls: 'bill' });
    const go = h(
      'button',
      {
        cls: 'btn small improve',
        attrs: { type: 'button', 'data-act': `improve-${track}` },
        on: { click: guarded(() => on.improve(track), say) },
      },
      h('span', { text: t('x.improve') }),
      bill,
    );
    const el = h(
      'section',
      { cls: `track ${track}`, attrs: { 'data-track': track } },
      trackPicture(track),
      h('b', { cls: 'track-name', text: trackName(track) }),
      discs,
      h('small', { cls: 'ability', text: t(`trackAbility.${track}`) }),
      go,
    );
    return { track, el, discs, bill, go };
  });
  const all = h('ul', { cls: 'all-seats' });
  const el = sheet(
    'sheet-growth',
    t('x.chart'),
    h('header', { cls: 'panel-head' }, badge, h('h2', {}, name), shut(close)),
    ...rows.map((r) => r.el),
    all,
  );
  return {
    el,
    update(m) {
      const seat = m.seats[m.actor];
      if (!seat) return;
      if (badge.dataset['seat'] !== String(seat.id)) badge.replaceChildren(seal(seat.id));
      badge.dataset['seat'] = String(seat.id);
      name.textContent = `${t('table.growth')}: ${seat.name}`;
      for (const [k, v] of Object.entries(seatVars(seat.id))) el.style.setProperty(k, v);
      for (const r of rows) {
        const now = m.growth.find((g) => g.track === r.track);
        if (!now) continue;
        setLevels(r.discs, now.level);
        r.go.hidden = now.level >= 5;
        const good = goodsOf(r.track);
        r.bill.replaceChildren(price({ [good]: now.cost }));
        r.go.setAttribute(
          'aria-label',
          t('x.improveAria', { track: trackName(r.track), cost: now.cost, com: comName(good) }),
        );
        explain(r.go, now.why);
      }
      keyed(
        all,
        m.seats.filter((s) => s.id !== seat.id),
        (s) => String(s.id),
        (s) => h('li', {}, seal(s.id), h('b'), ...TRACKS.map((k) => levels(0, k))),
        (li, s) => {
          (li.querySelector('b') as HTMLElement).textContent = s.name;
          TRACKS.forEach((k) =>
            setLevels(li.querySelector(`.levels.${k}`) as HTMLElement, s.levels?.[k] ?? 0),
          );
        },
      );
    },
  };
}

// ---------- one player ----------
export interface SeatSheet extends Sheet {
  readonly seat: PlayerId;
  /** Shows another player in the same sheet. */
  pick(seat: PlayerId): void;
}

/** Seal and name on top; the pen turns the name into a text field. */
function seatHead(close: () => void, rename: (name: string) => void) {
  const badge = h('span', { cls: 'badge-slot' });
  const name = h('h2');
  const field = h('input', {
    cls: 'field',
    attrs: { maxlength: '16', autocomplete: 'off', 'data-act': 'tb-name' },
  });
  field.hidden = true;
  let seat = -1;
  const edit = (on: boolean) => {
    field.hidden = !on;
    name.hidden = on;
    if (!on) return;
    field.value = name.textContent ?? '';
    field.focus();
    field.select();
  };
  const finish = () => {
    if (field.hidden) return;
    edit(false);
    rename(field.value.trim() || seatName(seat));
  };
  field.addEventListener('blur', finish);
  field.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finish();
    else if (e.key === 'Escape') {
      e.stopPropagation();
      edit(false);
    }
  });
  const pen = iconButton('pen', t('table.rename'), () => edit(true), {
    cls: 'small',
    attrs: { 'data-act': 'tb-rename' },
  });
  return {
    el: h('header', { cls: 'panel-head' }, badge, name, field, pen, shut(close)),
    set(s: SeatView) {
      if (s.id !== seat) {
        badge.replaceChildren(seal(s.id));
        edit(false);
      }
      seat = s.id;
      name.textContent = s.name;
      field.setAttribute('aria-label', t('table.nameOf', { n: s.id + 1 }));
    },
  };
}

const PIECES: readonly (readonly [
  keyof SeatView['pieces'],
  'hud.road' | 'hud.ship' | 'hud.settlement' | 'hud.city',
])[] = [
  ['road', 'hud.road'],
  ['ship', 'hud.ship'],
  ['settlement', 'hud.settlement'],
  ['city', 'hud.city'],
];

/** Everything the map knows about one player. */
export function playerSheet(
  first: PlayerId,
  kind: TableKind,
  on: Pick<TableHandlers, 'rename' | 'points'> & { close(): void },
): SeatSheet {
  let seat = first;
  let last: TableModel | null = null;
  const head = seatHead(on.close, (name) => on.rename(seat, name));
  const total = h('b', { cls: 'big-n' });
  const goal = h('small');
  const score = h('ul', { cls: 'rows score' });
  const added = stepper({
    name: t('table.added'),
    less: `${t('table.less')} ${t('table.added')}`,
    more: `${t('table.more')} ${t('table.added')}`,
    value: 0,
    max: 30,
    lead: [h('b', { cls: 'sname', text: t('table.added') })],
    onChange: (n) => on.points(seat, n - (last?.seats[seat]?.added ?? 0)),
    attrs: { 'data-step': 'vp' },
  });
  const tracks = kind.expansion ? TRACKS.map((k) => [k, levels(0, k)] as const) : [];
  const facts = h('ul', { cls: 'facts' });
  const pieces = h('ul', { cls: 'pieces' });
  const rates = h('ul', { cls: 'rates' });
  const el = sheet(
    'sheet-seat',
    '',
    head.el,
    h('p', { cls: 'row' }, h('b', { text: t('table.vp') }), goal, total),
    score,
    added.el,
    tracks.length === 0
      ? null
      : h(
          'ul',
          { cls: 'trio' },
          ...tracks.map(([k, discs]) =>
            h('li', { cls: k }, h('b', { cls: 'track-name', text: trackName(k) }), discs),
          ),
        ),
    facts,
    h('h3', { text: t('table.pieces') }),
    pieces,
    h('h3', { text: t('table.ratesTitle') }),
    rates,
  );
  const fact = (id: IconId, label: string, n: number | string, held = false): HTMLElement =>
    h(
      'li',
      { cls: held ? 'held' : '' },
      icon(id),
      h('span', { text: label }),
      h('b', { text: String(n) }),
    );
  const update = (m: TableModel) => {
    last = m;
    const s = m.seats[seat];
    if (!s) return;
    head.set(s);
    el.setAttribute('aria-label', s.name);
    for (const [k, v] of Object.entries(seatVars(seat))) el.style.setProperty(k, v);
    setNumber(total, s.points);
    goal.textContent = t('score.total', { n: s.points, max: m.target });
    score.replaceChildren(
      ...s.score.map((p) =>
        h(
          'li',
          { attrs: { 'data-score': p.key } },
          h('span', {
            text: t(p.key === 'longest' && !kind.sea ? 'hud.longest' : `score.${p.key}`),
          }),
          h('b', { text: String(p.points) }),
        ),
      ),
    );
    added.set(s.added);
    for (const [k, discs] of tracks) setLevels(discs, s.levels?.[k as Track] ?? 0);
    facts.replaceChildren(
      fact('bridge', t('table.route'), s.road.length, s.road.held),
      fact(
        'sword',
        t(kind.expansion ? 'table.army' : 'table.armyCards'),
        s.army.strength,
        s.army.held,
      ),
      ...(kind.expansion ? [fact('shield', t('table.guard'), s.medals)] : []),
      ...(s.last === null ? [] : [fact('flag', t('table.lastOf'), s.last)]),
    );
    pieces.replaceChildren(
      ...PIECES.flatMap(([id, label]) => {
        const n = s.pieces[id];
        return n === null
          ? []
          : [h('li', {}, h('b', { text: String(n) }), h('small', { text: t(label) }))];
      }),
    );
    rates.replaceChildren(
      ...s.rates.map(([card, n]) =>
        h(
          'li',
          { cls: n < 4 ? 'better' : '', aria: t('table.rate', { card: cardName(card), n }) },
          goods(card),
          h('b', { text: `${n}:1`, attrs: { dir: 'ltr' } }),
        ),
      ),
    );
  };
  return {
    el,
    update,
    get seat() {
      return seat;
    },
    pick(p) {
      seat = p;
      if (last) update(last);
    },
  };
}
