import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cues } from '../../src/ui/cues';
import { MOTION } from '../../src/render/motion';

describe('cues: the steps of one moment', () => {
  const said: string[] = [];
  const say = (word: string) => () => void said.push(word);
  const three = () =>
    cues([
      [300, say('b')],
      [100, say('a')],
      [900, say('c')],
    ]);

  beforeEach(() => {
    said.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('come in the order of their times', () => {
    three();
    vi.advanceTimersByTime(99);
    expect(said).toEqual([]);
    vi.advanceTimersByTime(201);
    expect(said).toEqual(['a', 'b']);
    vi.advanceTimersByTime(600);
    expect(said).toEqual(['a', 'b', 'c']);
  });

  it('hurry after a tap', () => {
    const c = three();
    vi.advanceTimersByTime(300);
    c.rush();
    vi.advanceTimersByTime(600 / MOTION.rush - 1);
    expect(said).toEqual(['a', 'b']);
    vi.advanceTimersByTime(2);
    expect(said).toEqual(['a', 'b', 'c']);
  });

  it('happen at once, each only once, when something else must go on', () => {
    const c = three();
    vi.advanceTimersByTime(100);
    c.finish();
    expect(said).toEqual(['a', 'b', 'c']);
    vi.advanceTimersByTime(2000);
    c.finish();
    expect(said).toHaveLength(3);
  });

  it('never happen once the screen is gone', () => {
    const c = three();
    c.stop();
    vi.advanceTimersByTime(2000);
    expect(said).toEqual([]);
  });
});
