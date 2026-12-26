/**
 * Which panels exist, where each sits per window size, and how it starts. The screens' own CSS owns
 * the coordinates of a slot; to move a panel, give it another slot here.
 */
import { h } from './dom';
import { icon } from './icons';

export type Size = 'desktop' | 'tablet' | 'phone';
/** `compact` is the small form of a panel that can open: two log lines, or the raid as steps. */
export type Look = 'open' | 'compact' | 'closed';
export type Slot =
  | 'left-1'
  | 'left-2'
  | 'right-2'
  | 'row-start'
  | 'row-end'
  | 'side-top'
  | 'side-bottom'
  | 'whole'
  | 'bottom';

export interface PanelSpec {
  readonly slot: Readonly<Record<Size, Slot>>;
  readonly start: Readonly<Record<Size, Look>>;
}
const at = (desktop: Slot, tablet: Slot, phone: Slot): PanelSpec['slot'] => ({
  desktop,
  tablet,
  phone,
});
const starts = (desktop: Look, tablet: Look, phone: Look): PanelSpec['start'] => ({
  desktop,
  tablet,
  phone,
});
const CLOSED = starts('closed', 'closed', 'closed');

export const PANELS = {
  // against bots
  raid: { slot: at('left-1', 'left-1', 'row-start'), start: starts('open', 'compact', 'compact') },
  tracks: { slot: at('left-2', 'left-2', 'row-end'), start: starts('open', 'compact', 'compact') },
  log: {
    slot: at('right-2', 'right-2', 'bottom'),
    start: starts('compact', 'compact', 'closed'),
  },
  costs: { slot: at('side-bottom', 'side-bottom', 'bottom'), start: CLOSED },
  // on the table
  'table-raid': { slot: at('side-top', 'side-top', 'bottom'), start: CLOSED },
  'table-book': { slot: at('whole', 'whole', 'whole'), start: CLOSED },
  'table-log': { slot: at('side-top', 'side-top', 'bottom'), start: CLOSED },
  'table-player': { slot: at('side-bottom', 'side-bottom', 'bottom'), start: CLOSED },
  'table-develop': { slot: at('side-bottom', 'side-bottom', 'bottom'), start: CLOSED },
} as const satisfies Record<string, PanelSpec>;
export type PanelId = keyof typeof PANELS;

/** Phone up to 700 px; a tablet up to 1100 px. */
export const sizeOf = (width: number): Size =>
  width <= 700 ? 'phone' : width <= 1100 ? 'tablet' : 'desktop';

/**
 * What every panel looks like after `id` was pressed. A panel that starts open just folds to its
 * small form; the others are sheets, and only one sheet is open at a time.
 */
export function press(
  looks: Readonly<Partial<Record<PanelId, Look>>>,
  id: PanelId,
  size: Size,
): Partial<Record<PanelId, Look>> {
  const start = (p: PanelId): Look => PANELS[p].start[size];
  if (looks[id] === 'open') return { ...looks, [id]: start(id) === 'open' ? 'compact' : start(id) };
  const next = { ...looks, [id]: 'open' as Look };
  if (start(id) !== 'open')
    for (const p of Object.keys(looks) as PanelId[])
      if (p !== id && start(p) !== 'open') next[p] = start(p);
  return next;
}

export interface PanelStore {
  load(): string;
  save(folded: string): void;
}

/** The panels of one screen: keeps their looks, their buttons and the focus right. */
export class PanelSet {
  private readonly els = new Map<PanelId, HTMLElement>();
  private readonly openers = new Map<PanelId, HTMLElement[]>();
  private looks: Partial<Record<PanelId, Look>> = {};
  private size: Size = sizeOf(window.innerWidth);
  private readonly onResize = () => this.fit();

  constructor(
    private readonly changed: (id: PanelId | null) => void = () => undefined,
    /** Remembers the panels that start open and were folded away. */
    private readonly store: PanelStore | null = null,
  ) {
    window.addEventListener('resize', this.onResize);
  }

  add(id: PanelId, el: HTMLElement, ...openers: HTMLElement[]): void {
    el.classList.add('panel');
    el.id ||= `panel-${id}`;
    this.els.set(id, el);
    this.openers.set(id, openers);
    for (const b of openers) {
      b.setAttribute('aria-controls', el.id);
      b.addEventListener('click', () => this.toggle(id));
    }
    this.looks[id] = this.first(id);
    this.show();
  }

  look(id: PanelId): Look {
    return this.looks[id] ?? 'closed';
  }

  toggle(id: PanelId): void {
    const was = this.looks;
    const from = document.activeElement;
    this.looks = press(was, id, this.size);
    if (PANELS[id].start[this.size] === 'open') this.store?.save(this.folded().join(','));
    this.show();
    const el = this.els.get(id);
    const opened = this.look(id) === 'open';
    // a sheet covers or replaces its own button, so the focus goes along with it
    const gone = from !== null && from.getClientRects().length === 0;
    if (opened && (this.size !== 'desktop' || gone))
      el?.querySelector<HTMLElement>('.shut')?.focus();
    else if (!opened && el?.contains(from))
      this.openers
        .get(id)
        ?.find((b) => b.getClientRects().length > 0)
        ?.focus();
    this.changed(opened ? id : null);
  }

  open(id: PanelId): void {
    if (this.look(id) !== 'open') this.toggle(id);
  }

  /** Closes the open sheet, if there is one. */
  close(): boolean {
    const id = [...this.els.keys()].find(
      (p) => this.look(p) === 'open' && PANELS[p].start[this.size] !== 'open',
    );
    if (id) this.toggle(id);
    return id !== undefined;
  }

  /** Where the panel sits in this window. */
  slot(id: PanelId): Slot {
    return PANELS[id].slot[this.size];
  }

  destroy(): void {
    window.removeEventListener('resize', this.onResize);
  }

  private folded(): string[] {
    return [...this.els.keys()].filter(
      (p) => PANELS[p].start[this.size] === 'open' && this.look(p) !== 'open',
    );
  }

  private first(id: PanelId): Look {
    const start = PANELS[id].start[this.size];
    return start === 'open' && this.store?.load().split(',').includes(id) ? 'compact' : start;
  }

  /** Another size means other places, so every panel starts again. */
  private fit(): void {
    const size = sizeOf(window.innerWidth);
    if (size === this.size) return;
    this.size = size;
    for (const id of this.els.keys()) this.looks[id] = this.first(id);
    this.show();
    this.changed(null);
  }

  private show(): void {
    for (const [id, el] of this.els) {
      const look = this.look(id);
      el.dataset['slot'] = PANELS[id].slot[this.size];
      el.dataset['look'] = look;
      el.hidden = look === 'closed';
      for (const b of this.openers.get(id) ?? [])
        b.setAttribute('aria-expanded', String(look === 'open'));
    }
  }
}

/**
 * The button that opens a panel out of its small form: it covers all of it, and shrinks to a corner
 * on a panel that may stay open.
 */
export const peek = (label: string): HTMLButtonElement =>
  h('button', { cls: 'peek', aria: label, attrs: { type: 'button', title: label } }, icon('fold'));

/** Heading row of a panel, with the button that closes it. */
export const panelHead = (title: string, shut: HTMLElement, ...more: Node[]): HTMLElement =>
  h('header', { cls: 'panel-head' }, h('h2', { text: title }), ...more, shut);
