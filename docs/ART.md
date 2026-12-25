# ART.md — Harborfall visual direction

Goal: a painted board game on open sea, with ink outlines and watercolour texture.

## 0. Image art and code art (Phase 10)

- **Image files** come from the owner's designs in `art/source/` (see `ART-INVENTORY.md`). `node scripts/art/build.mjs` cuts them into WebP atlases and HUD images in `src/assets/art/` and writes the typed manifest `src/render/artManifest.ts` (element id, file, anchor, scale, fallback). Never edit the outputs by hand. No external image URLs; the two fonts are bundled.
- **Atlases:** `core` (land tiles, settlements, cities, robber) loads with the board; `expansion` (knights, merchant) only in expansion games; `sea` (ships, pirate, shipwreck, serpent, lighthouse, fog) only in seafaring games; `guests` (pieces of seats five and six) only at tables of more than four. No 2x files: the sources do not have the pixels.
- **Code art:** tokens, roads, harbor signs, dice, city wall, metropolis towers, open sea, and the SVG icons in `src/assets/art/svg/` (resources, commodities, gold hex, plain sea hex, island marker).
- **Fallback:** everything loaded from a file also has a code-drawn version (Sections 4, 7, 8), baked only when its file fails to load. The HUD keeps the dot track and coloured level cells under its images.
- **Board:** flat-top hexes. The engine lattice stays pointy-top; `render/layout.ts` turns it 90°. The wooden table and hex frame of Sections 2 and 3 are replaced by open water with faint hex cells.
- **Seats:** blue ●, yellow ▲, green ■, red ◆, violet ★, ivory chevrons. Colours come from `players` in `render/theme.ts`; the build paints the badges on the pieces with them. Each seat also keeps a road pattern. Pieces have a light rim and contact shadow; inactive knights are greyed and carry a crescent.
- **Raider sea:** a HUD panel with 7 stone discs; spot 0 is where the longship waits, spots 1-7 are the discs (positions in `SEA_SPOTS`, `ui/parts.ts`).

## 1. Light and depth

- One light source, **top-left** (direction vector (-1, -1)). Every bevel is lighter on its top/left edges and darker on bottom/right.
- Every raised object casts a **soft shadow down-right**: an offset, semi-transparent dark shape (no blur filters, for speed).
- Depth order (back to front): table → sea frame → beach → tiles → tokens → harbors → roads → buildings → robber → highlights → effects (cards, dice).

## 4. Hex tiles

- Fallback art: flat-top hexes, drawn at 97% size so a thin beach gap shows between tiles, like real cardboard tiles.
- Hand-painted look: flat base color, then many small translucent brush dabs in lighter and darker tones (seeded, so the board looks the same every run), then a **soft inner bevel** (light top-left edges, dark bottom-right edges), then a thin darker outline.
- One small illustrative motif per terrain, placed around the token so the token never covers it:
  | Terrain         | Base                   | Motif                                             |
  | --------------- | ---------------------- | ------------------------------------------------- |
  | forest (wood)   | deep green `#3f7a3a`   | three stylized pine trees                         |
  | pasture (wool)  | spring green `#8fc75a` | two sheep (cream body, dark head) and grass tufts |
  | fields (grain)  | golden `#e3b745`       | wheat rows with ear strokes                       |
  | hills (brick)   | terracotta `#c0643a`   | stacked brick pattern                             |
  | mountains (ore) | slate `#8a8f99`        | snow-capped peaks                                 |
  | desert          | pale sand `#dcc48e`    | dunes and a small cactus                          |
- Two texture variants per terrain (different dab seeds) so neighbouring tiles do not look stamped.

## 5. Number tokens

- Cream disc (`#f4ead2`) with a thin darker rim and a top-left highlight, casting a small shadow.
- Bold serif numeral; **6 and 8 in red** (`#b3261e`), others near-black (`#2b2118`).
- Probability pips under the numeral (1–5 dots), same color as the numeral.

## 6. Harbors

- A short wooden pier from each of the harbor's two coastal vertices to a round badge out at sea.
- Badge: cream disc, ratio text (`3:1` or `2:1`), and for 2:1 a colored dot of the resource.

## 7. Player pieces (2.5D)

- **Settlement**: a small house: front face in the player color, a darker right side face, a lighter roof ridge, a door.
- **City**: a tall tower joined to a house, same shading rules.
- **Road**: a wooden stick in the player color with a darker underside strip, rounded ends.
- All pieces cast a shadow down-right.
- Every seat has a color, **a pattern and an emblem**, so colors never carry meaning alone (`players` in `render/theme.ts`):
  | Seat | Color            | Pattern | Emblem   |
  | ---- | ---------------- | ------- | -------- |
  | 0    | blue `#d99f22`   | plain   | circle   |
  | 1    | yellow `#e0a82e` | stripes | triangle |
  | 2    | green `#4c8c3b`  | dots    | square   |
  | 3    | red `#c4453b`    | hatch   | diamond  |
  | 4    | violet `#7a4fa3` | waves   | star     |
  | 5    | ivory `#e9dfc8`  | bands   | chevrons |

