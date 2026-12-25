/**
 * How fast the site opens: `npx tsx docs/design/tools/open-speed.ts [folder of a build]`, about a minute.
 * One hidden Chrome window, the build served with gzip as GitHub Pages does, on a slowed network and
 * processor. Prints the middle of the runs, so two builds can be compared on the same computer.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { tableSessionToText } from '../../../src/engine';
import { TABLE_KEY, played } from '../../../e2e/tablestage';

const DIR = process.argv[2] ?? 'dist';
const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.m4a': 'audio/mp4',
};
const PACKED = ['.html', '.js', '.css', '.svg'];
const packed = new Map<string, Buffer>();

const server = createServer((req, res) => {
  const path = normalize(new URL(req.url ?? '/', 'http://x').pathname).replace(/^[\\/]+/, '');
  const file = join(DIR, path === '' || path === '.' ? 'index.html' : path);
  const ext = extname(file);
  readFile(file).then(
    (raw) => {
      const zip = PACKED.includes(ext);
      const body = zip ? (packed.get(file) ?? gzipSync(raw, { level: 6 })) : raw;
      if (zip) packed.set(file, body);
      res.writeHead(200, {
        'content-type': TYPES[ext] ?? 'application/octet-stream',
        'content-length': body.length,
        'cache-control': 'max-age=600',
        ...(zip ? { 'content-encoding': 'gzip' } : {}),
      });
      res.end(body);
    },
    () => res.writeHead(404).end(),
  );
});

/** A phone network, and a home line with a slower laptop. */
const NETS = {
  'slow 4G, processor 4x slower': { kbps: 1600, latency: 150, cpu: 4, runs: 2 },
  'home line 20 Mbps, processor 2x slower': { kbps: 20_000, latency: 40, cpu: 2, runs: 3 },
} as const;
/** How long somebody looks at the menu before the press. */
const READING = 4000;

interface Seen {
  lcp: number;
  busy: number;
}
const middle = (list: readonly number[]): number =>
  [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
const at = server.address();
const origin = `http://127.0.0.1:${typeof at === 'object' && at ? at.port : 0}`;
const table = tableSessionToText(played({ seats: 6, mode: 'expansion' }, 30));
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
for (const [name, net] of Object.entries(NETS)) {
  const rows: Record<string, number>[] = [];
  for (let i = 0; i < net.runs; i++) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: net.latency,
      downloadThroughput: (net.kbps * 1000) / 8,
      uploadThroughput: (net.kbps * 1000) / 8,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: net.cpu });
    let bytes = 0;
    cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
    await page.addInitScript(
      ([k, v]) => {
        localStorage.setItem(k as string, v as string);
        const seen = { lcp: 0, busy: 0 };
        Object.assign(window, { __seen: seen });
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) seen.lcp = e.startTime;
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) seen.busy += Math.max(0, e.duration - 50);
        }).observe({ type: 'longtask', buffered: true });
      },
      [TABLE_KEY, table],
    );
    await page.goto(`${origin}/?dev=1`, { waitUntil: 'load' });
    await page.locator('#btn-continue-table').waitFor();
    const first = await page.evaluate(() => ({
      paint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
      load: performance.timing.loadEventEnd - performance.timing.navigationStart,
    }));
    const menuBytes = bytes;
    await page.waitForTimeout(READING);
    const seen = await page.evaluate(() => (window as unknown as { __seen: Seen }).__seen);
    const press = Date.now();
    await page.click('#btn-continue-table');
    await page.waitForFunction(() => window.__tb && !window.__tb.busy(), null, { timeout: 90_000 });
    rows.push({
      'first paint ms': first.paint,
      'largest paint ms': seen.lcp,
      'loaded ms': first.load,
      'blocked ms': seen.busy,
      'KB until loaded': menuBytes / 1024,
      'press to table ms': Date.now() - press,
      'KB in all': bytes / 1024,
    });
    await context.close();
  }
  console.log(`\n${DIR} · ${name} · middle of ${net.runs}`);
  for (const key of Object.keys(rows[0] ?? {}))
    console.log(`  ${key.padEnd(20)} ${Math.round(middle(rows.map((r) => r[key] ?? 0)))}`);
}
await browser.close();
server.close();
