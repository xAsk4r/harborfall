/**
 * Writes what people read and hear of the sounds: docs/design/sounds/index.html, one file that opens
 * with a double click, and docs/design/SOUNDS.md. Run after `build.ts`.
 *   npx tsx scripts/sound/page.ts
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { build } from 'vite';
import { format, resolveConfig } from 'prettier';
import { DEFAULT_THEME, themeCss } from '../../src/render/theme';
import { GROUPS, RECIPES } from './recipes';
import { sourceOf } from './sources';

const AUDIO = 'src/assets/audio';
interface Measured {
  readonly bytes: number;
  readonly seconds: number;
  readonly peak: number;
  readonly loud: number;
}
const measured = JSON.parse(readFileSync('docs/design/sounds/measured.json', 'utf8')) as Record<
  string,
  Measured
>;

const out = await build({
  configFile: false,
  logLevel: 'warn',
  build: {
    write: false,
    lib: { entry: 'scripts/sound/client.ts', formats: ['iife'], name: 'listen' },
  },
});
const [bundle] = Array.isArray(out) ? out : [out];
const code = bundle && 'output' in bundle ? bundle.output[0].code : '';
const audio = Object.fromEntries(
  readdirSync(AUDIO).map((f) => [f.replace('.m4a', ''), readFileSync(`${AUDIO}/${f}`, 'base64')]),
);
const page = readFileSync('scripts/sound/page.html', 'utf8')
  .replace('/*theme*/', () => themeCss(DEFAULT_THEME))
  .replace('/*script*/', () => `const AUDIO=${JSON.stringify(audio)};\n${code}`);
writeFileSync('docs/design/sounds/index.html', page);

// ---------- the list of files, their sources and licences ----------
const cc0 = '[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)';
const used = [...new Set(Object.values(RECIPES).flatMap((r) => r.layers.map((l) => l.src)))].sort();
const total = Object.values(measured).reduce((n, m) => n + m.bytes, 0);
const spread = (g: string) => {
  const l = Object.entries(RECIPES).flatMap(([n, r]) =>
    r.group === g ? [measured[n]?.loud ?? NaN] : [],
  );
  return (Math.max(...l) - Math.min(...l)).toFixed(1);
};
const md = `# Sounds

Written by \`scripts/sound/page.ts\`; do not edit by hand. Every file of \`src/assets/audio\` is cut from the recordings below by \`scripts/sound/build.ts\`. **All of them are CC0 1.0**: free to use and change, no credit needed. "Viking Horn in D" by **roemergruft** asks for a mention, and has it here.

- Which moment plays which file, how loud, and how it behaves: \`src/render/sounds.ts\`.
- How each file is cut and mixed: \`scripts/sound/recipes.ts\`.
- Listen: open \`docs/design/sounds/index.html\` with a double click.
- To build again: put the recordings into \`sound/source\` (not in git: ${used.length} files, names as below), then \`npx tsx scripts/sound/build.ts\` and \`npx tsx scripts/sound/page.ts\`. It needs ffmpeg.

${Object.keys(measured).length} files, ${Math.round(total / 1024)} KB together (limit 1.2 MB). Highest true peak ${Math.max(...Object.values(measured).map((m) => m.peak)).toFixed(1)} dBTP (limit -1). Loudness is the highest momentary value (400 ms window, silence around short sounds), measured on the encoded files. Within a group the files may differ by 3 dB at most; how much louder one id plays than another is set in \`src/render/sounds.ts\`.

| Group | Level aimed at | Difference inside |
| --- | --- | --- |
${Object.entries(GROUPS)
  .map(([g, l]) => `| ${g} | ${l} LUFS | ${spread(g)} dB |`)
  .join('\n')}

## Files

| File | Group | Size | Length | Loudness | Peak | Cut from | Author | Licence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${Object.entries(RECIPES)
  .map(([n, r]) => {
    const m = measured[n];
    if (!m) throw new Error(`${n} was not measured`);
    const from = [...new Set(r.layers.map((l) => l.src))];
    const authors = [...new Set(from.map((f) => sourceOf(f).author))];
    return `| ${n} | ${r.group} | ${(m.bytes / 1024).toFixed(1)} KB | ${m.seconds.toFixed(2)} s | ${m.loud.toFixed(1)} | ${m.peak.toFixed(1)} | ${from.join(', ')} | ${authors.join(', ')} | CC0 1.0 |`;
  })
  .join('\n')}

## Recordings

Each licence was read on the page of the recording on 2026-12-26. The two packs by Kenney come from his own pages on OpenGameArt, with his licence file inside. The Freesound recordings are the high quality previews.

| Recording | Title | Author | Page | Licence |
| --- | --- | --- | --- | --- |
${used
  .map((f) => {
    const s = sourceOf(f);
    return `| ${f} | ${s.title} | ${s.author} | <${s.url}> | ${cc0} |`;
  })
  .join('\n')}
`;
const config = await resolveConfig('docs/design/SOUNDS.md');
writeFileSync('docs/design/SOUNDS.md', await format(md, { ...config, parser: 'markdown' }));
console.log(`page ${Math.round(page.length / 1024)} KB, ${used.length} recordings`);
