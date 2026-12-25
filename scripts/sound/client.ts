/** The listening page: the player of the game itself, with a button for every sound. */
import { createPlayer } from '../../src/render/audio';
import { bouncePose } from '../../src/render/fx';
import { MOTION } from '../../src/render/motion';
import { SOUNDS, knockOf, marchOf, type SoundId } from '../../src/render/sounds';

declare const AUDIO: Readonly<Record<string, string>>;
const { ms } = MOTION;

const NAMES: readonly (readonly [string, readonly (readonly [SoundId, string])[]])[] = [
  [
    'النرد',
    [
      ['dice', 'خشخشة النرد'],
      ['knock1', 'الارتداد الأول'],
      ['knock2', 'الارتداد الثاني'],
      ['knock3', 'الارتداد الثالث'],
      ['knock4', 'الارتداد الأخير'],
      ['total', 'المجموع'],
      ['seven', 'الرقم 7'],
    ],
  ],
  [
    'البناء',
    [
      ['road', 'طريق'],
      ['settlement', 'مستوطنة'],
      ['city', 'مدينة'],
      ['wall', 'سور'],
      ['ship', 'سفينة'],
      ['splash', 'رذاذ وصول السفينة'],
      ['knight', 'فارس'],
    ],
  ],
  [
    'تطوير المدن',
    [
      ['grow1', 'المستوى 1'],
      ['grow2', 'المستوى 2'],
      ['grow3', 'المستوى 3'],
      ['grow4', 'المستوى 4'],
      ['grow5', 'المستوى 5'],
      ['capital', 'عاصمة'],
    ],
  ],
  [
    'البطاقات',
    [
      ['deal', 'توزيع الموارد'],
      ['card', 'بطاقة'],
      ['trade', 'مبادلة'],
    ],
  ],
  [
    'الخصوم والغزو',
    [
      ['robber', 'اللص يتحرك'],
      ['thump', 'اللص ينزل'],
      ['pirate', 'القرصان'],
      ['march1', 'الغزاة بعيدون'],
      ['march2', 'الغزاة يقتربون'],
      ['march3', 'الغزاة على الأبواب'],
      ['raid', 'الغزو'],
      ['clash', 'الاشتباك'],
      ['raidWon', 'صددنا الغزو'],
      ['raidLost', 'خسرنا مدينة'],
    ],
  ],
  [
    'مجرى اللعبة',
    [
      ['turn', 'تغيّر الدور'],
      ['route', 'أطول طريق'],
      ['army', 'أكبر جيش'],
      ['reveal', 'كشف أرض جديدة'],
      ['bonus', 'نقطة جزيرة'],
      ['undo', 'تراجع'],
      ['win', 'الفوز'],
      ['page', 'صفحة الدفتر'],
      ['press', 'زر'],
    ],
  ],
];
const nameOf = new Map(NAMES.flatMap(([, list]) => list));

type Cue = readonly [at: number, id: SoundId];
/** The dice as the board throws them: a knock wherever they touch it. */
function thrown(at: number, told: SoundId): Cue[] {
  const list: Cue[] = [[at, 'dice']];
  for (let k = 0, hits = 0; k <= 1; k += 0.001) {
    const now = bouncePose(k).hits;
    if (now > hits) list.push([at + k * ms.dice, knockOf((hits = now))]);
  }
  return [...list, [at + ms.dice, knockOf(4)], [at + ms.dice, told]];
}
const read = ms.dice + ms.land + ms.readTable;
const raidAt = read + ms.advance;
const SCENES: readonly (readonly [string, readonly Cue[]])[] = [
  [
    'دور كامل',
    [
      ...thrown(0, 'total'),
      ...[0, 1, 2].map((): Cue => [read, 'deal']),
      [read + 1600, 'press'],
      [read + 2200, 'road'],
      [read + 3600, 'settlement'],
      [read + 5200, 'press'],
      [read + 5300, 'turn'],
    ],
  ],
  [
    'غزو',
    [
      [0, marchOf(1)],
      [1900, marchOf(4)],
      [3800, marchOf(6)],
      ...thrown(5600, 'total'),
      [5600 + read, marchOf(7)],
      [5600 + raidAt, 'raid'],
      [5600 + raidAt + ms.raidForces, 'clash'],
      [5600 + raidAt + ms.raidResult, 'raidLost'],
    ],
  ],
  [
    'فوز',
    [
      [0, 'press'],
      [ms.drop * 0.46, 'city'],
      [1500, 'press'],
      [1600, 'win'],
    ],
  ],
];

const make = (tag: string, cls: string, text = ''): HTMLElement => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
};
const field = (id: string) => document.getElementById(id) as HTMLInputElement;

const player = createPlayer({
  context: () => new AudioContext(),
  load: async (file) => {
    const raw = atob(AUDIO[file] ?? '');
    return Uint8Array.from(raw, (c) => c.charCodeAt(0)).buffer;
  },
});
const settings = () => ({
  sound: true,
  volume: Number(field('volume').value),
  sea: field('sea').checked,
});
player.set(settings());
for (const e of ['pointerdown', 'pointerup', 'keydown'])
  window.addEventListener(e, () => player.start(), { capture: true });
for (const id of ['volume', 'sea'])
  field(id).addEventListener('input', () => player.set(settings()));

const play = (id: SoundId) =>
  player.play(id, { quiet: field('quiet').checked, pace: field('fast').checked ? MOTION.rush : 1 });

const doubts = new Set<SoundId>();
const list = document.getElementById('doubts') as HTMLElement;
const tell = () =>
  (list.textContent =
    doubts.size === 0
      ? 'لا شيء بعد'
      : [...doubts].map((d) => `${nameOf.get(d)} (${d})`).join('، '));

const main = document.getElementById('sounds') as HTMLElement;
for (const [title, sounds] of NAMES) {
  const box = make('section', 'group');
  box.append(make('h2', '', title));
  for (const [id, label] of sounds) {
    const row = make('div', 'row');
    const b = make('button', 'play', label);
    const takes = SOUNDS[id].files.length;
    if (takes > 1) b.append(make('small', '', `${takes} تنويعات`));
    b.addEventListener('click', () => play(id));
    const no = make('button', 'no', 'غيّره');
    no.setAttribute('aria-pressed', 'false');
    no.setAttribute('aria-label', `غيّر صوت: ${label}`);
    no.addEventListener('click', () => {
      if (!doubts.delete(id)) doubts.add(id);
      no.setAttribute('aria-pressed', String(doubts.has(id)));
      tell();
    });
    row.append(b, no);
    box.append(row);
  }
  main.append(box);
}

let timers: number[] = [];
const scenes = document.getElementById('scenes') as HTMLElement;
const now = document.getElementById('now') as HTMLElement;
for (const [title, cues] of SCENES) {
  const b = make('button', 'play scene', title);
  b.addEventListener('click', () => {
    timers.forEach((x) => window.clearTimeout(x));
    timers = cues.map(([at, id]) =>
      window.setTimeout(() => {
        play(id);
        now.textContent = nameOf.get(id) ?? '';
      }, at + ms.fade),
    );
  });
  scenes.append(b);
}
