import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../src/engine';
import { describeEvent } from '../../src/ui/log';
import { mapDesc, mapName, t } from '../../src/ui/i18n';
import { MAP_IDS } from '../../src/engine';

describe('seafaring words', () => {
  it('writes one line for each seafaring event', () => {
    const events: GameEvent[] = [
      { type: 'setup_ship_placed', player: 1, edge: 3 },
      { type: 'ship_built', player: 1, edge: 3 },
      { type: 'ship_moved', player: 1, from: 3, to: 4 },
      { type: 'pirate_moved', player: 1, hex: 3 },
      { type: 'hex_revealed', player: 1, hex: 3, terrain: 'gold', token: 5 },
      { type: 'gold_picked', player: 1, resource: 'ore' },
      { type: 'island_bonus', player: 1, island: 'B', points: 2 },
    ];
    const lines = events.map((e) => describeEvent(e, true));
    expect(lines.every((l) => l !== null && l.length > 0 && !l.includes('{'))).toBe(true);
    expect(new Set(lines).size).toBe(events.length);
    // what was found is worth naming
    expect(lines[4]).toContain(t('terrain.gold'));
  });

  it('calls the award the longest route at sea and the longest road on land', () => {
    const ev: GameEvent = { type: 'longest_road_changed', holder: 2, length: 5 } as GameEvent;
    expect(describeEvent(ev, true)).not.toBe(describeEvent(ev));
  });

  it('names and describes every map', () => {
    expect(new Set(MAP_IDS.map(mapName)).size).toBe(MAP_IDS.length);
    expect(MAP_IDS.every((id) => mapDesc(id).length > 0)).toBe(true);
  });
});
