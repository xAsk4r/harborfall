# SPEC — Harborfall (working title)

Original browser game in the "trade, build, settle" genre. One player against bots, or a table of 2-6 people with real
cards around one device (section 19). The engine is
server-authoritative-ready so online play can be added without rewriting rules.

Working title lives in ONE constant: `GAME_TITLE` in `src/config.ts`. No third-party names, logos, art or card text anywhere.

Status: every phase described below is built and playable. Sections keep the phase number they were written in.

---

## 1. Rules (full set; Phase column says when implemented)

### 1.1 Components

| Item               | Value                                                                                             | Phase                    |
| ------------------ | ------------------------------------------------------------------------------------------------- | ------------------------ |
| Terrains           | 4 forest (wood), 4 pasture (wool), 4 fields (grain), 3 hills (brick), 3 mountains (ore), 1 desert | 1                        |
| Number tokens (18) | 2,3,3,4,4,5,5,6,6,8,8,9,9,10,10,11,11,12; desert has none                                         | 1                        |
| Robber             | starts on desert                                                                                  | 1                        |
| Harbors (9)        | 4 generic 3:1, plus one 2:1 per resource (5); each touches 2 coastal vertices                     | 1                        |
| Bank               | 19 of each resource                                                                               | 1                        |
| Pieces per player  | 5 settlements, 4 cities, 15 roads                                                                 | 1 (limits), 2 (building) |
| Dev deck (25)      | 14 knight, 5 victory point, 2 road building, 2 year of plenty, 2 monopoly                         | 1 (deck built), 2 (play) |

The engine uses ids. The names a player reads are Arabic and live in `src/ui/i18n/ar.ts` only.

### 1.2 Costs

road = 1 brick + 1 wood · settlement = brick + wood + wool + grain · city = 2 grain + 3 ore · dev card = ore + wool + grain.

### 1.3 Setup (Phase 1)

- Snake order by seat: `0,1,2,3,3,2,1,0` (setup_forward then setup_backward).
- Each turn: place 1 settlement, then 1 road touching THAT settlement. Nothing else is allowed.
- Distance rule: a settlement may not be placed on a vertex adjacent to any existing settlement/city (any owner). No road connection needed in setup.
- Second (backward) settlement grants 1 resource per adjacent producing hex (a hex counted once per adjacency; desert gives nothing), paid from the bank.
- After the last setup road (seat 0), phase becomes `roll` for seat 0.

### 1.4 Turn (Phase 1 dice/production; rest Phase 2)

1. `roll`: current player rolls 2d6 (from the in-state RNG). (Phase 2: a knight may be played before rolling.)
2. Non-7: every hex with that token and without the robber produces: settlement 1, city 2 of its resource to the owner.
3. Bank shortage: if the bank cannot pay the full amount owed for a resource, nobody receives that resource, UNLESS exactly one player is owed it — then that player gets whatever the bank has left (up to what they are owed). Resources are evaluated independently.
4. 7: no production. Players with more than 7 cards discard half rounded down (`discard`), roller moves robber (`move_robber`), steals one random card from an adjacent opponent (`steal`), then `main`.
5. `main`: build, trade, play dev cards, then end turn (→ next seat, `roll`).

### 1.5 Remaining rules (Phase 2, recorded now)

- **Build road**: connects to own road or own building; not through an opponent's settlement/city. Cost 1 brick + 1 wood. Piece limits enforced.
- **Build settlement**: distance rule + must touch one of the player's own roads. **City**: upgrade own settlement; the settlement piece returns to supply.
- **Bank trade**: 4:1; 3:1 with a generic harbor; 2:1 with the matching resource harbor (owning a settlement/city on a harbor vertex).
- **Player trade**: current player offers; others accept/decline; only the current player trades in v1 (no trades between two non-active players). Bots may counter-offer later.
- **Dev cards**: bought from the top of the hidden deck; cannot be played the turn bought (except victory point cards, which only count at win-check); max one non-VP card played per turn; knight may be played before the roll.
  - Knight: move robber + steal. Road building: 2 free roads. Year of plenty: take any 2 resources from bank (bank shortage applies). Monopoly: name a resource, all others give all of it.
- **Robber**: must move to a different hex; steal is random from one adjacent opponent with ≥1 card.
- **Longest road**: ≥5 continuous roads, 2 VP, longest holder keeps it on ties; an opponent's settlement/city can cut a chain; recomputed after every road/building.
- **Largest army**: ≥3 played knights, strictly more than the holder to take it, 2 VP.
- **Victory**: 10 VP (settlement 1, city 2, longest road 2, largest army 2, hidden VP cards 1 each). Checked only on the ACTIVE player's turn (after each of their actions); a player who reaches 10 off-turn wins on their own next action. Then phase `game_over`.

---

## 2. Architecture

Layers (arrows = "may import"): `app → ui → render → engine`, `app → bots → engine`. `engine` imports nothing from the other folders.

- **Engine** is pure: no DOM, no Pixi, no timers, no `Date.now`, no `Math.random`. Enforced by ESLint (`no-restricted-globals`, `no-restricted-properties`, `no-restricted-imports`).
- **State** is plain JSON: objects, arrays, numbers, strings, booleans, null. No classes, Maps, Sets, undefined-holes. `JSON.parse(JSON.stringify(s))` must deep-equal `s` (tested).
- **Static topology** (vertex/edge/adjacency tables, derived from the fixed 19-hex layout) is NOT in state. It is computed once at module load and cached; state refers to it by integer index. This keeps state small and the topology identical on client and server.
- **Single entry point**: `applyAction(state, action) → { ok: true, state, events } | { ok: false, error: { code, message } }`. Never mutates input (copy-on-write; tests freeze inputs with deep `Object.freeze`).
- **Runtime validation**: actions arrive as `unknown`-capable JSON; `parseAction(raw: unknown)` validates shape (hand-written guards, no `any`, no dependency) before `applyAction` checks rules. `applyAction` accepts `Action` (typed) and also re-validates player/phase/legality.
- **RNG**: mulberry32, one uint32 in `state.rng`. Every random draw returns `[value, nextRngState]`; dice, shuffles, steals, dev-deck shuffle all go through it. Same seed + same actions ⇒ identical final state.
- **State hash**: `hashState(state)` = FNV-1a 53-bit-safe (cyrb53) over canonical JSON (sorted keys). Used by determinism tests and future client/server desync checks.
- **Redaction**: `viewFor(state, playerId)` → `PlayerView`: own hand and dev cards in full, others as counts; dev deck reduced to a count; RNG state removed; the log of events filtered the same way (Phase 2).
- **Legal actions**: `getLegalActions(state, playerId) → Action[]`; the bot layer and the UI (highlighting) use ONLY this plus `applyAction`.

### 2.1 Folder layout

```
docs/SPEC.md            this file
CLAUDE.md               working conventions
src/config.ts           GAME_TITLE (UI/app and the page title; engine does not import it)
src/engine/
  types.ts              all state/action/event/error types
  rng.ts                mulberry32 + helpers (nextInt, shuffle, rollDie)
  hex.ts                axial coords, hex list, corner geometry
  topology.ts           vertex/edge ids, adjacency tables (cached singleton)
  boardGen.ts           generateBoard(rng) -> Board + validateBoard()
  state.ts              createGame(options) initial state
  actions.ts            parseAction (runtime validation)
  reducer.ts            applyAction state machine; setup, dice, production, robber flow, victory check
  core.ts build.ts trade.ts devcards.ts awards.ts   Phase 2 rule modules (shared validators in core/build)
  invariants.ts         checkInvariants(state): used by tests and the simulation
src/bots/index.ts       Bot interface + RandomBot
scripts/sim.ts          `npm run sim` harness
  legal.ts              getLegalActions
  view.ts               viewFor
  hash.ts               canonical JSON + hashState
  index.ts              public API barrel (only thing other layers import)
  table/                table rules and session (section 19)
src/bots/               bots (sections 8, 13, 16)
src/render/             board, theme, motion, sounds, art manifest
src/ui/                 screens; `table/` for table mode, `i18n/ar.ts` for every text
src/app/                menu, bot game and table: they join engine, board and screens
tests/engine/*.test.ts  one file per module + rules + determinism + boardgen-10k
```

### 2.2 Hex model & ids

- Axial `(q, r)`, **pointy-top**, radius 2 ⇒ 19 hexes (`max(|q|,|r|,|q+r|) ≤ 2`). Hex index = position in a fixed row-major list (row r = -2..2, q ascending) → `hexes[0..18]`.
- Corner geometry in an **integer lattice** (no floats): hex center `(x,y) = (2q + r, 3r)`; corner offsets `(0,-2) (1,-1) (1,1) (0,2) (-1,1) (-1,-1)`. A vertex is the unique `(x,y)`; deduplication gives exactly 54 vertices. Vertex ids = rank after sorting by `(y, x)` ⇒ stable, deterministic ids 0..53.
- Edge = unordered pair of adjacent vertices; id = rank after sorting by `(min,max)` ⇒ ids 0..71.
- Tables: `hexVertices[h]` (6), `vertexHexes[v]` (1–3), `vertexEdges[v]` (2–3), `edgeVertices[e]` (2), `vertexNeighbors[v]` (2–3), `edgeHexes[e]` (1–2), `edgeNeighbors[e]` (adjacent edges, needed for roads/longest road in Phase 2), `coastEdges` ordered clockwise (30 edges).
- Tests assert counts (54/72/30 coast), degree distributions, and symmetry of every table.

