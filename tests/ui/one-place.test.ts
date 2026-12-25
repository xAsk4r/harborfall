// "To change X, edit file Y" (docs/EXTENDING.md): each test changes one file's value, or shows that no
// other file holds one.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GAME_TITLE } from '../../src/config';
import { ART_IMAGES } from '../../src/render/artManifest';
import { SOUNDS } from '../../src/render/sounds';
import { DEFAULT_THEME, themeVars, type Theme } from '../../src/render/theme';
import { CARD_FACES } from '../../src/ui/cards';
import { t } from '../../src/ui/i18n';
import { PANELS } from '../../src/ui/panels';
import type * as Links from '../../src/ui/table/links';

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(ts|css)$/.test(name)) yield p.replaceAll('\\', '/');
  }
}
const files = ['src/ui', 'src/app', 'src/render'].flatMap((d) => [...walk(d)]);
const code = (file: string): string =>
  readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
/** The files whose code matches, apart from the home of the thing. */
const elsewhere = (raw: RegExp, ...homes: readonly string[]): string[] =>
  files.filter((f) => !homes.includes(f) && raw.test(code(f)));

afterEach(() => {
  vi.doUnmock('../../src/ui/table/links');
  vi.resetModules();
});

describe('one place for each kind of change', () => {
  it('a seat colour: src/render/theme.ts', () => {
    const next: Theme = {
      ...DEFAULT_THEME,
      players: DEFAULT_THEME.players.map((p, i) => (i === 2 ? { ...p, color: 0x123456 } : p)),
    };
    const [before, after] = [themeVars(DEFAULT_THEME), themeVars(next)];
    expect(Object.keys(after).filter((k) => after[k] !== before[k])).toEqual(['--seat-2']);
    expect(after['--seat-2']).toBe('#123456');
    // the build of the art reads the same file for the badges on the pieces
    const seats = DEFAULT_THEME.players.flatMap((p) => [p.color, p.dark, p.light, p.cloth]);
    for (const f of ['build.mjs', 'compose.js'])
      for (const c of seats)
        expect(readFileSync(`scripts/art/${f}`, 'utf8')).not.toContain(
          `#${c.toString(16).padStart(6, '0')}`,
        );
  });

  it('a card face: src/ui/cards.ts for what is on it, src/ui/cards.css for how it looks', () => {
    // the emblems of the special cards are named in the registry alone
    const emblems = new Set(CARD_FACES.map((f) => f.art).filter((a) => a.startsWith('ui-')));
    for (const a of emblems) {
      expect(ART_IMAGES[a]).toBeTruthy();
      // parts.ts names the pictures of the three tracks
      const homes = ['src/ui/cards.ts', 'src/ui/parts.ts', 'src/render/artManifest.ts'];
      expect(elsewhere(new RegExp(`'${a}'`), ...homes)).toEqual([]);
    }
    // other sheets give a card a size or a place, never a ground, a frame or a sign
    const dress =
      /(?:^|[\s,}])\.(?:card|rcard|tinted|rank)(?:\.[a-z]+)?\s*\{[^}]*\b(?:background|border|color)\s*:/;
    expect(elsewhere(dress, 'src/ui/cards.css')).toEqual([]);
  });

  it('a card link: src/ui/table/links.ts', async () => {
    vi.resetModules();
    vi.doMock('../../src/ui/table/links', async (load) => {
      const real = await load<typeof Links>();
      const cards = {
        ...real.BOON_CARDS,
        star_chart: { ...real.BOON_CARDS.star_chart, links: [{ face: '7', copies: 2 }] },
      };
      return {
        ...real,
        BOON_CARDS: cards,
        linkOf: (id: string) => ({
          ...real.linkOf(id as never),
          ...cards[id as keyof typeof cards],
        }),
      };
    });
    const { cardRows } = await import('../../src/ui/table/pages');
    const { facesOf } = await import('../../src/ui/table/cards');
    // the notebook and the card window both follow
    expect(cardRows('green', 4).find((r) => r.id === 'star_chart')?.links).toEqual([
      { face: '7', copies: 2 },
    ]);
    expect(facesOf('star_chart')).toEqual(['7']);
    expect(elsewhere(/copies: *\d/, 'src/ui/table/links.ts')).toEqual([]);
  });

  it('a sound: src/render/sounds.ts', () => {
    const takes = new Set(Object.values(SOUNDS).flatMap((s) => s.files));
    // names of files that are no plain words: `road-1`, `raid-won`
    const named = [...takes].filter((n) => n.includes('-')).join('|');
    expect(
      elsewhere(new RegExp(`['"\`](?:${named})(?:\\.m4a)?['"\`]`), 'src/render/sounds.ts'),
    ).toEqual([]);
    expect(elsewhere(/new Audio\(|\.m4a['"]/)).toEqual([]);
  });

  it('the name of the game: src/config.ts', () => {
    expect(t('app.title')).toBe(GAME_TITLE);
    expect(elsewhere(new RegExp(GAME_TITLE))).toEqual([]);
    expect(readFileSync('index.html', 'utf8')).not.toContain(GAME_TITLE);
  });

  it("a panel's place: src/ui/panels.ts", () => {
    const table = code('src/ui/table/table.css');
    const used = new Set(
      Object.entries(PANELS).flatMap(([id, p]) =>
        id.startsWith('table-') ? Object.values(p.slot) : [],
      ),
    );
    // the styles know every slot, so giving a panel another slot moves it
    for (const slot of used)
      if (slot !== 'bottom') expect(table).toContain(`[data-slot='${slot}']`);
    // and no sheet puts itself somewhere by its own name
    const own = [...table.matchAll(/([^{}]*\.sheet-[a-z]+)\s*(?:,[^{}]*)?\{([^{}]*)\}/g)];
    expect(own.length).toBeGreaterThan(0);
    expect(
      own
        .filter(([, , body]) =>
          /(?:^|[\s;])(?:inset|top|right|bottom|left)[a-z-]*\s*:/.test(body ?? ''),
        )
        .map(([, name]) => name?.trim()),
    ).toEqual([]);
  });
});
