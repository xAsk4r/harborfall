// Fails when user-facing text lives outside src/ui/i18n: any Arabic letter in code,
// or a literal passed to a text sink (text:, aria:, title:, textContent = ...) instead of t().
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import ts from 'typescript';

const ROOTS = ['src/ui', 'src/app', 'src/render'];
const SKIP = join('src', 'ui', 'i18n');
const SINK_PROPS = new Set(['text', 'aria', 'title', 'placeholder', 'alt', 'label', 'textContent']);
const SINK_ATTRS = new Set(['aria-label', 'aria-description', 'title', 'placeholder', 'alt']);
const SINK_CALLS = new Set(['toast', 'announce', 'setTitle', 'button']);
const ARABIC = /[\u0600-\u06FF\u0750-\u077F]/;

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (p.startsWith(SKIP)) continue;
    if (statSync(p).isDirectory()) yield* files(p);
    else if (p.endsWith('.ts')) yield p;
  }
}

const isText = (n: ts.Node): n is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral =>
  (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && /\p{L}/u.test(n.text);

const problems: string[] = [];
for (const root of ROOTS) {
  for (const file of files(root)) {
    const src = readFileSync(file, 'utf8');
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.ES2022, true);
    const report = (n: ts.Node, why: string) => {
      const { line } = sf.getLineAndCharacterOfPosition(n.getStart());
      problems.push(`${file.split(sep).join('/')}:${line + 1}  ${why}`);
    };
    if (ARABIC.test(src)) problems.push(`${file}: Arabic text outside src/ui/i18n`);
    const visit = (n: ts.Node): void => {
      if (ts.isPropertyAssignment(n) && SINK_PROPS.has(n.name.getText(sf)) && isText(n.initializer))
        report(n.initializer, `hard-coded "${n.initializer.text}" in ${n.name.getText(sf)}`);
      if (
        ts.isPropertyAssignment(n) &&
        ts.isStringLiteral(n.name) &&
        SINK_ATTRS.has(n.name.text) &&
        isText(n.initializer)
      )
        report(n.initializer, `hard-coded "${n.initializer.text}" in ${n.name.text}`);
      if (
        ts.isBinaryExpression(n) &&
        n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        /\.(textContent|innerText|title)$/.test(n.left.getText(sf)) &&
        isText(n.right)
      )
        report(n.right, `hard-coded "${n.right.text}" assigned to ${n.left.getText(sf)}`);
      if (ts.isCallExpression(n)) {
        const callee = ts.isPropertyAccessExpression(n.expression)
          ? n.expression.name.text
          : n.expression.getText(sf);
        const first = n.arguments[0];
        if (SINK_CALLS.has(callee) && first && isText(first))
          report(first, `hard-coded "${first.text}" passed to ${callee}()`);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
}

if (problems.length > 0) {
  console.error(`check-strings: ${problems.length} problem(s)\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('check-strings: ok (no hard-coded user-facing text outside src/ui/i18n)');