## 8. Robber

- A dark charcoal pawn (round head, flared base) with a top-left highlight and its own shadow.
- When it moves it lifts (shadow grows, softens and drifts), travels on an arc, and settles.

## 9. Highlights and interaction

- Legal spots glow warm gold: rings on vertices, bars on edges, outlines on hexes, gently pulsing.
- Hover: the highlight grows and brightens; the cursor becomes a pointer.
- Nothing that is not in `getLegalActions` is ever highlighted.

## 10. Motion

Everything that moves, with its rules and sources, is listed in `docs/ANIMATIONS.md`.

- Dice: two ivory dice tumble in from the side for about 1 s (faces flicker, spin, squash on bounces) and land on the engine's result.
- Resource cards fly from the producing hex to the player's panel on an arc, staggered.
- Pieces drop in from above, squash and settle in a puff of sand. The robber lifts, arcs, and lands heavily.
- Effect colors: gold (`highlight.color`) for gains, the seat's light color for its own pieces, `token.hot` red for a seven and the robber, beach sand for dust, surf white for spray.
- `prefers-reduced-motion`, the skip setting and `?still`: all motion becomes instant; nothing tumbles or flies.

## 11. Typography and HUD

- Rakkas for titles, large numbers and tokens; Tajawal for everything else. Sizes and rules are in `docs/design/DESIGN.md`, values in `src/render/theme.ts`.
- The look of panels, cards and buttons is described in `docs/design/DESIGN.md`.

## 12. Expansion pieces (Phase 9)

All drawn in code (`src/render/expansionArt.ts`), lit from the top left with the same soft
down-right shadow and dark outline as the base pieces.

- **Knights**: helmeted pawn in the seat color and pattern, a shield with one gold mark per
  level (1–3); higher levels are slightly taller. Active: upright on a gold glow. Inactive:
  lying down, greyed and dimmed, so the active strength reads at a glance.
- **City wall**: a low stone ring drawn under the city (lower z than the city).
- **Capital tower**: tall tower with a pennant in the track color: commerce yellow `#d9a521`,
  council blue `#2f6fb5`, academy green `#3f9a4a`. These colors are also used for the HUD
  improvement chart, progress-card backs and the event-die gate faces.
- **Merchant (caravan)**: robed trader with a pack and staff, neutral browns, standing on a
  disc tinted in the holder's seat color.
- **Raider ship**: dark longship with a red-and-cream striped sail and shields; it sails right to
  left along an 8-spot track on the top edge of the wooden rim (last spot red).
- **Event die**: same die body as the number dice; faces are a black ship (three faces) or a
  city gate in a track color. During the roll the red number die is tinted red.
- **Commodity cards** (HUD): dark parchment with a double border and a wax seal ringed in the
  commodity color, never the resource-card look.
- **Raider attack**: a DOM overlay (cheap to composite at 60 fps): the ship sails in, the two
  strengths pop in, then the result; a skip button and Esc end it, and it ends by itself.
  Reduced motion or the skip setting shows the result at once.

## Seafaring pieces and maps (Phase 13)

- **Hexes:** open sea and gold are SVG (`tile-sea-plain`, `tile-gold`), fog is painted (`sea.fog`, flipped on alternate hexes). Land keeps the beach rim of the base island. Beyond the map only a faint grid continues.
- **Decorations:** shipwreck, serpent and lighthouse sit on three calm sea hexes per map, never next to land, fog or the pirate's start, so they cannot be read as rules.
- **Ships** stand on their edge with the seat's color and shape badge, joined by a dashed lane; the **pirate** is dark and larger.
- **Island medallion** (`marker-island`): on the top hex of each island that can pay a bonus. The fog zone carries one because that rule is public; it says nothing about the land below.
- **Small views:** whole maps are drawn at a quarter of the art's size, so sea games mipmap their textures and draw tiles, numbers and signs live. Numbers and harbor signs grow up to 1.5 times as the view shrinks.
- **Motion:** a ship drops in or glides with a wake, fog fades off a hex before its number appears, the pirate sails, "+2" rises from the new settlement. Reduced motion and "skip" show the end state at once.
- Every one of these has a code-drawn fallback (`docs/screenshots/qa-sea/blocked-images.png`).
