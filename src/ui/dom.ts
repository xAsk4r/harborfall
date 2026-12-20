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
