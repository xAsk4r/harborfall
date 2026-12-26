/**
 * The viewer's hand in the bot game: goods with their numbers, and the cards that can be played.
 * The elements stay between updates, so a card keeps its focus and can move.
 */
import { COMMODITIES, RESOURCES, type BoonId, type Card, type DevCard } from '../engine';
import { card, faceOf } from './cards';
import { button, h, keyed } from './dom';
import { cardName, fmtHand, t, trackName } from './i18n';
import { Modal } from './modal';
import { motionMs } from './motion';
import { letGo, turnOver } from './paper';
import type { HudModel } from './model';

type SpecialId = DevCard | BoonId;
interface Special {
  readonly key: string;
  readonly id: SpecialId;
  readonly label: string;
  /** Why it cannot be played now; null when it can. */
  readonly why: string | null;
}

export interface HandHandlers {
  playDev(id: DevCard): void;
  playBoon(id: BoonId): void;
  /** Says why a pressed card stays in the hand. */
  say(why: string): void;
}

const isDev = (id: SpecialId): id is DevCard => faceOf(id).kind === 'dev';

/** Two equal cards need two names, or one element would stand for both. */
function numbered(cards: readonly Omit<Special, 'key'>[]): Special[] {
  const seen = new Map<string, number>();
  return cards.map((c) => {
    const n = (seen.get(c.id) ?? 0) + 1;
    seen.set(c.id, n);
    return { ...c, key: `${c.id}-${n}` };
  });
}

function specials(m: HudModel): Special[] {
  if (m.x)
    return numbered(
      m.x.boons.map((b) => ({
        id: b.id,
        label: t('x.boonAria', {
          deck: trackName(b.deck),
          name: t(`boon.${b.id}.name`),
          text: t(`boon.${b.id}.text`),
        }),
        why: b.playable ? null : m.open ? t('hud.devUnplayable') : m.status,
      })),
    );
  return numbered(
    m.devCards.map((d) => {
      const why = d.playable ? null : t(d.isNew ? 'hud.devNew' : 'hud.devUnplayable');
      const label = t('hud.devAria', { name: t(`dev.${d.kind}`), desc: t(`devDesc.${d.kind}`) });
      return { id: d.kind, label: why ? `${label} (${why})` : label, why };
    }),
  );
}

export class HandView {
  readonly goods = h('div', { cls: 'fan hand', attrs: { role: 'group' } });
  readonly cards = h('div', { cls: 'fan specials', attrs: { role: 'group' } });
  readonly el = h('div', { cls: 'hud-hands' }, this.goods, this.cards);
  /** The whole text of the card under the pointer or the focus. */
  readonly reader = h('div', { cls: 'reader', attrs: { 'aria-hidden': 'true' } });
  private now = new Map<string, Special>();
  /** Drawn, but still on the way: their places are open and the cards turn over when they come. */
  private coming: HTMLElement[] = [];
  private drawn = false;
  private byFinger = false;
  private open: Modal | null = null;

  constructor(private readonly on: HandHandlers) {
    this.reader.hidden = true;
    this.cards.addEventListener('pointerdown', (e) => (this.byFinger = e.pointerType === 'touch'));
    // the keyboard never reads by touching twice
    this.cards.addEventListener('keydown', () => (this.byFinger = false));
  }

  update(m: HudModel): void {
    this.updateGoods(m);
    // whatever was on its way has come by the next change
    this.arrived(true);
    const now = specials(m);
    const had = this.now;
    this.now = new Map(now.map((c) => [c.key, c]));
    const gone = [...this.cards.children].flatMap((el) =>
      el instanceof HTMLElement &&
      had.has(el.dataset['key'] ?? '') &&
      !this.now.has(el.dataset['key'] ?? '')
        ? [letGo(el)]
        : [],
    );
    this.cards.hidden = now.length === 0;
    this.cards.style.setProperty('--n', String(now.length));
    this.cards.setAttribute(
      'aria-label',
      m.x
        ? `${t('x.boons')}: ${t('x.boonCount', { n: now.length, max: m.x.boonLimit })}`
        : t('hud.devHand'),
    );
    keyed(
      this.cards,
      now,
      (c) => c.key,
      (c) => this.slot(c),
      (el, c) => {
        const b = el.firstElementChild as HTMLElement;
        b.classList.toggle('playable', c.why === null);
        b.setAttribute('aria-label', c.label);
        if (c.why === null) b.removeAttribute('aria-disabled');
        else b.setAttribute('aria-disabled', 'true');
      },
    );
    if (!this.reader.hidden && !this.now.has(this.reader.dataset['of'] ?? '')) this.hide();
    for (const go of gone) go();
    if (this.drawn && motionMs('flip') > 0)
      for (const el of this.cards.children)
        if (el instanceof HTMLElement && !had.has(el.dataset['key'] ?? '')) {
          el.classList.add('coming');
          this.coming.push(el);
        }
    this.drawn = true;
  }

