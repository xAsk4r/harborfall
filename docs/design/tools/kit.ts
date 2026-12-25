// Builds the prototypes' materials from the paintings in art/source, in a headless Chrome canvas.
// Run: npx tsx docs/design/tools/kit.ts [name ...]   Output: docs/design/prototypes/art/*.webp
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

type Rect = readonly [number, number, number, number];
const OUT = 'docs/design/prototypes/art';
const src = (f: string) =>
  `data:image/jpeg;base64,${readFileSync(`art/source/${f}.jpg`).toString('base64')}`;

/** Clean patches of open painted water: no rocks, discs, ships or hex outlines. */
const SEA: readonly (readonly [string, Rect])[] = [
  ['ui-barbarian-track', [196, 48, 110, 110]],
  ['ui-barbarian-track', [44, 250, 104, 170]],
  ['ui-barbarian-track', [440, 338, 150, 90]],
  ['ui-barbarian-track', [196, 580, 180, 80]],
  ['tiles-sea', [116, 384, 140, 56]],
  ['tiles-sea', [776, 384, 140, 60]],
  ['tiles-sea', [780, 566, 136, 70]],
  ['tiles-sea', [116, 908, 140, 54]],
];
/** Painted things with a white ground, lifted out as the art build does it. */
const CUTS: Readonly<Record<string, readonly [string, Rect]>> = {
  'ship-red': ['pieces-sea', [61, 289, 218, 181]],
  'ship-blue': ['pieces-sea', [287, 289, 217, 181]],
  'ship-yellow': ['pieces-sea', [513, 289, 218, 182]],
  'beam-blue': ['pieces-land', [185, 904, 86, 59]],
  rose: ['pieces-sea', [201, 875, 85, 86]],
  crates: ['pieces-sea', [409, 879, 82, 76]],
};
/** Plain rectangles: scenes for card windows and the chart frame. */
const RECTS: Readonly<Record<string, readonly [string, Rect]>> = {
  'track-coins': ['ui-improvements', [52, 224, 72, 72]],
  'track-scales': ['ui-improvements', [352, 220, 76, 76]],
  'track-sacks': ['ui-improvements', [354, 480, 72, 72]],
  'track-roll': ['ui-improvements', [346, 98, 76, 66]],
  'track-shield': ['ui-improvements', [492, 98, 66, 66]],
  'track-crown': ['ui-improvements', [788, 96, 68, 66]],
  'track-lily': ['ui-improvements', [792, 224, 68, 68]],
  'track-scroll': ['ui-improvements', [928, 98, 70, 66]],
  'track-gear': ['ui-improvements', [1214, 98, 68, 66]],
  'track-glass': ['ui-improvements', [920, 224, 66, 66]],
  'track-globe': ['ui-improvements', [920, 352, 68, 68]],
};

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
const files = [
  ...new Set([...SEA, ...Object.values(CUTS), ...Object.values(RECTS)].map((x) => x[0])),
];
await page.setContent('<canvas></canvas>');
// tsx wraps named functions in a helper that does not exist inside the page
await page.evaluate(`window.IMG = {}; window.__name = (f) => f`);
for (const f of files)
  await page.evaluate(
    async ([name, url]) => {
      const i = new Image();
      i.src = url as string;
      await i.decode();
      (window as unknown as { IMG: Record<string, HTMLImageElement> }).IMG[name as string] = i;
    },
    [f, src(f)],
  );

const only = process.argv.slice(2);
async function save(name: string, url: Promise<string>): Promise<void> {
  const data = (await url).split(',')[1] as string;
  const bytes = Buffer.from(data, 'base64');
  writeFileSync(`${OUT}/${name}.webp`, bytes);
  console.log(name, `${Math.round(bytes.length / 1024)} KB`);
}
const want = (n: string) => only.length === 0 || only.includes(n);

/**
 * A seamless texture grown from patches: each is flattened to its own average so no patch shows as a
 * blotch, recoloured to `base`, and laid down with a soft edge on a wrapping canvas.
 */
