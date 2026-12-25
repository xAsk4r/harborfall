import { describe, expect, it } from 'vitest';
import { PANELS, press, sizeOf, type Look, type PanelId } from '../../src/ui/panels';

const start = (ids: readonly PanelId[], size: 'desktop' | 'phone') =>
  Object.fromEntries(ids.map((id) => [id, PANELS[id].start[size]])) as Record<PanelId, Look>;

describe('panels', () => {
  it('sorts a window by its width', () => {
    expect([390, 700, 701, 1024, 1100, 1101, 1920].map(sizeOf)).toEqual([
      'phone',
      'phone',
      'tablet',
      'tablet',
      'tablet',
      'desktop',
      'desktop',
    ]);
  });

  it('starts with a compact log, closed costs and no open sheet on the table', () => {
    expect(PANELS.log.start.desktop).toBe('compact');
    expect(PANELS.costs.start.desktop).toBe('closed');
    for (const [id, p] of Object.entries(PANELS))
      if (id.startsWith('table-'))
        expect(Object.values(p.start), id).toEqual(['closed', 'closed', 'closed']);
  });

  it('folds a panel that starts open to its small form, and brings it back', () => {
    const looks = start(['raid', 'tracks', 'log', 'costs'], 'desktop');
    const folded = press(looks, 'raid', 'desktop');
    expect(folded.raid).toBe('compact');
    expect(folded.tracks).toBe('open');
    expect(press(folded, 'raid', 'desktop').raid).toBe('open');
  });

  it('opens one sheet at a time and puts the others back as they started', () => {
    let looks = press(start(['raid', 'tracks', 'log', 'costs'], 'desktop'), 'log', 'desktop');
    expect(looks.log).toBe('open');
    looks = press(looks, 'costs', 'desktop');
    expect(looks).toEqual({ raid: 'open', tracks: 'open', log: 'compact', costs: 'open' });
    looks = press(start(['table-raid', 'table-costs'], 'phone'), 'table-raid', 'phone');
    looks = press(looks, 'table-costs', 'phone');
    expect(looks).toEqual({ 'table-raid': 'closed', 'table-costs': 'open' });
    expect(press(looks, 'table-costs', 'phone')['table-costs']).toBe('closed');
  });
});