  /** A card reached the hand: the first one that was awaited turns over, or `all` of them. */
  arrived(all = false): void {
    for (const el of this.coming.splice(0, all ? this.coming.length : 1)) {
      el.classList.remove('coming');
      const face = el.firstElementChild;
      if (face instanceof HTMLElement) turnOver(face);
    }
  }

  close(): void {
    this.open?.close();
    this.hide();
  }

  private updateGoods(m: HudModel): void {
    const count = (c: Card): number =>
      c === 'fabric' || c === 'ingot' || c === 'scroll' ? (m.x?.commodities[c] ?? 0) : m.hand[c];
    const held = [...RESOURCES, ...COMMODITIES].filter((c) => count(c) > 0);
    this.goods.style.setProperty('--n', String(held.length));
    this.goods.classList.toggle('none', held.length === 0);
    this.goods.dataset['none'] = t('hud.handEmpty');
    this.goods.setAttribute(
      'aria-label',
      held.length > 0
        ? t('hud.handLabel', { hand: fmtHand(m.hand, m.x?.commodities) })
        : t('hud.handEmpty'),
    );
    keyed(
      this.goods,
      held,
      (c) => c,
      (c) => {
        const kind = (COMMODITIES as readonly Card[]).includes(c) ? 'data-com' : 'data-res';
        return h(
          'div',
          { cls: 'slot' },
          card(c, { size: 'hand', count: count(c), attrs: { [kind]: c } }),
        );
      },
      (el, c) => {
        const n = String(count(c));
        const number = el.querySelector('.count');
        if (number && number.textContent !== n) number.textContent = n;
        el.firstElementChild?.setAttribute(
          'aria-label',
          t('hud.cardAria', { n, res: cardName(c) }),
        );
      },
    );
  }

  private slot(c: Special): HTMLElement {
    const el = card(c.id, {
      size: 'hand',
      label: c.label,
      press: () => this.press(c.key),
      attrs: { [isDev(c.id) ? 'data-dev' : 'data-boon']: c.id },
    });
    // the open card says it all; a second bubble from the browser would only cover it
    el.removeAttribute('title');
    const slot = h('div', { cls: 'slot' }, el);
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch') this.show(c.key, el);
    });
    el.addEventListener('pointerleave', () => this.hide());
    el.addEventListener('focus', () => el.matches(':focus-visible') && this.show(c.key, el));
    el.addEventListener('blur', () => this.hide());
    return slot;
  }

  private press(key: string): void {
    const c = this.now.get(key);
    if (!c) return;
    this.hide();
    if (this.byFinger) this.read(c);
    else if (c.why === null) this.play(c.id);
    else this.on.say(c.why);
  }

  private play(id: SpecialId): void {
    if (isDev(id)) this.on.playDev(id);
    else this.on.playBoon(id);
  }

  /** A finger cannot hover, so the first touch opens the card and a button plays it. */
  private read(c: Special): void {
    this.open?.close();
    const modal = new Modal(t(isDev(c.id) ? 'hud.devHand' : 'x.boons'), {
      closable: true,
      cls: 'read-card',
      onClose: () => (this.open = null),
    });
    modal.body.append(card(c.id, { size: 'full' }));
    if (c.why !== null) modal.body.append(h('p', { cls: 'why', text: c.why }));
    if (c.why === null)
      modal.footer.append(
        button(
          t('prompt.confirm'),
          () => {
            modal.close();
            // the game may have moved on while the card was being read
            const now = this.now.get(c.key);
            if (now?.why === null) this.play(c.id);
            else if (now) this.on.say(now.why ?? '');
          },
          'btn primary',
          { attrs: { 'data-act': 'card-play' } },
        ),
      );
    modal.footer.append(
      button(t(c.why === null ? 'choice.cancel' : 'dlg.close'), () => modal.close(), 'btn', {
        attrs: { 'data-act': 'card-back' },
      }),
    );
    this.open = modal.show();
  }

  private show(key: string, by: HTMLElement): void {
    const c = this.now.get(key);
    if (!c) return;
    this.reader.replaceChildren(
      card(c.id, {
        size: 'full',
        foot: h('p', { cls: c.why === null ? 'hint' : 'why', text: c.why ?? t('card.press') }),
      }),
    );
    this.reader.dataset['of'] = key;
    this.reader.hidden = false;
    const at = by.getBoundingClientRect();
    const w = this.reader.offsetWidth;
    // physical sides: the place comes from the screen, the same in both writing directions
    // on a wide screen the free sea under the opponents, where it hides neither land nor harbors
    const over = window.innerWidth > 1100 ? Infinity : at.left + at.width / 2 - w / 2;
    const left = Math.max(8, Math.min(window.innerWidth - w - 14, over));
    const warned = document.querySelector('.boon-warn.over:not([hidden])')?.getBoundingClientRect();
    const foot = Math.min(at.top, warned?.top ?? Infinity);
    this.reader.style.left = `${left}px`;
    this.reader.style.bottom = `${window.innerHeight - foot + (warned ? 8 : 20)}px`;
  }

  private hide(): void {
    this.reader.hidden = true;
  }
}
