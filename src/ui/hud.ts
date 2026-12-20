import { BUILD_COSTS, RESOURCES, type DevCard, type PlayerId } from '../engine';
import { DEFAULT_THEME, css, type Theme } from '../render/theme';
import { button, clear, h } from './dom';
import { devDesc, devName, fmtHand, playerName, resName, t } from './i18n';
import type { HudHandlers, HudModel, PlayerPanel } from './model';

import './hud.css';

const SEAT = DEFAULT_THEME.players;

function avatar(id: PlayerId): HTMLElement {
  const p = SEAT[id] as Theme['players'][number];
  const e = h('span', {
    cls: `avatar pat-${p.pattern}`,
    text: playerName(id).slice(0, 1),
    aria: t('hud.avatarAria', { name: playerName(id) }),
    attrs: { role: 'img' },
    style: { '--pc': css(p.color), '--pd': css(p.dark) },
  });
  return e;
}

function costPips(cost: Record<(typeof RESOURCES)[number], number>): HTMLElement {
  return h(
    'span',
    { cls: 'pips', aria: fmtHand(cost), attrs: { role: 'img' } },
    ...RESOURCES.flatMap((r) =>
      Array.from({ length: cost[r] }, () =>
        h('i', { cls: `pip res-${r}`, attrs: { 'aria-hidden': 'true' } }),
      ),
    ),
  );
}

/** HTML/CSS heads-up display. It shows the model it is given and reports clicks; no rules here. */
export class Hud {
  readonly root = h('div', { cls: 'hud' });
  private readonly opp = h('header', {
    cls: 'hud-opp',
    attrs: { role: 'group', 'aria-label': t('hud.playersLabel') },
  });
  private readonly bank = h('div', { cls: 'hud-bank paper', text: t('hud.bank') });
  private readonly status = h('div', { cls: 'hud-status paper', attrs: { role: 'status' } });
  private readonly me = h('div', { cls: 'hud-me paper' });
  private readonly hand = h('div', { cls: 'fan hand', attrs: { role: 'group' } });
  private readonly devFan = h('div', {
    cls: 'fan devs',
    attrs: { role: 'group', 'aria-label': t('hud.devHand') },
  });
  private readonly diceBox = h('div', { cls: 'dice' });
  private readonly turnBox = h('div', { cls: 'hud-turn' });
  private readonly logList = h('ol', { cls: 'log-list' });
  private readonly logBox = h(
    'aside',
    { cls: 'hud-log paper', attrs: { 'aria-label': t('hud.logTitle'), id: 'hud-log' } },
    h('h2', { text: t('hud.logTitle') }),
    this.logList,
  );
  private readonly costsBox = h(
    'aside',
    { cls: 'hud-costs paper', attrs: { 'aria-label': t('hud.costsTitle'), id: 'hud-costs' } },
    h('h2', { text: t('hud.costsTitle') }),
    ...(['road', 'settlement', 'city', 'dev'] as const).map((k) =>
      h(
        'div',
        { cls: 'cost-row' },
        h('span', { text: t(`hud.costs${k[0]?.toUpperCase()}${k.slice(1)}` as 'hud.costsRoad') }),
        costPips(BUILD_COSTS[k]),
      ),
    ),
  );
  private readonly live = h('div', {
    cls: 'sr-only',
    attrs: { 'aria-live': 'polite', role: 'status' },
  });
  private readonly toastBox = h('div', { cls: 'hud-toast', attrs: { role: 'alert' } });
  private toastTimer = 0;
  private readonly devBox = h('pre', { cls: 'hud-dev', attrs: { 'aria-hidden': 'true' } });
  private readonly btn: Record<string, HTMLButtonElement> = {};
  private panels: HTMLElement[] = [];
  private logCount = -1;

