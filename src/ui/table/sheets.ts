/** The sheets of table mode. Each is built once and then only changes its values. */
import {
  ACTIVATE_COST,
  BOONS,
  BUILD_COSTS,
  KNIGHT_COST,
  RAMPART_COST,
  type Track,
} from '../../engine';
import { h } from '../dom';
import { boonName, boonText, t, trackName } from '../i18n';
import { panelHead } from '../panels';
import {
  goods,
  goodsOf,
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
import { icon } from '../icons';
import { RAID_AT, TRACKS, type Seat, type Table } from './model';
import { seatName } from './words';

export interface Sheet {
  readonly el: HTMLElement;
  update(t: Table): void;
}

/** 6 and 9 trade places when read from the other side of the table. */
export const ambiguous = (n: number): boolean => n === 6 || n === 9;
export function setNumber(el: HTMLElement, n: number): void {
  el.textContent = String(n);
  el.classList.toggle('same', ambiguous(n));
}

const shut = (close: () => void): HTMLElement =>
  iconButton('close', t('dlg.close'), close, { cls: 'small shut' });

// ---------- raiders ----------
export function raidSheet(close: () => void): Sheet {
  const track = raidTrack();
  const note = h('p', { cls: 'note' });
  return {
    el: h(
      'section',
      { cls: 'solid sheet-raid', attrs: { 'aria-label': t('x.meter') } },
      panelHead(t('x.meter'), shut(close)),
      track.el,
      note,
    ),
    update(now) {
      track.set(now.raiders);
      note.textContent = sailText(now.raiders);
    },
  };
}
export const sailText = (raiders: number): string =>
  raiders >= RAID_AT ? t('table.raid') : t('table.sail', { n: raiders, max: RAID_AT });

// ---------- costs ----------
export function costsSheet(now: Table, close: () => void): Sheet {
  const row = (label: string, need: Price) => h('li', {}, h('span', { text: label }), price(need));
  const expansion = now.mode === 'expansion';
  const sea = now.board.hexes.some((x) => x.terrain === 'sea');
  return {
    el: h(
      'section',
      { cls: 'solid sheet-costs', attrs: { 'aria-label': t('hud.costsTitle') } },
      panelHead(t('hud.costsTitle'), shut(close)),
      h(
        'ul',
        { cls: 'cost-list', attrs: { role: 'list' } },
        row(t('hud.costsRoad'), BUILD_COSTS.road),
        sea ? row(t('hud.costsShip'), BUILD_COSTS.ship) : null,
        row(t('hud.costsSettlement'), BUILD_COSTS.settlement),
        row(t('hud.costsCity'), BUILD_COSTS.city),
        ...(expansion
          ? [
              row(t('x.costKnight'), KNIGHT_COST),
              row(t('x.costActivate'), ACTIVATE_COST),
              row(t('x.costRampart'), RAMPART_COST),
            ]
          : [row(t('hud.costsDev'), BUILD_COSTS.dev)]),
      ),
      ...(expansion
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
      h('h3', { text: t('table.onRoll') }),
      h('p', { cls: 'rule', text: t('table.seven') }),
      expansion ? h('p', { cls: 'rule', text: t('table.raid') }) : null,
    ),
    update: () => undefined,
  };
}

// ---------- card reference ----------
export function referenceSheet(close: () => void): Sheet {
  const lists = TRACKS.map((k) =>
    h(
      'ul',
      { cls: `ref ${k}`, attrs: { role: 'tabpanel', 'aria-label': trackName(k) } },
      ...BOONS.filter((b) => b.deck === k).map((b) =>
        h(
          'li',
          {},
          h('h3', { text: boonName(b.id) }),
          h('small', { text: t('table.copies', { n: b.count }), attrs: { dir: 'ltr' } }),
          h('p', { text: boonText(b.id) }),
        ),
      ),
    ),
  );
  const tabs = TRACKS.map((k) =>
    h('button', {
      cls: `tab ${k}`,
      text: trackName(k),
      attrs: { type: 'button', role: 'tab', 'data-act': `tb-ref-${k}` },
      on: { click: () => show(k) },
    }),
  );
  const show = (k: Track) =>
    TRACKS.forEach((x, i) => {
      tabs[i]?.setAttribute('aria-selected', String(x === k));
      (lists[i] as HTMLElement).hidden = x !== k;
    });
  show('commerce');
  return {
    el: h(
      'section',
      { cls: 'solid sheet-ref', attrs: { 'aria-label': t('table.cards') } },
      panelHead(
        t('table.boons'),
        shut(close),
        h('div', { cls: 'tabs', attrs: { role: 'tablist' } }, ...tabs),
      ),
      ...lists,
    ),
    update: () => undefined,
  };
}

// ---------- one player ----------
export interface SeatSheet extends Sheet {
  readonly seat: number;
  /** Shows another player in the same sheet. */
  pick(seat: number): void;
}

/** Seal and name on top; the name can become a text field. */
function seatHead(close: () => void, rename: ((name: string) => void) | null) {
  const badge = h('span', { cls: 'badge-slot' });
  const name = h('h2');
  const field = h('input', {
    cls: 'field',
    attrs: { maxlength: '16', autocomplete: 'off', 'data-act': 'tb-name' },
  });
  field.hidden = true;
  let seat = 0;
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
    rename?.(field.value.trim() || seatName(seat));
  };
  field.addEventListener('blur', finish);
  field.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finish();
    else if (e.key === 'Escape') {
      e.stopPropagation();
      edit(false);
    }
  });
  const pen = rename
    ? iconButton('pen', t('table.rename'), () => edit(true), {
        cls: 'small',
        attrs: { 'data-act': 'tb-rename' },
      })
    : null;
  return {
    el: h('header', { cls: 'panel-head' }, badge, name, field, pen, shut(close)),
    set(i: number, s: Seat) {
      if (i !== seat || !badge.firstChild) badge.replaceChildren(seal(i));
      if (i !== seat) edit(false);
      seat = i;
      name.textContent = s.name;
      field.setAttribute('aria-label', t('table.nameOf', { n: i + 1 }));
    },
  };
}

