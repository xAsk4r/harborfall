# CLAUDE.md — working conventions

Project: original hex-island trade/build/settle browser game. Working title in `GAME_TITLE` (`src/config.ts`) only.
Source of truth for rules and architecture: `docs/SPEC.md`. If code and SPEC disagree, fix one in the same commit.

## Legal

Never use the name "Catan", its logos, artwork or card text. Use original names (see SPEC 1.1).

## Stack

TypeScript strict, Vite, PixiJS v8 (render, later phases), plain HTML/CSS HUD, Vitest. No UI framework.

## Layering (enforced by ESLint)

`app → ui → render → engine`; `app → bots → engine`. `src/engine` imports nothing outside itself.
Other layers import the engine only through `src/engine/index.ts`.

## Art

- Image art is built from `art/source/` with `node scripts/art/build.mjs`; never edit `src/assets/art/` outputs or `src/render/artManifest.ts` by hand.
- Every image has a code or CSS fallback; numbers and text stay live, never baked into images.

## Engine rules

- No DOM, Pixi, timers, `Date.now`, `Math.random` in `src/engine`.
- GameState is plain JSON: no classes, Maps, Sets, `undefined` values, functions.
- `applyAction(state, action)` is the only mutation path; never mutate inputs; return `{ok, state, events}` or `{ok:false, error}`.
- All randomness via the RNG state stored in `GameState.rng`.
- No `any`. Use `unknown` plus type guards at boundaries. Validate action input at runtime (`parseAction`).
- Topology (vertex/edge ids, adjacency) is static, cached, and outside state.
- `getLegalActions` and `applyAction` must agree: tests assert every legal action applies successfully.
- Redaction goes through `viewFor`; UI and bots never read hidden info from the full state (bots get `viewFor` + legal actions).

## Workflow

- Write the failing test first for each rule, then the code.
- One logical change per commit, imperative subject (`engine: add distance rule`). Never commit failing tests.
- Before saying "done": `npm run lint`, `npm run typecheck`, `npm test`, `npm run coverage`; report real output.
- Engine coverage gate: ≥ 90% lines.

## Commands

```
npm run dev         # vite dev server
npm run build
npm run typecheck   # tsc --noEmit
npm run lint
npm run format
npm test            # vitest run
npm run coverage    # vitest run --coverage
npm run sim -- --games 1000 --seed 1   # RandomBot simulation + invariants
npm run sim:table -- --games 500 --seed 1  # random tables with real cards, undo and corrections
npm run bench -- --games 500 --seed 1  # HeuristicBot benchmark
```

## Bots

- Bots live in `src/bots`, import the engine only through `src/engine/index.ts`, and only see `viewFor(...)` plus the legal list.
- All tuning numbers go in `src/bots/heuristic/weights.ts`. Bots must be deterministic for a given seed (use the `BotRng` passed in, never Math.random).

## Style

Prettier: single quotes, semicolons, trailing commas, 100 cols. Named exports, no default exports.
Small pure functions; prefer readonly types for inputs. Comments explain why, not what.
