/**
 * Cuts, levels and encodes the sounds of the game with ffmpeg, then measures what came out.
 *   npx tsx scripts/sound/build.ts            all of them
 *   npx tsx scripts/sound/build.ts --only win a few, by the start of their name
 * The recordings lie in `sound/source` (not in git); docs/design/SOUNDS.md says where they are from.
 */
import { execFile } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { GROUPS, RECIPES, type Layer, type Recipe } from './recipes';

const run = promisify(execFile);
const SOURCE = 'sound/source';
const OUT = 'src/assets/audio';
const REPORT = 'docs/design/sounds/measured.json';
const RATE = 48000;
/** Highest sample before encoding; the encoder may add a little. */
const CEILING = 10 ** (-2.5 / 20);

const db = (x: number): number => 10 ** (x / 20);

async function ffmpeg(args: readonly string[], input?: Float32Array): Promise<Buffer> {
  const child = run('ffmpeg', ['-hide_banner', '-nostats', ...args], {
    encoding: 'buffer',
    maxBuffer: 1 << 28,
  });
  if (input) child.child.stdin?.end(Buffer.from(input.buffer, input.byteOffset, input.byteLength));
  const { stdout, stderr } = await child;
  return stdout.length > 0 ? stdout : stderr;
}

const samples = (b: Buffer): Float32Array =>
  new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));

async function layer(l: Layer): Promise<Float32Array> {
  const rate = l.rate ?? 1;
  const filters = [
    'aformat=channel_layouts=mono',
    `aresample=${RATE}`,
    ...(rate === 1 ? [] : [`asetrate=${Math.round(RATE * rate)}`, `aresample=${RATE}`]),
    ...(l.reverse ? ['areverse'] : []),
    ...(l.hp ? [`highpass=f=${l.hp}`] : []),
    ...(l.lp ? [`lowpass=f=${l.lp}`] : []),
  ];
  const raw = samples(
    await ffmpeg([
      '-v',
      'error',
      '-ss',
      String(l.from),
      '-t',
      String(l.len),
      '-i',
      join(SOURCE, l.src),
      '-af',
      filters.join(','),
      '-f',
      'f32le',
      '-',
    ]),
  );
  const fadeIn = Math.max(1, Math.round((l.fadeIn ?? 0.001) * RATE));
  const fadeOut = Math.max(1, Math.round((l.fadeOut ?? 0.01) * RATE));
  const gain = db(l.gain ?? 0);
  const dry = raw.map(
    (x, i) => x * gain * Math.min(1, i / fadeIn) * Math.min(1, (raw.length - i) / fadeOut) ** 1.5,
  );
  if (!l.room) return dry;
  // three early reflections, falling away: enough to stand in a yard and not in a box
  const wet = new Float32Array(dry.length + RATE * 0.2);
  for (const [ms, g] of [
    [0, 1],
    [43, 0.22],
    [79, 0.15],
    [131, 0.09],
  ] as const) {
    const d = Math.round((ms / 1000) * RATE);
    dry.forEach((x, i) => (wet[i + d] = (wet[i + d] ?? 0) + x * g));
  }
  return wet;
}

/** Each layer is brought to the same peak first, so `gain` means the same for every recording. */
const evened = (x: Float32Array, gain: number): Float32Array => {
  const top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
  return x.map((v) => (v * db(gain)) / top);
};

async function mix(r: Recipe): Promise<Float32Array> {
  const total = Math.round((r.len + (r.loop ?? 0)) * RATE);
  const out = new Float32Array(total);
  const parts = await Promise.all(r.layers.map(layer));
  parts.forEach((p, k) => {
    const l = r.layers[k] as Layer;
    const at = Math.round((l.at ?? 0) * RATE);
    evened(p, l.gain ?? 0).forEach((v, i) => {
      if (at + i < total) out[at + i] = (out[at + i] ?? 0) + v;
    });
  });
  if (!r.loop) {
    const tail = Math.round(Math.min(0.06, r.len / 5) * RATE);
    for (let i = 0; i < tail; i++) out[total - 1 - i] = (out[total - 1 - i] ?? 0) * (i / tail);
    return out;
  }
  // what comes after the end is laid over the beginning, so the end runs into it unheard
  const n = Math.round(r.len * RATE);
  const over = total - n;
  const loop = out.slice(0, n);
  for (let i = 0; i < over; i++) {
    const k = i / over;
    loop[i] = (out[i] ?? 0) * Math.sqrt(k) + (out[n + i] ?? 0) * Math.sqrt(1 - k);
  }
  const again = Math.round((r.over ?? 0) * RATE);
  const longer = new Float32Array(n + again);
  longer.set(loop);
  longer.set(loop.subarray(0, again), n);
  return longer;
}

