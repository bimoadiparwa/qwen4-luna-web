# PRELIMINARY audit notes — 2026-12-28 (from running game, Playwright/SwiftShader)

Capture: `audit_capture.py` → `shots/audit-*.webp`. Console errors: **[]**.
`debug.info()`: 139 draw calls / 19,588 tris (plaza view).

## What the shots show (preliminary, before STYLE_BIBLE comparison)

- **Outlines**: dark outline visible on head, body, hair cap, slimes,
  trees, lamps. Thickness looks roughly constant between close-up and
  plaza distance. (Prior pass's pixel-constant shader — needs Gate 1
  verification at two distances, not yet formally proven here.)
- **Cel bands**: slime shows a clear light-top / dark-bottom band split.
  Hair and skin look mostly flat (single tone) in close-up; roof cones
  show only a soft gradient, no hard band edge. Banding on curved
  surfaces is weak except on the slime.
- **Face**: close-up shows eye highlights, blush, mouth, layered hair
  (bangs + side locks). Nameplate clear. Good.
- **Plaza**: large empty tan areas between stalls; fountain is a bare
  stone disc + red roof with **no visible water**. One signboard draws
  a slime + "!" (not blank), but quest-board face is mostly empty.
- **Harbor**: dock shot angle missed the sea (camera looked west);
  dock is a plain brown plank strip with crates/barrels, one small boat.
  Water animation/boat reachability not proven by this shot.
- **Combat**: damage numbers show; **no monster HP bar visible** above
  the slime after a hit (name label only). Slime outline + band visible.
- **Particles**: small pink/white square glitches float in the sky in
  plaza/close-up shots (ambient particles rendering as squares).
- **Walking close-up**: camera ends up behind the player (theta snap),
  so stride is not readable; fountain dryness confirmed from behind.
- **NPC**: dialog panel renders and NPC turns toward player, but the
  gesture arm is occluded by the stall awning in this angle.

## Known-defect list — preliminary verdicts (to confirm in final list)

1. No visible outlines — **REFUTED** (outlines visible in all shots).
2. No cel-shading bands — **PARTIAL** (slime bands; hair/skin/roofs flat).
3. Rigid arms/hair — **UNVERIFIED** (static shots; walk shot shows back only).
4. Unreadable animation — **UNVERIFIED** (needs ≥4-frame sequences).
5. Sparse decoration — **CONFIRMED** (empty plaza expanses).
6. Blank signboards — **PARTIAL** (quest board has slime+!; otherwise bare).
7. Fountain without visible water — **CONFIRMED** (dry stone disc).
8. Glitch-square particles — **CONFIRMED** (sky squares).
9. Camera clipping into roofs — **UNVERIFIED** (no clip seen; resolveCamera exists).
10. Invisible jump — **UNVERIFIED** (not captured in this pass).
11. Missing monster HP bars — **LIKELY CONFIRMED** (none visible after hit; re-check bar visibility logic).
12. Harbor route blocked by over-level boars — **UNVERIFIED** (boars are Lv 4; harbor itself walkable in shots; prior DEVLOG says fields reachable).
13. Silent music toggle — **UNVERIFIED** (audio needs interaction test).

Next: wait for STYLE_BIBLE.md / PLAN.md from luna-plan / luna-style, then
final defect list into DEVLOG.md.
