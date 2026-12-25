# Design Phase 2 Implementation Plan

> **For agentic workers:** the owner asked for "plan in brief, then work", so this plan is carried out in the session that wrote it (superpowers:executing-plans). Steps use checkbox (`- [ ]`) syntax.

**Goal:** rebuild every screen of both modes on one design system, direction A "on open sea", without touching the engine or the bots.

**Architecture:** `src/render/theme.ts` is the only home of colours, type, spacing, depth and the six seats. A small Vite plugin writes its CSS custom properties into `index.html`, so they exist before the first paint, and both board renderers read the same object. Shared parts (`src/ui/parts.ts`), cards (`src/ui/cards.ts`) and panel places (`src/ui/panels.ts`) serve both modes. Screens hold structure only; CSS holds coordinates and materials.

**Tech Stack:** TypeScript strict, Vite 8, PixiJS v8 (bot game only), plain DOM through `h()`, Vitest, Playwright with the installed Chrome.

**Spec:** the owner's Phase 2 prompt of 2026-12-25, `docs/design/DESIGN.md`, `docs/design/table-notes.md`, `docs/design/screens.md`.

## Global Constraints

- No change in `src/engine` or `src/bots`. No new runtime dependency. No push to `main`, no deploy.
- Both board renderers stay. Table mode never loads Pixi: import `render/theme` directly, never `render/index`.
- `harborfall.save.v1` and `harborfall.table.v1` still load.
- `data-act`, ids and accessible names used by tests stay. A test that must change is listed with its reason.
- All text through `src/ui/i18n`, Arabic. Colour never carries meaning alone.
- Touch targets at least 44x44 px at every size. Text contrast 4.5:1, large text 3:1. No text under 12 px outside the board.
- Sizes to hold: 1920x1080, 1366x768, 1024x768, 390x844: no overlap, clipping or horizontal scroll, main action visible.
- Island with harbors at least 65 % of the height at 1366x768, with the expansion.
- No colour literal outside `theme.ts` and the art files, except the list in `tests/ui/colours.test.ts`.
- Never run `docs/design/tools/baseline.spec.ts`: it overwrites the "before" pictures.

## Where the prompt and the recorded answers differ

| Point                  | Decision                                                                                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Order of work          | The prompt's order replaces the one in `HANDOFF.md`                                                                                                                                                                              |
| Cover screen           | Stays for the development cards of the base game only (owner, 2026-12-25). Special cards are open                                                                                                                                |
| Odd seats rotated 180° | In the arrangement "around the table", as today. "One side" stays the approved default                                                                                                                                           |
| Declare victory        | On the card sheet of the current player (behind the cover in the base game). It asks for confirmation, then opens the closing screen. «أنهوا اللعبة» in settings opens the same screen without naming a winner. Both can go back |
| Home of the colours    | `theme.ts` replaces `look.css` as the only home. DESIGN section 2 changes with it                                                                                                                                                |
| Touch target           | 44 px everywhere, also with a mouse                                                                                                                                                                                              |

## Review Focus

1. A table saved by the published version (no `around`, no `closing`, dice on the table): opens on the same board, same seat, same dice.
2. A declared victory by mistake: "back to the table" returns to the same turn, also after a reload.
3. Six players with 16-letter names on a phone: nothing overlaps, every place can be pressed.
4. A total of 7 on the table: no hex is lit and none is dimmed.
5. A player presses a grey action in the bot game: it says why, and nothing happens in the game.

## Tasks

### Task 1: One source of style

**Files:** modify `src/render/theme.ts`, `vite.config.ts`, `index.html`, `src/ui/base.css`, `src/render/{textures,expansionArt,seaArt}.ts` (loops over seats). Create `src/ui/fonts.css`, `src/assets/fonts/`, `tests/render/theme.test.ts`, `tests/ui/colours.test.ts`.

**Produces:** `Theme.ui` (colour roles as CSS strings), `Theme.players` (6: `color, light, dark, cloth, on, pattern, emblem, name`), `Theme.type`, `Theme.space`, `Theme.corner`, `Theme.depth`; `themeVars(theme): Record<string, string>`; `themeCss(theme): string`; `GAME_SEATS = 4`.

- [ ] Failing test: `themeVars(DEFAULT_THEME)` has every token of DESIGN section 3 with its exact value; six seats with six different patterns and emblems; seats 1 to 4 keep `0x3b6ea5, 0xe0a82e, 0x4c8c3b, 0xc4453b`; contrast of each `on` over its `cloth` is at least 4.5.
- [ ] Failing test: every `var(--x)` in `src/**/*.css` and `.ts` is a theme variable, or is set somewhere in `src` (`'--x':` or `--x:`).
- [ ] Failing test: colour literals exist only in `theme.ts`, the art files and the listed exceptions.
- [ ] Implement, load the fonts, commit.

