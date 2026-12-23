import { describe, expect, it } from 'vitest';
import { panBy, zoomAt, type View } from '../../src/ui/table/zoom';

const size = { w: 800, h: 600 };
const whole: View = { k: 1, x: 0, y: 0 };

describe('tabletop zoom', () => {
  it('keeps the point under the pointer still', () => {
    const v = zoomAt(whole, 2, { x: 100, y: -50 }, size);
    expect(v).toEqual({ k: 2, x: -100, y: 50 });
  });

  it('stays between the whole board and four times', () => {
    expect(zoomAt(whole, 0.5, { x: 100, y: 0 }, size)).toEqual(whole);
    expect(zoomAt(whole, 99, { x: 0, y: 0 }, size).k).toBe(4);
  });

  it('never drags the board out of its frame', () => {
    expect(panBy(whole, 50, 50, size)).toEqual(whole);
    expect(panBy({ k: 2, x: 0, y: 0 }, 9999, -9999, size)).toEqual({ k: 2, x: 400, y: -300 });
  });
});
