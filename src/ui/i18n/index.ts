import {
  RESOURCES,
  type BoonId,
  type Card,
  type Commodity,
  type DevCard,
  type Hand,
  type PlayerId,
  type Resource,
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

export const resName = (r: Resource): string => t(`res.${r}`);
export const devName = (d: DevCard): string => t(`dev.${d}`);
export const devDesc = (d: DevCard): string => t(`devDesc.${d}`);
export const playerName = (p: PlayerId): string => t(`player.${p}`);
export const boonName = (c: BoonId): string => t(`boon.${c}.name`);
export const boonText = (c: BoonId): string => t(`boon.${c}.text`);
export const comName = (c: Commodity): string => t(`com.${c}`);
export const trackName = (k: Track): string => t(`track.${k}`);
export const mapName = (id: string): string => t(`map.${id}` as 'map.great_isle');
export const mapDesc = (id: string): string => t(`map.${id}.desc` as 'map.great_isle.desc');
export const terrainName = (k: Terrain): string => t(`terrain.${k}`);
/** Resource or commodity name. */
export const cardName = (c: Card): string =>
  c === 'fabric' || c === 'ingot' || c === 'scroll' ? comName(c) : resName(c);

/** "2 خشب، 1 طوب" for the non-zero entries of a hand. */
export function fmtHand(h: Hand): string {
  return RESOURCES.filter((r) => h[r] > 0)
    .map((r) => `${h[r]} ${resName(r)}`)
    .join(t('log.sep'));
}

/** Arabic text for an engine error code, with a generic fallback. */
export function errorText(code: string): string {
  const key = `err.${code}`;
  return key in dictionary ? t(key as Key) : t('err.generic');
}
