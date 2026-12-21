import {
  RESOURCES,
  type BoonId,
  type DevCard,
  type Hand,
  type PlayerId,
  type Resource,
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
