# Design overhaul, Phase 1 handoff (branch `design-overhaul`, from `phone-close`)

- Nothing under `src/` changed. Nothing was pushed or published.
- Read first: `docs/design/DESIGN.md` (direction A), then `screens.md` (74 screens and states, parity table), `baseline.md`, `ART-REQUESTS.md`.
- **Chosen by the owner on 2026-12-25: direction A "open sea".** In short: one painted sea on every screen, parchment to read, timber to press, brass for the next step. No bars or frames: things float on the sea. Rakkas for title and numbers, Tajawal for the rest.
- Direction B "map table" was not chosen and stays only for comparison.
- **Table mode was drawn again after the owner's notes of the same day:** `docs/design/table-notes.md` has every decision. The card list for the group is `docs/design/card-links.md`, a draft.
- See them: `npm run dev`, then `/docs/design/prototypes/?dir=a|b&screen=menu|game|table|private`. Pictures: `docs/design/prototypes/shots/`; A beside B in `shots/pairs/`.
- Retake and check: `npx playwright test -c docs/design/tools prototypes`. Rebuild materials: `npx tsx docs/design/tools/kit.ts`.
- Do not run `baseline` after Phase 2 changes `src/`: it overwrites the "before" pictures.
- The checks also fail on: a colour outside `look.css`, text under 12 px outside the board, touch targets under 44 px, cut or overlapping text.
- One markup for both directions. Looks: `look.css`. Places: `layout.css`. Card faces: `cards.css`. Phase 2 keeps this split.
- Island with harbors at 1366x768: 74 % of the height in the bot game (today 53 %), 85 % in table mode. Primary button visible in every picture, also with a title twice as long and 16-character names (`&stress=1`).
- Baseline: 380 tests; Lighthouse 99 menu, 89 base, 72 expansion, 84 sea; slow frames 0.65 % and 1.28 % (limit 5 %).
- Drawn stand-ins: timber, parchment, rampart. The sea is grown from existing paintings.
- Not drawn yet: dialogs, choice strip, raid, results, setup, sea maps, table mode of the base game, menu and bot game on a tablet. DESIGN.md has rules for them, not pictures.
- Not tested on a real phone or tablet.

Waiting for the owner:

1. Table mode: closing screen from the points players entered, yes or no.
2. The proposed texts in DESIGN.md, section 12.
3. New paintings: supply them, or continue with the stand-ins.
4. Uno cards: the three questions in `table-notes.md`. Only the card numbers wait for them.