### 2.3 Board generation (`generateBoard(rngState)`)

1. Shuffle the 19-terrain multiset into the hex slots.
2. Shuffle the 18 tokens onto the non-desert hexes. **Constraint**: no two hexes holding {6,8} tokens (6-6, 8-8, 6-8) are adjacent. On violation, reshuffle the tokens only (terrains stay), bounded to `MAX_TOKEN_RETRIES = 200`; on exhaustion reshuffle terrains too and retry (outer bound 20), finally throw. (Expected: ≈ a few retries; measured in the 10k test.)
3. Harbors: walk the 30 coast edges clockwise from a seeded random start; place 9 harbors at fixed gaps `[3,3,4]×3` (sum = 30) so no two harbors share a vertex; shuffle the 9 harbor types (4 generic + 5 resource) over the 9 slots. Each harbor stores its edge id and its 2 vertex ids.
4. Robber hex = the desert.
   Perf budget: < 5 ms average per board (topology is cached; generation touches only small arrays).

### 2.4 State (sketch; final in `types.ts`)

```ts
type PlayerId = 0 | 1 | 2 | 3; // seat index
type Resource = 'wood' | 'brick' | 'wool' | 'grain' | 'ore';
type Hand = Record<Resource, number>;
type Phase =
  | 'setup_forward'
  | 'setup_backward'
  | 'roll'
  | 'discard'
  | 'move_robber'
  | 'steal'
  | 'main'
  | 'game_over';
interface GameState {
  v: 1;
  rng: number;
  phase: Phase;
  current: PlayerId;
  turnNumber: number;
  setup: { step: number; pendingRoadFrom: number | null }; // step 0..7, vertex awaiting its road
  board: {
    hexes: { terrain: Terrain; token: number | null }[];
    harbors: { type: HarborType; edge: number; vertices: [number, number] }[];
    robber: number;
  };
  vertices: ({ owner: PlayerId; kind: 'settlement' | 'city' } | null)[]; // length 54
  edges: (PlayerId | null)[]; // length 72
  bank: Hand;
  devDeck: DevCard[]; // top = last
  players: {
    hand: Hand;
    devCards: DevCard[];
    piecesLeft: { settlement: number; city: number; road: number };
    knightsPlayed: number;
  }[];
  lastRoll: [number, number] | null;
  discardsOwed: number[]; // per seat, 0 when none
  winner: PlayerId | null;
}
```

Config (player count 4, VP target 10) is passed to `createGame({ seed, playerCount?: 4 })`; v1 UI always uses 4.

### 2.5 Actions (Phase 1 implemented unless noted)

| Action                                    | Phase allowed | Notes                                   |
| ----------------------------------------- | ------------- | --------------------------------------- |
| `place_setup_settlement {player, vertex}` | setup_*       | distance rule; at most one pending road |
| `place_setup_road {player, edge}`         | setup_*       | must touch the just-placed settlement   |
| `roll_dice {player}`                      | roll          | dice from RNG                           |
| `end_turn {player}`                       | main          | minimal in Ph1 so games can proceed     |
| `discard {player, cards}`                 | discard       | see Open Question 1                     |
| `move_robber {player, hex}`               | move_robber   | see Open Question 1                     |
| `steal {player, victim}`                  | steal         | see Open Question 1                     |
| `build_*, trade_*, buy/play_dev_card, …`  | main          | Phase 2                                 |

Errors: `{code: 'WRONG_PHASE'|'NOT_YOUR_TURN'|'INVALID_ACTION'|'ILLEGAL_PLACEMENT'|'DISTANCE_RULE'|'NOT_CONNECTED'|'OCCUPIED'|'GAME_OVER'|…, message}`.

### 2.6 Events (emitted by `applyAction`; used by animation and logs)

`setup_settlement_placed`, `setup_road_placed`, `setup_resources_granted {player, resources}`, `turn_started {player}`, `phase_changed {from,to}`, `dice_rolled {player, dice}`, `resources_produced {player, resource, amount, hex}` (one per player×resource), `production_blocked {resource, owed, reason:'bank_shortage'}`, `bank_partial_payout {resource, player, amount}`, `robber_moved`, `card_stolen` (card hidden in redacted view), `player_discarded`, `game_won`.

---

## 3. Decisions and reasons

| Decision                                                  | Reason                                                                                           |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Topology outside state, referenced by index               | Small serializable state; identical tables on client/server; no cycles in JSON                   |
| Arrays indexed by vertex/edge id instead of maps          | JSON-safe, deterministic ordering, O(1)                                                          |
| mulberry32 with a single uint32                           | Trivial to serialize; quality sufficient for dice/shuffle; 4B states acceptable for a board game |
| RNG draws thread `rngState` explicitly                    | Pure functions, deterministic replays                                                            |
| Integer lattice for hex corners                           | Avoids float rounding in vertex dedupe                                                           |
| Fixed harbor slots, shuffled types                        | Guarantees harbors never overlap and are evenly spread; avoids a long reject loop                |
| Reshuffle tokens (not terrains) on 6/8 conflict           | Fast convergence, bounded retries                                                                |
| Seat 0 starts; "random first player" is an app concern    | Keeps engine deterministic and simple; UI can rotate seat labels                                 |
| `parseAction(unknown)` hand-written, no schema library    | No dependencies; needed for future network input                                                 |
| Seed lives in `createGame`; engine never reads clocks     | Replays and server authority                                                                     |
| Vitest + v8 coverage, threshold 90% lines on `src/engine` | Matches the acceptance criteria                                                                  |
| Plain Vite vanilla-ts template, no UI framework           | Per brief                                                                                        |

## 4. Test plan (Vitest)

- topology: counts, symmetry, degrees, coast ring; hex adjacency.
- boardGen: 10,000 boards validated (terrain counts, token multiset, no adjacent 6/8, 9 harbors on coast, no shared vertex between harbors, harbor type counts, robber on desert); timing average < 5 ms.
- setup: snake order, distance rule (adjacent rejected, distance-2 accepted, any owner), corner & coast vertices, road must touch pending settlement, wrong player/phase rejected, second settlement grants resources (desert, coastal vertex with 1 hex, 3-hex corner), bank decreases, phase transitions to `roll`.
- dice/production: settlement 1 / city 2, robber blocks hex, several players, bank shortage (nobody paid; single-owed player gets remainder; independent per resource), 7 behavior.
- immutability (deep-frozen input), JSON round-trip, `viewFor` redaction, `getLegalActions` agrees with `applyAction` (every legal action succeeds; sampled illegal ones fail).
- determinism: 100 seeds, random-legal-action playthrough, identical `hashState`; also replay-from-log equality.

## 5. Commit plan (one logical change each)

1. docs: SPEC + CLAUDE · 2. scaffold (Vite/TS/Vitest/ESLint/Prettier) · 3. types + rng + hash · 4. hex & topology · 5. board generation + 10k test · 6. state/createGame + view · 7. action parsing + reducer skeleton · 8. setup phase · 9. dice + production + bank shortage · 10. legal actions · 11. determinism + coverage gate · 12. handoff notes.

## 6. Open questions (answers needed before coding)

1. **Roll of 7 in Phase 1.** Brief lists `discard / move_robber / steal` in the state machine but assigns the rules to Phase 2. Recommendation: implement the robber flow now (small, tightly coupled to the dice), leave dev cards/trade/building to Phase 2. Otherwise a 7 would dead-end the state machine.
2. **First player.** Seat 0 always starts (recommended) vs. seed-chosen start seat.
3. **Harbor placement.** Fixed 3-3-4 slot pattern with shuffled types (recommended) vs. fully random coast positions.

---

## 7. Phase 2 design (rules engine completion)

### 7.1 State additions

- `PlayerState.newDevCards`: cards bought this turn (not playable yet). Moved into `devCards` at that player's `end_turn`. Victory points count both piles.
- `GameState.devPlayed` (one non-VP card per turn; reset on `end_turn`), `awards: {longestRoad, largestArmy}` (holder seat or null), `trade` (open player offer or null), `freeRoads` (road-building card), `robberReturn: 'roll' | 'main'` (phase to resume after the robber flow: `main` for a 7, the phase the knight was played in otherwise).
- New phase `road_building` (2 free roads; ends automatically after 2 roads, or when pieces/legal spots run out).

### 7.2 Actions added