const grow = (
  patches: readonly (readonly [string, Rect])[],
  size: number,
  base: readonly [number, number, number],
  o: { count: number; scale: number; gain: number; flip: boolean; quality: number },
) =>
  page.evaluate(
    ({ patches, size, base, o }) => {
      const IMG = (window as unknown as { IMG: Record<string, HTMLImageElement> }).IMG;
      let s = 7;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const canvas = (w: number, h: number) =>
        Object.assign(document.createElement('canvas'), { width: w, height: h });
      const out = canvas(size, size);
      const g = out.getContext('2d') as CanvasRenderingContext2D;
      g.fillStyle = `rgb(${base.join()})`;
      g.fillRect(0, 0, size, size);
      const ready = patches.map(([f, [x, y, w, h]]) => {
        const W = Math.round(w * o.scale);
        const H = Math.round(h * o.scale);
        const c = canvas(W, H);
        const q = c.getContext('2d') as CanvasRenderingContext2D;
        // the blurred copy is the patch's own light and shade; what is left is brushwork
        const low = canvas(W, H);
        const lq = low.getContext('2d') as CanvasRenderingContext2D;
        lq.filter = `blur(${Math.round(Math.min(W, H) / 5)}px)`;
        lq.drawImage(IMG[f] as HTMLImageElement, x, y, w, h, -W * 0.1, -H * 0.1, W * 1.2, H * 1.2);
        q.drawImage(IMG[f] as HTMLImageElement, x, y, w, h, 0, 0, W, H);
        const d = q.getImageData(0, 0, W, H);
        const l = lq.getImageData(0, 0, W, H).data;
        const edge = Math.min(W, H) * 0.32;
        for (let i = 0; i < d.data.length; i += 4) {
          for (let k = 0; k < 3; k++)
            d.data[i + k] =
              (base[k] as number) + ((d.data[i + k] as number) - (l[i + k] as number)) * o.gain;
          const px = (i / 4) % W;
          const py = Math.floor(i / 4 / W);
          const m = Math.min(px, py, W - 1 - px, H - 1 - py) / edge;
          const a = Math.max(0, Math.min(1, m));
          d.data[i + 3] = 255 * a * a * (3 - 2 * a);
        }
        q.putImageData(d, 0, 0);
        return c;
      });
      for (let n = 0; n < o.count; n++) {
        const p = ready[n % ready.length] as HTMLCanvasElement;
        const x = rnd() * size;
        const y = rnd() * size;
        const f = o.flip && rnd() < 0.5 ? -1 : 1;
        for (const dx of [-size, 0, size])
          for (const dy of [-size, 0, size]) {
            g.save();
            g.translate(x + dx, y + dy);
            g.scale(f, 1);
            g.drawImage(p, -p.width / 2, -p.height / 2);
            g.restore();
          }
      }
      return out.toDataURL('image/webp', o.quality);
    },
    { patches, size, base, o },
  );

if (want('sea'))
  await save(
    'sea',
    grow(SEA, 768, [47, 112, 146], { count: 260, scale: 1, gain: 1, flip: true, quality: 0.8 }),
  );
