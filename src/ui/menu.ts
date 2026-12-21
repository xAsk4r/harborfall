import { button, h } from './dom';
import { t } from './i18n';

export type Level = 'easy' | 'normal' | 'hard';
const LEVELS: readonly Level[] = ['easy', 'normal', 'hard'];

export interface MenuModel {
  /** Short description of the saved game, or null when there is none. */
  readonly saved: { readonly turn: number; readonly vp: number } | null;
  readonly corrupt: boolean;
  readonly showTutorial: boolean;
  /** Levels for the three bot seats (1..3), in seat order. */
  onNew(seed: number | null, tutorial: boolean, levels: readonly [Level, Level, Level]): void;
  onContinue(): void;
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
  const selects = [1, 2, 3].map((n) =>
    h(
      'select',
      { cls: 'field', attrs: { id: `lvl${n}`, 'aria-label': t('menu.bot', { n }) } },
      ...LEVELS.map((l) =>
        h('option', {
          text: t(`level.${l}`),
          attrs: { value: l, ...(l === 'normal' ? { selected: '' } : {}) },
        }),
      ),
    ),
  );
  const start = () => {
    const raw = seedInput.value.trim();
    const levels = selects.map((s) => (s as HTMLSelectElement).value as Level);
    m.onNew(
      /^\d+$/.test(raw) ? Number(raw) : null,
      tutorial.checked,
      levels as [Level, Level, Level],
    );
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
    ...selects.flatMap((s, i) => [
      h('label', { cls: 'lbl', attrs: { for: `lvl${i + 1}` }, text: t('menu.bot', { n: i + 1 }) }),
      s,
    ]),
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
