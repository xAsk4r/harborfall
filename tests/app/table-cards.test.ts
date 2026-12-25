import { describe, expect, it } from 'vitest';
import { BOONS, applyAction, type GameState, type TableCard } from '../../src/engine';
import { cardStep, cardsOf, type CardPlay } from '../../src/app/tableCards';
import { t } from '../../src/ui/i18n';
import { started } from '../engine/table/helpers';

const name = (p: number) => `p${p}`;
const why = (s: GameState, id: TableCard) => cardsOf(s).find((c) => c.id === id)?.why;

describe('playing a real card on the device', () => {
  it('lists every card of the game once', () => {
    const s = started({ seats: 3 }, 'expansion');
    expect(
      cardsOf(s)
        .map((c) => c.id)
        .sort(),
    ).toEqual(BOONS.map((b) => b.id).sort());
    expect(cardsOf(started({ seats: 3 }))).toHaveLength(5);
  });

  it('says why a card cannot be played now', () => {
    const s = started({ seats: 3 }, 'expansion');
    expect(why(s, 'fate_weaver')).toBe(t('card.whyBefore'));
    expect(why(s, 'tax_collector')).toBe(t('table.robberWaits'));
    expect(why(s, 'caravan')).toBeNull();
    expect(why({ ...s, phase: 'roll' }, 'caravan')).toBe(t('table.rollFirst'));
    expect(why({ ...s, phase: 'roll' }, 'fate_weaver')).toBeNull();
    const base = started({ seats: 3 });
    expect(why({ ...base, devPlayed: true }, 'monopoly')).toBe(t('card.whyOne'));
  });

  it('asks for one thing after another and ends in the action', () => {
    const s = started({ seats: 3 }, 'expansion');
    let play: CardPlay = { card: 'star_chart', player: 0, picks: [] };
    for (let i = 0; i < 2; i++) {
      const step = cardStep(s, play, name);
      expect(step?.model.board).toBe(true);
      expect(step?.done).toBeNull();
      const [spot] = [...(step?.spots.values() ?? [])];
      play = { ...play, picks: [...play.picks, spot ?? -1] };
    }
    const done = cardStep(s, play, name)?.done;
    expect(done && applyAction(s, done).ok).toBe(true);
  });

  it('offers answers that are not on the map as buttons', () => {
    const s = started({ seats: 3 }, 'expansion');
    const step = cardStep(s, { card: 'trade_winds', player: 0, picks: [] }, name);
    expect(step?.model.board).toBe(false);
    expect(step?.model.options).toHaveLength(8);
  });
});