### Task 2: Materials through the art pipeline

**Files:** modify `scripts/art/build.mjs`; create `scripts/art/materials.js`; generated `src/assets/art/ui-*.webp` and `src/render/artManifest.ts`.

- [ ] Port `docs/design/tools/kit.ts` into the pipeline as `ui-sea, ui-paper, ui-planks, ui-ship-red, ui-ship-blue, ui-ship-yellow, ui-beam, ui-crates, ui-rose, ui-track-*`. The prefix keeps `sea.webp` (the atlas) apart.
- [ ] Check that no existing atlas, frame or file changed (`git diff --stat`). Commit.

### Task 3: Shared parts

**Files:** create `src/ui/parts.ts`, `src/ui/parts.css`, `tests/ui/parts.test.ts`; modify `src/ui/dom.ts` (`svg()` helper).

**Produces:** `icon(id: IconId): SVGElement`, `iconButton(id, label, onClick, extra?)`, `seal(seat)`, `price(need, have?)`, `levels(n, track)`, `die(n, red?)`, `eventDie(face)`, `raidScene(pos)`, `raidSteps(pos)`, `stepper({label, value, min, max, onChange})`, `options({name, legend, items, value, onChange, kind: 'choice' | 'segment'})`, `explain(button, reason | null)` (sets `aria-disabled`, keeps focus, says why on press).

- [ ] Tests, implementation, commit. Unicode glyphs (`⚔ ★ ⚙ ▲ ▼ ✕ …`) disappear from `src/ui`; a test greps for them.

### Task 4: One card component

**Files:** create `src/ui/cards.ts`, `src/ui/cards.css`, `tests/ui/cards.test.ts`.

**Produces:** `CardFace {id, kind: 'goods' | 'dev' | 'boon', title(), text(), icon, art, tone, physical?}`; `faceOf(id): CardFace`; `card(id, {count?, size: 'hand' | 'full', foot?, press?, off?, label?})`.

- [ ] Test: the registry has the 5 resources, 3 commodities, 5 development cards and every id of `BOONS`; each title and text is not empty; no face sets `physical`.
- [ ] Implement, commit.

### Task 5: One panel configuration

**Files:** create `src/ui/panels.ts`, `tests/ui/panels.test.ts`.

**Produces:** `type Size = 'desktop' | 'tablet' | 'phone'`; `sizeOf(width): Size` (at most 700 phone, at most 1100 tablet); `PANELS: Record<PanelId, {mode, slot: Record<Size, Slot>, open: Record<Size, boolean>}>`; `place(el, id)` writes `data-slot` and follows the window size. CSS owns the coordinates of each slot.

- [ ] Tests, implementation, commit. Ask the advisor before the screens.

### Task 6: Table mode updates in place

**Files:** split `src/ui/table/screen.ts` into `screen.ts` (mount once, then patch), `setup.ts`, `sheets.ts`, `closing.ts`; modify `art.ts`, `zoom.ts`, `model.ts`.

- [ ] Failing test for the model: `closing?: {winner: number | null}` and `around?: boolean` are optional; a v1 save without them parses; `endTable`, `resumeTable`, `standings(table)` (ties share a place).
- [ ] The board SVG is built once per board; `lightHexes(svg, total)` only changes classes. A 7 lights and dims nothing.
- [ ] Commit.

### Task 7 (6a): Menu and setup, loading, errors

One sheet: "against bots" or "on the table" first, then the options of that choice. The seed sits under advanced options. Settings and help open from here. Notices sit at the top of the sheet. The setup of table mode uses the same sheet and controls, with a seal beside each name.

### Task 8 (6b, 6e): Table mode screens

Strip, side buttons, sheets N1 to N5, fold, the two arrangements, status tag, dice corner, settings, help, card sheets, closing screen N8. In the same commit: the sentence in `docs/SPEC.md` and «البطاقات الخارقة» in `ar.ts`. New e2e: `e2e/table.spec.ts` (setup, roll, private screen, next turn, declare victory, reload).

### Task 9 (6b, 6c): Bot game

HUD on the new layout: opponents and log right, raid and tracks left, hand, build tiles, dice and main action in the bottom row. Actions carry picture, name and cost, and say why they are off. Compact log. Board look: token face, rolled rim, dimming until the next turn.

### Task 10 (6d): Dialogs, choice strip, raid, results

One dialog frame for both modes. Results fit a phone.

### Task 11: Verification

New design spec with its own output folder, every row of `screens.md` at the four sizes, with the checks for overlap, clipping, 44 px, 12 px and the 65 % rule. All e2e, lint, types, unit, coverage. Review. `docs/handoffs/design-2.md` (at most 25 lines), `HANDOFF.md`.
