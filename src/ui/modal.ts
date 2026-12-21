import { RESOURCES, type Card, type Hand } from '../engine';
import { DEFAULT_THEME, css } from '../render/theme';
import { button, clear, h } from './dom';
import { cardName, t } from './i18n';

let counter = 0;

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Accessible modal: role=dialog, focus trap, Esc to close (when closable), focus restore. */
export class Modal {
  readonly body = h('div', { cls: 'modal-body' });
  readonly footer = h('div', { cls: 'modal-footer' });
  readonly el: HTMLElement;
  private readonly titleEl: HTMLElement;
  private prev: Element | null = null;
  private open = false;

  constructor(
    title: string,
    private readonly opts: { closable?: boolean; onClose?: () => void; cls?: string } = {},
  ) {
    const id = `modal-title-${counter++}`;
    this.titleEl = h('h2', { cls: 'modal-title', text: title, attrs: { id } });
    const panel = h(
      'div',
      {
        cls: `modal paper ${opts.cls ?? ''}`,
        attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id },
      },
      this.titleEl,
      this.body,
      this.footer,
    );
    if (opts.closable) {
      panel.prepend(
        h('button', {
          cls: 'modal-x',
          text: '×',
          aria: t('dlg.close'),
          attrs: { type: 'button' },
          on: { click: () => this.close() },
        }),
      );
    }
    this.el = h('div', { cls: 'modal-backdrop' }, panel);
    this.el.addEventListener('keydown', (e) => this.onKey(e));
  }

  setTitle(title: string): void {
    this.titleEl.textContent = title;
  }

  show(): this {
    if (this.open) return this;
    this.open = true;
    this.prev = document.activeElement;
    document.body.append(this.el);
    queueMicrotask(() => this.focusFirst());
    return this;
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.el.remove();
    if (this.prev instanceof HTMLElement) this.prev.focus();
    this.opts.onClose?.();
  }

  get isOpen(): boolean {
    return this.open;
  }

  focusFirst(): void {
    const first = this.el.querySelector<HTMLElement>(
      `.modal-body ${FOCUSABLE}, .modal-footer ${FOCUSABLE}`,
    );
    (first ?? this.el.querySelector<HTMLElement>('.modal'))?.focus();
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape' && this.opts.closable) {
      e.stopPropagation();
      this.close();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = [...this.el.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0] as HTMLElement;
    const last = items[items.length - 1] as HTMLElement;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
}

/** Resource colour chip used in steppers and pickers. */
export function resChip(r: Card): HTMLElement {
  const color =
    r === 'fabric' || r === 'ingot' || r === 'scroll'
      ? DEFAULT_THEME.commodity[r]
      : DEFAULT_THEME.resource[r].color;
  return h('i', {
    cls: `pip res-${r}`,
    attrs: { 'aria-hidden': 'true', style: `background:${css(color)}` },
  });
}

/** `[−] n [+]` control for one resource. */
export function stepper(
  res: Card,
  value: number,
  max: number,
  onChange: (next: number) => void,
): HTMLElement {
  const name = cardName(res);
  return h(
    'div',
    { cls: 'stepper', attrs: { 'data-res': res } },
    resChip(res),
    h('span', { cls: 'sname', text: name }),
    button('−', () => onChange(Math.max(0, value - 1)), 'btn small', {
      attrs: { 'aria-label': t('dlg.dec', { res: name }) },
    }),
    h('output', { cls: 'sval', text: String(value), attrs: { 'aria-label': `${name}: ${value}` } }),
    button('+', () => onChange(Math.min(max, value + 1)), 'btn small', {
      attrs: { 'aria-label': t('dlg.inc', { res: name }) },
    }),
  );
}

export const zeroHand = (): Hand => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 });
export const sumHand = (x: Hand): number => RESOURCES.reduce((n, r) => n + x[r], 0);
export { clear };
