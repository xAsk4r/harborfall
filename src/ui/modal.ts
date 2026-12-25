import { h } from './dom';
import { t } from './i18n';
import { motionMs } from './motion';
import { iconButton } from './parts';

import './dialogs.css';

let counter = 0;
/** What is left on screen of the dialog closed last, while it fades. */
let ghost: HTMLElement | null = null;

/**
 * Fades a picture of a closed dialog. The dialog itself is gone at once, so focus, handlers and a
 * dialog that opens next never wait; the picture has no names, ids or controls anyone could reach.
 */
function fadeOut(el: HTMLElement): void {
  ghost?.remove();
  const ms = motionMs('leave');
  if (ms === 0) return;
  const g = el.cloneNode(true) as HTMLElement;
  for (const e of [g, ...g.querySelectorAll<HTMLElement>('*')])
    for (const name of ['id', 'role', 'data-act', 'data-tab', 'data-res', 'aria-label', 'name'])
      e.removeAttribute(name);
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  g.classList.add('leaving');
  g.scrollTop = el.scrollTop;
  document.body.append(g);
  ghost = g;
  window.setTimeout(() => {
    g.remove();
    if (ghost === g) ghost = null;
  }, ms);
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The one dialog frame of both modes: heading, contents that scroll, buttons that stay in sight.
 * role=dialog, focus trap, Esc to close (when closable), focus restore.
 */
export class Modal {
  readonly body = h('div', { cls: 'modal-body' });
  readonly footer = h('div', { cls: 'modal-footer' });
  readonly el: HTMLElement;
  private readonly titleEl: HTMLElement;
  private prev: Element | null = null;
  private open = false;

  constructor(
    title: string,
    private readonly opts: {
      closable?: boolean;
      onClose?: () => void;
      cls?: string;
      /** A picture before the title, such as the seal of a player. */
      lead?: Node;
      style?: Readonly<Record<string, string>>;
    } = {},
  ) {
    const id = `modal-title-${counter++}`;
    this.titleEl = h('h2', { cls: 'modal-title', text: title, attrs: { id } });
    const panel = h(
      'div',
      {
        cls: `modal panel solid ${opts.cls ?? ''}`.trim(),
        attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id },
        style: opts.style ?? {},
      },
      h(
        'header',
        { cls: 'modal-head' },
        opts.lead,
        this.titleEl,
        opts.closable
          ? iconButton('close', t('dlg.close'), () => this.close(), { cls: 'small modal-x' })
          : null,
      ),
      this.body,
      this.footer,
    );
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
    // one dialog straight after another: the backdrop stays, only the panel changes
    this.el.classList.toggle('swap', ghost !== null);
    ghost?.remove();
    ghost = null;
    document.body.append(this.el);
    queueMicrotask(() => this.focusFirst());
    return this;
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    fadeOut(this.el);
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
