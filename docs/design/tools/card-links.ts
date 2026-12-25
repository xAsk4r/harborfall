// Checks the card links and writes docs/design/card-links.md from them and the game's own texts.
// Run: npx tsx docs/design/tools/card-links.ts
import { writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import { BOONS, type Card, type DevCard, type Track } from '../../../src/engine';
import { boonName, cardName, devName, trackName } from '../../../src/ui/i18n';
import {
  BOON_CARDS,
  DECK_COLOR,
  DEV_CARDS,
  PLAYING,
  WILDS_PER_BOX,
  packing,
  supply,
  type CardEntry,
  type Face,
  type Link,
  type TableGame,
} from '../prototypes/links';
import { ASIDE_NOTE, COLOR_AR, FACE_AR, TOUCHES_AR } from '../prototypes/words';
import { checkLinks } from './links-check';

const report = checkLinks();
console.log('copies per colour:', JSON.stringify(report.totals));
console.log(`to review (${report.review.length}): ${report.review.join(', ')}`);
if (report.problems.length > 0) {
  console.error(report.problems.join('\n'));
  process.exit(1);
}

const face = (f: Face): string => FACE_AR[f] ?? f;
const faces = (links: readonly Link[]): string =>
  links
    .map((l) => `${face(l.face)} ×${l.copies}${l.status === 'review' ? ' «للمراجعة»' : ''}`)
    .join('، ');
const row = (...cells: readonly string[]): string => `| ${cells.join(' | ')} |`;
const head = (...cells: readonly string[]): string =>
  `${row(...cells)}\n${row(...cells.map(() => '---'))}`;
const count = (c: CardEntry): number => c.links.reduce((n, l) => n + l.copies, 0);
const line = (name: string, c: CardEntry): string =>
  row(name, String(count(c)), faces(c.links), TOUCHES_AR[c.touches], c.device, c.people);
const HEAD = head('البطاقة', 'العدد', 'الورقة', 'تغيّر', 'الجهاز', 'اللاعبون بأيديهم');
const deck = (k: Track): string =>
  `### ${trackName(k)}: ال${COLOR_AR[DECK_COLOR[k]]}\n\n${HEAD}\n${BOONS.filter((b) => b.deck === k)
    .map((b) => line(boonName(b.id), BOON_CARDS[b.id]))
    .join('\n')}`;
const notes = [...Object.values(BOON_CARDS), ...Object.values(DEV_CARDS)]
  .flatMap((c) => c.links)
  .flatMap((l) => (l.note ? [`- ${l.note}.`] : []));

const prepare = (game: TableGame, players: number): string => {
  const p = packing(game, players);
  const spare = (Object.keys(p.spare) as Card[])
    .filter((c) => p.spare[c] > 0)
    .map((c) => `${cardName(c)} ${p.spare[c]}`)
    .join('، ');
  return row(
    game === 'base' ? 'الأساسية' : 'المدن والفرسان',
    players > 4 ? '5 أو 6' : '2 إلى 4',
    String(p.decks),
    spare || 'لا شيء',
    String(p.boxes),
  );
};
const colours = (game: TableGame, players: number): string => {
  const p = packing(game, players);
  return (Object.keys(p.aside) as (keyof typeof p.aside)[])
    .map((c) => {
      const all = p.aside[c].reduce((n, x) => n + x.n, 0) === 25 * p.boxes;
      return `- ال${COLOR_AR[c]}: ${all ? 'كله' : p.aside[c].length === 0 ? 'لا شيء، كله في اللعب' : p.aside[c].map((x) => `${face(x.face)} ×${x.n}`).join('، ')}`;
    })
    .join('\n');
};

const page = `# ربط بطاقات اللعبة بالورق الحقيقي

يكتبه \`npx tsx docs/design/tools/card-links.ts\` من \`docs/design/prototypes/links.ts\` بعد فحصه. لا تعدّله بيدك.

- كل لون أونو مجموعة سحب مستقلة، فاخلطوا كل لون وحده.
- «للمراجعة»: ربط لم يتفق عليه الجميع بعد.
${notes.join('\n')}

## ورق اللعب: الموارد والسلع

الشكل (قلب، ديناري…) لا يهم. البنك حسب القواعد الرسمية.

${head('البطاقة', 'الورق', 'في الرزمة', 'البنك، 2 إلى 4', 'البنك، 5 أو 6')}
${(Object.keys(PLAYING) as Card[])
  .map((c) =>
    row(
      cardName(c),
      PLAYING[c].join(' أو '),
      String(PLAYING[c].length * 4),
      String(supply(c, 4)),
      String(supply(c, 6)),
    ),
  )
  .join('\n')}

## قبل اللعب

${head('اللعبة', 'اللاعبون', 'رزم ورق اللعب', 'أبعدوا منها', 'علب أونو')}
${[prepare('base', 4), prepare('base', 6), prepare('expansion', 4), prepare('expansion', 6)].join('\n')}

${ASIDE_NOTE.replace('{n}', String(WILDS_PER_BOX))}

المدن والفرسان، علبة واحدة:

${colours('expansion', 4)}

الأساسية، 2 إلى 4 لاعبين، علبة واحدة:

${colours('base', 4)}

الأساسية، 5 أو 6 لاعبين، علبتان:

${colours('base', 6)}

## لعبة المدن والفرسان

${(['academy', 'council', 'commerce'] as const).map(deck).join('\n\n')}

## اللعبة الأساسية: الأحمر

مع 5 أو 6 لاعبين تصير البطاقات 34. الزيادة من علبة ثانية: ${(Object.keys(DEV_CARDS) as DevCard[])
  .filter((d) => DEV_CARDS[d].more)
  .map((d) => `${devName(d)} (${faces(DEV_CARDS[d].more ?? []).replaceAll(' «للمراجعة»', '')})`)
  .join('، ')}.

${HEAD}
${(Object.keys(DEV_CARDS) as DevCard[]).map((d) => line(devName(d), DEV_CARDS[d])).join('\n')}
`;
const out = 'docs/design/card-links.md';
writeFileSync(out, await format(page, { ...(await resolveConfig(out)), filepath: out }));