  constructor(host: HTMLElement, on: HudHandlers) {
    const act = h('div', {
      cls: 'hud-actions',
      attrs: { role: 'group', 'aria-label': t('hud.actionsLabel') },
    });
    const add = (id: string, label: string, fn: () => void, cls = 'btn') => {
      const b = button(label, fn, cls, { attrs: { 'data-act': id } });
      this.btn[id] = b;
      return b;
    };
    act.append(
      add('roll', t('hud.roll'), on.roll, 'btn primary'),
      add('road', t('hud.road'), () => on.mode('road'), 'btn build'),
      add('settlement', t('hud.settlement'), () => on.mode('settlement'), 'btn build'),
      add('city', t('hud.city'), () => on.mode('city'), 'btn build'),
      add('buyDev', t('hud.buyDev'), on.buyDev),
      add('trade', t('hud.trade'), on.trade),
      add('endTurn', t('hud.endTurn'), on.endTurn, 'btn primary'),
    );
    const toggle = (target: HTMLElement, label: string) => {
      const b = h('button', {
        cls: 'btn small narrow-only',
        text: label,
        aria: label,
        attrs: { type: 'button', 'aria-expanded': 'false', 'aria-controls': target.id },
        on: {
          click: () => {
            const open = target.classList.toggle('open');
            b.setAttribute('aria-expanded', String(open));
          },
        },
      });
      return b;
    };
    const gear = h('button', {
      cls: 'btn small gear',
      text: '⚙',
      aria: t('hud.settings'),
      attrs: { type: 'button', title: t('hud.settings') },
      on: { click: () => on.settings() },
    });
    const tools = h(
      'div',
      { cls: 'hud-tools' },
      this.turnBox,
      toggle(this.costsBox, t('hud.costs')),
      toggle(this.logBox, t('hud.log')),
      gear,
    );
    const bottom = h(
      'footer',
      { cls: 'hud-bottom' },
      this.status,
      h('div', { cls: 'hud-row' }, this.me, this.hand, this.devFan, this.diceBox),
      act,
    );
    this.root.append(
      this.opp,
      tools,
      this.costsBox,
      this.logBox,
      this.bank,
      bottom,
      this.live,
      this.toastBox,
      this.devBox,
    );
    host.append(this.root);
  }

