import { describe, expect, it } from 'vitest';
import { BOONS } from '../../src/engine';
import { boonName, boonText } from '../../src/ui/i18n';

describe('progress-card strings', () => {
  it('every card id has a distinct Arabic name and a rule text', () => {
    const names = BOONS.map((b) => boonName(b.id));
    expect(names.every((n) => n.length > 0)).toBe(true);
    expect(new Set(names).size).toBe(BOONS.length);
    expect(BOONS.every((b) => boonText(b.id).length > 0)).toBe(true);
  });
});
