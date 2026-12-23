import { PLAYER_IDS, type Track } from '../../engine';
import { button, clear, h } from '../dom';
import { boonName, boonText, devDesc, devName, t, trackName } from '../i18n';
import { Modal } from '../modal';
import { boardSvg, diceRow, raiderTrack } from './art';
import { zoomable, type View } from './zoom';
import {
  MAX_SEATS,
  MIN_SEATS,
  RAID_AT,
  TRACKS,
  BOON_LIMIT,
  buyDev,
  canBuyDev,
  canDropBoon,
  canPlayDev,
  toggleDev,
  drawBoon,
  dropBoon,
  newTable,
  nextTurn,
  roll,
  setSeat,
  type Rng,
  type Seat,
  type Table,
  type TableMode,
} from './model';
import './table.css';

export interface TableHost {
  readonly rng: Rng;
  load(): Table | null;
  save(t: Table | null): void;
  exit(): void;
}

const COLORS = ['#2f6fd0', '#e0a800', '#2e8b57', '#c63d3d', '#7b4fb5', '#e8e4da'];
const defaultName = (i: number): string =>
  i < PLAYER_IDS.length
    ? t(`player.${PLAYER_IDS[i] as 0}`)
    : t(`table.player${i}` as 'table.player4');

function setup(host: TableHost, done: (table: Table) => void): HTMLElement {
  let count = 4;
  let mode: TableMode = 'base';
  let islands = false;
  const names = Array.from({ length: MAX_SEATS }, (_, i) => defaultName(i));
  const root = h('main', { cls: 'tb-setup paper' });
  const pick = <T extends string | number>(
    label: string,
    values: readonly T[],
    current: T,
    text: (v: T) => string,
    set: (v: T) => void,
  ) =>
    h(
      'div',
      { cls: 'tb-row', attrs: { role: 'group', 'aria-label': label } },
      h('b', { text: label }),
      ...values.map((v) => {
        const b = button(text(v), () => set(v), v === current ? 'btn on' : 'btn', {
          attrs: { 'aria-pressed': String(v === current), 'data-act': `tb-pick-${v}` },
        });
        return b;
      }),
    );
  const render = () => {
    clear(root);
    const counts = Array.from({ length: MAX_SEATS - MIN_SEATS + 1 }, (_, i) => i + MIN_SEATS);
    root.append(
      h('h1', { text: t('table.title') }),
      h('p', { text: t('table.intro') }),
      pick(t('table.players'), counts, count, String, (v) => {
        count = v;
        render();
      }),
      pick<TableMode>(
        t('menu.mode'),
        ['base', 'expansion'],
        mode,
        (v) => t(`mode.${v}`),
        (v) => {
          mode = v;
          render();
        },
      ),
      pick<'no' | 'yes'>(
        t('menu.sea'),
        ['no', 'yes'],
        islands ? 'yes' : 'no',
        (v) => t(v === 'yes' ? 'table.yes' : 'table.no'),
        (v) => {
          islands = v === 'yes';
          render();
        },
      ),
      ...Array.from({ length: count }, (_, i) =>
        h('input', {
          cls: 'field tb-name',
          aria: t('table.nameOf', { n: i + 1 }),
          attrs: { value: names[i] as string, maxlength: '16', autocomplete: 'off' },
          style: { '--c': COLORS[i] as string },
          on: { input: (e) => (names[i] = (e.target as HTMLInputElement).value) },
        }),
      ),
      button(
        t('table.start'),
        () =>
          done(
            newTable(
              names.slice(0, count).map((n, i) => n.trim() || defaultName(i)),
              mode,
              host.rng,
              islands,
            ),
          ),
        'btn primary big',
        { attrs: { 'data-act': 'tb-start' } },
      ),
      button(t('table.back'), () => host.exit(), 'btn'),
    );
  };
  render();
  return root;
}

