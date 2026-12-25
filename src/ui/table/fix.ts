/** Correction mode: takes the place of the tiles until the map is right again. */
import { TRACKS } from '../../engine';
import { button, h } from '../dom';
import { t, trackName } from '../i18n';
import { explain, guarded, options, seal, stepper, toggle } from '../parts';
import type { FixCount, FixTool, FixView, TableHandlers } from './view';

const TOKENS = ['2', '3', '4', '5', '6', '8', '9', '10', '11', '12'] as const;
const LEVELS = ['1', '2', '3'] as const;
const countName = (id: FixCount): string =>
  id === 'medals' || id === 'army' || id === 'raiders' ? t(`fix.${id}`) : trackName(id);

export interface FixPanel {
  readonly el: HTMLElement;
  update(f: FixView | null, name: string, undo: string | null): void;
}

export function fixPanel(
  on: Pick<TableHandlers, 'fix' | 'count' | 'award' | 'endFix' | 'tile'>,
  say: (why: string) => void,
): FixPanel {
  const badge = h('span', { cls: 'badge-slot' });
  const title = h('h2');
  const help = h('p', { cls: 'hint' });
  const tools = h('div', {
    cls: 'fix-tools',
    attrs: { role: 'group', 'aria-label': t('table.fix') },
  });
  const more = h('div', { cls: 'fix-more' });
  const undo = h('button', {
    cls: 'btn small',
    text: t('table.undo'),
    attrs: { type: 'button', 'data-act': 'fix-undo' },
    on: { click: guarded(() => on.tile('undo'), say) },
  });
  const el = h(
    'section',
    { cls: 'fix-panel panel solid', attrs: { 'aria-label': t('table.fix') } },
    h('header', { cls: 'panel-head' }, badge, title),
    help,
    tools,
    more,
    h(
      'footer',
      { cls: 'foot' },
      undo,
      button(t('table.fixDone'), on.endFix, 'btn primary', { attrs: { 'data-act': 'fix-done' } }),
    ),
  );
  el.hidden = true;
  let shown = '';

  /** What one tool still has to know. */
  const extras = (f: FixView): readonly Node[] => {
    if (f.tool === 'knight')
      return [
        options({
          name: 'fix-level',
          legend: t('fix.level'),
          values: LEVELS,
          value: String(f.level) as '1',
          label: (v) => v,
          kind: 'segment',
          onChange: (v) => on.fix({ level: Number(v) as 1 }),
        }).el,
        toggle({
          id: 'fix-active',
          label: t('fix.active'),
          on: f.active,
          onChange: (active) => on.fix({ active }),
        }).el,
      ];
    if (f.tool === 'capital')
      return [
        options({
          name: 'fix-track',
          legend: t('fix.track'),
          values: TRACKS,
          value: f.track,
          label: trackName,
          kind: 'segment',
          onChange: (track) => on.fix({ track }),
        }).el,
      ];
    if (f.tool === 'token')
      return [
        options({
          name: 'fix-token',
          legend: t('fix.number'),
          values: TOKENS,
          value: String(f.token) as '2',
          label: (v) => v,
          kind: 'segment',
          onChange: (v) => on.fix({ token: Number(v) }),
        }).el,
      ];
    if (f.tool !== 'counts') return [];
    return [
      ...f.counts.map(
        (c) =>
          stepper({
            name: countName(c.id),
            less: `${t('table.less')} ${countName(c.id)}`,
            more: `${t('table.more')} ${countName(c.id)}`,
            value: c.n,
            max: c.max,
            lead: [h('b', { cls: 'sname', text: countName(c.id) })],
            onChange: (n) => on.count(c.id, n),
            attrs: { 'data-step': c.id },
          }).el,
      ),
      ...f.awards.flatMap((a) =>
        a.can || a.on
          ? [
              toggle({
                id: `fix-${a.id}`,
                label: t(`fix.${a.id}`),
                on: a.on,
                onChange: (v) => on.award(a.id, v),
              }).el,
            ]
          : [],
      ),
    ];
  };

  return {
    el,
    update(f, name, why) {
      el.hidden = f === null;
      explain(undo, why);
      const key = f === null ? '' : JSON.stringify([f, name]);
      if (key === shown || f === null) {
        shown = key;
        return;
      }
      shown = key;
      // the same control keeps the focus while its value changes
      const act =
        (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[id], [data-act]') ??
        null;
      const held = el.contains(act)
        ? act?.id
          ? `#${act.id}`
          : `[data-act="${act?.dataset['act'] ?? ''}"]`
        : null;
      badge.replaceChildren(seal(f.seat));
      title.textContent = t('table.fixing', { name });
      help.textContent =
        f.tool === 'counts'
          ? t('table.fixCounts')
          : f.any
            ? t('table.fixHelp')
            : t('table.fixNone');
      tools.replaceChildren(
        ...f.tools.map((id: FixTool) =>
          button(t(`fix.${id}`), () => on.fix({ tool: id }), 'btn small', {
            attrs: { 'data-act': `fix-${id}`, 'aria-pressed': String(id === f.tool) },
          }),
        ),
      );
      more.replaceChildren(...extras(f));
      if (held) el.querySelector<HTMLElement>(held)?.focus();
    },
  };
}
