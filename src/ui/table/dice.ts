/**
 * The dice of table mode. They are thrown over the middle of the map from the place of whoever is on
 * turn, with the same bounces as in a computer game, and then go home beside the total.
 */
import { bouncePose } from '../../render/fx';
import { cues, type Cues } from '../cues';
import { h } from '../dom';
import { EASE, GO, RUSH, motionMs } from '../motion';
import { die, eventDie } from '../parts';
import { TRACKS, type Dice } from './model';

interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Throw {
  /** The middle of the thrower's place. */
  readonly from: Point;
  /** Where the dice come to rest before they go home. */
  readonly over: Point;
  /** The thrower sits across the table: up is down for them. */
  readonly far: boolean;
  /** The dice lie still: the total may be known. */
  landed(): void;
  /** They are home, and everything the roll brought may be known. */
  home(): void;
}
export interface DiceTray {
  readonly el: HTMLElement;
  show(d: Dice | null): void;
  /** Throws `d`. Null when nothing may move: then nothing was thrown and nothing will be called. */
  toss(d: Dice, o: Throw): Cues | null;
}

/** Share of the throw after which the dice only settle: from then on they show what was rolled. */
const SETTLED = 0.86;
const SAMPLES = 40;
/** So many times larger over the map than at home, and so many of their own widths apart. */
const LARGE = 1.7;
const APART = 1.35;

export function diceTray(expansion: boolean): DiceTray {
  const el = h('span', {
    cls: 'dice',
    attrs: { 'aria-hidden': 'true' },
    style: { '--n': expansion ? '3' : '2' },
  });
  /** The dice of the last turn, until they have faded with the total. */
  let old = 0;
  // looks only: chance here never touches the dice that count
  const any = (n: number) => Math.floor(Math.random() * n);
  const faces = (d: Dice): Element[] => [
    die(d.a, expansion),
    die(d.b),
    ...(d.event === null ? [] : [eventDie(d.event)]),
  ];
  const chance = (d: Dice): Element[] =>
    faces({
      a: 1 + any(6),
      b: 1 + any(6),
      event: d.event === null ? null : ((['sail', ...TRACKS] as const)[any(4)] as Dice['event']),
    });
  const lay = (now: readonly Element[]) =>
    now.map((face) =>
      h('span', { cls: 'thrown' }, h('i', { cls: 'shade' }), h('span', { cls: 'spin' }, face)),
    );
  /** Turns the dice in the air to other faces. */
  const turn = (now: readonly Element[]) =>
    [...el.querySelectorAll('.spin')].forEach((spin, i) => {
      const face = now[i];
      if (face) spin.replaceChildren(face);
    });

  return {
    el,
    show(d) {
      window.clearTimeout(old);
      const ms = motionMs('leave');
      if (d === null && ms > 0) old = window.setTimeout(() => el.replaceChildren(), ms);
      else el.replaceChildren(...(d === null ? [] : lay(faces(d))));
    },
    toss(d, o) {
      const toss = motionMs('toss');
      const total = toss + motionMs('home');
      if (toss === 0) return null;
      const dice = lay(chance(d));
      el.replaceChildren(...dice);
      const share = toss / total;
      const up = o.far ? 1 : -1;
      const moves = dice.flatMap((one, i) => {
        const at = one.getBoundingClientRect();
        // the bar is zoomed on a big screen, and so is every pixel given to a die in it
        const k = one.offsetWidth > 0 ? at.width / one.offsetWidth : 1;
        const home = { x: at.left + at.width / 2, y: at.top + at.height / 2 };
        const side = i - (dice.length - 1) / 2;
        const from = { x: (o.from.x - home.x) / k, y: (o.from.y - home.y) / k };
        const over = {
          x: (o.over.x - home.x) / k + side * APART * LARGE * one.offsetWidth,
          y: (o.over.y - home.y) / k,
        };
        const ground: Keyframe[] = [];
        const air: Keyframe[] = [];
        const shade: Keyframe[] = [];
        const add = (offset: number, p: Point, scale: number, high: number, turned: number) => {
          const press = Math.max(0, 1 - high * 5) * turned * 0.3;
          ground.push({
            offset,
            opacity: Math.min(1, offset * 12),
            translate: `${p.x}px ${p.y}px`,
            scale: String(scale * (1 + 0.25 * high)),
          });
          air.push({
            offset,
            translate: `0 ${(up * high * GO.toss) / LARGE}px`,
            rotate: `${turned * (side < 0 ? -540 : 540)}deg`,
            scale: `${1 + press} ${1 - press}`,
          });
          shade.push({ offset, opacity: offset === 1 ? 0 : 1 - 0.7 * high });
        };
        for (let s = 0; s <= SAMPLES; s++) {
          const t = s / SAMPLES;
          const run = EASE.arrive(t);
          add(
            t * share,
            { x: from.x + (over.x - from.x) * run, y: from.y + (over.y - from.y) * run },
            LARGE,
            bouncePose(t).height,
            1 - run,
          );
        }
        for (let s = 1; s <= SAMPLES / 2; s++) {
          const t = (2 * s) / SAMPLES;
          const way = 1 - EASE.glide(t);
          add(
            share + t * (1 - share),
            { x: over.x * way, y: over.y * way },
            1 + (LARGE - 1) * way,
            0,
            0,
          );
        }
        const [cast, spin] = [...one.children] as [HTMLElement, HTMLElement];
        return [one.animate(ground, total), spin.animate(air, total), cast.animate(shade, total)];
      });
      const flips = Math.floor((toss * SETTLED) / motionMs('step'));
      const run = cues([
        ...Array.from(
          { length: flips - 1 },
          (_, i) => [((i + 1) * toss * SETTLED) / flips, () => turn(chance(d))] as const,
        ),
        [toss * SETTLED, () => turn(faces(d))],
        [toss, o.landed],
        [total, o.home],
      ]);
      return {
        rush() {
          for (const m of moves) m.updatePlaybackRate(RUSH);
          run.rush();
        },
        finish() {
          for (const m of moves) m.finish();
          run.finish();
        },
        stop: run.stop,
      };
    },
  };
}