/** Points and city levels lie open on a real table too, so anyone may look. */
export function playerSheet(
  now: Table,
  on: { close(): void; rename(seat: number, name: string): void; cards(seat: number): void },
): SeatSheet {
  const expansion = now.mode === 'expansion';
  let seat = now.current;
  let table = now;
  const head = seatHead(on.close, (name) => on.rename(seat, name));
  const points = h('b', { cls: 'big-n' });
  const rows = expansion ? TRACKS.map((k) => [k, levels(0, k)] as const) : [];
  const unplayed = h('b', { cls: 'big-n' });
  const cards = h('span');
  const el = h(
    'section',
    { cls: 'solid sheet-seat' },
    head.el,
    h('p', { cls: 'row' }, h('b', { text: t('table.vp') }), points),
    ...rows.map(([k, row]) =>
      h(
        'p',
        { cls: `row ${k}` },
        trackPicture(k),
        h('b', { cls: 'track-name', text: trackName(k) }),
        row,
      ),
    ),
    expansion ? null : h('p', { cls: 'row' }, h('b', { text: t('table.devs') }), unplayed),
    h(
      'button',
      {
        cls: 'btn small big',
        attrs: { type: 'button', 'data-act': 'tb-cards' },
        on: { click: () => on.cards(seat) },
      },
      icon('cards'),
      cards,
    ),
  );
  const update = (next: Table) => {
    table = next;
    const s = next.seats[seat] as Seat;
    head.set(seat, s);
    el.setAttribute('aria-label', s.name);
    for (const [k, v] of Object.entries(seatVars(seat))) el.style.setProperty(k, v);
    setNumber(points, s.vp);
    for (const [k, row] of rows) setLevels(row, s.levels[k]);
    setNumber(unplayed, s.dev.filter((d) => !d.used).length);
    cards.textContent = expansion
      ? `${t('table.boons')} · ${s.boons.length}`
      : t('table.open', { name: s.name });
  };
  update(now);
  return {
    el,
    update,
    get seat() {
      return seat;
    },
    pick(i) {
      seat = i;
      update(table);
    },
  };
}

/** The numbers players keep by hand. Another place in the strip changes who is being edited. */
export function developSheet(
  now: Table,
  on: { close(): void; change(seat: number, patch: Partial<Seat>): void },
): SeatSheet {
  const expansion = now.mode === 'expansion';
  let seat = now.current;
  let table = now;
  const of = () => table.seats[seat] as Seat;
  const head = seatHead(on.close, null);
  const names = (label: string) => ({
    name: label,
    less: `${t('table.less')} ${label}`,
    more: `${t('table.more')} ${label}`,
  });
  const points = stepper({
    ...names(t('table.vp')),
    value: 0,
    max: 30,
    onChange: (vp) => on.change(seat, { vp }),
    attrs: { 'data-step': 'vp' },
  });
  const rows = expansion
    ? TRACKS.map((k) => ({
        k,
        discs: levels(0, k),
        step: stepper({
          ...names(trackName(k)),
          value: 0,
          max: 5,
          onChange: (n) => on.change(seat, { levels: { ...of().levels, [k]: n } }),
          attrs: { 'data-step': k },
        }),
      }))
    : [];
  const el = h(
    'section',
    { cls: 'solid sheet-seat develop' },
    head.el,
    h('p', { cls: 'hint', text: t('table.pickSeat') }),
    h('div', { cls: 'row' }, h('b', { text: t('table.vp') }), points.el),
    ...rows.map(({ k, discs, step }) =>
      h(
        'div',
        { cls: `row ${k}` },
        h('span', { cls: 'track-text' }, h('b', { cls: 'track-name', text: trackName(k) }), discs),
        step.el,
      ),
    ),
  );
  const update = (next: Table) => {
    table = next;
    const s = of();
    head.set(seat, s);
    el.setAttribute('aria-label', `${t(expansion ? 'x.chartToggle' : 'table.vp')}: ${s.name}`);
    for (const [k, v] of Object.entries(seatVars(seat))) el.style.setProperty(k, v);
    points.set(s.vp);
    for (const { k, discs, step } of rows) {
      setLevels(discs, s.levels[k]);
      step.set(s.levels[k]);
    }
  };
  update(now);
  return {
    el,
    update,
    get seat() {
      return seat;
    },
    pick(i) {
      seat = i;
      update(table);
    },
  };
}
