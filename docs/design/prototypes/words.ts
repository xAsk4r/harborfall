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
