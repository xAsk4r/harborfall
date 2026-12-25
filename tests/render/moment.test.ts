import { describe, expect, it } from 'vitest';
import { momentOf } from '../../src/render/moment';

describe('momentOf', () => {
  it('lets everyone read a card that someone lays', () => {
    expect(momentOf({ type: 'dev_card_played', player: 2, card: 'knight' })).toEqual({
      kind: 'played',
      player: 2,
      card: 'knight',
    });
  });

  it('never names a card that was only drawn', () => {
    expect(momentOf({ type: 'dev_card_bought', player: 2, card: 'knight' })).toBeNull();
  });

  it('greets whoever is on turn, and stays silent when a title is lost to nobody', () => {
    expect(momentOf({ type: 'turn_started', player: 1 })).toEqual({
      kind: 'turn',
      player: 1,
    });
    expect(momentOf({ type: 'longest_road_changed', holder: null })).toBeNull();
  });
});
