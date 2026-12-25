type Child = Node | string | null | undefined | false;

export interface Props {
  readonly cls?: string;
  /** Visible text; always pass a value that came from `t()`. */
  readonly text?: string;
  /** Accessible name (aria-label); always from `t()`. */
  readonly aria?: string;
  readonly attrs?: Readonly<Record<string, string>>;
  readonly on?: Readonly<Record<string, (e: Event) => void>>;
  readonly style?: Readonly<Record<string, string>>;
}

/** Tiny hyperscript helper so the UI stays plain DOM with no framework. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...kids: Child[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props.cls) e.className = props.cls;
  if (props.text !== undefined) e.textContent = props.text;
  if (props.aria !== undefined) e.setAttribute('aria-label', props.aria);
  for (const [k, v] of Object.entries(props.attrs ?? {})) e.setAttribute(k, v);
  for (const [k, fn] of Object.entries(props.on ?? {})) e.addEventListener(k, fn);
  for (const [k, v] of Object.entries(props.style ?? {})) e.style.setProperty(k, v);
  for (const kid of kids) if (kid !== null && kid !== undefined && kid !== false) e.append(kid);
  return e;
}

export const clear = (e: Element): void => e.replaceChildren();

/**
 * Makes the children of `parent` match `items` without rebuilding the ones that stay, so they keep
 * their focus and can move. `update` runs for new and kept children alike.
 */
export function keyed<T>(
  parent: HTMLElement,
  items: readonly T[],
  key: (x: T) => string,
  make: (x: T) => HTMLElement,
  update: (el: HTMLElement, x: T) => void = () => undefined,
): void {
  const old = new Map([...parent.children].map((e) => [(e as HTMLElement).dataset['key'], e]));
  const next = items.map((x) => {
    const el = (old.get(key(x)) as HTMLElement | undefined) ?? make(x);
    el.dataset['key'] = key(x);
    update(el, x);
    return el;
  });
  for (const e of [...parent.children]) if (!next.includes(e as HTMLElement)) e.remove();
  next.forEach((e, i) => {
    if (parent.children[i] !== e) parent.insertBefore(e, parent.children[i] ?? null);
  });
}

/** Button that always has an accessible name. */
export function button(
  label: string,
  onClick: () => void,
  cls = 'btn',
  extra: Omit<Props, 'text' | 'aria' | 'on' | 'cls'> = {},
): HTMLButtonElement {
  return h('button', {
    ...extra,
    cls,
    text: label,
    aria: label,
    attrs: { type: 'button', ...extra.attrs },
    on: { click: () => onClick() },
  });
}
