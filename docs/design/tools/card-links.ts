// Writes docs/design/card-links.md: the card list for the group to approve, from the game's own
// texts and the draft in prototypes/links.ts. Run: npx tsx docs/design/tools/card-links.ts
import { writeFileSync } from 'node:fs';
import { BOONS, type DevCard, type Track } from '../../../src/engine';
import { boonName, boonText, devName, trackName } from '../../../src/ui/i18n';
import { BOON_LINKS, DECK_COLOR, DEV_LINKS, type Link } from '../prototypes/links';

const COLOR = { yellow: 'أصفر', blue: 'أزرق', green: 'أخضر', red: 'أحمر' } as const;
const FACE: Readonly<Record<string, string>> = { skip: 'منع', reverse: 'عكس', '+2': 'اسحب 2' };
const faces = (links: readonly Link[], color: string): string =>
  links.map(([f, n]) => `${color} ${FACE[f] ?? f} ×${n}`).join('، ');
const row = (...cells: readonly string[]): string => `| ${cells.join(' | ')} |`;
const head = (...cells: readonly string[]): string =>
  `${row(...cells)}\n${row(...cells.map(() => '---'))}`;

const deck = (k: Track): string => {
  const color = COLOR[DECK_COLOR[k]];
  return `### ${trackName(k)}: الورق ال${color}

${head('البطاقة', 'العدد', 'الورق البديل', 'ماذا تفعل')}
${BOONS.filter((b) => b.deck === k)
  .map((b) => row(boonName(b.id), String(b.count), faces(BOON_LINKS[b.id], color), boonText(b.id)))
  .join('\n')}`;
};

writeFileSync(
  'docs/design/card-links.md',
  `# مسودة: ربط بطاقات اللعبة بورق أونو

**مؤجلة: لم تتفق المجموعة عليها بعد.** لا يُبنى عليها شيء حتى يقرر صاحب اللعبة. الملف مكتوب من نصوص اللعبة نفسها بالأمر \`npx tsx docs/design/tools/card-links.ts\`، والتعديل يكون في \`docs/design/prototypes/links.ts\`.

- كل لون مجموعة سحب مستقلة، فاخلطوا كل لون وحده.
- أعداد النسخ مطابقة لأعداد اللعبة تمامًا. علبة واحدة تكفي.
- أبعدوا الأوراق غير المذكورة، وكل أوراق تغيير اللون.

## لعبة المدن والفرسان

${(['commerce', 'council', 'academy'] as const).map(deck).join('\n\n')}

## اللعبة الأساسية (حتى 4 لاعبين): الورق الأحمر كله

${head('البطاقة', 'العدد', 'الورق البديل')}
${(Object.keys(DEV_LINKS) as DevCard[])
  .map((d) =>
    row(
      devName(d),
      String(DEV_LINKS[d].reduce((n, [, c]) => n + c, 0)),
      faces(DEV_LINKS[d], COLOR.red),
    ),
  )
  .join('\n')}

مع 5 أو 6 لاعبين تصير البطاقات 34، والورق الأحمر 25 فقط، فتلزم أوراق من علبة ثانية.
`,
);