export interface Measured {
  readonly bytes: number;
  readonly seconds: number;
  /** Highest true peak in dBTP, after decoding. */
  readonly peak: number;
  /** Highest momentary loudness in LUFS. */
  readonly loud: number;
}

/** Silence around it lets even a click fill the window of 400 ms in which loudness is measured. */
async function loudness(input: readonly string[], pcm?: Float32Array) {
  const text = (
    await ffmpeg(
      [
        ...input,
        '-af',
        'aformat=channel_layouts=mono,adelay=500,apad=pad_dur=0.5,ebur128=peak=true+sample:dualmono=true',
        '-f',
        'null',
        '-',
      ],
      pcm,
    )
  ).toString();
  const loud = [...text.matchAll(/ M:\s*(-?[\d.]+)/g)].map((m) => Number(m[1]));
  const peaks = [...text.matchAll(/Peak:\s*(-?[\d.]+) dBFS/g)].map((m) => Number(m[1]));
  return { loud: Math.max(...loud), peak: Math.max(...peaks) };
}
const RAW = ['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-'];

/** Holds the peaks down without a corner: looks 2 ms ahead and lets go within 60 ms. */
function limit(x: Float32Array): Float32Array {
  const ahead = Math.round(0.002 * RATE);
  const release = Math.exp(-1 / (0.06 * RATE));
  const need = x.map((v) => Math.min(1, CEILING / Math.max(1e-9, Math.abs(v))));
  let g = 1;
  return x.map((v, i) => {
    let low = 1;
    for (let j = i; j < Math.min(x.length, i + ahead); j++) low = Math.min(low, need[j] ?? 1);
    g = low < g ? Math.max(low, g - (1 - low) / (ahead / 3)) : 1 - (1 - g) * release;
    g = Math.min(g, low < 1 ? Math.max(low, g) : g);
    return Math.max(-CEILING, Math.min(CEILING, v * g));
  });
}

async function build(name: string, r: Recipe): Promise<Measured> {
  let pcm = await mix(r);
  const target = GROUPS[r.group];
  // the limiter takes some loudness away, so the level is found in a few steps
  for (let pass = 0; pass < 5; pass++) {
    const { loud } = await loudness(RAW, pcm);
    if (Math.abs(target - loud) < 0.3) break;
    pcm = limit(pcm.map((v) => v * db(target - loud)));
  }
  pcm = limit(pcm);
  const file = join(OUT, `${name}.m4a`);
  const kbps = r.group === 'sea' ? 48 : 72;
  await ffmpeg(
    // prettier-ignore
    [...RAW, '-ar', r.group === 'sea' ? '32000' : '44100', '-c:a', 'aac', '-b:a', `${kbps}k`,
     '-map_metadata', '-1', '-movflags', '+faststart', '-y', file],
    pcm,
  );
  return { bytes: statSync(file).size, seconds: r.len, ...(await loudness(['-i', file])) };
}

const only = process.argv.includes('--only')
  ? process.argv.slice(process.argv.indexOf('--only') + 1)
  : null;
mkdirSync(OUT, { recursive: true });
mkdirSync('docs/design/sounds', { recursive: true });
const jobs = Object.entries(RECIPES).filter(
  ([n]) => only === null || only.some((o) => n.startsWith(o)),
);
if (only === null) for (const f of readdirSync(OUT)) if (f.endsWith('.m4a')) rmSync(join(OUT, f));

const done: Record<string, Measured & { group: string }> = {};
const todo = [...jobs];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let j = todo.shift(); j; j = todo.shift())
      done[j[0]] = { group: j[1].group, ...(await build(...j)) };
  }),
);

const names = jobs.map(([n]) => n);
for (const n of names) {
  const m = done[n] as Measured & { group: string };
  console.log(
    `${n.padEnd(14)} ${m.group.padEnd(7)} ${(m.bytes / 1024).toFixed(1).padStart(6)} KB  ${m.seconds.toFixed(2)} s  M ${m.loud.toFixed(1)}  peak ${m.peak.toFixed(1)}`,
  );
}
if (only === null) {
  writeFileSync(
    REPORT,
    `${JSON.stringify(Object.fromEntries(names.map((n) => [n, done[n]])), null, 2)}\n`,
  );
  const all = Object.values(done);
  console.log(
    `\n${names.length} files, ${(all.reduce((s, m) => s + m.bytes, 0) / 1024).toFixed(0)} KB`,
  );
  console.log(`highest peak ${Math.max(...all.map((m) => m.peak)).toFixed(1)} dBTP`);
  for (const g of Object.keys(GROUPS)) {
    const l = all.filter((m) => m.group === g).map((m) => m.loud);
    console.log(`${g.padEnd(7)} spread ${(Math.max(...l) - Math.min(...l)).toFixed(1)} dB`);
  }
}