/** Parchment drawn in code: a warm sheet with soft stains, fibres and specks, and no ornament. */
if (want('paper'))
  await save(
    'paper',
    page.evaluate(() => {
      let s = 5;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const N = 512;
      const c = Object.assign(document.createElement('canvas'), { width: N, height: N });
      const g = c.getContext('2d') as CanvasRenderingContext2D;
      g.fillStyle = '#f1e4c6';
      g.fillRect(0, 0, N, N);
      const wrap = (x: number, y: number, draw: () => void) => {
        for (const dx of [-N, 0, N])
          for (const dy of [-N, 0, N]) {
            g.save();
            g.translate(x + dx, y + dy);
            draw();
            g.restore();
          }
      };
      for (let i = 0; i < 46; i++) {
        const r = 50 + rnd() * 110;
        const tint = rnd() < 0.55 ? '255,250,232' : '190,150,92';
        const a = tint.startsWith('255') ? 0.2 : 0.075;
        wrap(rnd() * N, rnd() * N, () => {
          const f = g.createRadialGradient(0, 0, 0, 0, 0, r);
          f.addColorStop(0, `rgba(${tint},${a})`);
          f.addColorStop(1, `rgba(${tint},0)`);
          g.fillStyle = f;
          g.fillRect(-r, -r, r * 2, r * 2);
        });
      }
      for (let i = 0; i < 520; i++) {
        const l = 5 + rnd() * 20;
        const t = rnd() * 6.3;
        g.strokeStyle = rnd() < 0.5 ? 'rgba(120,84,44,.06)' : 'rgba(255,252,240,.22)';
        g.lineWidth = 0.7;
        wrap(rnd() * N, rnd() * N, () => {
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(
            Math.cos(t) * l,
            Math.sin(t) * l,
            Math.cos(t + 0.5) * l * 1.8,
            Math.sin(t + 0.5) * l * 1.8,
          );
          g.stroke();
        });
      }
      const d = g.getImageData(0, 0, N, N);
      for (let i = 0; i < d.data.length; i += 4) {
        const n = (rnd() - 0.5) * 7;
        for (let k = 0; k < 3; k++) d.data[i + k] = (d.data[i + k] as number) + n;
      }
      g.putImageData(d, 0, 0);
      return c.toDataURL('image/webp', 0.8);
    }),
  );

/** Timber drawn in the paintings' manner (ink edge, wash, grain): a stand-in, see ART-REQUESTS. */
if (want('planks'))
  await save(
    'planks',
    page.evaluate(() => {
      let s = 21;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const [W, H, ROWS] = [1024, 384, 6];
      const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
      const g = c.getContext('2d') as CanvasRenderingContext2D;
      const ph = H / ROWS;
      for (let r = 0; r < ROWS; r++) {
        const y = r * ph;
        const joint = (r * 389 + 140) % W;
        for (const [x0, w] of [
          [joint - W, W * 0.56],
          [joint - W * 0.44, W * 0.44],
          [joint, W * 0.56],
          [joint + W * 0.56, W * 0.44],
        ] as const) {
          s = 1000 + r * 97 + (Math.round(x0 + 2 * W) % W);
          const tone = rnd() * 12 - 6;
          g.save();
          g.beginPath();
          g.rect(x0, y, w, ph);
          g.clip();
          const wash = g.createLinearGradient(0, y, 0, y + ph);
          wash.addColorStop(0, `rgb(${150 + tone},${104 + tone},${64 + tone})`);
          wash.addColorStop(0.16, `rgb(${134 + tone},${90 + tone},${54 + tone})`);
          wash.addColorStop(0.85, `rgb(${116 + tone},${76 + tone},${45 + tone})`);
          wash.addColorStop(1, `rgb(${88 + tone},${56 + tone},${33 + tone})`);
          g.fillStyle = wash;
          g.fillRect(x0, y, w, ph);
          for (let i = 0; i < 9; i++) {
            g.fillStyle = rnd() < 0.5 ? 'rgba(255,214,150,.05)' : 'rgba(40,18,6,.06)';
            g.beginPath();
            g.ellipse(x0 + rnd() * w, y + rnd() * ph, 40 + rnd() * 120, 5 + rnd() * 12, 0, 0, 7);
            g.fill();
          }
          const knot = { x: x0 + w * (0.2 + rnd() * 0.6), y: y + ph * (0.35 + rnd() * 0.3) };
          for (let i = 0; i < 13; i++) {
            const gy = y + 5 + ((ph - 10) * i) / 12;
            g.strokeStyle = `rgba(48,24,10,${0.14 + rnd() * 0.22})`;
            g.lineWidth = 0.7 + rnd() * 1;
            g.beginPath();
            const a = rnd() * w * 0.3;
            const b = w - rnd() * w * 0.3;
            for (let x = a; x <= b; x += 9) {
              const near = Math.exp(-(((x0 + x - knot.x) / 34) ** 2));
              const push = near * 9 * Math.sign(gy - knot.y || 1);
              const yy = gy + Math.sin((x + i * 60) / 70) * 1.6 + push;
              if (x === a) g.moveTo(x0 + x, yy);
              else g.lineTo(x0 + x, yy);
            }
            g.stroke();
          }
          g.strokeStyle = 'rgba(48,24,10,.5)';
          g.lineWidth = 1.4;
          g.beginPath();
          g.ellipse(knot.x, knot.y, 8, 5, 0, 0, 7);
          g.stroke();
          g.fillStyle = 'rgba(48,24,10,.35)';
          g.beginPath();
          g.ellipse(knot.x, knot.y, 4, 2.4, 0, 0, 7);
          g.fill();
          g.restore();
          g.strokeStyle = '#2f190b';
          g.lineWidth = 2.6;
          g.strokeRect(x0, y, w, ph);
          g.strokeStyle = 'rgba(255,222,170,.2)';
          g.lineWidth = 1.4;
          g.beginPath();
          g.moveTo(x0 + 3, y + 3);
          g.lineTo(x0 + w - 3, y + 3);
          g.stroke();
          for (const nx of [x0 + 13, x0 + w - 13]) {
            for (const ny of [y + 15, y + ph - 15]) {
              g.fillStyle = '#2f190b';
              g.beginPath();
              g.arc(nx, ny, 3.4, 0, 7);
              g.fill();
              g.fillStyle = 'rgba(255,226,180,.45)';
              g.beginPath();
              g.arc(nx - 1, ny - 1, 1.2, 0, 7);
              g.fill();
            }
          }
        }
      }
      return c.toDataURL('image/webp', 0.82);
    }),
  );

