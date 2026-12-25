// ?dir=a|b  &screen=menu|game|table|private|live (live: table mode with its pieces, direction A only)
import { live, liveClass } from './live';
import { bots, menu, personal, tabletop } from './screens';
import { personalA, tableClass, tabletopA } from './table';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import './base.css';

const q = new URLSearchParams(location.search);
const dir = q.get('dir') === 'b' ? 'b' : 'a';
// B keeps its first table screens for comparison; A has the ones made after the owner's notes
const SCREENS =
  dir === 'b'
    ? { menu, game: bots, table: tabletop, private: personal }
    : { menu, game: bots, table: tabletopA, private: personalA, live };
const name = (q.get('screen') ?? 'menu') as keyof typeof SCREENS;
// looks, places and card faces: one file each per direction
if (dir === 'a')
  await Promise.all([import('./a/look.css'), import('./a/layout.css'), import('./a/cards.css')]);
if (name === ('live' as string)) await import('./a/live.css');
else await Promise.all([import('./b/look.css'), import('./b/layout.css'), import('./b/cards.css')]);
document.body.className = `${dir} ${name} ${dir === 'a' && name === 'table' ? tableClass : (name as string) === 'live' ? liveClass : ''}`;
document.body.innerHTML = (SCREENS[name] ?? menu)();
await document.fonts.ready;
await Promise.all(
  [...document.images].map((i) => (i.complete ? null : i.decode().catch(() => null))),
);
document.documentElement.dataset['ready'] = '1';
