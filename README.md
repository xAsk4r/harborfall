# خالد عبدالله بقصان ابو زهور (game title)

Original hex-island trade/build/settle game. Arabic-first (RTL), TypeScript, Vite, PixiJS, no UI framework.

- **Table mode** (the main one): 2-6 people around one device. Every card is real, every piece is on the screen.
- **Bot game**: one player against bots. The base game, cities and knights, islands and ships.

To change something, start with [docs/EXTENDING.md](docs/EXTENDING.md) (Arabic). Rules and architecture: [docs/SPEC.md](docs/SPEC.md).

## Run, build, deploy

```
npm install
npm run dev          # http://localhost:5173
npm run build        # type-check + production bundle in dist/
npm run preview      # serve dist/ locally
```

A push to `main` publishes the site by itself. `dist/` is plain static files (relative asset paths): upload it to any static host (GitHub Pages, Netlify, S3, nginx). No server is needed.

## Checks

```
npm run lint         # eslint + hard-coded string check
npm run typecheck
npm test             # engine/bot/render unit tests
npm run coverage
npm run sim:table -- --games 500 --seed 1   # random tables with undo and corrections
npm run bench -- --games 500 --seed 1       # strength of the bots
npm run e2e          # Playwright; needs Google Chrome installed; builds and serves dist/ itself (E2E_PORT moves it)
```

Add `?dev=1` to the URL for test hooks and the highlight overlay. `?demo=1&seed=N` watches four bots. Add `&mode=expansion` and `&map=great_isle|scattered_keys|fog_reach` for the other games.

## Online multiplayer roadmap

The engine is already shaped for it: `applyAction(state, action)` is pure and deterministic,
state is plain JSON, randomness lives in `state.rng`, and `viewFor(state, seat)` redacts hidden info.

1. Run the same engine in a small server (Node/Deno/Cloudflare Durable Object) holding the one true `GameState` per room.
2. Clients send `Action`s over WebSocket; the server validates with `parseAction` + `applyAction`, then broadcasts `redactEvent` events and `viewFor` snapshots per seat. Never send the full state or the dev deck.
3. Turn the controller's `commit()` into "send, then apply the server's reply"; keep bots as server-side seats for empty chairs (`nextActor` + `decideSync`).
4. Reconnect: the action log + `hashState` already give resume and desync detection (client sends its hash, server answers with a snapshot on mismatch).
5. Add seat tokens, a lobby, per-action timers (trade offers need a timeout), and spectator views (`viewFor` with no seat).