/** Tabletop mode: setup, then the shared board with one private screen per player. */
export function showTable(el: HTMLElement, host: TableHost): void {
  let table = host.load();
  let drawer: Modal | null = null;
  let panelHidden = false;
  const zoom: { view: View } = { view: { k: 1, x: 0, y: 0 } };
  // set by the roll button: the dice tumble once and "next" waits a moment
  let freshRoll = false;

  const set = (next: Table) => {
    table = next;
    host.save(next);
    render();
  };

  /** The private screen: a cover first, so the device can be handed over safely. */
  const openSeat = (i: number) => {
    let revealed = false;
    const modal = new Modal('', {
      closable: true,
      cls: i % 2 === 1 ? 'tb-private flip' : 'tb-private',
      onClose: () => (drawer = null),
    });
    drawer = modal;
    const draw = () => {
      const now = table as Table;
      const seat = now.seats[i] as Seat;
      modal.setTitle(seat.name);
      clear(modal.body);
      if (!revealed) {
        modal.body.append(
          h('p', { cls: 'lead', text: t('table.pass', { name: seat.name }) }),
          button(
            t('table.reveal'),
            () => {
              revealed = true;
              draw();
            },
            'btn primary big',
            { attrs: { 'data-act': 'tb-reveal' } },
          ),
        );
        return;
      }
      const update = (next: Table) => {
        set(next);
        draw();
      };
      const patch = (p: Partial<Seat>) => update(setSeat(table as Table, i, p));
      const step = (label: string, value: number, max: number, change: (n: number) => void) => {
        const b = (text: string, n: number, name: string) => {
          const x = h('button', {
            cls: 'btn',
            text,
            aria: `${name} ${label}`,
            attrs: { type: 'button' },
            on: { click: () => change(n) },
          });
          x.disabled = n < 0 || n > max;
          return x;
        };
        return h(
          'div',
          { cls: 'tb-step' },
          h('b', { text: label }),
          b('−', value - 1, t('table.less')),
          h('output', { text: String(value) }),
          b('+', value + 1, t('table.more')),
        );
      };
      modal.body.append(step(t('table.vp'), seat.vp, 30, (vp) => patch({ vp })));
      if (now.mode === 'base') {
        const buy = button(
          t('table.buy', { n: now.devDeck.length }),
          () => update(buyDev(table as Table, i)),
          'btn primary',
          {
            attrs: { 'data-act': 'tb-buy' },
          },
        );
        buy.disabled = !canBuyDev(now, i);
        modal.body.append(
          h('h3', { text: t('table.devs') }),
          h('p', { cls: 'hint', text: t('table.devRules') }),
          buy,
        );
        seat.dev.forEach((d, k) => {
          const act =
            d.card === 'victory_point'
              ? null
              : button(
                  t(d.used ? 'table.undo' : 'table.use'),
                  () => update(toggleDev(table as Table, i, k)),
                  'btn small',
                );
          if (act) act.disabled = d.used ? d.played !== now.turn : !canPlayDev(now, i, k);
          modal.body.append(
            h(
              'div',
              { cls: d.used ? 'tb-card used' : 'tb-card' },
              h('b', { text: devName(d.card) }),
              h('p', { text: devDesc(d.card) }),
              act,
            ),
          );
        });
        return;
      }
      modal.body.append(h('h3', { text: t('x.chart') }));
      for (const track of TRACKS)
        modal.body.append(
          step(trackName(track), seat.levels[track], 5, (n) =>
            patch({ levels: { ...seat.levels, [track]: n } }),
          ),
        );
      modal.body.append(h('h3', { text: t('table.boons') }));
      if (seat.boons.length === 0) modal.body.append(h('p', { text: t('table.noBoons') }));
      if (seat.boons.length > BOON_LIMIT)
        modal.body.append(h('p', { cls: 'error', text: t('table.tooMany') }));
      seat.boons.forEach((card, k) => {
        const drop = button(
          t('table.drop'),
          () => update(dropBoon(table as Table, i, k)),
          'btn small',
        );
        drop.disabled = !canDropBoon(now, i);
        modal.body.append(
          h(
            'div',
            { cls: 'tb-card' },
            h('b', { text: boonName(card) }),
            h('p', { text: boonText(card) }),
            drop,
          ),
        );
      });
      modal.body.append(
        h(
          'div',
          { cls: 'tb-row' },
          ...TRACKS.map((track: Track) => {
            const draw = button(
              t('table.draw', { track: trackName(track) }),
              () => update(drawBoon(table as Table, i, track)),
              'btn small',
            );
            draw.disabled = seat.boons.length >= BOON_LIMIT;
            return draw;
          }),
        ),
      );
    };
    draw();
    modal.show();
  };

  const seatTab = (now: Table, i: number) => {
    const seat = now.seats[i] as Seat;
    const top = i % 2 === 1;
    return h(
      'button',
      {
        cls: `tb-seat${now.current === i ? ' current' : ''}${top ? ' flip' : ''}`,
        aria: t('table.open', { name: seat.name }),
        attrs: { type: 'button', 'data-act': `tb-seat-${i}` },
        style: { '--c': COLORS[i] as string },
        on: { click: () => openSeat(i) },
      },
      h('span', { cls: 'tb-seat-name', text: seat.name }),
      // bright for the roll in play, faded once the turn has moved on
      h('span', {
        cls: now.current === i && now.dice !== null ? 'tb-seat-roll' : 'tb-seat-roll old',
        text: seat.last === undefined ? '' : String(seat.last),
        // upside down a 6 reads as a 9, so both are underlined as on real tiles
        attrs: { 'data-n': String(seat.last ?? '') },
      }),
    );
  };

  function render(): void {
    clear(el);
    const now = table;
    if (now === null) {
      el.append(setup(host, set));
      return;
    }
    const d = now.dice;
    const total = d === null ? 0 : d.a + d.b;
    const tabs = now.seats.map((_, i) => seatTab(now, i));
    // odd seats sit across the table and read upside down
    const top = h('div', { cls: 'tb-seats top' }, ...tabs.filter((_, i) => i % 2 === 1));
    const bottom = h('div', { cls: 'tb-seats' }, ...tabs.filter((_, i) => i % 2 === 0));
    const note = h('p', { cls: 'tb-note', attrs: { role: 'status' } });
    if (d !== null) {
      const notes = [t('table.rolled', { n: total })];
      if (total === 7) notes.push(t('table.seven'));
      if (d.event === 'sail')
        notes.push(
          now.raiders >= RAID_AT
            ? t('table.raid')
            : t('table.sail', { n: now.raiders, max: RAID_AT }),
        );
      else if (d.event !== null) notes.push(t('table.event', { track: trackName(d.event) }));
      note.textContent = notes.join(t('log.sep'));
    } else if (now.seats.length > 4 && now.turn > 1) note.textContent = t('table.special');
    const main =
      d === null
        ? button(
            t('table.roll'),
            () => {
              freshRoll = true;
              set(roll(table as Table, host.rng));
            },
            'btn primary big',
            {
              attrs: { 'data-act': 'tb-roll' },
            },
          )
        : button(t('table.next'), () => set(nextTurn(table as Table)), 'btn primary big', {
            attrs: { 'data-act': 'tb-next' },
          });
    if (d !== null && freshRoll) {
      el.classList.add('tb-rolling');
      freshRoll = false;
      main.disabled = true;
      setTimeout(() => {
        main.disabled = false;
        el.classList.remove('tb-rolling');
      }, 900);
    }
    const hide = button(
      t(panelHidden ? 'table.showPanel' : 'table.hidePanel'),
      () => {
        panelHidden = !panelHidden;
        render();
      },
      'btn small tb-hide',
      { attrs: { 'data-act': 'tb-panel', 'aria-pressed': String(panelHidden) } },
    );
    const menu = button(t('table.menu'), () => host.exit(), 'btn small');
    const fresh = button(
      t('table.newGame'),
      () => {
        const ask = new Modal(t('table.newGame'), { closable: true });
        ask.body.append(h('p', { text: t('table.newConfirm') }));
        ask.footer.append(
          button(
            t('table.newGame'),
            () => {
              ask.close();
              table = null;
              host.save(null);
              render();
            },
            'btn primary',
          ),
        );
        ask.show();
      },
      'btn small',
    );
    el.append(
      h(
        'main',
        { cls: 'tb' },
        top,
        h(
          'div',
          { cls: 'tb-mid' },
          zoomable(boardSvg(now.board, total === 7 ? 0 : total), zoom),
          hide,
          h(
            'div',
            { cls: panelHidden ? 'tb-dice paper mini' : 'tb-dice paper' },
            h('p', {
              cls: 'tb-turn',
              text: t('table.turn', { name: now.seats[now.current]?.name ?? '' }),
            }),
            d === null ? null : diceRow(d),
            d === null
              ? null
              : h('b', {
                  cls: total === 7 ? 'tb-total seven' : 'tb-total',
                  text: String(total),
                  attrs: { 'aria-hidden': 'true' },
                }),
            now.mode === 'expansion'
              ? raiderTrack(now.raiders, t('table.sail', { n: now.raiders, max: RAID_AT }))
              : null,
            note,
            main,
            h('div', { cls: 'tb-row' }, fresh, menu),
          ),
        ),
        bottom,
      ),
    );
    drawer?.show();
  }

  render();
}