  /** Short message for refused actions. */
  toast(text: string, tone: 'error' | 'info' = 'error'): void {
    this.toastBox.textContent = text;
    this.toastBox.classList.toggle('info', tone === 'info');
    this.toastBox.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastBox.classList.remove('show'), 3500);
  }

  /** Spoken text for screen readers (board focus, prompts). */
  announce(text: string): void {
    this.live.textContent = text;
  }

  private panel(p: PlayerPanel): HTMLElement {
    const name = playerName(p.id);
    const awards = [
      p.longestRoad &&
        h('span', {
          cls: 'award',
          text: '🛤',
          aria: t('hud.longest'),
          attrs: { role: 'img', title: t('hud.longest') },
        }),
      p.largestArmy &&
        h('span', {
          cls: 'award',
          text: '⚔',
          aria: t('hud.largest'),
          attrs: { role: 'img', title: t('hud.largest') },
        }),
    ];
    return h(
      'section',
      {
        cls: `pcard paper${p.active ? ' active' : ''}`,
        aria: t('hud.playerAria', {
          name,
          points: t('hud.points', { n: p.vp }),
          cards: t('hud.cards', { n: p.cards }),
          dev: t('hud.devCount', { n: p.devCards }),
          knights: t('hud.knights', { n: p.knights }),
        }),
        attrs: { 'data-seat': String(p.id), role: 'group', tabindex: '0' },
      },
      avatar(p.id),
      h(
        'div',
        { cls: 'pinfo', attrs: { 'aria-hidden': 'true' } },
        h('b', { text: p.you ? `${name} (${t('hud.you')})` : name }),
        h('span', { cls: 'vp', text: t('hud.points', { n: p.vp }) }),
        h(
          'span',
          { cls: 'sub' },
          h('span', { text: `🂠 ${p.cards}` }),
          h('span', { text: `✦ ${p.devCards}` }),
          h('span', { text: `♞ ${p.knights}` }),
          ...awards,
        ),
      ),
    );
  }

  update(m: HudModel): void {
    clear(this.opp);
    this.panels = [];
    for (const p of m.players) {
      if (p.you) continue;
      const el = this.panel(p);
      this.panels[p.id] = el;
      this.opp.append(el);
    }
    const mine = m.players.find((p) => p.you);
    clear(this.me);
    if (mine) {
      this.me.append(
        avatar(mine.id),
        h(
          'div',
          { cls: 'pinfo' },
          h('b', { text: `${playerName(mine.id)} (${t('hud.you')})` }),
          h('span', { cls: 'vp', text: t('hud.points', { n: mine.vp }) }),
          h('span', {
            cls: 'sub',
            text: t('hud.pieces', {
              r: mine.piecesLeft.road,
              s: mine.piecesLeft.settlement,
              c: mine.piecesLeft.city,
            }),
          }),
        ),
      );
      this.me.classList.toggle('active', mine.active);
    }
    this.status.textContent = m.status;
    this.turnBox.textContent = t('hud.turn', { n: m.turn });

    // fanned resource cards: one card per resource held, count on the face
    clear(this.hand);
    const held = RESOURCES.filter((r) => m.hand[r] > 0);
    this.hand.setAttribute(
      'aria-label',
      held.length ? t('hud.handLabel', { hand: fmtHand(m.hand) }) : t('hud.handEmpty'),
    );
    held.forEach((r, i) => {
      const mid = (held.length - 1) / 2;
      this.hand.append(
        h(
          'div',
          {
            cls: `rcard res-${r}`,
            aria: t('hud.cardAria', { n: m.hand[r], res: resName(r) }),
            attrs: { role: 'img', 'data-res': r },
            style: { '--rot': `${(i - mid) * 7}deg`, '--lift': `${Math.abs(i - mid) * 3}px` },
          },
          h('span', { cls: 'art', attrs: { 'aria-hidden': 'true' } }),
          h('b', { cls: 'n', text: String(m.hand[r]), attrs: { 'aria-hidden': 'true' } }),
          h('span', { cls: 'nm', text: resName(r), attrs: { 'aria-hidden': 'true' } }),
        ),
      );
    });

    clear(this.devFan);
    m.devCards.forEach((d, i) => {
      const mid = (m.devCards.length - 1) / 2;
      const note = d.playable ? '' : d.isNew ? t('hud.devNew') : t('hud.devUnplayable');
      const b = h('button', {
        cls: `rcard dev${d.playable ? ' playable' : ''}`,
        aria: `${t('hud.devAria', { name: devName(d.kind), desc: devDesc(d.kind) })}${note ? ` (${note})` : ''}`,
        attrs: {
          type: 'button',
          ...(d.playable ? {} : { 'aria-disabled': 'true' }),
          'data-dev': d.kind,
        },
        style: { '--rot': `${(i - mid) * 7}deg`, '--lift': `${Math.abs(i - mid) * 3}px` },
        on: {
          click: () => {
            if (d.playable) this.onPlayDev?.(d.kind);
          },
        },
      });
      b.append(
        h('b', { cls: 'nm', text: devName(d.kind), attrs: { 'aria-hidden': 'true' } }),
        h('span', { cls: 'ds', text: devDesc(d.kind), attrs: { 'aria-hidden': 'true' } }),
      );
      this.devFan.append(b);
    });

    clear(this.diceBox);
    if (m.dice) {
      this.diceBox.setAttribute('aria-label', t('hud.dice', { a: m.dice[0], b: m.dice[1] }));
      this.diceBox.setAttribute('role', 'img');
      for (const n of m.dice)
        this.diceBox.append(
          h('span', { cls: 'die', text: String(n), attrs: { 'aria-hidden': 'true' } }),
        );
    } else {
      this.diceBox.removeAttribute('role');
      this.diceBox.removeAttribute('aria-label');
    }

    for (const [id, b] of Object.entries(this.btn)) {
      const ok = m.can[id as keyof HudModel['can']];
      b.disabled = !ok;
      if (['road', 'settlement', 'city'].includes(id))
        b.setAttribute('aria-pressed', String(m.mode === id));
      b.classList.toggle('on', m.mode === id);
    }

    if (m.log.length !== this.logCount) {
      this.logCount = m.log.length;
      clear(this.logList);
      for (const line of m.log.slice(-60)) this.logList.append(h('li', { text: line }));
      this.logList.lastElementChild?.scrollIntoView({ block: 'nearest' });
      this.logBox.scrollTop = this.logBox.scrollHeight;
    }
    this.devBox.hidden = m.dev === null;
    this.devBox.textContent = m.dev ?? '';
  }

  private onPlayDev: ((k: DevCard) => void) | null = null;
  setPlayDev(fn: (k: DevCard) => void): void {
    this.onPlayDev = fn;
  }

  /** Canvas-space point where cards for `who` should land. */
  anchorFor = (who: PlayerId | 'bank'): { x: number; y: number } | null => {
    const target = who === 'bank' ? this.bank : (this.panels[who] ?? this.hand);
    const r = target.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  insets = (): { top: number; right: number; bottom: number; left: number } => {
    const top = this.opp.getBoundingClientRect().bottom + 4;
    const bottom = window.innerHeight - this.status.getBoundingClientRect().top + 4;
    return { top, right: 0, bottom, left: 0 };
  };
}
