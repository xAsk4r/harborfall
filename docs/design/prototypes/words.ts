/** Texts the game does not have yet. DESIGN.md section 12 lists the same ones for approval. */
export const NEW_WORDS = {
  cards: 'البطاقات',
  rename: 'عدّل الاسم',
  pickSeat: 'اختر لاعبًا من الشريط',
  showTools: 'أظهر الأدوات',
  events: 'عند الرمي',
  ladder: 'كل مستوى يكلّف سلعًا بقدر رقمه',
} as const;

// ---------- real cards: proposed words, for ar.ts in Phase 4 ----------
export const COLOR_AR = { green: 'أخضر', blue: 'أزرق', yellow: 'أصفر', red: 'أحمر' } as const;
/** After «ورقة», which is feminine. */
export const COLOR_F = {
  green: 'خضراء',
  blue: 'زرقاء',
  yellow: 'صفراء',
  red: 'حمراء',
} as const;
export const FACE_AR: Readonly<Record<string, string>> = {
  skip: 'منع',
  reverse: 'عكس',
  '+2': 'اسحب 2',
};
export const TOUCHES_AR = {
  map: 'الخريطة',
  hands: 'الأيدي فقط',
  turn: 'هذا الدور فقط',
  points: 'النقاط',
} as const;
export const STATUS_AR = { confirmed: 'مؤكد', review: 'للمراجعة' } as const;
export const ASIDE_NOTE =
  'أبعدوا دائمًا أوراق تغيير اللون ({n} في كل علبة) وكل ورقة في القوائم التالية.';

// ---------- table mode with its pieces: proposed words, for ar.ts in Phases 2 to 4 ----------
export const LIVE = {
  end: 'أنهِ الدور',
  roll: 'ارمِ النرد',
  done: 'وزّعنا',
  close: 'أغلق الدفتر',
  develop: 'طوّر',
  played: 'لعبت بطاقة',
  undo: 'تراجع',
  book: 'الدفتر',
  log: 'السجل',
  growth: 'التطوير',
  last: 'آخر رمية',
  place: 'اختر مكان المستوطنة',
  rates: 'سعرك مع البنك: الموارد 3:1، السلع 2:1',
  setupTurn: 'ضع مدينتك ثم طريقًا بجانبها',
  setupStep: 'الجولة الثانية، الخطوة {n} من {max}',
  setupOrder: 'الترتيب الآن معكوس. بعد آخر طريق يعرض الجهاز بطاقات البداية للكل.',
  draw: 'اسحبوا ورقة {color}',
  drawMax: 'الحد 4 في اليد',
  take: 'خذوا من البنك',
  any: 'أي مورد يُختار',
  none: 'لا شيء',
  raidLost: 'الغزاة أقوى',
  loses: 'خسارة مدينة: صارت مستوطنة',
  weakest: 'أقل المدافعين',
  stands: 'كل الفرسان النشطين يستريحون',
  pages: [
    'قبل اللعب',
    'ورق اللعب',
    'الأخضر',
    'الأزرق',
    'الأصفر',
    'الأحمر',
    'التكاليف',
    'ترتيب الدور',
    'التجهيز',
    'السبعة والغزاة',
    'ملاحظاتنا',
  ],
  prepTitle: 'قبل اللعب',
  decks: 'رزم ورق اللعب',
  boxes: 'علبة أونو',
  bank: 'البنك',
  spare: 'أبعدوا',
  aside: 'أبعدوا من الأونو',
  asideNote: 'أوراق تغيير اللون ({n}) وكل ورقة هنا. ثم اخلطوا كل لون وحده.',
  asideAll: 'كل الأوراق الحمراء',
  swap: 'ورقة {to} تحل محل {from} الثالثة',
  onlyReview: 'للمراجعة فقط',
  copies: '×{n}',
} as const;

/** Words of the private screens and event texts the game no longer has; screens.ts and table.ts draw them. */
const OLD = {
  open: 'شاشة {name} الخاصة',
  boons: 'البطاقات الخارقة',
  drop: 'استخدمتها أو تخلصت منها',
  draw: 'اسحب: {track}',
  next: 'الدور التالي',
  seven: 'سبعة: من معه أكثر من 7 بطاقات يرمي نصفها، ثم حرّكوا اللص',
  raid: 'وصل الغزاة! قارنوا قوة الفرسان بعدد المدن',
  event: 'حدث {track}: ومن استحق بطاقة خارقة أُضيفت إلى بطاقاته',
} as const;
export const old = (
  key: keyof typeof OLD,
  vars: Readonly<Record<string, string | number>> = {},
): string => OLD[key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
