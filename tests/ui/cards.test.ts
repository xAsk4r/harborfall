import { describe, expect, it } from 'vitest';
import { BOONS, COMMODITIES, RESOURCES } from '../../src/engine';
import { ART_IMAGES } from '../../src/render/artManifest';
import { CARD_FACES, faceOf } from '../../src/ui/cards';
import { t } from '../../src/ui/i18n';

const DEV = ['knight', 'road_building', 'year_of_plenty', 'monopoly', 'victory_point'] as const;

describe('card registry', () => {
  it('has one face for every card of both modes', () => {
    const want = [...RESOURCES, ...COMMODITIES, ...DEV, ...BOONS.map((b) => b.id)];
    expect(CARD_FACES.map((f) => f.id).sort()).toEqual([...want].sort());
  });

  it('gives every face a title, a picture and, unless it is goods, a text', () => {
    for (const f of CARD_FACES) {
      expect(t(f.title), f.id).toBeTruthy();
      expect(ART_IMAGES[f.art], f.id).toBeTruthy();
      if (f.kind === 'goods') expect(f.text).toBeNull();
      else expect(f.text && t(f.text), f.id).toBeTruthy();
    }
  });

  it('dresses a special card in the colours of its deck', () => {
    for (const b of BOONS) expect(faceOf(b.id).colours).toBe(b.deck);
  });

  it('leaves the field for printed cards unset', () => {
    expect(CARD_FACES.filter((f) => 'physical' in f)).toEqual([]);
  });
});
