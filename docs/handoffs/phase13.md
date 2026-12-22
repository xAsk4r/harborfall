# Phase 13 handoff (seafaring UI), branch `phase13-ui`

- Start: menu switch plus map card, or `?demo=1&map=<id>&mode=<mode>`. The choice is remembered in the preferences.
- Design: SPEC 17. Look: ART.md, "Seafaring pieces and maps". Checklist: QA.md, "Seafaring checklist".
- Code: `render/seaLayer.ts` (ships, pirate, medallions, motion), `render/seaArt.ts` (textures and fallbacks), `render/scene.ts` (fog, camera, taps), `ui/mapPreview.ts`, `app/score.ts` (points breakdown), `app/intent.ts` (steps of each choice).
- The renderer gets `viewFor(...)` at sea, never the full state. No rule was added or changed; `src/bots` is untouched.
- Also changed outside the sea: small touch spots ask for a confirming tap in every game, the tools row on phones follows the height of the opponent panels, and the focus ring shows for keyboard use only.
- e2e: `E2E_PORT` moves the preview server, and a running server is never reused. `e2e/seastage.ts` finds moments with Normal bots; after bot changes other seeds may be needed.

Known gaps:

- Lighthouse performance of a running sea game is about 78 (target 85), 68 with the expansion. The menu is 98-99. The user accepted this miss.
- The frame-time specs need an idle machine.
- On a 390 px phone with the expansion, harbor ratios can only be read after zooming in.
- `docs/screenshots/qa-x` still shows the art from before Phase 10.
