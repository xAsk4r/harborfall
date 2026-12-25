import { describe, expect, it } from 'vitest';
import { tilesFor, whyNot } from '../../src/ui/actions';
import { t } from '../../src/ui/i18n';
import type { HudModel } from '../../src/ui/model';

const NONE = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
const RICH = { wood: 5, brick: 5, wool: 5, grain: 5, ore: 5 };

/** A turn in which nothing is allowed yet; each test changes what it is about. */
const model = (patch: Partial<HudModel>): HudModel => ({
  turn: 3,
  players: [
    {
      id: 0,
      vp: 2,
      cards: 0,
      devCards: 0,
      knights: 0,
      piecesLeft: { road: 5, settlement: 3, city: 4 },
      longestRoad: false,
      largestArmy: false,
      active: true,
      you: true,
    },
  ],
  status: t('status.main'),
  open: true,
  hand: RICH,
  devCards: [],
  deck: 20,
  dice: [3, 4],
  can: {
    roll: false,
    road: false,
    ship: false,
    moveShip: false,
    settlement: false,
    city: false,
    buyDev: false,
    endTurn: true,
    trade: false,
  },
  mode: null,
  log: [],
  dev: null,
  target: 10,
  score: [],
  ...patch,
});

describe('why a build button is off', () => {
  it('says nothing about a button that works', () => {
    const m = model({});
    expect(whyNot({ ...m, can: { ...m.can, road: true } }, 'road')).toBeNull();
  });

  it('tells what the game waits for before anything about cards', () => {
    const wait = model({ open: false, status: t('status.roll'), hand: NONE });
    for (const id of ['road', 'city', 'buyDev', 'trade'] as const)
      expect(whyNot(wait, id)).toBe(t('status.roll'));
  });

  it('names missing cards, then missing spots', () => {
    expect(whyNot(model({ hand: { ...NONE, wood: 1 } }), 'road')).toBe(t('err.CANNOT_AFFORD'));
    expect(whyNot(model({ hand: { ...NONE, wood: 1, brick: 1 } }), 'road')).toBe(t('spot.none'));
  });

  it('names used up pieces and an empty deck even when the cards are missing too', () => {
    const m = model({ hand: NONE });
    const me = { ...m.players[0], piecesLeft: { road: 0, settlement: 3, city: 0 } };
    const out = { ...m, players: [me as HudModel['players'][number]] };
    expect(whyNot(out, 'road')).toBe(t('build.none'));
    expect(whyNot(out, 'city')).toBe(t('build.none'));
    expect(whyNot(out, 'settlement')).toBe(t('err.CANNOT_AFFORD'));
    expect(whyNot(model({ hand: NONE, deck: 0 }), 'buyDev')).toBe(t('table.deckEmpty'));
  });

  it('counts ships apart from roads', () => {
    const sea = { shipsLeft: 0 };
    expect(whyNot(model({ sea }), 'ship')).toBe(t('build.none'));
    expect(whyNot(model({ sea: { shipsLeft: 4 } }), 'ship')).toBe(t('spot.none'));
  });

  it('keeps trade open while the bank would swap a commodity', () => {
    const x = {
      raiders: 0,
      strength: 0,
      defense: 0,
      omen: null,
      tracks: [],
      commodities: { fabric: 4, ingot: 0, scroll: 0 },
      boons: [],
      boonLimit: 4,
      vpCards: 0,
      can: { knights: false, rampart: false, exchange: true, discardBoon: false },
    };
    expect(whyNot(model({ x }), 'trade')).toBeNull();
    // waking a knight costs less than building one
    expect(whyNot(model({ x, hand: { ...NONE, grain: 1 } }), 'x-knights')).toBe(t('spot.none'));
    expect(whyNot(model({ x, hand: { ...NONE, wood: 4 } }), 'x-knights')).toBe(
      t('err.CANNOT_AFFORD'),
    );
  });
});

describe('which build buttons a game has', () => {
  const x = {} as NonNullable<HudModel['x']>;
  it('shows only what its rules use', () => {
    expect(tilesFor(model({}))).toEqual(['road', 'settlement', 'city', 'buyDev', 'trade']);
    expect(tilesFor(model({ x }))).toEqual([
      'road',
      'settlement',
      'city',
      'x-knights',
      'x-rampart',
      'trade',
    ]);
    expect(tilesFor(model({ x, sea: { shipsLeft: 9 } }))).toEqual([
      'road',
      'ship',
      'settlement',
      'city',
      'x-knights',
      'x-rampart',
      'moveShip',
      'trade',
    ]);
  });
});
