import { button, h } from './dom';
import { t } from './i18n';

export type Level = 'easy' | 'normal' | 'hard';
export type Mode = 'base' | 'expansion';
const LEVELS: readonly Level[] = ['easy', 'normal', 'hard'];
const MODES: readonly Mode[] = ['base', 'expansion'];

/** The menu's last choices (the app stores them). */
export interface MenuPrefs {
  readonly mode: Mode;
  /** Levels for the three bot seats (1..3), in seat order. */
  readonly levels: readonly [Level, Level, Level];
}

export interface MenuModel {
  /** Short description of the saved game, or null when there is none. */
  readonly saved: { readonly turn: number; readonly vp: number } | null;
  readonly corrupt: boolean;
  readonly showTutorial: boolean;
  readonly prefs: MenuPrefs;
  onNew(seed: number | null, tutorial: boolean, prefs: MenuPrefs): void;
  onContinue(): void;
}

/** A radio group as a fieldset: arrow keys move between options, as native radios do. */
function radios<T extends string>(
  name: string,
  legend: string,
  values: readonly T[],
  current: T,
  label: (v: T) => string,
  desc: (v: T) => string,
): { el: HTMLElement; value: () => T } {
  const inputs = values.map((v) =>
    h('input', {
      aria: `${legend}: ${label(v)}`,
      attrs: {
        type: 'radio',
        name,
        value: v,
        id: `${name}-${v}`,
        'aria-describedby': `${name}-${v}-d`,
        ...(v === current ? { checked: '' } : {}),
      },
    }),
  );
  const el = h(
    'fieldset',
    { cls: 'choice-set', attrs: { 'data-group': name } },
    h('legend', { cls: 'lbl', text: legend }),
    ...values.map((v, i) =>
      h(
        'label',
        { cls: 'choice', attrs: { for: `${name}-${v}` } },
        inputs[i] as HTMLElement,
        h('b', { text: label(v) }),
        h('small', { text: desc(v), attrs: { id: `${name}-${v}-d` } }),
      ),
    ),
  );
  const value = () => {
    const on = inputs.find((x) => (x as HTMLInputElement).checked) as HTMLInputElement | undefined;
    return (on?.value ?? current) as T;
  };
  return { el, value };
}

/** Main menu. Static HTML only, so the first paint never waits for the game code. */
export function showMenu(host: HTMLElement, m: MenuModel): () => void {
  const seedInput = h('input', {
    cls: 'field',
    attrs: {
      id: 'seed',
      type: 'text',
      inputmode: 'numeric',
      pattern: '[0-9]*',
      autocomplete: 'off',
      'aria-describedby': 'seed-hint',
      maxlength: '9',
    },
  });
  const tutorial = h('input', {
    attrs: { type: 'checkbox', id: 'tut', ...(m.showTutorial ? { checked: '' } : {}) },
  });
  const status = h('p', {
    cls: 'error',
    attrs: { role: 'alert' },
    text: m.corrupt ? t('menu.corrupt') : '',
  });
  const mode = radios(
    'mode',
    t('menu.mode'),
    MODES,
    m.prefs.mode,
    (v) => t(`mode.${v}`),
    (v) => t(`mode.${v}.desc`),
  );
  const seats = [1, 2, 3].map((n) =>
    radios(
      `lvl${n}`,
      t('menu.bot', { name: t(`player.${n}` as 'player.1') }),
      LEVELS,
      m.prefs.levels[n - 1] as Level,
      (v) => t(`level.${v}`),
      (v) => t(`level.${v}.desc`),
    ),
  );
  const start = () => {
    const raw = seedInput.value.trim();
    m.onNew(/^\d+$/.test(raw) ? Number(raw) : null, tutorial.checked, {
      mode: mode.value(),
      levels: seats.map((s) => s.value()) as unknown as [Level, Level, Level],
    });
  };
  const form = h(
    'form',
    {
      cls: 'menu-form',
      on: {
        submit: (e) => {
          e.preventDefault();
          start();
        },
      },
      attrs: { 'aria-label': t('menu.options') },
    },
    h('label', { cls: 'lbl', attrs: { for: 'seed' }, text: t('menu.seed') }),
    seedInput,
    h('p', { cls: 'hint', attrs: { id: 'seed-hint' }, text: t('menu.seedHint') }),
    mode.el,
    h(
      'details',
      { cls: 'bots' },
      h('summary', { cls: 'lbl', text: t('menu.bots') }),
      ...seats.map((x) => x.el),
    ),
    h(
      'label',
      { cls: 'check', attrs: { for: 'tut' } },
      tutorial,
      h('span', { text: t('menu.tutorial') }),
    ),
    h('button', {
      cls: 'btn primary big',
      text: t('menu.new'),
      aria: t('menu.new'),
      attrs: { type: 'submit', id: 'btn-new' },
    }),
  );
  const root = h(
    'main',
    { cls: 'menu' },
    h(
      'div',
      { cls: 'logo', attrs: { 'aria-hidden': 'true' } },
      ...Array.from({ length: 7 }, (_, i) => h('i', { cls: `hx hx${i}` })),
    ),
    h(
      'h1',
      { attrs: { 'aria-label': t('app.title') } },
      h('span', { cls: 'title-line', text: t('app.titleLine1') }),
      h('span', { cls: 'title-line', text: t('app.titleLine2') }),
    ),
    h('p', { cls: 'tagline', text: t('app.tagline') }),
    m.saved
      ? h(
          'div',
          { cls: 'continue' },
          button(t('menu.continue'), () => m.onContinue(), 'btn primary big', {
            attrs: { id: 'btn-continue' },
          }),
          h('p', {
            cls: 'hint',
            text: t('menu.continueInfo', { turn: m.saved.turn, vp: m.saved.vp }),
          }),
        )
      : null,
    form,
    status,
  );
  host.replaceChildren(root);
  (m.saved ? root.querySelector<HTMLElement>('#btn-continue') : seedInput)?.focus();
  return () => root.remove();
}
