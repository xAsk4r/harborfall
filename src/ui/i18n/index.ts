import {
  RESOURCES,
  type BoonId,
  type Card,
  type Commodity,
  type DevCard,
  type Hand,
  type PlayerId,
  type Resource,
  type TableCard,
  type Terrain,
  type Track,
} from '../../engine';
import { ar, type Key } from './ar';

export type { Key } from './ar';

type Params = Readonly<Record<string, string | number>>;

/** Active dictionary; swap this for an English table later. */
const dictionary: Readonly<Record<Key, string>> = ar;

export function t(key: Key, params: Params = {}): string {
  return dictionary[key].replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''));
}

/** The same text in pieces, for sentences that hold a picture where a word would stand. */
export const tParts = <T>(key: Key, params: Readonly<Record<string, T>>): (string | T)[] =>
  dictionary[key]
    .split(/\{(\w+)\}/)
    .map((part, i) => (i % 2 === 0 ? part : (params[part] ?? '')))
    .filter((part) => part !== '');

export const resName = (r: Resource): string => t(`res.${r}`);
export const devName = (d: DevCard): string => t(`dev.${d}`);
export const devDesc = (d: DevCard): string => t(`devDesc.${d}`);
export const playerName = (p: PlayerId): string => t(`player.${p as 0}`);
export const boonName = (c: BoonId): string => t(`boon.${c}.name`);
export const boonText = (c: BoonId): string => t(`boon.${c}.text`);
/** What a real card does at a table: the device's part, the hands' part, and a note; null = nothing. */
export const cardPart = (card: TableCard, part: 'device' | 'people' | 'note'): string | null => {
  const key = `card.${card}.${part}`;
  return key in dictionary ? t(key as Key) : null;
};
const isBoon = (card: TableCard): card is BoonId => `boon.${card}.name` in dictionary;
/** Name and effect of any card people hold at a table. */
export const tableCardName = (c: TableCard): string => (isBoon(c) ? boonName(c) : devName(c));
export const tableCardText = (c: TableCard): string => (isBoon(c) ? boonText(c) : devDesc(c));
export const comName = (c: Commodity): string => t(`com.${c}`);
export const trackName = (k: Track): string => t(`track.${k}`);
export const mapName = (id: string): string => t(`map.${id}` as 'map.great_isle');
export const mapDesc = (id: string): string => t(`map.${id}.desc` as 'map.great_isle.desc');
export const terrainName = (k: Terrain): string => t(`terrain.${k}`);
/** Resource or commodity name. */
export const cardName = (c: Card): string =>
  c === 'fabric' || c === 'ingot' || c === 'scroll' ? comName(c) : resName(c);

/** "2 خشب، 1 طوب" for the non-zero entries of a hand. */
export function fmtHand(h: Hand, com?: Readonly<Partial<Record<Commodity, number>>>): string {
  const cards: [number, string][] = RESOURCES.map((r) => [h[r], resName(r)]);
  for (const c of ['fabric', 'ingot', 'scroll'] as const) cards.push([com?.[c] ?? 0, comName(c)]);
  return cards
    .filter(([n]) => n > 0)
    .map(([n, name]) => `${n} ${name}`)
    .join(t('log.sep'));
}

/** Arabic text for an engine error code, with a generic fallback. */
export function errorText(code: string): string {
  const key = `err.${code}`;
  return key in dictionary ? t(key as Key) : t('err.generic');
}