for (const [name, [f, box]] of Object.entries(CUTS))
  if (want(name))
    await save(
      `cut-${name}`,
      page.evaluate(
        ([f, [x, y, w, h]]) => {
          const IMG = (window as unknown as { IMG: Record<string, HTMLImageElement> }).IMG;
          const P = 3;
          const [W, H] = [w + P * 2, h + P * 2];
          const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
          const g = c.getContext('2d') as CanvasRenderingContext2D;
          g.drawImage(IMG[f] as HTMLImageElement, x - P, y - P, W, H, 0, 0, W, H);
          const d = g.getImageData(0, 0, W, H);
          const p = d.data;
          const light = (i: number) =>
            Math.min(p[i] as number, p[i + 1] as number, p[i + 2] as number);
          // white reached from the rim, plus enclosed pure-white gaps
          const out = new Uint8Array(W * H);
          const stack: number[] = [];
          for (let i = 0; i < W * H; i++) {
            const [px, py] = [i % W, Math.floor(i / W)];
            if (px === 0 || py === 0 || px === W - 1 || py === H - 1) stack.push(i);
          }
          while (stack.length) {
            const i = stack.pop() as number;
            if (out[i] || light(i * 4) < 226) continue;
            out[i] = 1;
            const px = i % W;
            if (px > 0) stack.push(i - 1);
            if (px < W - 1) stack.push(i + 1);
            if (i >= W) stack.push(i - W);
            if (i < W * (H - 1)) stack.push(i + W);
          }
          for (let i = 0; i < W * H; i++) if (light(i * 4) > 249) out[i] = 1;
          for (let i = 0; i < W * H; i++) {
            if (out[i]) p[i * 4 + 3] = 0;
            else {
              // soften the rim: a near-white pixel beside a hole is half paper
              const beside = [i - 1, i + 1, i - W, i + W].some((n) => out[n]);
              if (beside) p[i * 4 + 3] = Math.max(0, Math.min(255, (255 - light(i * 4)) * 2.4));
            }
          }
          g.putImageData(d, 0, 0);
          return c.toDataURL('image/webp', 0.86);
        },
        [f, box] as const,
      ),
    );
for (const [name, [f, [x, y, w, h]]] of Object.entries(RECTS))
  if (want(name))
    await save(
      name,
      page.evaluate(
        ([f, x, y, w, h]) => {
          const IMG = (window as unknown as { IMG: Record<string, HTMLImageElement> }).IMG;
          const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
          (c.getContext('2d') as CanvasRenderingContext2D).drawImage(
            IMG[f] as HTMLImageElement,
            x,
            y,
            w,
            h,
            0,
            0,
            w,
            h,
          );
          return c.toDataURL('image/webp', 0.84);
        },
        [f, x, y, w, h] as const,
      ),
    );
await browser.close();