| Action                                                                                      | When                          | Rule                                                                                                                      |
| ------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `build_road {edge}`                                                                         | main, or road_building (free) | connects to own building or own road end that no opponent building occupies; 1 brick + 1 wood; 15-piece limit             |
| `build_settlement {vertex}`                                                                 | main                          | empty, distance rule, touches own road; full cost; 5-piece limit                                                          |
| `build_city {vertex}`                                                                       | main                          | own settlement; 2 grain + 3 ore; settlement piece returns; 4-piece limit                                                  |
| `bank_trade {give, receive}`                                                                | main                          | ratio = best of 4 / 3 (generic harbor owned) / 2 (matching harbor owned); give ≠ receive; bank must hold the resource     |
| `propose_trade {give, want}`                                                                | main, active, no open offer   | `give` = what the active player gives; both non-empty; no resource on both sides; proposer holds `give`                   |
| `accept_trade` / `reject_trade`                                                             | main, non-active, offer open  | responder must hold `want` to accept; one answer per responder                                                            |
| `counter_trade {give, want}`                                                                | main, non-active              | once per offer; replaces the terms (written from the active player's view), clears answers, counterer is marked accepted  |
| `confirm_trade {partner}`                                                                   | main, active                  | partner accepted; both still hold the cards; executes the swap                                                            |
| `cancel_trade`                                                                              | main, active                  | closes the offer; `end_turn` also closes it                                                                               |
| `buy_dev_card`                                                                              | main                          | ore + wool + grain; deck not empty                                                                                        |
| `play_knight`                                                                               | roll or main                  | card must be in `devCards`; one per turn; then robber flow (`robberReturn` = current phase); counts for largest army      |
| `play_road_building` / `play_year_of_plenty {resources:[r,r]}` / `play_monopoly {resource}` | main                          | one per turn; year of plenty needs the bank to hold both cards (no shortage rule: you cannot ask for what the bank lacks) |

Victory-point cards are never played; they count for the owner immediately (so buying the 10th point wins).

### 7.3 Awards

- **Longest road**: longest trail (no edge reused, vertices may repeat so loops count) via DFS; a vertex holding an opponent building cannot be passed through (a road may still end or start there). Needs ≥ 5.
  Holder keeps the award while their length ≥ 5 and ≥ everyone else's (ties keep). Otherwise the unique player with the longest length ≥ 5 takes it; if the top length is tied (and the old holder is not in the tie) or nobody has ≥ 5, nobody holds it. Recomputed after every road and every settlement placed, and when raiders take a city: with no settlement piece left the corner empties, and a road it cut is whole again.
- **Largest army**: ≥ 3 played knights; a challenger needs strictly more than the holder.
- VP = settlements + 2·cities + VP cards + 2 per award. Win check: active player only, after each of their actions.

### 7.4 Decisions

| Decision                                                                         | Reason                                                                                                             |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Open offer lives in state, responses are separate actions                        | The UI and network flow stay actions-only; legal-action lists stay enumerable                                      |
| One counter per offer                                                            | Prevents infinite counter ping-pong (and stuck simulations)                                                        |
| `getLegalActions` lists only 1-card-for-1-card player offers and counters        | An unbounded offer space cannot be enumerated; `applyAction` accepts any valid offer. Known limit, documented here |
| Validators return an error or null; the reducer and `getLegalActions` share them | Legal list and reducer cannot drift apart                                                                          |
| Bots receive `viewFor` + legal actions through a `Bot` interface (`src/bots`)    | Matches the server-authoritative model; used for discards too                                                      |
| Sim scheduler (not the engine) decides who answers an open offer                 | The engine does not force responders to answer; a UI/server may add timeouts later                                 |

---

## 8. Phase 3 design (bots)

- **Interface** (`src/bots/types.ts`): `Bot { chooseAction(view, legal, rng), respondToTrade(view, offer, rng) → accept | reject | {counter}, chooseDiscard(view, count, rng), chooseVictim(view, victims, rng) }`. Bots only ever receive `viewFor(...)` and the legal list; `BotRng` is a seeded `int(n)`.
- **Routing** (`src/bots/decide.ts`): `decideSync(bot, view, legal, rng)` picks the right method for the situation (discard, steal, answering an offer, everything else) and checks the answer against `legal`; an answer outside the list falls back to `legal[0]` and is flagged (`fallback`). `decide()` is the async form (ready for a Web Worker). `nextActor(state)` says who must act (discarders, unanswered responders, active player).
- **HeuristicBot** (`src/bots/heuristic/`): all tuning lives in `weights.ts` (`DEFAULT_WEIGHTS`); a difficulty level is another `Weights` object passed to `createHeuristicBot({ weights, budgetMs })`.
  - Settlement score = weighted pips (scaled by board scarcity) + diversity + new-resource bonus + harbor value. Setup roads head for the best free spot two steps away.
  - Each turn: `pickGoal` chooses city / settlement / dev card / road toward a target vertex by value discounted per missing card, then plays useful dev cards, builds, trades 1:1 with players (≤ `maxOffersPerTurn` per turn), trades with the bank (harbor ratios), and spends cards when holding ≥ `dumpHand`.
  - Robber: opponents' pips (weighted by their lead), heavy penalty for hexes the bot itself uses. Victim: the leader.
  - Trade answers: accept only if the deal reduces the cards missing for the goal and the proposer has fewer than `tradeLeaderVp` public points; otherwise counter (same price, a card it needs) or reject.
  - Time budget: wide scans stop at `budgetMs` and use the best found so far.
- **Benchmarks**: `npm run bench -- --games 500 --seed 1` (1 HeuristicBot vs 3 RandomBots with the heuristic seat rotating, then 4 HeuristicBots).
- Known limit: the bot sees only public information, so it cannot target a monopoly or a steal by card type; it guesses from card counts.

## 9. Phase 4 design (rendering)

Art direction lives in `docs/ART.md`; every visual number lives in `src/render/theme.ts` (`DEFAULT_THEME`), so a reskin is a new `Theme` object.

- **Layers** (`BoardRenderer`, `src/render/scene.ts`), back to front: open water (TilingSprite) → sea grid → tiles → tokens → harbors (these four are `cacheAsTexture`, drawn once) → roads (one Graphics, redrawn only when a road is added) → buildings (sprites, z-sorted by y) → robber → highlights → dev overlay → world effects; screen effects (dice, flying cards) sit above the world.
- **Textures** (`textures.ts`): land tiles and pieces come from WebP atlases (`artManifest.ts`, Phase 10, see `ART.md`); tokens, cards, dice, the open sea and any art whose file fails to load are baked from Graphics. No external URLs.
- **No rules in render.** The renderer draws a `RenderState` (board, vertices, edges, robber) and animates engine events. Clickable spots come only from `pickableActions(getLegalActions(...), buildMode)` (`targets.ts`); build actions show only in their build mode.
- **Event → animation**: `dice_rolled` → two dice tumble ~1 s and land on the engine's faces, the sum pops up, and hexes with that number keep a bright rim while the other land is darkened until the turn ends (a 7 darkens nothing); `resources_produced` / `setup_resources_granted` / `bank_traded` / `card_stolen` / `dev_card_bought` / `monopoly_taken` → cards fly on arcs between hex, hand panel and bank; `built` / `setup_*_placed` → piece drops, squashes and settles with dust; `robber_moved` → lift, arc, heavy landing; `game_won` → the winner's buildings hop (1.15 s). Beats the HUD answers (turn, longest road, largest army, dice in the air, card arrived) go out through `RendererOptions.onMoment` (`moment.ts`). The panels keep the old state until the dice land, and show what the roll brought once the board has played it. A card that an opponent plays is shown beside their panel. A tap on the board plays the rest of the batch four times as fast. Full list, rules and sources: `docs/ANIMATIONS.md`. `prefers-reduced-motion` (or `?still=1`, or the skip setting) makes every tween jump to its end and switches off particles, banners and CSS motion.
- **Sound**: `sound.play(id)` is the only entry; ids, files and volumes are in `src/render/sounds.ts`, played with Web Audio from the first tap on (`src/render/audio.ts`). Settings shared by both modes: sound (on), volume (70), sea (on). Sources: `docs/design/SOUNDS.md`.
- **Input**: drag to pan, wheel or pinch to zoom (0.8×–3× of fit), double-click to refit. Portrait screens fit the island and crop the sea frame.
- **App** (`src/app/main.ts`): seat 0 is human, 1–3 HeuristicBots. Discards, steals and trade answers for the human are auto-played by the HeuristicBot for now; dev-card play and player trades have no UI yet (Phase 5). URL flags: `?demo=1` (4 bots), `&seed=N`, `&perf=30` (rAF frame-time probe → `window.__perf`), `&dev=1` or key D (dev overlay comparing highlights with `getLegalActions`), `&still=1`.

## 10. Phase 5 design (playable product)

- **Layers**: `app/main.ts` shows the static menu first and loads `app/game.ts` (Pixi, bots) with a
  dynamic `import()`. `ui` never imports the `render` barrel (only `render/theme`), so the menu paints
  without Pixi. The fonts of the menu are preloaded; once the page has loaded, the files of a table are
  fetched in advance (`early-files` in `vite.config.ts`). The UI only builds `Action`s from `getLegalActions` (plus free-form trade hands that
  `applyAction` validates) and renders `viewFor`.
- **Arabic / RTL**: `dir="rtl" lang="ar"`, one dictionary in `src/ui/i18n/ar.ts`, Tajawal (OFL)
  self-hosted via `@fontsource/tajawal`, CSS logical properties. `npm run lint` also runs
  `scripts/check-strings.ts`, which fails on Arabic text or hard-coded literals at text sinks outside
  `src/ui/i18n`.
- **Save**: after every action `{seed, actions, state, hash}` goes to localStorage. On load the
  action log is replayed from `createGame({seed})`; the save is accepted only if the replayed hash
  equals the stored state hash. Storage access is wrapped in try/catch; a bad save is ignored.
- **Pacing**: bot delay fast/normal, "skip animations" (also follows `prefers-reduced-motion`).
- **Tests**: Playwright (system Edge, production build) plays three seeded games to `game_over`
  through the UI, plus reload-hash and QA scenarios. `?dev=1` exposes `window.__hf` for them, and in `window.__sfx` the sound ids that played.
- **Online multiplayer path**: see README.

## 11. Phase 6 design: expansion mode, core engine (IMPLEMENTED; see 11.6 for deviations from this plan)

Mechanics only. Original names (ids in code, Arabic and English in `src/ui/i18n`; no UI work in this phase):

| Mechanic           | Id in code                                                    | English                    | Arabic                      |
| ------------------ | ------------------------------------------------------------- | -------------------------- | --------------------------- |
| commodities        | `fabric`, `ingot`, `scroll`                                   | Fabric, Ingot, Scroll      | قماش، سبيكة، مخطوطة         |
| improvement tracks | `commerce`, `council`, `academy`                              | Commerce, Council, Academy | التجارة، المجلس، الأكاديمية |
| knights            | `warden` (level 1/2/3)                                        | Warden, Veteran, Champion  | حارس، محارب، بطل            |
| barbarians         | `raiders`                                                     | Raiders                    | الغزاة                      |
| city walls         | `rampart`                                                     | Rampart                    | سور                         |
| event die          | `omen die`: 3 `sail`, 3 `seal` (commerce / council / academy) | Omen die                   | نرد الفأل                   |
| defender card      | `guardian`                                                    | Guardian medal             | وسام الحامي                 |
| progress cards     | `boon`                                                        | Boon                       | بطاقة خارقة                 |

### 11.1 Expansion rules (checked against the published rulebook, mechanics only)

Legend: ✔ read in the official rulebook; ⚠ not found in the text I could read, my choice (see 11.2).

1. **Win** at 13 VP (✔ target stays checked on the active player's turn, as in base).
2. **Setup** ✔ same order as base. Round 1: settlement + road. Round 2 (reverse order): **city** + road. The second city pays **1 resource per adjacent producing hex** (resource cards only, no commodities, 1 not 2).
3. **Dice** ✔ red + yellow + omen die. Order of resolution: (a) omen die first; (b) `sail`: raiders advance 1 space, and if they reach the last space the attack resolves now (before production); (c) `seal`: every player whose level on that track covers the red die draws a progress card from that track's deck (§12); (d) production by red+yellow; a 7 produces nothing.
4. **Production** ✔ settlement: 1 resource as in base. City: forest 1 wood + 1 scroll; pasture 1 wool + 1 fabric; mountains 1 ore + 1 ingot; hills 2 brick; fields 2 grain. Robber hex produces nothing. Commodities count toward the hand limit.
5. **Improvements** ✔ need ≥ 1 city on the board; level n costs n of the track's commodity (commerce: fabric, council: ingot, academy: scroll). A player who lost their last city keeps levels but cannot buy more until they own a city. Levels go to **5** (§12.3). Seal coverage: level L covers red die 1..L+1 (level 0: none). Level-3 abilities: commerce: trade any **commodity** 2:1 with the bank; council: may promote champions-to-be (level 2 -> 3 knights); academy: if a non-7 roll gives the player no resource and no commodity, take 1 resource of choice from the bank.
6. **Knights** ✔ 2 per level per player. Recruit (wool + ore) on an empty intersection that touches one of the player's roads; knights ignore the distance rule; arrives inactive. Activate: 1 grain. Promote 1->2 or 2->3: wool + ore; 2->3 needs council level 3; promotion keeps active state; once per knight per turn; allowed the turn it was built. An **active** knight may, once per activation: move along own roads (passing through own pieces) to an empty intersection; or displace a strictly weaker foe from an intersection reachable the same way; or chase the robber from an adjacent hex (any strength; robber moves to any hex, then steal as in base). After acting it becomes inactive. A knight cannot act on the turn it was activated (it may act first and be activated again later, but not act twice). A knight on an intersection blocks opponents from building a road through it and breaks their longest road, like a building. Your own knight must move away before you build on its intersection. Displaced knight: its owner moves it to any empty intersection connected by that owner's roads to the place it left, else it is removed; its state is unchanged. The displacer ends inactive.
7. **Raiders** ✔ track of 7 spaces ⚠ (start at 0; `sail` +1; attack at 7). Strength = cities + metropolises on the board. Defense = sum of strengths of active knights. **Ties go to the defense** (defense ≥ strength). Defense wins: the single top contributor gets a guardian medal (+1 VP); tied top contributors get no medal and each draws a progress card from a deck of their choice (§12). Raiders win: among players who own at least one non-metropolis city (players with no city or only a metropolis are immune and ignored when finding the lowest), each player tied for the lowest contribution (zero counts) loses one city (it becomes a settlement, its rampart is destroyed). Always afterwards: all knights become inactive and the ship returns to 0.
8. **Ramparts** ✔ cost 2 brick; only under a city, one per city, max 3 per player; +2 to the discard threshold each (threshold 7 + 2 x ramparts; owners above it discard half, rounded down). Destroyed when the city is pillaged.
9. **Robber lock** ✔ until the first attack: a 7 still triggers discards, but nobody moves the robber or steals, and knight chase is illegal. Base development cards and Largest Army do not exist in this mode.
10. **Victory points**: settlement 1, city 2, longest road 2, guardian medal 1 each, capital 2, caravan 1, revealed VP progress card 1.

### 11.2 Rule decisions

| #   | Decision                                                                                                                                                           | Reason                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| D1  | Tied defense goes to the knights (the brief said only "defense wins").                                                                                             | ✔ rulebook: equal or greater wins.                                                         |
| D2  | Immunity covers players with no cities as well as metropolis-only players.                                                                                         | ✔ rulebook.                                                                                |
| D3  | Setup city pays resources only, 1 per hex.                                                                                                                         | ✔ rulebook; the brief's table (commodities, 2 for hills) applies to production, not setup. |
| D4  | A knight activated this turn cannot act this turn; promotion limited to once per turn; recruit + activate in one turn is allowed.                                  | ✔ rulebook.                                                                                |
| D5  | Commerce level 3 gives 2:1 for commodities only.                                                                                                                   | ✔ rulebook.                                                                                |
| D6  | Academy ability triggers only when the player received no resources and no commodities, never on a 7.                                                              | ✔ rulebook.                                                                                |
| D7  | The raiders attack resolves **before** production on the roll that moves the ship to space 7.                                                                      | ✔ event die is resolved first.                                                             |
| D8  | The owner **chooses** which city is pillaged (new phase `pillage`, like discard); auto-picked when only one candidate.                                             | ⚠ not read; matches how I remember the game.                                               |
| D9  | A displaced knight's owner chooses its new place (phase `relocate`); auto-resolved when 0 or 1 candidates. "Connected by roads" means the displaced owner's roads. | ✔ choice and removal; ⚠ whose roads.                                                       |
| D10 | Track length 7.                                                                                                                                                    | ⚠                                                                                          |
| D11 | Commodity supply 12 each; resources 19 each as in base; a shortage follows the base rule.                                                                          | ⚠ standard components.                                                                     |
| D12 | Improvements capped at level 3 in Phase 6 (level 5 since Phase 7).                                                                                                 | Level 4-5 only make sense with metropolises (Phase 7).                                     |
| D13 | Metropolis exists in the data model as a flag on a city so the immunity and strength rules can be tested; Phase 7 claims them (§12.3).                             | Needed by the acceptance test.                                                             |
| D14 | Progress cards were events only in Phase 6; Phase 7 replaced them with real decks and actions (§12).                                                               | Phase 7 adds deck and actions.                                                             |

### 11.3 Data model and actions

- `GameState.mode: 'base' | 'expansion'` and, only in expansion games, `exp: ExpansionState` (commodity hands, commodity bank, improvement levels, knights list, raiders position, first-attack flag, ramparts, guardian medals, `pillage`/`relocate` queues, per-turn knight flags).
- **Hash identity (needs your decision)**: adding `mode` changes the canonical JSON of every base state, so base hashes would change. Option B (recommended): base states keep their exact current shape (`mode` absent means `'base'`, no `exp`), and the engine reads `state.mode ?? 'base'`; the base-1000-game hashes then stay identical. Option A: add `mode: 'base'` everywhere and treat the check as "same winners, turns and event stream", not the same hash.
- Save file `v: 1 -> 2`: stores `mode`; v1 saves load as `base` (replay is unchanged).
- New actions: `improve{track}`, `build_knight{vertex}`, `activate_knight{vertex}`, `promote_knight{vertex}`, `move_knight{from,to}` (displaces when `to` holds a weaker foe), `chase_robber{from,hex}` (then base `steal`), `build_rampart{vertex}`, `relocate_knight{vertex}`, `pillage_city{vertex}`; `roll_dice` rolls three dice; `bank_trade` accepts commodities as `give` at the commerce rate. All validated in `parseAction`.
- Modules: `src/engine/expansion/{types,setup,dice,production,improvements,knights,raiders,ramparts,legal,view,invariants}.ts`, wired into the phase machine and reducer with `if (state.mode === 'expansion')` seams only.
- `viewFor`: hidden = hands (resource, commodity), future boons; public = knights (level, active), improvement levels, raiders position, ramparts, medals.

### 11.4 Invariants (added to `checkInvariants` and `npm run sim -- --mode expansion`)

Per-resource and per-commodity supply (bank + hands) conserved; knights per level per player <= 2; raiders position in 0..6; every knight on a distinct empty intersection; ramparts <= 3 and each under a city; VP equals a from-scratch recount; no knight state flag on an absent knight.

### 11.5 Tests and acceptance

Every rule above gets at least one test. Raiders: 6+ cases (defense win; single top contributor; tied top contributors; raiders win; tied lowest contributors; metropolis-only player exempt), plus tie-goes-to-defense and no-city player immune. Base tests and the base seed-1 simulation must stay green. Expansion coverage >= 90% lines (separate threshold for `src/engine/expansion`).

Risks: (1) random bots may rarely reach 13 VP, so the 10% cap-hit limit may need a lower VP target for the sim or a longer cap, which I would report instead of hiding; (2) D8-D11 are unverified and cheap to flip because each is one constant or one function.

### 11.6 As built (deviations from the plan above)

- `mode` is absent in base states (read as `'base'`) and `exp` exists only in expansion states, so base hashes did not change (1000-game base sim digest identical before and after).
- One new phase `exp_choice` replaces separate `pillage` / `relocate` phases; `exp.choice` says which: `pillage` (queue of owners), `academy` (queue) or `relocate` (owner, knight, options). `exp.resume` says whether production still follows.
- `bank_trade` stays resource-only. A new `exchange {give, receive}` action covers every bank trade that involves a commodity (4:1, or 2:1 for commodities at commerce level 3; harbor ratios for resources given).
- New action `academy_pick {resource}` for the academy level-3 bonus; `discard` has an optional `commodities` field.
- A win clears any pending choice. Setup city (backward round) uses a city piece.
- Modules: `src/engine/expansion/{types,setup,util,dice,choices,improvements,knights,raiders,legal,invariants,index}.ts`.
- Save files are v2 (`mode` stored); v1 files load as base.

## 12. Phase 7: progress cards, caravan, capitals (IMPLEMENTED)

Card data (ids, deck, count, timing, VP; no text, no logic) is in `src/engine/expansion/progressCards.ts`. Names and rule text are UI strings only: i18n keys `boon.<id>.name` / `boon.<id>.text`. The engine knows card ids only.

### 12.1 Decks, draws, hand limit (checked against the rulebook)

- Three decks of 18 (commerce, council, academy; 54 in all), shuffled from `GameState.rng` in expansion `createGame` only. The top card is the last element. Played and discarded cards go under their deck.
- Draws: a seal face draws one card per covered player, in turn order from the roller. A defence tie lets each tied leader choose a deck (`exp.choice` `boon` with `draw` tasks → `draw_boon {track}`). An empty deck gives nothing.
- The 2 VP cards (`great_codex`, `royal_charter`) are revealed on draw, kept in public `exp.boonVp`, score 1 VP, never count toward the hand limit, and cannot be taken.
- Hand limit **4** (`BOON_HAND_LIMIT`). Off-turn, a 5th card must be discarded at once (`boon` choice, `discard` task → `discard_boon {card}`). On your own turn you may hold a 5th: `end_turn` is refused (and left out of the legal list) until you play or `discard_boon` down to 4.
- Timing: every card is played in `main` after the roll, any number per turn, including the turn drawn. Only `fate_weaver` is played in `roll`, instead of rolling: it sets both number dice, then the omen die is rolled and resolved first.

### 12.2 Prompt mechanism

`play_boon {card, ...params}` carries every choice of the card's player (die faces, hexes, vertices, resource, target...). What other players must choose is an `exp_choice` prompt, the same mechanism as pillage and relocation. `choiceActor` names who answers; bots get it through `nextActor` plus the legal list. Prompt kinds: `give` (queue of givers, `to` a player or the bank → `give_cards`), `take` (Grand Broker → `take_cards`), `spy` (Informant → `take_boon`), `surrender` (Turncoat → `surrender_knight`, then `relocate` for the card's player), `capital` (`place_capital`), `boon` (draws and discards). Hidden cards are never stored in a choice. `viewFor` adds `peek` (target's hand, commodities and progress cards) only for the chooser of a `take` / `spy` prompt.

A card is refused (and left out of the legal list) when a fact its player can see makes it pointless: no valid target, nothing on the board or in the bank, or your own hand. Facts hidden from the player never refuse a card, or the legal list would leak them: `harvest_claim`, `guild_claim` and `dock_levy` may be played when nobody turns out to hold the card; the card is then spent and nothing moves. `peek` is per card: Grand Broker sees the target's resources and commodities, Informant only their progress cards.

### 12.3 Caravan (merchant) and capitals (metropolises)

- Caravan: placed by a `caravan` card on a non-desert hex next to the player's settlement or city. Its holder trades that hex's resource 2:1 (`bank_trade`), scores 1 VP, and loses it when another player places the caravan.
- Levels 4 and 5 can be bought only by a player who has a city that is not already a capital, or who already holds this track's capital. The first to reach level 4 claims the track's capital on a city of their choice (automatic with one candidate). Reaching level 5 first takes it from a level-4 holder; a level-5 holder keeps it for good. +2 VP. A capital cannot be pillaged but still counts toward raider strength. A player may hold several.

### 12.4 Rule decisions

| #   | Decision                                                                                                                                                                                                                                                         | Why                                                                                                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | A 5th card on your own turn blocks `end_turn` until you are back to 4.                                                                                                                                                                                           | The rulebook lets the active player keep it to play; this enforces the limit at the latest point.                                                                                |
| P2  | `tax_collector` is refused until the first raider attack.                                                                                                                                                                                                        | Same robber lock as Phase 6 (D-rule on the robber).                                                                                                                              |
| P3  | `palace_plot` gives no free knight. After the displacement the vertex is empty and the player may build a knight there (or elsewhere) with a normal `build_knight`, at the normal cost.                                                                          | The card text says the player "may build a knight of their own at this location if legal" (checked against the card reference); unlike `turncoat`, it does not say "at no cost". |
| P4  | No caravan on the desert.                                                                                                                                                                                                                                        | It produces nothing to trade.                                                                                                                                                    |
| P5  | `canal_works` / `deep_shaft` pay what the bank still holds.                                                                                                                                                                                                      | Same shortage spirit as production.                                                                                                                                              |
| P6  | `turncoat`: the placed knight keeps level and active state; level 1 when no piece of that level is left; nothing when no level-1 piece either or no empty spot next to your roads. A level-3 knight may be placed without council 3.                             | Rulebook.                                                                                                                                                                        |
| P7  | `envoy` re-placing your own road uses the `road_building` phase with 1 free road.                                                                                                                                                                                | Reuses the existing free-road flow.                                                                                                                                              |
| P8  | `agitator` and `royal_feast` use the `give` prompt and always return to `main` (never the robber).                                                                                                                                                               | Avoids the 7-roll discard flow.                                                                                                                                                  |
| P9  | `forge_master` checks its two promotions in order against the level limits.                                                                                                                                                                                      | Two promotions to the same level must not exceed 2 knights.                                                                                                                      |
| P10 | `dock_levy` (Commercial Port): the player picks a resource for each opponent separately (`offers`, one per opponent in turn order). An opponent holding a commodity swaps one commodity of their choice for it; an opponent with none leaves it with the player. | Matches the card: "offer each opponent a Resource of your choice". The player still needs the card in hand for each served opponent.                                             |

### 12.5 Invariants added

Per deck: deck + hands + revealed VP cards = 18. Hands hold no VP cards; `boonVp` holds only VP cards. Off-turn hands ≤ 4 unless a discard is pending (or the game is over). Capitals sit on a city whose owner has level ≥ 4 on that track, one city each. The caravan is never on the desert. The VP recount adds medals, revealed VP cards, caravan and capitals straight from raw state.

### 12.6 Official-rules corrections (checked against the official 5th-edition rulebook)

- Commodities trade between players like resources: `propose_trade` / `counter_trade` take optional `giveCom` / `wantCom`, absent when empty (base states keep their shape). Bots answer such offers; they do not propose them.
- A generic 3:1 harbor covers commodities (3:1); 2:1 still needs Merchant Fleet or commerce level 3. This supersedes the "harbor ratios for resources given" note in 11.6.
- Merchant Fleet (`trade_winds`) takes one `kind` (a resource or commodity) and gives 2:1 on that kind only; a second copy may name another. This reverses the "covers every card" change in 13.1.
- Expansion saves made before this change may no longer replay and are then discarded.

## 13. Phase 8: bot levels and expansion play

- Levels live in `src/bots/levels.ts` as data (`LEVELS`): `easy` = Normal weights, no own trade offers, plus `BLUNDER_RATE` chance of a random legal action that is not the worst by the evaluator; `normal` = `HeuristicBot` (`DEFAULT_WEIGHTS`, including the expansion block `weights.exp`); `hard` = Normal's choice plus a 1-ply lookahead (`src/bots/lookahead/`) over the `TOP_K` best candidates, each averaged over `SAMPLES` determinized states, with a `prior` bonus for Normal's own choice.
- `determinize(view, rng)` deals the unseen cards (19 per resource and 12 per commodity minus bank and own hand; progress cards likewise) to the opponents by their public counts. It reads only `PlayerView` and the bot's own `BotRng`; deck order and `GameState.rng` are never used.
- `evaluate` (`lookahead/evaluate.ts`, weights in `DEFAULT_EVAL`) scores VP, production, hand, goal readiness, roads, spots, dev cards, improvements, knights and progress cards, minus a share of the opponents'.
- Expansion policy for Normal: `src/bots/heuristic/expansion.ts` (tracks and capital race, knight activation from `exp.activateAt`, promotion and building toward `knightTarget`, chase the robber, ramparts, exchange, per-card play rules `boonValue`, Fate Weaver dice, and every prompt answer).
- Per-seat difficulty is stored in `GameConfig` (`src/app/save.ts`), saved with the game since save v3 (v1/v2 load as all-Normal; the current envelope is v4, section 15). The menu has one select per bot seat.
- `npm run bench -- --mode base|expansion --matchup a,b,c,d --games N --seed S`; `scripts/tune.ts` hill-climbs weights by self-play.

### 13.1 Rules audit against the card reference (Phase 8)

Checked card by card: Alchemist, Crane, Mining/Irrigation, Inventor, Engineer, Medicine, Road Building, Bishop, Diplomat, Marshal, Wedding, Spy, Defector, Merchant, Master Merchant, both Monopolies and the VP cards match. Fixed: Merchant Fleet (`trade_winds`) now covers every resource and commodity at once (it was one card kind per play), and Commercial Port (`dock_levy`) picks a resource per opponent (P10). Not verified against a primary source: Blacksmith (`forge_master`, promote two or all knights) and Saboteur (`agitator`), whose texts differ between editions; the implementation follows the common edition (two promotions; players with as many or more points discard half).

## 14. Phase 9: expansion presentation (UI only, no rule changes)

- **Menu**: mode radios (base / expansion) and one difficulty radio group per bot seat with a
  short Arabic description; the last choices are kept in `localStorage` (`harborfall.menu.v1`,
  read and written inside try/catch, validated on load).
- **Choices without rules in the UI**: `src/app/intent.ts` groups legal actions by the button or
  prompt they come from and narrows them step by step (`narrow`). Every board spot highlighted
  and every option button shown is a step of some action in `getLegalActions`; a single
  remaining action is committed, and a "done" button appears when a shorter action is complete
  (Forge Master with one knight). Prompts the engine waits on (`exp_choice`) open by themselves;
  giving or taking cards uses the stepper dialog, as discards do (with commodities).
- **Numbers shown come from the engine**: raider strength `raiderStrength`, defense
  `contributions`, next improvement cost `improveCost`, progress-card deck `deckOf`, hand limit
  `BOON_HAND_LIMIT`, trade rates `bankRatio`.
- **Renderer**: `RenderState.exp` (knights, walls, capitals, caravan, raiders) is drawn from
  state; events animate the event die with the number dice, the ship's advance, progress cards
  and commodities flying to the players who get them, and hand the raider attack to the app's
  full-screen overlay (`onRaid`), which the board waits for.
- **Expansion tutorial**: a one-screen Arabic overlay before the first expansion game when
  "show the quick guide" is ticked (`harborfall.tutorial.expansion.v1`).

## 15. Phase 11: Seafaring module (engine)

A separate setting, independent of `mode`: `createGame({ seed, mode, map })`. A `map` id turns the module
on, giving four combinations (base / expansion, with / without sea). With the module off no field is added to
`GameState`, no extra RNG value is drawn, and the golden games in `tests/golden` must not change.
Mechanics are generic genre mechanics; maps and names are Harborfall originals.

### 15.1 Audit: assumptions of a fixed board (before Phase 11)

Engine (converted in the topology refactor):

| Location                                                                                  | Assumption                                                                          |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `hex.ts` `buildHexList`, `BOARD_RADIUS`                                                   | radius-2 board, 19 hexes                                                            |
| `topology.ts` `TOPOLOGY`, `VERTEX/EDGE/HEX_COUNT`                                         | one static board: 54 vertices, 72 edges                                             |
| `topology.ts` `coastRing`                                                                 | a single coast: `edgeHexes[e].length === 1`, 30 edges in one loop                   |
| `boardGen.ts` terrain/token/harbor bags, `HARBOR_OFFSETS`, `validateBoard`, `desertIndex` | 19 terrains, 9 harbors at gaps 3-3-4 round the coast, one desert                    |
| `state.ts` `createGame`                                                                   | vertex/edge array sizes; robber starts on the desert                                |
| `actions.ts` `parseAction`                                                                | range checks against the fixed counts                                               |
| `legal.ts`                                                                                | loops over `VERTEX/EDGE/HEX_COUNT`; every hex is a robber target                    |
| `build.ts`, `core.ts`, `awards.ts`, `reducer.ts`                                          | adjacency from `TOPOLOGY`; every edge takes a road; every vertex takes a settlement |
| `expansion/{cards,knights,legal,choices,dice,util}.ts`                                    | adjacency from `TOPOLOGY`, `HEX_COUNT`, `VERTEX_COUNT`                              |
| `invariants.ts`                                                                           | robber on any hex                                                                   |

Outside the engine (left for Phases 12-13; the app cannot start a sea game yet):

| Location                                                                          | Assumption                                              |
| --------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `bots/heuristic/board.ts`, `expansion.ts`, `lookahead/evaluate.ts`                | `TOPOLOGY`; no ships, sea, gold or hidden hexes         |
| `bots/lookahead/determinize.ts`                                                   | hidden hexes stay unknown; supply constants             |
| `render/layout.ts`, `scene.ts`, `targets.ts`                                      | 19 hexes from `TOPOLOGY`; `cacheAsTexture` static board |
| `app/game.ts`, `ui/log.ts`, i18n                                                  | no ship, pirate, gold or reveal actions/events          |
| `tests/render/layout.test.ts`, `e2e/art.spec.ts`, `tests/engine/topology.test.ts` | 19 / 54 / 72 (correct for the base map)                 |

### 15.2 Plan

1. Golden games and saves (done first). 2. This section. 3. `buildTopology(hexes)` and `topologyFor(state)`;
   `TOPOLOGY` stays the base instance with identical ids; commit alone. 4. `src/engine/sea/`: map format and
   validator, state, ships, pirate, gold, reveals, island bonus, longest route. 5. Three maps. 6. Save v4.
2. Simulation per map and mode. All seven are done.

As built:

- State: one optional field `GameState.sea` (`src/engine/sea/types.ts`) and `board.map`; neither exists
  when the module is off. New phase `gold`; new terrains `sea`, `gold`, and `unknown` (views only).
- Actions: `place_setup_ship`, `build_ship`, `move_ship`, `move_pirate`, `chase_pirate`, `pick_gold`.
- Events: `setup_ship_placed`, `ship_built`, `ship_moved`, `pirate_moved`, `hex_revealed`,
  `gold_picked`, `island_bonus`.
- Save envelope version 4 adds `map`; versions 1-3 load with the module off.
- Views redact hidden hexes to `unknown` and give `sea.hiddenPool`, the remaining contents as a sorted
  multiset.
- Legality near the fog is answered before terrain is looked at, so a refusal never tells what is hidden.
- Road Building and Paved Way reveal before deciding whether a second free piece can be placed, so
  edges uncovered by the first piece count.

### 15.3 Interactions with `expansion`

| Expansion feature                                                                                  | With the sea module                                                                                                   |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Target                                                                                             | map target + `COMBINED_VP_BONUS` (3) instead of 13                                                                    |
| Gold hex                                                                                           | gives resources chosen by the owner, never commodities (city: 2 resources)                                            |
| Academy level 3                                                                                    | gold owed counts as income; gold is picked before the academy bonus                                                   |
| Knights                                                                                            | move along own roads and ships (joined only at own buildings); recruited next to an own road or ship on a land corner |
| Opposing knights                                                                                   | break longest route and block ship extension, like roads                                                              |
| Chase                                                                                              | `chase_robber` for a knight next to the robber, `chase_pirate` for a knight next to the pirate                        |
| Robber lock                                                                                        | the pirate is locked too until the first attack                                                                       |
| Progress-card hand limit, raiders, walls, capitals                                                 | unchanged                                                                                                             |
| Fate Weaver, Scaffolding, Mason Guild, Healers Hall, Great Codex, Royal Charter                    | unchanged                                                                                                             |
| Star Chart                                                                                         | only revealed numbered hexes (6/8 stay fixed, so gold never gets one)                                                 |
| Canal Works, Deep Shaft                                                                            | fields / mountains only; gold does not count                                                                          |
| Paved Way                                                                                          | like Road Building: roads, ships or one of each                                                                       |
| Forge Master, Rally                                                                                | unchanged                                                                                                             |
| Dock Levy, Grand Broker, Informant, Royal Feast, Agitator, Harvest Claim, Guild Claim, Trade Winds | cards only, unchanged                                                                                                 |
| Caravan                                                                                            | only on a revealed producing land hex (not sea, desert or gold)                                                       |
| Tax Collector                                                                                      | a land hex moves the robber; a sea hex moves the pirate and takes a card from every ship owner there                  |
| Turncoat                                                                                           | the new knight goes next to an own road or ship                                                                       |
| Palace Plot                                                                                        | the foe knight must stand next to an own road or ship                                                                 |
| Envoy                                                                                              | removes open **roads** only; the free replacement of your own road is a road, not a ship                              |
| Raiders pillaging a settlement-less city                                                           | longest route is recounted (a junction may be lost)                                                                   |

### 15.4 Rule decisions

| #   | Decision                                                                                                                                                                                | Why                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| S1  | Roads need an edge touching land; ships an edge touching sea; a coast edge takes either, never both.                                                                                    | Rule bullet; without the land test a road could cross open water.                            |
| S2  | Road and ship join only at the player's own building, for building, longest route and knight travel.                                                                                    | One definition of "connected".                                                               |
| S3  | A ship route is a set of own ships connected through corners without an own building. It is closed when it touches two or more own buildings.                                           | Makes "a route that does not link two settlements" exact.                                    |
| S4  | An open end is a corner with no own building, no own knight and no other own ship. A road there does not close it.                                                                      | Roads do not join ships without a building.                                                  |
| S5  | Loops have no open end, so no loop ship moves. A spur off a closed route belongs to that route and stays.                                                                               | Follows S3/S4.                                                                               |
| S6  | The moved ship is lifted first, then the destination must be a legal placement other than where it was.                                                                                 | Rule bullet.                                                                                 |
| S7  | The pirate moves with `move_pirate`; the robber with `move_robber`. Both are offered wherever the robber would move (7, warden card, Tax Collector). Each must move to a different hex. | One choice, two action shapes the UI can highlight.                                          |
| S8  | The mover steals from the piece just moved: buildings (robber) or ships (pirate) on that hex.                                                                                           | State records the piece.                                                                     |
| S9  | Gold is picked one card at a time, in turn order from the active player, in phase `gold`; an empty bank drops the rest. A win ends the queue.                                           | Simple legal list, bank limit per card.                                                      |
| S10 | Revealing producing land pays 1 of its resource (gold: a pick), in setup too.                                                                                                           | Rule bullet.                                                                                 |
| S11 | Start corners touch a start island, no gold and no hidden hex, and no neighbour of a start corner touches a hidden hex.                                                                 | Gold excluded from starts; nothing is revealed by a settlement.                              |
| S12 | The whole unexplored zone is one island id; land in it is never adjacent to known land.                                                                                                 | Island bonus cannot leak what is land, and cannot be granted twice.                          |
| S13 | Hidden contents are shuffled by seed from a pool without 6 or 8.                                                                                                                        | A fixed layout in the map file would be readable; also avoids the gold and adjacency limits. |
| S14 | Hidden hexes are never robber, pirate, star-chart or caravan targets.                                                                                                                   | No leaks through the legal list.                                                             |
| S15 | Home islands are those of the two setup buildings. Only `build_settlement` on another island pays the bonus, once per player and island.                                                | Rule bullet.                                                                                 |
| S16 | Road Building places up to 2 pieces, each a road or a ship.                                                                                                                             | Rule bullet.                                                                                 |

### 15.5 Map format

Maps live in `src/engine/sea/maps.ts` as `MapSource`, read by `parseMap` (`mapFormat.ts`):

| Field          | Meaning                                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `target` | map id; victory points without expansion (3 more with it)                                                                                |
| `rows`         | one string per hex row, cells separated by spaces; odd rows are offset half a hex                                                        |
| cell `~`, `~*` | sea; sea where the pirate starts                                                                                                         |
| cell `?`       | hidden hex: terrain and token are dealt from `hidden` at game start                                                                      |
| cell `-`       | no hex                                                                                                                                   |
| land cell      | terrain letter `F P G H M D O` (forest, pasture, fields, hills, mountains, desert, gold), token, island letter, `*` for the robber start |
| `startIslands` | island ids where setup settlements may stand                                                                                             |
| `harbors`      | `[row, column, side 0-5 = NE,E,SE,SW,W,NW, type]`                                                                                        |
| `zone`         | island id shared by every hidden hex                                                                                                     |
| `hiddenPool`   | `{ terrains, tokens }`: the contents dealt over the `?` cells                                                                            |

`validateMap` (`validate.ts`) returns a list of problems and must be empty for every shipped map:
token rules (none on sea or desert, never 7, no adjacent 6/8, none of 6/8 on gold), robber on known
land and pirate on known sea, islands connected and not touching each other, no land on the map border,
harbors on coast edges without shared corners, a hidden pool that matches the `?` cells, hidden hexes
never adjacent to known land, and at least 29 start corners.

| Map              | Shape                                                                                              | Target (with expansion) |
| ---------------- | -------------------------------------------------------------------------------------------------- | ----------------------- |
| `great_isle`     | a main island (the only start) and four small outer islands                                        | 12 (15)                 |
| `scattered_keys` | six islands, all open for setup, none dominant; no desert, so the robber starts on a producing hex | 12 (15)                 |
| `fog_reach`      | two start islands, a small third island (bonus only) and a zone of 30 hidden hexes                 | 12 (15)                 |

## 16. Phase 12: bots for the seafaring module

No engine or rule change. Everything below runs only when `view.sea` exists, so module-off
decisions are unchanged (bot goldens).

- **Planner** (`src/bots/heuristic/sea.ts`): cheapest path to every corner over states
  (corner, arrives by road | ship | building). Roads need land, ships need water, no piece beside a
  hidden hex, foreign buildings and knights block, pirate edges cost extra, and changing between
  road and ship costs a settlement on the way. Targets are settlement spots (island bonus added)
  and corners that would turn up hidden hexes. The goal is what the plan needs next: a road, a
  ship, or first the settlement where the two are to join (naming the piece beyond it would leave
  the bot holding cards for something it cannot place).
- **Exploration**: an unexplored corner is worth the hidden hexes it would turn up and, while the
  hidden island has not paid the player, the share of land left in the public `hiddenPool` times
  `sea.prize` island bonuses, less the distance. Without that second part no bot explored in a
  game without expansion (home spots and cities always scored higher).
- Also there: ship moves (only for a clear gain), longest-route race, gold pick (what the goal
  lacks), robber against pirate, setup corner and road-or-ship choice, free pieces.
- **Weights**: heuristic numbers in `DEFAULT_WEIGHTS.sea` (`heuristic/weights.ts`), lookahead
  numbers in `DEFAULT_EVAL.sea` (`lookahead/evaluate.ts`). Easy and normal differ from hard only
  through the level configs (`levels.ts`) and the lookahead, as before.
- **Hard**: `determinize` shuffles the public `hiddenPool` over the hidden hexes; the evaluation
  adds gold production, pending gold picks, the best thing the own network reaches next and the
  pirate's standing. Ship moves are not lookahead candidates (only normal's own choice is).
  With expansion, setup placements are not looked ahead (`eval.sea.setupExpansion: 0`: one ply
  cannot see which islands a corner leads to) and hard's level config values island bonuses lower
  than normal's (`islandExp`, `firstIslandExp`). Without expansion hard looks ahead in setup too.
- **Benchmark**: `npm run bench -- --map <id> --mode base|expansion --matchup a,b,c,d
--games N --seed S [--from F --out f.json]`, and `--merge a.json,b.json` to join shards.

## 17. Seafaring on screen (Phase 13)

The rules are section 15. This section fixes how they are shown and played. The UI adds no rules:
everything clickable comes from `getLegalActions`, and everything drawn comes from `viewFor`.

### 17.1 Maps on small screens

- After the quarter turn of `render/layout.ts` a map is portrait: about 15.5 R wide and 18-20 R tall.
  That suits a phone, so there is no second rotation. The camera fits the true bounds of the map,
  centred between the HUD insets (on phones the row of tools counts as an inset too).
- At that fit R is about 24 px on a 390×844 phone, so no board spot can be 44 px wide. A finger tap
  therefore snaps to the nearest legal spot and **arms** it; a second tap on it, or the confirm
  button (44 px), places the piece. Once zoomed in so far that spots are 44 px, one tap is enough.
  Mouse and keyboard act at once. This holds for every game, not only at sea.
- At sea on phones every HUD button is at least 44 px. While a question is open it takes the status
  line's place, and on wide screens it lies in one row, so the map hardly shrinks.
- Pan, pinch, wheel and `+` `-` `0` on the board zoom from 0.8 to at least 3 times the fit. The view
  cannot leave the map, and a "whole map" button returns to the fit.

### 17.2 Hidden information

The renderer is given `viewFor(state, viewer)`, never the full state. Map previews in the menu read
`SEA_MAPS`, where unexplored hexes are already `unknown`; the preview is the same for every seed.

### 17.3 Choices

| Moment                     | What the player sees                                                    |
| -------------------------- | ----------------------------------------------------------------------- |
| Build a ship               | its own button and mode, beside the road button                         |
| Edge open to road and ship | in setup and free placements: a "road or ship?" panel for that edge     |
| Move a ship                | button, then a ship, then a destination; cancel at both steps           |
| 7 or knight card           | "robber or pirate?", then a hex; "back" returns to the question         |
| Expansion knight chase     | a knight, then a hex: a land hex moves the robber, a sea hex the pirate |
| Gold                       | a resource picker that opens by itself, once per card owed              |

In the main phase the pressed button already answers "road or ship", so the edge does not ask again.
A half-made choice is not game state: it is not saved, and a reload shows the same position with the
choice closed (or, for robber, pirate and gold, asked again).

### 17.4 Words and points

With the module on, "longest road" reads "longest route" (ships count), the target follows the map
and mode (12, or 15 with the expansion), and the costs panel gains a breakdown of the player's points
with a line for island bonuses.

## 18. The screens of the bot game (design phase 2)

The look is described in `docs/design/DESIGN.md`. What the screens do:

- **Shared parts**: both modes use the same buttons, dialogs, dice, seals and card faces
  (`parts.ts`, `modal.ts`, `cards.ts`), and the same theme. `theme.ts` is the only home of colours;
  `tests/ui/colours.test.ts` keeps it so.
- **Panels** (`panels.ts`): raiders, city tracks, log and costs, and the sheets of a table. The
  list says where each one stands on a desktop, a tablet and a phone and whether it starts open,
  compact or closed. `docs/EXTENDING.md` says which file changes what; `tests/ui/one-place.test.ts`
  keeps a seat colour, a card face, a card link, a sound and a panel's place in one file each. The costs start closed and the log compact; what the player folds is remembered.
- **Actions** (`actions.ts`): every tile shows a picture, a word and its price. A tile that cannot be
  used stays reachable by keyboard and says why: not your turn, the price is missing, no pieces left,
  no place, or no cards in the deck. One brass button holds the next step: the dice, then the end of the turn.
- **Hand** (`hand.ts`): goods and special cards are two fans. A pointer or the keyboard shows the whole
  card beside the fan; on a touch screen a tap opens it in a dialog with its button to play it.
- **Fit**: the camera keeps the island and its harbor signs clear of every floating panel on all four
  sides. At 1366x768 the island fills at least 65 % of the height, in the expansion too.
- A counter offer of the player's own is written inside the offer dialog; the button that sends it
  joins the others below while it is being written.

## 19. Table rules (engine): real cards, pieces on the device

Friends around one screen. The device holds the map, every piece and the dice; the cards are real. The rules live in the engine (`src/engine/table`), the decisions and their reasons in `docs/design/TABLE-PLAN.md` section 11. The screen is described in 19.6.

### 19.1 Seats, boards, state

- `createGame({ seed, mode, table: { seats, hexes, islands } })`: 2–6 seats, 19 or 30 hexes (30 by default for five and six seats). A table has no `map` option. `PlayerId` is 0–5; the seats of a game are `seatsOf(state)`, and a bot game always has four.
- `state.table = { points }` marks a table and is absent from a bot game, whose states, saves and hashes are unchanged. Hands stay empty, the bank full and all decks empty: at a table they count nothing.
- The 30-hex island: rows of 3, 4, 5, 6, 5, 4, 3; forest, pasture and fields 6 each, hills and mountains 5 each, 2 deserts; tokens 2 and 12 twice, the others three times; 11 harbors (5 generic, wool twice, the rest once). The robber starts on the first desert.
- With islands: two rings of sea and four islands of two hexes with 2 gold, 2 pasture and one of each other land, never a 6 or 8. The main island is the same deal as without islands. Everyone starts on it, and it is home to all. Ships, pirate and island points follow section 15; nothing is hidden.
- Setup order (forward, then back) and pieces per player are those of 1.1, 1.3 and 11.1.

### 19.2 What the hands must do is told, never checked

The device never knows a hand, so it never asks for one, never waits for one and never refuses because of one. These events exist only at a table:

| Event                                        | Says                                                                                                                                                      |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `payment_due`                                | The price of what was just built, bought, woken or strengthened. A free road has none                                                                     |
| `resources_produced`, `commodities_produced` | (also in bot games) What each seat takes. No bank shortage: the piles cannot be seen                                                                      |
| `land_blocked`                               | For the rolled land under the robber: who lost which cards or gold picks                                                                                  |
| `gold_due`, `academy_due`                    | Cards of the player's choice: per gold building, and for academy level 3 with no income                                                                   |
| `discard_limits`                             | After a 7: 7 cards for each seat, plus 2 per rampart                                                                                                      |
| `rob_due`                                    | Whom to draw a card from after the robber or pirate moved; with `each`, one from everyone named (Tax Collector)                                           |
| `raid_shares`, `boon_due`                    | Knight strength per seat when the raiders land; who takes a progress card, of which colour (any, for tied defenders)                                      |
| `card_by_hand`                               | A card for the hands was played, with what the map can count: how many cards, whose points qualify                                                        |
| `win_ready`                                  | The seat on turn has reached the target                                                                                                                   |
| `capital_due`                                | A capital nobody was given: which of several cities, or which of two seats was first, only the table knows. `capitalsDue(state)` lists what is still open |

So a table never enters the phases `discard`, `steal` and `gold`, and `exp_choice` only for `pillage`, `relocate`, `surrender` and `capital`. Buying and trading cards are refused with `CARDS_OUTSIDE`.

### 19.3 Rules that differ from the bot game

- **Cards.** Any card may be played by the seat on turn at its usual time; the device cannot know who holds it. One development card a turn is enforced, "not on the turn it was bought" is not. `guideCard(state, player, card, picks)` answers with the next choice on the map and its options, or with the action to play; what follows is a normal phase (`move_robber`, `road_building`, `exp_choice`). Cards for the hands only use `play_by_hand`.
- **Points and the end.** Points on the map are counted as in 1.5 and 11.1. `add_points` adds those of real cards for any seat at any time, never below zero in total. Nothing ends by itself: `declare_win` does, for the seat on turn, with 10 points (13 in cities and knights; 12 and 15 with islands).
- **Special building**, five and six seats: between "end turn" and the roll, from the second turn on, everyone but the player who just finished may build and buy pieces and development levels. No moves and no cards. What was bought then may act in the coming turn.
- **Corrections.** `correct { player, fix }` in any phase before the end: add or remove a road, ship, building, rampart or knight; move the robber, pirate, caravan or a capital; set a number token, level, medals, knights played or the raiders' step; give a tied award. Reach, price and turn are not asked. The device then repairs what depends on it: pieces left, both awards (the army can go down too), ramparts, capitals, island points, a pending question. A capital follows its level: it goes to the only seat at the highest level when that seat has one city for it, and otherwise `capital_due` asks. An award may be taken away only while it is tied. Refused are only maps no table could show: two pieces on one spot, the distance rule, more pieces than the box holds, a merchant on land without a card, knights during setup, or a game that could not go on.
- `getLegalActions` lists the moves of the game. `correct` and `add_points` are possible everywhere and are left out: `applyAction` judges them.

### 19.4 Session: undo, log, save

`startTable`, `stepTable`, `undoTable` and `canUndo` wrap the state with names, the steps since the last roll and a log. Undo takes back one step at a time by replaying the rest, so the state comes back byte for byte: across "end turn", but never past a roll (also one made by Fate Weaver); before the first roll, back to the start of setup. The log keeps the undone step and adds the undo.

`parseTableSession` never throws. It opens a save only when its hash, its board, its invariants and a replay of its steps agree; otherwise it answers `old` (a table of another version) or `damaged`, and the person is offered a new table. Stored under `harborfall.table.v2`.

### 19.5 Invariants and tests

On top of the others: no card in any hand or deck, no trade, none of the card phases above, added points whole and not negative. `npm run sim:table -- --games 500` plays random tables of all 20 kinds with corrections and undos mixed in, and checks invariants and undo at every step; `tests/engine/table/payout.test.ts` compares the payout with the bot game on 200 positions.

### 19.6 On screen

`src/app/table.ts` runs the session and draws the map with the bot game's `BoardRenderer`; it is loaded after the menu. `src/app/tableModel.ts` turns a session into what the page shows (`src/ui/table/view.ts`), and `src/ui/table/` draws it. The screen asks `getLegalActions` and never decides what is legal.

- **Setup** names the player, says what to place and lights the legal spots. Small spots ask for a confirming tap on a touch screen, as in the bot game.
- **Action tiles** carry the piece, its name and its price. A tile that cannot be used says why. After a placement one line names the player and the real cards to pay; undoing the placement removes it.
- **The window after a roll** opens while the dice still lie on the map, and stays until someone presses its button or goes on; only then do the dice go to their corner. It has one row per player: what they take, in goods and in the matching playing cards, what the robber blocked, gold and academy choices, the hand limits after a 7, who draws from which colour at a gate, and the outcome of a raid (its scene plays first). When nobody gets anything, a short message replaces it. The last total stays visible, pale once the turn has passed, with the seal of whoever threw it, and opens the window again.
- **The strip** shows points counted from the map and badges for the longest road, the largest army and defender points. A press on a player shows pieces left, tracks and exchange rates.
- **Undo** has its own tile. **Correction mode** is in the settings: a player, a tool, then a spot or a number. Both are written in the log.
- **Settings** show or hide each side element on its own (raiders, log, development, notebook, the players' badges, the turn tag, the window after a roll) and choose the arrangement: one side, or around the table, where every second place, and whatever is said to it, turns by 180 degrees. Both are remembered on the device (`harborfall.table.view.v1`).
- **The end**: the screen says when the seat on turn has enough points; that player declares the win, or the table ends the game from the settings. The closing screen shows where the points of each player come from: the map, and the card points the table declared, and below them how often each number was thrown. It can be taken back.
- The device does not deal or keep any card. Development and special cards come from the real decks; `src/ui/table/links.ts` says which Uno card stands for which card.
- Everything can be done with the keyboard alone, and with every image blocked (`e2e/table.spec.ts`).
- The screen stays on while a table is open, where the browser allows it (`src/app/awake.ts`).
- **«لعبت بطاقة»** lists the cards of this game by their real colour and sign (`src/app/tableCards.ts`, `src/ui/table/cards.ts`). A card says what it does; pressing on follows its steps on the map through `guideCard`. A card that cannot be played now says why.
- **The notebook** (`src/ui/table/book.ts`, pages in `pages.ts`) has eleven pages: before you play, playing cards, green, blue, yellow, red, costs, order of a turn, setup, the 7 and the raiders, our notes. Counts, prices and limits are read from the engine. The notes stay on the device (`harborfall.table.notes.v1`) and outlive a table.

## Trade manners

- A bot proposes at most one player trade per turn and always honours an acceptance of its own terms. Bots counter only the human's offers. The human may write any counter offer.
- A knight blocks its corner for bot planning, as it does for building.
- A bot proposes a player trade only when it is exactly one card short of what it is saving for.
