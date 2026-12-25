import { createPlayer } from '../render/audio';
import { sound } from '../render/sound';
import { isSound } from '../render/sounds';
import type { Settings } from '../ui';

/** Addresses only: nothing of it is loaded before the player asks. */
const FILES = import.meta.glob<string>('../assets/audio/*.m4a', {
  eager: true,
  import: 'default',
  // small files would otherwise be written into the script, and come with it before any tap
  query: '?url&no-inline',
});

/** What a finger or a key may press. An element can name another sound in `data-sound`. */
const PRESSED = 'button, input:is([type="checkbox"], [type="radio"]), summary, a[href]';

/** Connects the sounds of the game to this page. Returns how it is told of new settings. */
export function listen(settings: Settings, dev: boolean): (next: Settings) => void {
  const player = createPlayer({
    context: () => new AudioContext({ latencyHint: 'interactive' }),
    load: async (file) => {
      const r = await fetch(FILES[`../assets/audio/${file}.m4a`] as string);
      if (!r.ok) throw new Error(file);
      return r.arrayBuffer();
    },
  });
  player.set(settings);
  sound.on(player);
  // a test hears here what was played, and when
  if (dev) {
    const heard: string[] = [];
    const at: number[] = [];
    Object.assign(window, { __sfx: heard, __sfxAt: at });
    sound.on({ play: (id) => (heard.push(id), at.push(performance.now())) });
  }
  // later ones too: a phone call or a locked screen puts the context to sleep
  for (const e of ['pointerdown', 'pointerup', 'keydown'] as const)
    window.addEventListener(e, () => player.start(), { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => player.rest(document.hidden));
  document.addEventListener(
    'click',
    (e) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>(PRESSED) : null;
      if (!el) return;
      const id = el.dataset['sound'] ?? 'press';
      if (isSound(id)) sound.play(id);
    },
    { capture: true },
  );
  return (next) => player.set(next);
}
