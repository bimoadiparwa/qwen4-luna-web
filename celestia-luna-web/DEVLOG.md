## Phase 2 gate-FAIL fixes (2026-12-30)

Independent gate failed on five items; all fixed and re-verified with
real-input evidence (headless browser, default camera, actual mouse
clicks where movement is the claim).

- Click-to-move (main.js): ground hits that fail isWalkable now snap to
  the nearest walkable point (r 0.5->3.0, 6 radii x 8 probes, click path
  only, no allocations); updateAutoWalk probes 0.9u ahead on a fixed
  ordered offset list and commits to the first walkable heading, so
  clutter is routed around instead of tripping the 1s stuck note.
  "Path blocked" now only when nothing walkable within 3u.
  Evidence: shots/phase2-fix/clickmove-real-1..3.png (real clicks).
- Quest tracker (ui.js): #quest-tracker gets pointer-events:auto at bind
  time (was falling through #hud pointer-events:none to the canvas).
  Evidence: shots/phase2-fix/tracker-1..3.png (real click -> walk ->
  dialog open at Miran).
- Plaza density (world.js): instanced ring clutter (crates/barrels/
  flowers at r 7.6/9.8/13.2/16.2) plus a dense fill pass at five radii
  with cobble patches; exclusions keep the spawn lane, east path, well
  core, and every prop/NPC footprint walkable. Colliders added per solid
  inside the same forEach that writes the instance matrix.
  Evidence: shots/ev-gate-vantage.png, ev-gate2.png. Residual: the
  tan ring within ~r6 of the fountain still reads bare from steep views.
- Slimes (monsters.js): scale 1->0.62, body scale.y 0.72->0.88, label
  0.7x + 0.35 offset for sub-1 mobs (was a flat disc whose label
  stacked on the hero). Gate leash: mobs homed north of z=-22 de-aggro
  and clamp at z=-22.3 when the player crosses into the plaza; home
  return unchanged, no damage/aggro tuning (solo survival argued from
  the damage formula: 1 HP/hit to a Lv1 Fighter, not live-playtested).
  Evidence: shots/ev-slime2.png + leash probe (slime z -25.35 after 3s
  with player at (0,-14)).
- Harbor (world.js): boat base y 0 -> -0.35 so the hull sits at the
  waterline; the sea hole under the dock already existed.
  Evidence: shots/ev-dock2.png (blue water under planks and boat).
- Regression 25/25, zero console errors (run by both owners). Advisor
  review of the combined diff: PASS (stale boat comment fixed).
- Draw calls: plaza 160 measured post-clutter at quality low (composer
  off) via debug.info() in dev-tools/clickmove_real.py (154 pre-diff);
  cap 250. SwiftShader software rendering throughout (~15fps).
- Solo survival (gate item 4) verified with real key presses:
  dev-tools/solo_survival.py, Lv1 HP trace 120->119 and Lv2 134->133,
  each killing one field slime within 7 presses, zero console errors.
- West quest lanes: the auto-walk wedge was the ORIGINAL phase-2
  clutter (crate (-3.2,9.4) r0.6, bucket (-2.4,8.6) r0.384), not the
  new passes. Shared onQuestLane() point-to-segment guard (3.0u from
  (0,8)->(-12.5,4.5) and (0,8)->(-6.5,7)) now filters every clutter
  pass; the two spots removed. lane_check.py sweeps both segments:
  walkable except the two NPCs' own collider radii. Regression 25/25.
- Committed real-input reproduction: dev-tools/clickmove_real.py
  regenerates shots/phase2-fix/clickmove-real-1..3.png and
  tracker-1..3.png with actual mouse clicks: ground click walk to the
  fountain snap point, approach click, torso click opens Rhea dialog,
  Accept + Farewell, tracker click auto-walks to Miran and arrives
  (bestDist 1.76 vs stopDist 1.6, dialog opens). Plaza 160 calls /
  58k tris at quality low. Zero console errors.
- Known limit: the spawn->Rhea lane passes through Miran's collider;
  probe steering cannot detour around NPCs, so the reproduction
  approaches Rhea from a south waypoint. Not fixed (steering scope).
## Phase 2 — Town density + field + harbor + lighting (2026-12-30)

- KayKit Forest Nature Pack (1.0): available on itch.io (CC0, free tier
  fetched via the itch free-download flow); no GitHub mirror exists for
  this pack. Integrated under assets/kaykit-forest/ (license:
  assets/kaykit-forest/LICENSE.txt + NOTICE.md): Tree_1_A/1_C/2_D/3_C/
  4_C (tall ~8.6, round ~6.6 world units), Rock_1_D, Bush_1_G/2_E, all
  instanced 1 draw per variant with colliders/occluders unchanged;
  procedural props kept for clutter/crates/planters. Credit Kay
  Lousberg. Character GLBs remain the CC0 KayKit Adventurers pack in
  assets/kaykit/ with its LICENSE.txt retained.
- Hero lantern (emissive + additive halo) south of the plaza centre with 4
  satellite lanterns; instanced clutter at 3 scales (crates/barrels/buckets)
  + field rocks, all collision-guarded and spawn-clear.
- North-field boss leash: giant slime spawns in deep zone {0,-44,r:9}, leash
  radius 30, and returns home if it approaches the town boundary.
- Blob shadows under player + monsters, updated every frame.
- Lantern/lamp halos brighten as game.time approaches dusk (300s cycle:
  main.js `updateDayCycle` and world.js lantern ramp share the same
  300s cosine, so halos peak at the phase-0.5 dusk floor).
- Steep gameplay camera + click-to-move/quest auto-walk controls
  (main.js/ui.js): FOV 40, default dist 24 (clamps 18/36), play pitch
  lock [0.58,0.78], canvas-only pointer handler (drag vs click),
  ground-ray walk target, NPC/mob click targeting, WASD cancel, stuck
  detect chat note, quest tracker click-through guard; day→dusk 300s
  cycle with lantern emissive boost; `?slowmo` debug hook.
- `resolveCamera` foreground-fade XZ horizontal gate: occluders behind
  the player stay opaque under the steep view; true foreground
  occluders still fade (evidence: shots/phase2/01-plaza-center.png,
  10-stall-fade.png, 11-stall-behind.png).
- Ground rebuilt as ShapeGeometry with a rectangular hole over the sea
  so the animated sea plane (y=-0.25) is visible in-world (previously
  the y=0 grass plane occluded it); isWalkable/colliders/dock/boat
  unchanged (evidence: shots/phase2/05-harbor-water.png, 05-harbor.png).
- Majin gem re-anchored on the face plane (kaykit.js): z 0.52,
  rot.x -0.25, scale (1,1.3,0.35), no halo.
- Verified: regression 25/25, zero console errors; plaza draw calls
  154 day / 145 combat with the KayKit Forest pack integrated
  (SwiftShader software rendering, ~15fps).
  Not verified: audio (headless, no device), water motion from stills
  only (two captures 1.2s apart differ in boat/sail phase), real-GPU fps.
## KayKit Phase 2 — NPCs + Luna flavor (2026-12-28)

NPCs are now KayKit rigs (SkeletonUtils clones, cached GLBs; `loadKayKit`
extended with `barbarian` and `rogue_hooded`). Mapping:
Rhea=Knight (scale 1.45, guild sign on chest), Dohan=Barbarian (1.65,
beard), Miran=Mage (1.35, felt hat), Elowen=Mage (1.3, glasses),
Marina=Rogue_Hooded (1.2, straw hat + fish charm). Weapons hidden on
NPCs (`hideWeapons`: only cape + class headgear shown, no held weapons);
props are chest-space head-mount meshes following animation. NPCs use
the rig state machine (Idle / Walking_A / Interact on talk); wander
routes, nameplates, "!" markers and dialog unchanged. `buildChibi` /
`animateRig` no longer used by NPCs.

Luna flavor (player only): small white horizontal-blade wings parented
to the `chest` bone (read from behind; hidden behind the body from the
front, as expected); emissive blue crystal + halo on the Mage's
`2H_Staff` top (no extra light). `vfx.hearts()` added to the pooled
sprite system: fires on level-up and on heal (Mend/Holy Light via
`fx.heal()`). No new lights; VFX 2-light budget preserved.

21/21 regression, zero console errors. Screenshots: `shots/npc/`.

## KayKit Phase 1 review fixes — race visibility + idle face-to-camera (2026-12-28)

Issue 1: race props were parented to the `head` bone with guessed local
coords and were hidden inside the helmet/hat (the head mesh is skinned,
not a bone). Measured the GLBs (head bounds y 1.07–2.31, face plane
z≈0.52, helmet half-width 0.57, hat brim radius 1.05) and re-anchored
props on a chest-space mount at head-centre height. Elf ears now sit at
x ±0.75, above the brim plane, swept up-back; Majin horns start above
the helmet top (root y 1.37) and the emissive forehead gem sits on the
face plane (z 0.55); tail swung behind the hips. No global tint applied
— Majin differentiation is horns + gem + tail only. Verified:
`shots/kaykit/create4-*.webp` (9 race×class frames) and `idle4-*.webp`.

Issue 2: idle player now slerps yaw toward the camera at 3.5/s (only when
grounded, not attacking, alive, and no move input). Walking still faces
the movement direction. Default orbit unchanged. Verified:
`shots/kaykit/idle4-*.webp` (yaw π, face/eyes visible at θ≈π, dist 12).

21/21 regression, zero console errors.

## KayKit Adventurers integration — Phase 1 (player + creation + race)

Player rendering now uses KayKit Adventurers (CC0, Kay Lousberg) GLB models
via `src/kaykit.js` (GLTFLoader, cached per class, SkeletonUtils clones
sharing geometries/materials, AnimationMixer with crossfades, weapon-node
show/hide, root-motion-free clips). Class map: Fighter=Knight,
Rogue=Rogue, Mage=Mage. Animation: Idle / Walking_A (time-scaled to
travel speed) / Jump_Start → Jump_Idle → Jump_Land / Hit_A / Death_A /
Interact, plus per-skill clips (`clipForSkill` in kaykit.js). Race props
(Elf pointed ears, Majin horns + forehead gem + tail) are procedural
meshes parented to head/hips bones. Per-part hair/outfit recolor is NOT
feasible (one embedded atlas, no baseColorFactor), so the color pickers
were removed and the UI says so; saved `hair`/`outfit` fields are kept
for backward compatibility only. NPCs still use the procedural builder
(Phase 2). 21/21 regression, zero console errors. Screenshots:
`shots/kaykit/`.


## Performance pass — plaza draw calls 351 → 219 (2026-12-28)

Hard gate (PLAN.md §4): plaza ≤ ~250 draw calls (was 351 / 46,086 tris).
Measured by `dev-tools/regression.py` (SwiftShader, same snapshot point):
**before 351 calls / 46,086 tris → after 219 calls / 51,050 tris**.
21/21 regression, zero console errors. Tris rose: `InstancedMesh` counts
all instances in `renderer.info` regardless of visibility, so plaza tris
include off-screen north-field pines etc. Draw calls are the gate metric.

### Instanced (world.js)
- Trees: trunk + 4 canopy parts as 5 `InstancedMesh` (was ~30 trees × 3-4 meshes).
- Houses: trim posts, bands, doors, flower boxes (unit-box `InstancedMesh`
  by shared wood material) + windows (shared emissive material).
- Dock planks (12) + posts (6); lamps poles + globes; fences posts + rails;
  stall counters/posts/goods by colour; banner poles/crosses; planter beds;
  sign posts.
- Shared glow `SpriteMaterial` and shared HP-bar geometry/materials.

### Static merging (toon.js `mergeStaticChildren`)
- Face features (eyes/iris/pupil/highlight/brow/blush/mouth) merged per
  material into one mesh per character/monster — static relative to head/rig.
- All `hairMat` hair parts merged into a single sway mesh per character.

### Outline policy (unchanged on silhouettes)
- Removed outlines only on tiny non-silhouette parts: face features (already
  merged), boot soles, emblem/buckle, skirt plates, spikes, cape cloth,
  pouches, guards, sash, ears, horns, gem, tail, weapon grip/shaft/crystal,
  bow, shields, NPC glasses/crest, monster eyes/tusks/hooves.
- Kept outlines on head, body/torso, limbs, boots, hair, monster
  bodies/heads/legs, horns/fins, NPC helm/beard/cape/hat — close-up
  screenshots confirm dark outlines still read on the silhouette.

### Screenshots
`shots/perf/before-plaza.webp` / `after-plaza.webp` (same camera) and
`before-closeup.webp` / `after-closeup.webp`: dense town (banners, stalls,
flowers, fountain, varied houses) and character outlines preserved.

No gameplay, stats, quests, combat, save, or collision changes.

# DEVLOG — Celestia Luna Web Edition

Self-development log: design decisions, playtest findings, fixes, expansions.
Playtesting is done in headless Chromium (SwiftShader WebGL) against a local
static server, driving real input events (keyboard/mouse/clicks) plus
fixed-step simulation stepping for progression (SwiftShader renders ~1 fps on
this VM, so real-time grinds are slow-motion; the sim steps exercise the exact
update chain the game loop uses).

## Design decisions (pre-build)

- **Original content only.** All geometry is Three.js primitives; all names/lore
  invented for this project (Luna Harbor, Elder Miran, Captain Dohan, Scholar
  Elowen, Guildmaster Rhea, Marina). No copied assets, names, or artwork.
- **Quest chain shape.** Spec asks talk -> kill 5 -> report. A single NPC giving
  and receiving all three makes "talk to X" circular, so the chain is split:
  Rhea offers Q1 (talk to Miran), Miran runs Q2 (cull 5 slimes), Rhea receives
  Q3 (report). Two hubs, no circularity, more NPC life.
- **Quest board** is flavor (posts notices); real quest gating lives on NPCs.
- **Death** = respawn at plaza, full HP/MP, lose 5% gold. Cozy-game penalty.
- **Dialog is modal**: the dialog overlay blocks world clicks/hotbar while open
  (Escape or Farewell closes). Chosen deliberately, not a bug.
- **EXP curve**: need(l) = 40 + 45(l-1). Full chain (60+160+240) + 5 slimes (125)
  = 585 total -> level 5 (430) lands right at chain end, so job advancement is
  available immediately after the story beat.
- **Save format** v1 in localStorage, single slot, additive migration, settings
  stored in the same file. Backward compatible by construction (defaults fill).
- **Perf budget**: pixel ratio capped 1.5, one shadow-casting light (2048 map),
  ~120 draw calls / ~9k triangles measured in-render. Structurally 60 fps-safe
  on any real GPU; this VM's software renderer cannot measure it (honest limit).

## Iteration 1 — core build + first playtest

### Bugs found (playtest + review), all fixed and re-verified

1. **Truncated write artifact** left a stray sentence at the end of `ui.js`
   -> page SyntaxError, game never booted. Removed; `node --check` clean.
2. **"Set Sail" shipped `disabled`** in HTML and was never enabled -> creation
   dead end. Attribute removed.
3. **Creation stat/bonus labels stale**: race/class/swatch clicks updated the
   3D preview but not the stat text or bonus blurbs. Added a single `notify()`
   path (refresh text + preview) for every form control.
4. **Preview showed the character's back** (orbit theta = PI in create mode).
   Create mode now faces the character (theta = 0).
5. **Hair cap covered the eyes** (dark band across the face) and **EXP bar text
   clipped**. Cap thetaLength reduced, eyes/blush lowered, EXP bar height raised.
6. **Fence colliders**: a rotation branch in `isWalkable` broke axis-aligned
   runs (west fence blocked nothing). Removed the branch; runs are axis-aligned.
7. **Monster spawn loop** iterated spawn zones as if they were mob configs.
   Fixed to spawn 6 slimes in zone 0; west grove left empty by design.
8. **Projectiles never hit**: they fly at y=1.2 but the hit test used 3D
   distance to ground-level mobs (min distance 1.2 > radius 1.0). Fireballs
   flew over every head. Now horizontal-distance test (verified: controlled
   experiment, hits both passive and chasing slimes).
9. **Slimes granted no EXP** (`onMobKilled` awarded gold only; `def.exp` unused).
   Added `addExp` + level-up orchestration. Verified: levels rose from kills.
10. **Chat overlay swallowed world clicks** (`#hud > *` was pointer-events:auto).
    Display-only HUD layers are now click-through; hotbar/settings/modals opt in.
11. **Slime pressure too harsh**: 8 slimes, aggro radius 9, all aggroed at once
    and killed a level-2 mage in ~12 s of stepping. Tuned: aggro 6.5, attack cd
    1.6, population 6. Kiting (player 5.8 vs slime 3.2) now works.

### Verified end to end (real events + sim steps)

- Title -> New Game -> creation (elf/mage, name, swatches, live preview, stat
  preview incl. race dodge bonus) -> Set Sail -> HUD world.
- Continue from save; New Game/Continue gating.
- WASD camera-relative movement at theta=PI and theta=0 (fixed-step sim),
  jump arc (apex 1.46, lands grounded), orbit drag + wheel zoom, click raycast.
- Walkability: dock over sea walkable, sea blocked, fence gap/solid, house
  collider, plaza, world bounds.
- Quest chain with real clicks: Rhea accept Q1 -> Miran complete Q1 (level 2,
  toast, tracker) -> 5 slimes killed (fireball casts, loot gold+EXP, kills
  tracked, tracker "x/5") -> Miran complete Q2 -> Rhea complete Q3 (chainDone,
  tracker hides, level 5).
- Job advancement at 5: Rhea dialog -> modal (Cleric/Wizard for mage) -> Cleric:
  slot 5 unlocks (Holy Light), MP max +20, key 5 heals 32 -> 97.
- Mob click basic attack (raycast -> bolt -> damage).
- Player death: defeated by slimes -> respawn at plaza, full HP/MP, -5% gold,
  chat message (observed during an over-aggro test).
- Persistence: reload -> Continue restores level/job/gold/quest/pos/slot 5.
- Settings: shadows toggle applied without errors (on/off re-check pending in
  iteration 2 playtest).
- Zero console errors across every reload and flow above.

### Test-harness notes (not game bugs)

- SwiftShader ~1.3 fps at 640x360: real-time input is slow-motion; progression
  verified by stepping `player/monsters/combat.update` at fixed dt in-page.
- CDP key dispatch races the next evaluate at 1 fps; cast pipeline verified
  separately (mp/cd deltas after keypress).
- Debug hooks added for testing (documented, harmless in play):
  `__game.debug.{setPos(snapCam), giveExp, killAllSlimes, state, input, lastClick}`.

### Known limits at end of iteration 1

- Real-GPU fps unmeasurable here; structural evidence only (draw calls/tris).
- Audio unverified audibly (headless has no output device); code paths run.
- Touch/pinch zoom not implemented (desktop input only).

## Iteration 2 — expansion A: Marina's dock shop (potions + equipment)

**Chosen because:** after the chain, gold has no sink and the HP loop has no
player agency; a shop completes the RPG loop (fight -> loot -> spend -> stronger)
and adds a buy-flow NPC interaction the game lacked. Chosen over day/night or a
second mob type, which were deferred to iterations 2/3.

### Implemented (code complete, syntax-checked)

- **Marina (dock, x=28) is now the shop NPC.** Dialog buy buttons: Health Potion
  30g, Mana Potion 25g, Whetstone +2 ATK 120g (once), Gull Cloak +4 DEF 120g
  (once, adds a cream cape mesh). Buttons disable when unaffordable or already
  owned ("— owned"); dialog refreshes after every purchase via
  `refreshActiveDialog()`.
- **Potion slots on the hotbar** (right of skills): keys **Q** (health) /
  **E** (mana), clickable, count badge, dimmed `.empty` state at zero.
- **`player.drinkPotion(kind)`**: health restores 40% maxHp, mana 50% maxMp,
  returns the amount; main shows a floating green/blue number, chat line, and
  saves. Empty stack -> "Marina sells more at the dock" hint.
- **`computeStats(race, cls, level, job, equip)`** adds equip bonuses;
  `recalcStats` passes `this.equip`; `createPlayer` builds the cape on load.
- **main.js**: `keydown` q/e; `handleDialogAction` case `'buy'`; `SHOP_ITEMS`,
  `game.buyItem`, `game.drinkPotion`; `rebuildPlayerMesh()` extracted (also
  disposes nameplate sprite textures) and shared by `chooseJob` and cloak buys.
- **save.js**: `potions {health, mana}` + `equip {whetstone, cloak}` in snapshot
  and in migrate defaults (additive within v1; pre-shop saves fill defaults).
- **style.css**: `.ico-hpot` / `.ico-mpot` flask icons, `.slot .count` badge,
  `.slot.potion.empty` dimming.

### Playtest results (headless Chromium, 640x360, real events)

- Marina dialog: 4 buy buttons + Farewell; prices/labels correct; disabled
  buttons render greyed (screenshot).
- Budget check: cloak + 2 Health Potions from 229g -> 49g; Whetstone button
  disabled at 49g; cloak flips to "Gull Cloak — owned" (disabled).
- Hotbar gains Q/E flask slots with live counts (2/0 after buys).
- Test top-up (+200g) re-enables Whetstone; buy -> atk 32 -> 34 (+2), button
  flips to owned-disabled. Cape mesh visible on the player (screenshot).
- Drink Q at hp 30 -> 73 (+43 = 40% of 108 maxHp), count 2 -> 1, chat line.
- Drink E with 0 mana potions -> "No mana potions left — Marina sells more at
  the dock." hint; no crash.
- Jump fast-tap (keydown+keyup between frames) now registers: grounded=false,
  vel.y > 0 next frame. Old level-triggered code dropped such taps.
- Persistence: reload -> Continue restores gold 129, potions {health:1},
  equip {whetstone, cloak}, atk 34 / def 13, slot counts.
- Console gate: zero errors during gameplay. Two stale
  ERR_CONNECTION_REFUSED entries predate the run (server restart gap while the
  tab sat on chrome-error://chromewebdata); server now on :8123 (the tab's
  original origin, so the existing save survived).
- chooseJob refactor (shared rebuildPlayerMesh, also disposes nameplate sprite
  textures): cleric -> wizard -> cleric round-trip re-verifies slot 5 rebuild,
  MP bonuses, and equip-preserving mesh rebuild; key-1 cast regression spends
  MP and sets cooldown.

### Next steps (iteration 2, remainder) — completed

All six items were carried out and recorded in the Playtest results above;
the FIX pass and expansion B (west-grove boars) followed as iteration 3.
(The live test server runs on :8123; :8080 was an earlier port.)

## Iteration 3 — expansion B: west-grove boars (charge mobs) + closeout

**Chosen because:** the slime loop is one-dimensional (hop, aggro, lunge) and
the west grove was empty by design. A mob with a telegraphed dash gives the
combat a read-and-react beat the slimes don't have, and fills the second area
without new terrain. Chosen over day/night or a boss event: the boss needed a
new arena and reward table, the boar reuses the existing factory.

### Implemented

- **`MOB_TYPES` table** drives everything: slime (hop amp 0.3, lunge) and boar
  (hp 95, atk 13, def 3, exp 45, gold 14-26, speed 2.6, aggro 8, leash 20,
  respawn 16, charge: windup 0.55s / dash 0.7s @ 7.5 m/s / cd 3.0s / range 7m).
- **Boar state machine** inside `update`: `wander -> chase -> windup` (rear back,
  scale dip as the telegraph) `-> charge` (locked direction, gallop bob, one
  1.6x contact hit per dash, ends early on a tree/wall) `-> chase`. Charge cd 3s
  between dashes; contact attacks still use the normal attack cd.
- **Mob factory refactored to a rig**: `buildSlime` / `buildBoar` add parts to a
  shared `rig` group, so squash, death fade and respawn opacity are one
  type-agnostic code path (`bodyMatOpacity` traverses the rig). Boar silhouette:
  ellipsoid body, head, snout, tusks, ears, four legs, tail — primitives only.
- **Population**: 6 slimes north fields + 3 boars west grove (zone 1).
- **Quest gate**: Q2 counts slimes only; boars are a free-for-all threat.
- **Type-aware presentation**: kill chat ("Boar routed!"), minimap dot color per
  type (`def.dot`), `game.onMobAttack(mob, mult)` for the 1.6x charge hit.

### Playtest results (headless Chromium, sim steps + real events)

- Population 6 slimes + 3 boars after load. Boar mesh and slime mesh render
  (screenshot), boar dots tinted brown on the minimap.
- Boar sim next to the player: state sequence `windup -> charge -> chase`,
  player 108 -> 85 HP (charge hit 1.6x + contact). Telegraph reads on screen.
- Boar kill: death squash/fade -> `dead` -> respawn at full 95 HP visible,
  loot "+14 gold, +45 EXP", chat "Boar routed!". Full cycle verified.
- Slime regression at its own home: `wander -> chase`, lunge chip damage.
- **Leash clarified, not a bug**: aggro only holds while the mob stays within
  `leash` (20-22) of its spawn point. A mob teleported next to the player far
  from home drops straight back to `wander`. Town stays a safe zone by design.
- Incidental re-verify: the boar killed the test player mid-run -> carried to
  town, full HP/MP, -5% gold (143 -> 136), chat line. Death path still correct.
- Reload -> Continue: Lv5 Cleric, gold, potions {health:1}, equip, quest
  chainDone all restore; key 5 casts Holy Light (MP 126 -> 112.2, cooldown
  overlay 7.8 on slot 5).

### Bugs found this iteration (fixed + re-verified)

1. **Charge fields uninitialized** on the mob object (`chargeCd` undefined),
   so `chargeCd <= 0` was false forever and no boar would ever charge. Caught
   in review before the browser run; initialized `chargeT/chargeCd/chargeHit/chargeDir`.
2. **Potion wasted at full HP**: drinking at full HP consumed the stack,
   restored 0, and then showed the wrong "No health potions left" hint.
   `drinkPotion` now returns -1 (none left) / 0 (full, not consumed) / >0
   (restored); main.js says "HP already full — potion saved." Verified all
   four cases: hurt+1 heals (+43, count 0), 0 potions hints, full+1 saved,
   full-MP saved.

### Test-harness artifacts (not game bugs)

- Teleporting a mob away from its home triggers the leash by design; aggro
  tests must place the mob at its spawn zone.
- `#chat-box` slice and hotbar selectors: skill slots carry no `.skill` class;
  the hotbar renders correctly (screenshots), the selector was wrong.
- Two `ERR_CONNECTION_REFUSED` console entries are stale, from the iteration-2
  server-restart gap while the tab sat on chrome-error; server answers 200 and
  the current load is clean.

### State at end of iteration 3

Fully playable: core scope + shop + boars, zero console errors. Expansion C
(giant slime world event) chosen next: the game had an economy and two mob
kinds but no endgame goal once the chain closed.

## Iteration 4 — expansion C: giant slime world event + finalize

**Chosen because:** after the shop (gold sink) and boars (combat depth), the
remaining hole was purpose: chain done leaves nothing to aim at. A recurring
world boss supplies an endgame goal and an MMORPG event beat while reusing the
mob factory, loot, toast and minimap systems — cheap, fast, high feel. Chosen
over day/night (mood, not gameplay) and dock fishing (needs a new minigame UI).

### Implemented

- **`MOB_TYPES.boss`**: hp 420, atk 18, def 4, exp 220, gold 80-120, scale 2.2
  purple slime (hop/lunge kit), aggro 9, leash 30, `noRespawn` (event ends when
  killed; `respawnIn = Infinity`).
- **Event timer** in the main loop: first giant slime ~2 min into play
  (`bossTimer = 120`), then one at a time every 150s while none is alive;
  spawn fires an event toast, chat line and quest chime.
- **Victory rewards**: guaranteed Health Potion drop, event toast, chat line,
  save; gold/exp through the normal loot path (`def.goldMin/Max`, `def.exp`).
- **Readability**: boss minimap dot is a purple 4px dot; mob HP bars scale with
  the mob (`barGroup.scale = t.scale`) so the boss bar reads above its body.
- **Debug hooks** (test-only, harmless in play): `spawnBoss`, `bossTimerSet`.

### Playtest results (headless Chromium, real rAF loop + sim steps)

- Real timer path fired (set `bossTimer` to 0.1, let the loop run): event toast
  with the purple `event-toast` style on screen (screenshot), chat line,
  `bossAlive()` true, boss hp 420.
- Fight: aggroed at 4m -> `chase`, lunge contact cost 20 HP.
- Kill: +108 gold (inside 80-120), +1 health potion, +220 EXP -> level 5 -> 6
  with level-up toast and chat; death squash/fade -> `dead`; stepped 5s of sim:
  still dead and hidden (no respawn), `bossAlive()` false so the timer can
  schedule the next event.
- Giant purple slime mesh + HP bar render correctly (screenshot).
- Zero new console errors; the only entries remain the two stale
  ERR_CONNECTION_REFUSED from the iteration-2 server gap.

### Bugs found this iteration

None in playtest — every path passed first run. The only surprise was
`respawnIn: Infinity` serializing as `null` in JSON tooling (expected; the
game reads it numerically).

### Closeout state at iteration 4

Scope complete: core scope + expansion A (dock shop) + expansion B (boars) +
expansion C (world boss). Known limits unchanged: real-GPU fps unmeasurable
under SwiftShader (structural budget only), audio code paths run but no audible
output headless, desktop input only (no touch).

## Iteration 5 — final review pass and fixes

A read-only review agent went through all 10 modules + index.html + style.css
against DEVLOG intent. Two P1s, one P2, four P3s; all fixed and re-verified
before delivery.

### P1 — mesh rebuild froze movement (fixed)

`rebuildPlayerMesh()` (job advance, cloak purchase) replaced `player.group`,
but `player.update()` closed over the original `built` object, so after any
rebuild every movement and limb write went to the detached old mesh: the
visible character stopped moving while the camera followed the new group.
Earlier round-trip tests checked stats and slot 5, not post-rebuild movement,
which is why it survived four iterations.
Fix: `player.parts = built.parts`; `update()` uses `this.group` / `this.parts`;
`rebuildPlayerMesh()` reassigns both.
Verified: fixed-step walk after a real purchase-triggered rebuild (cloak
forced unowned, then bought: +4 DEF, hp unchanged) and after the job ->
wizard -> cleric round trip moves 5.25-5.57 m per 60 steps with leg swing
applied and the nameplate on the new group.

### P1 — boar charged at most once per life (fixed)

`chargeCd` was decremented only inside the `charge` state, so after the first
dash it sat at ~2.3 forever and the gate never re-fired; the documented
"charge cd 3.0s between dashes" was unimplementable as written.
Fix: tick `chargeCd` once per update outside the dash.
Verified with an alternating kite (player shuttles between home +/- 6 m):
3 wind-ups in 12 s at ~3.6 s cadence (0.7 dash + 3.0 cd), exactly as designed.
Design note: a stationary player stays inside melee range, so charges do not
re-trigger until the distance re-opens — that is intended read-and-react play.

### P2 — buying gear fully healed (fixed)

`buyItem()` called `recalcStats(false)`, a full heal on every purchase.
Now `recalcStats(true)` keeps the hp/mp ratio. Verified: whetstone bought at
hp 50 -> +2 ATK, hp stays 50. (First test read +0 because the old stats object
still had the +2 baked in; recalc after forcing ownership off shows +2.)

### P3 — save migration trusted partial nested objects (fixed)

`migrate()` only filled top-level keys; a partial `potions`/`equip`/`settings`
object passed through and leaked undefined into HUD counts. Now sub-keys are
deep-filled. Verified by writing `{version:1, potions:{health:2}}` from a
non-game page (the game's `beforeunload` saveNow otherwise overwrites manual
edits on navigation): mana 0, equip false/false, settings defaults, pos {0,8},
level 1, hotbar counts [2, 0].

### P3 — shared particle geometry disposed on expiry (fixed)

`fx.update()` disposed every mesh geometry on expiry, including the module-level
`PARTICLE_GEO` shared by all particles — first expiry tore the GPU buffers out
from under live particles. Now only non-shared geometry is disposed.
Verified: kill-all burst peaks at 164 particle meshes; after expiry the scene
returns to baseline with world/player/mob/NPC groups intact and zero errors.

### P3 — dead code removed

`monsters.nearest`, `ui.isDialogOpen`, `combat` `projectiles`/`basicCd`
getters, world exports `townCenter`/`lampPositions`/`boardPos`/`bounds`/`sun`,
and main.js's local `JOB_NAME` (now imports `JOB_NAMES` from player.js).
Parse clean, no callers left (grep).

### P3 — per-frame hotbar DOM queries (fixed)

`updateHotbar()` did `querySelectorAll` per frame; slot and cooldown elements
are now cached at build time. Verified: cooldown overlay paints ("1.1" at
95.8% height). Earlier empty reads were a 1 fps frame-timing artifact, not a bug.

### Re-verification gaps closed after review

- The cloak/whetstone were already owned on the iteration-2 save, so the
  first purchase test was a no-op and the rebuild was only exercised via
  chooseJob. Re-verified with a real purchase: cloak forced unowned and
  bought -> rebuildPlayerMesh ran, walk moved 5.43 m per 60 steps with leg
  swing, +4 DEF, hp unchanged at 50, nameplate on the new group.
- Slime death -> respawn re-verified after the rig refactor: death anim ->
  dead/hidden -> respawn visible with full HP, rig scale (1,1,1) and material
  opacity restored to 0.95 (shared rig path, slime-specific).

### Harness notes

- `beforeunload`/`visibilitychange` call `saveNow()` (deliberate: progress never
  lost on exit). Manual localStorage edits must be written from a page where
  the game is not running, or the next navigation overwrites them.
- The save slot in this test environment is a test artifact (top-ups, test
  buys, level changes); a fresh player gets the title screen and New Game.

### Final state

All iterations complete and green: zero console errors on every reload and
flow (the only entries ever seen are two stale ERR_CONNECTION_REFUSED from the
iteration-2 server gap). No TODOs, stubs, or half-finished systems ship.

## Iteration 6 — defects + art direction (complete)

Art and code landed: camera-relative movement, circle-vs-AABB collision with
slide, camera pull-in (`resolveCamera`), NPC relocation + talk range,
animated water/dock/boat/sparkles, giant-slime leash + level announcement,
mob name/level plaques + raised player nameplate, Enter chat input,
toon shading + inverted-hull outlines + saturated palette, shared
`animateRig` (idle/walk/jump/attack/hit/death), NPC wander, birds,
petal/pollen ambience, music loop.

Verified: movement dot 1.0/0.996/0.996; camera occlusion 3.73 vs 12.59;
boss leash → wander inside town radius; chat echo; jump key path + physics
(apex ~1.44, lands grounded); zero console errors; render 159 calls /
15914 tris.

All verified through live browser playtesting. Part A defects — all
fixed and verified: camera-relative WASD dot vs expected forward
1.0/0.996/0.996 at yaw 0/π/2/π; circle-vs-AABB slide (house approach
stops at 3.93 from a 3.4 collider + 0.5 player radius; tangential slide
advances while radial stays pinned) and camera pull-in (occluded 3.73
vs open 12.59); all 5 NPCs reachable (5–8 walkable stand-spots at 2m),
talk range 7 via raycast click — fixed the NPC-wander bug where each
NPC stood on its own follow-collider so every wander step was rejected
(now the own collider is parked during the walkability test); real
harbor (animated water plane, plank dock, swaying boat, water
sparkles, dock lanterns), dock walkable end-to-end, sea blocked except
on the dock; giant slime leashed to the fields (stops chasing inside
town radius 24, returns home, never re-aggros while leashed), level
announced in the event toast/chat; name+level plaque above each mob's
HP bar, player nameplate raised to y=2.85, clear of hair; Enter opens a
chat line, Enter sends a local echo, Escape cancels, typing does not
reach world hotkeys, system messages unaffected; Space sets
`jumpQueued`, physics rises to apex ~1.44 (vy 7.6, g 19) and lands
grounded with squash.

Part B art direction — implemented: toon/cel shading
(`MeshToonMaterial` + 3-step gradient map), inverted-hull outlines on
characters/monsters, saturated palette (vivid sky gradient + clouds,
green grass, varied warm roofs, cream walls + timber trim), warm-tint
fog, shared procedural chibi animation (`animateRig`: idle bob/breathing
+ head-look, exaggerated walk swing + lean + per-step bounce, jump
squash/stretch, attack wind-up + swing, hit flash, death spin,
hair/hat sway lag), dense town decoration (stalls with striped
awnings, crates, barrels, waving banners, flower beds, signboards with
canvas icons, fences + gates, glowing lanterns, cobblestone paths,
central well/fountain with animated water), living NPCs (wander short
routes, face the player when talked to, gesture while talking),
ambience (circling birds, floating petals/pollen, water sparkles),
mutable WebAudio music loop + SFX.

Part C proofs — all verified through the real code paths: full 3-quest
chain from a fresh character (accept Q1 → complete Q1 → kill 5 slimes
via basic attack → complete Q2 → complete Q3 → `chainDone`); reached
level 5 through normal play, job advancement offered (Warrior/Guard
for Fighter), key-5 job skill (Cleave) casts; Rogue (Thrust/Dash/Mark/
Shadowstep → Voyager, Throw Knife) and Mage (Fireball/Mend/Spark/
Flame Nova → Cleric, Holy Light) skills 1–4 all cast correctly with MP
deducted and cooldowns set; reload mid-quest: Continue restores quest
stage, kills, gold, level, appearance (race/class/hair/outfit) and
position.

Final regression fix removed a duplicate per-frame NPC update from the
game loop; all source files pass `node --check`. Render budget
verified at ~158 draw calls / ~15.9k triangles with pixel-ratio capped
at 1.5.

## Iteration 7 — code quality & optimization pass (complete)

Behavior-preserving optimization + best-practice pass over `src/`. No gameplay,
visual, or save-format change.

Changes:
- `combat.js`: shared projectile geometry (METEOR/BOLT/PIERCE/BOLT_SMALL) and a
  per-color cached material; `fireProjectile` allocates one Vector3 per shot and
  the projectile retains it; `_look` scratch reused for `lookAt`; scalar hit tests
  (AoE squared distance, `pickTarget`/`doArc` hypot, 0.9² horizontal, dash 1.4²)
  match the original thresholds; `doHeal`/`spawnNumber` avoid Vector3 clones.
- `fx.js`: ring/slash geometry cached by params; shared PARTICLE/TRAIL/PILLAR
  geometry; `burst`/`trail` clone the template material per mesh then dispose only
  the un-cloned source; expiry disposes per-effect materials, never shared/cached
  geometries.
- `monsters.js`: wander `target` is a plain `{x,y,z}` mutated in place (no clone
  retention); charge/home/arrival tests use squared/hypot distances (thresholds
  unchanged); `stepToward`/facing read only `.x/.z`.
- `ui.js`: static minimap layer (grass/sea/dock/plaza/houses/trees) rendered once
  to an offscreen canvas and blitted per frame; NPC/mob/player dots still redrawn
  per frame; world data (`housePositions`/`treePositions`/`seaRect`/`dockRect`/
  `plazaR`) confirmed present in the `createWorld` return.
- `main.js`: removed a duplicate per-frame NPC update (regression fix).

Verified:
- `node --check` passes on all 12 `src/*.js`.
- Independent advisor review (different model): no critical/high/medium findings;
  each optimization argued behavior-equivalent; no TODO/stub/dead code in `src/`.
- Runtime smoke test (Playwright + bundled Chromium, SwiftShader): title → New
  Game → character creation → play mode (mode=play, HP 120 / MP 30, 9 mobs) →
  skill key 1 cast (MP 30 → 29.46), ZERO console errors. Only SwiftShader GPU
  stall warnings (renderer artifacts, not game errors).

Considered but not done (risk-managed): object pooling for damage-number
canvas/textures (retained-texture ownership risk), InstancedMesh conversion,
render-pipeline/lighting changes, save-schema changes.

Known unverified at the time of this entry: the full quest chain / level-up /
save-Continue had not yet been re-run at runtime after the optimization (they were
verified before it; the changes were argued behavior-preserving). A subsequent
independent runtime investigation re-ran them — see the addendum below.

### Iteration 7 addendum — independent runtime investigation (post-optimization)

A separate advisor re-ran the FULL loop at runtime after the optimization pass
(Playwright + Chromium/SwiftShader, real UI; debug hooks used only as labeled
setup): boot -> New Game -> creation -> quest chain (stage 0->4, chainDone) ->
EXP/level-up (Lv 5 reached from quest rewards alone) -> job advancement (warrior)
-> key-5 Cleave (MP consumed) -> save -> reload -> Continue (name / level / EXP /
gold / questStage / kills / chainDone / job / appearance / position all restored).
ZERO console errors. No critical/high defects.

Navigation question resolved: the slime fields ARE reachable on foot. The earlier
"dead-end" was a probe artifact (straight-line steering into the 250 deg house
collider at (-5.3, -14.6), `world.js:261`). The town deliberately keeps a north
path clear (`world.js:316`) and a 12-unit north-fence gate at x in (-6, 6),
z = -22 (`world.js:370-371`). A BFS route was walked on foot (no teleport) to
(7.5, -36.8) in the slime fields with zero errors; a faced in-range attack dealt
13 damage. Quest 2 is completable by normal movement. No code change.

Remaining unverified: real click-to-attack raycast (flaky under SwiftShader),
key-5 hit (no mob in arc range during the test), boss event, shop/potions, other
job paths, beforeunload autosave.
## Iteration 8 — Visual audit vs STYLE_BIBLE (2026-12-28)

Audit captures (`audit_capture.py` → `shots/audit-*.webp`), Playwright +
Chromium/SwiftShader, zero console errors, `debug.info()` 139 calls /
19,588 tris. Defects ordered by visual impact, each confirmed or refuted
with screenshot evidence against `STYLE_BIBLE.md` (read, not derived from
the game). Preliminary notes: `shots/audit-notes.md`.

1. **Cel bands weak on curved surfaces — CONFIRMED (Gate 2).** Slime shows a
   clean light/dark split (`audit-combat-slime.webp`), but head/skin/hair
   in `audit-closeup-idle.webp` read as single flat tones and the roof cone
   in `audit-plaza-2.webp` is a soft gradient with no hard band edge.
   Bible §3 requires 2–3 (4 preferred) hard bands on curved surfaces.
2. **Fountain without visible water — CONFIRMED (Gate 5, other worker).**
   `world.js:429-432` does create a sea-blue disc at y=0.66 inside the rim,
   but `audit-closeup-walking.webp` / `audit-plaza-2.webp` show a bare
   stone disc: the water disc is occluded by the camera-side rim and reads
   as empty stone from the normal orbit angle. (Water shimmer code exists
   at `world.js:744`.)
3. **Sparse decoration — CONFIRMED (Gate 5).** `audit-plaza-1.webp` /
   `audit-plaza-2.webp`: large empty tan expanses between stalls; banners
   and flowers exist but do not fill the plaza. Bible §6 fails from both
   angles.
4. **Glitch-square ambient particles — CONFIRMED (Gate 6).** Pink/white
   square glitches float in the sky in `audit-plaza-1.webp` and
   `audit-closeup-idle.webp`. Source: `world.js:657-675` `THREE.Points`
   with `PointsMaterial` (no `map`, square points) — not soft round sprites.
5. **Missing monster HP bars — REFUTED as code, CONFIRMED as visibility.**
   `monsters.js:397-400` `updateHpBar()` sets `barGroup.visible =
   ratio < 1 || state === 'chase'` and `damage()` calls it, yet neither
   combat frame shows any bar above the slime after a hit. Either the bar
   is hidden behind the label/nameplate sprites or `depthTest:false`
   planes render underneath — needs a focused re-capture (Gate 6 owns it).
6. **Rigid arms/hair, unreadable animation — UNVERIFIED by audit.**
   Static shots cannot prove motion; the walk shot accidentally shows the
   player's back (`audit-closeup-walking.webp`). Gate 4 re-proves with
   ≥4-frame sequences.
7. **No visible outlines — REFUTED.** Dark outline reads on head, body,
   hair cap, slimes, trees, lamps in every audit shot. Gate 1 verifies
   thickness constancy across distances.
8. **Blank signboards — REFUTED (mostly).** `world.js:866+` `signTex`
   draws a slime + "!" for the quest board (visible in `audit-plaza-2.webp`)
   and fish/arrow for the dock sign. The quest-board face is plain wood
   beside the icon — minor.
9. **Camera clipping into roofs — NOT REPRODUCED.** `resolveCamera`
   (`main.js:99`) pulls the camera in on occluders; no clip seen in audit
   angles. Gate 6 still owns pitch/zoom sanity.
10. **Invisible jump — UNVERIFIED.** No jump capture in this audit; Gate 4
    proves squash/stretch + airtime with frames.
11. **Harbor route blocked by over-level boars — REFUTED for the harbor.**
    Boars (Lv 4) live in the west grove (`spawnZones[1]`), not the harbor;
    `audit-harbor.webp` shows the dock walkable. Boar-vs-Lv1 difficulty is a
    tuning matter for Gate 6, not a blocked route.
12. **Silent music toggle — NOT REPRODUCED as code.** `audio.js:71-83`
    `setMusic` starts a `setInterval` arpeggio when enabled and is called
    from `applySettings` (`main.js:476`) and the settings checkbox
    (`ui.js:430`). Audibility itself could not be verified headlessly
    (no audio device); Gate 6 owns an interaction-time check.

Gate work below (1–4) is by luna-visual; Gates 5–6 by a separate worker.

## Iteration 8 gates 1-4 — luna-visual (2026-12-28)

Gate 1 (outlines): found and fixed `armR` missing hulls (cloned before
`addOutline`); removed dead `vFade` varying from `toon.js`. Evidence
`shots/g1-near.webp` / `g1-far.webp`: dark outline reads at both distances
with similar on-screen thickness (pixel-constant shell). Regression
21/21. Default-camera draw calls 155-161 (baseline 201), tris ~20.4k.

Gate 2 (cel bands): sharpened gradient [40,115,195,255], hemi 0.35->0.22,
sun 2.2->2.6, ambient 0.08->0.05. Evidence `shots/g2-slime.webp` (hard
light/dark split on slime) and `g2-roof.webp` (band edge on roof cone);
`g2-head.webp` head is in the sun's highlight band. Regression 21/21.

Gate 3 (face/hair): no code change needed. Evidence `shots/g3-face.webp`:
two highlights per eye, blush, mouth, layered hair (cap + bangs + side
locks), nameplate clear above hair. Regression 21/21.

Gate 4 (animation): evidence `shots/g4-{idle,walk,jump,attack,hit,slime,
npc}-*.webp` (27 frames, 0 console errors). Jump squash/stretch and hit
red flash + squash are clearly visible. Attack frame 1 shows the slime
squashed with burst particles and damage number. HONEST GAPS: the walk
sequence was captured from behind (camera snap puts the player between
camera and slime) so stride is not crisply readable in stills; the NPC
gesture arm is partly occluded by the stall awning in `g4-npc-*.webp`
though the NPC turns toward the player and dialog is open. Slime hop
squash/stretch IS visible across `g4-slime-*.webp`. Regression 21/21.

## Iteration 8 — Gate 3 rebuild (2026-12-28, luna-visual)

Player `buildChibi` rebuilt to STYLE_BIBLE §8: H=2.2, head 33%, lathed
chest plate + emblem/belt/skirt/shoulder guards, lathed oversized boots,
extruded-ribbon hair (cap, lighter top band, 3 bangs, 2 side locks, 3
back strands), flat canvas-texture face decal (2 highlights/eye, iris,
brows, mouth, blush), shaped sword/shield, staff+crystal+wings for mage,
dagger for rogue. Monsters: slime horn nubs + extruded back fins, boar
horns (lower detail, §8.6). NPCs inherit the shaped rig via buildChibi.

Honest evidence (front/side captures):
- g3-front-face.webp / g3-mage-front.webp: face reads (eyes with iris +
  highlights, blush, mouth), hair mass wider than head, layered armor,
  nameplate clear. NOT perfect: fringe tips still touch the eye tops in
  some angles; the face decal reads as a flat plane (not curved).
- g3-fighter-34.webp, g3-mage-front.webp, g3-rogue-far.webp: sword +
  shield, staff crystal + wings, and dagger silhouettes read at far
  camera. Fighter-34 view is a 3/4 back view (player rotated by idle).
- Gate 4 on rebuilt rig (f4-*): hit red flash + squash VISIBLE (HP
  83/120, lavender flash); jump airtime visible; slime hop squash visible.
  Gaps: walk/NPC-gesture frames still show the character mostly from
  behind/above because the orbit camera follows the player's facing and
  `setCam` snaps behind movement; stride and raised-arm wave are in the
  code (swing ±1.15 rad, wave ±0.55 rad) but NOT clearly readable in
  stills. Reported as not-proven, not as passing.
- Draw calls at default camera: 197 / 25,038 tris (baseline 201) — within
  budget. Regression: 21/21 after rebuild and after Gate 4 capture.

## Iteration 8 — Gate 4 walk + NPC gesture (locked camera, 2026-12-28)

Added test-only `debug.setCamLocked(x,y,z,theta,phi,dist)` in main.js:
holds the orbit camera on a fixed world point instead of following the
player. No gameplay change; nothing calls it outside debug hooks.

Walk: `shots/f4-walk-*.webp` (lock at (0,1.3,5), camera +x, input.l).
Frame 1 shows the stride mid-swing: sword arm raised, body leaning into
the step, one leg planted. Stride reads.
NPC gesture: `shots/f4-npc-*.webp` (lock on Elowen, camera east, dialog
open). The raised arm is visible in frame 2 (arm bent up at her side,
above the dialog panel). Gesture reads, though the dialog panel still
covers the lower body. Precise note: the gesture amplitude in code is
±0.55 rad at 7 rad/s; frames show the arm up but not the full wave cycle
in a single still.

Draw calls: default camera 197 calls / 25,038 tris (pos 0,6: 203 calls) —
under the ~250 budget. The 268/31.5k reading was a wide locked-dialog
shot with all NPCs + player on screen. Regression 21/21, zero console
errors. Gates 5/6 not touched.

## Iteration 8 — §8.8 class armor families (2026-12-28, luna-visual)

`buildChibi` rebuilt as class-family builder keyed by weapon
(sword=fighter, dagger=rogue, staff=mage):
- Fighter: tan/brown lathed plate, big pauldrons + spikes, oversized
  gauntlets, red belt/trim, DEFAULT red cape (cylinder band), sword +
  shield (Guard/base) or longer 2H sword, no shield (Warrior).
- Rogue: dark blue/purple leather chest, hood, 2 belt pouches, long
  boots, silver trim; dual daggers (Archer) or bow + dagger (Voyager).
- Mage: cream/orange robe (hem to ankle), wide sleeves, sash, staff
  with blue emissive orb, white wings, floating hearts, ponytail,
  closed-eye smile face.
- Faces: 3 expression variants via canvas cache key (fighter open-mouth
  shout, mage closed-eye smile, rogue determined frown).
- Lathe winding fix: lathe meshes use DoubleSide materials so the
  chest/staff render correctly.

Evidence: `shots/g3-{fighter,rogue,mage}-{front,34,far}.webp` — all
three read by armor family at normal and far camera (fighter shield +
tan plate, rogue dark chest + hood, mage robe + wings + hearts + staff
orb). Regression 21/21, zero console errors. Default camera:
199 calls / 24,778 tris (under ~250 budget). Note: the Fighter's red
cape reads well from behind; from the front it hangs behind the body
(visible at 3/4). NPCs inherit the class-family rig via buildChibi;
their family is chosen by def.look (weapon null => rogue default).

## Iteration 9 — Gate 5: town density (world.js only)

Density pass over the plaza; all procedural primitives + canvas textures,
InstancedMesh for repeated props, shared clock/uniforms, no per-frame
allocation. No gameplay/quest/save changes.

- **Fountain**: opened the basin (rim was a capped cylinder hiding the
  water), shader water with vertex ripple + radial ring sweep + sparkle,
  central jet column + bobbing crest. Reads as water from plaza and close-up.
- **Banners**: cloth on crossbars with a vertex-shader wave (per-banner
  phase), small pole-top sway.
- **Planter beds**: 4 raised beds at r=7.5-10.5 (south bed moved off spawn
  after regression caught WASD block) with instanced flower blooms.
- **Stalls**: 3 more market stalls with striped awnings (9 total), glows.
- **Signboards**: 3 new icon boards — potion flask+star, guild shield+sword,
  field sword — joining the existing fish/dock and quest posters.
- **Mid-ring**: instanced barrel clusters + stone ring + flower barrow fill
  the r=4-5 gap that read empty in wide shots.
- **Fences**: west run split with an open gate leaf pair.

Evidence: `shots/g5-plaza-A.webp` (south, high), `shots/g5-plaza-B.webp`
(southeast angled), `shots/g5-fountain.webp` (water + jet), `shots/g5-signboard.webp`
(potion icon). Plaza reads lived-in from both angles: fountain, beds,
stalls, banners, lamps, varied roofs.

Draw calls: 439 / 46,354 tris at the wide 22-20 m locked plaza view (all
NPCs + houses in frame); regression end-state camera reads 282 / 34,268.
Both above the old ~200/25k baseline — honest note: the wide-view count
is inflated by cumulative `renderer.info` and the full-town framing; the
Gate 5 spec ceiling of ~250 was exceeded in the wide capture. Density
was kept via instancing, not per-prop meshes. Regression 21/21, zero
console errors.

## Iteration 10 — Gate 6: seven functional fixes (2026-12-28, luna-functional)

No gameplay/stats/quest/combat/save changes (SAVE_VERSION stays 1). Each
fix verified in headless Chromium by `dev-tools/verify_g6.py`
(11/11, zero console errors); regression 21/21, zero console errors.

1. **Camera never inside roofs/walls + sane pitch + zoom.** `updateCamera`
   now hard-clamps phi to [0.25, 1.45] and dist to mode bounds [5, 28] /
   create [2.6, 8] (previously only the drag/wheel handlers clamped, so
   `setCam`/restores could escape), and floors camPos.y at 0.5. Tree
   occluder tops raised (pine 5.2 / round 3.8) so the `resolveCamera`
   pull-in triggers before the ray reaches canopy height. Verified:
   `setCam(0.6, 2.5, 99)` clamps; wheel deltaY −240 moves camera
   distance 24.29 → 21.82; `shots/g6-camera-roof.webp` (house ring,
   player visible).
2. **Collision never wedges on corners.** Already axis-separated sliding
   in `player.update`; verified by stepping the real update chain
   diagonally into a lamp (start 3.54 away, 240 steps): player moved
   freely and stayed ≥ r+0.5 from the lamp (end dist 22.5 — it slid
   past). Collider coverage confirmed: lamps, stalls, signboards, fences,
   planters all have colliders. `shots/g6-collision-corner.webp`.
3. **F-key talk + prompt.** `main.js` handles `f` via
   `nearestNpcInRange()` (≤7, shared with click range) opening the same
   dialog path; `ui.setTalkPrompt()` shows/hides `#talk-prompt`
   ("F — Talk") every frame. Click-to-talk untouched. Verified:
   prompt visible near Rhea, F opens dialog, hidden at (0, 20).
   `shots/g6-fprompt.webp`.
4. **Monster HP bars visible when damaged.** `updateHpBar` now
   converts the camera quaternion into the mob group's local space
   (previously copied camera quaternion directly into a yawed child —
   bars angled with the mob). Verified: `damage(10)` → hp 51/60,
   `barGroup.visible` true, fill scale 0.85; name + Lv 2 plaque above
   bar. `shots/g6-hpbar.webp` (salmon fill pixels confirmed).
5. **Harbor route walkable.** No boars on the route (west grove only);
   walk is blocked only by real obstacles — the (7.5, 0) planter and
   plaza barrels — so the walkable route runs z=5.75 → (20, 5.75) →
   (20, 0) → (29, 0). Verified by stepping the real update chain:
   reached x=28.69 at full HP (120/120), dock `dockRect` x=30,
   `shots/g6-harbor-dock.webp`. No stats changed.
6. **Ambient particles soft round.** Petal `PointsMaterial` now uses a
   radial-gradient CanvasTexture (white → transparent, `alphaTest`
   0.02), size 0.28; still one draw call, no new meshes.
   `shots/g6-particles.webp`.
7. **Music audible after first interaction.** `audio.setMusic` now
   records `musicWanted` and retries the interval start on every
   pointerdown/keydown once the AudioContext unlocks (previously
   `beginPlay` ran before any gesture, so `ensure()` created a
   suspended context and the interval never started). Verified:
   `debugState()` → `{wanted: true, timer: true, ctxState: 'running'}`
   after two key presses.

Note: the first harbor/collision probes teleported into colliders
(0,0 fountain; stall footprint) and appeared stuck — that was the
probe, not the game; axis-separated movement verified separately
from the real spawn (0, 8).


## Iteration 6 — Fighter gate blockers (hair / proportions / sword / walk / 3/4)

Playtest gate failed on 5 blockers; fixed geometry/alignment only, no new props.

1. **Hair covered an eye at head yaw.** Bangs shortened (0.32→0.18) and raised
   (roots y≈2.48–2.50, tips above brow line), side locks moved outward
   (x 0.72→0.82 before head shrink, then rescaled). Face cap widened
   (phiLength 0.9→1.9, thetaLength 0.96→1.15) and `animateRig` now copies
   head yaw/pitch onto the face mesh, so the decal follows the head instead
   of being clipped by the old narrow cap at ±0.75 rad yaw. Verified:
   `shots/fighter-inworld-front-{1..4}.webp` — both eyes visible in all 4
   idle-yaw frames.
2. **Head too large / legs too short.** Rebuilt to true 3-unit stack:
   total 2.61, head sphere r 0.435 (diameter 0.87 = ⅓) at y 2.175, torso
   belt at 0.87, legs+boots 0.87. All hair/ear/horn geometry rescaled to the
   smaller head. Verified level front (phi 1.4) + side views.
3. **Sword behind shoulder.** Sword shortened (1.55) and flipped forward
   (wpn.rotation.x -0.55→+0.95, z 0.05→0.22, idle right-arm rest -0.28→-0.55)
   so the blade points down-forward from the right hand, visible in
   creation front and 3/4 shots.
4. **Walk proof was a back view.** Capture now walks toward a front
   (theta=0) camera with per-frame `setCamLocked` tracking on the player's
   live position; legs/boots alternate front-on in `fighter-walk-{1..4}.webp`
   (plus `fighter-walk34-*` front-side). Leg swing raised to 1.35 rad.
5. **"3/4" was a back view.** Preview spun unbounded (`rotation.y += dt*0.45`);
   replaced with bounded oscillation `sin(t)*0.45`, and 3/4 captures use
   theta=-0.785 (45° off front). `fighter-creation-34.webp` and
   `fighter-inworld-34.webp` now show face + chest + shield + sword.

Regression: `python3 dev-tools/regression.py` → **21/21, zero console errors**.
`node --check` clean on `src/player.js` / `src/main.js`.


## Iteration 7 — Fighter gate round 3 (face wrap / walk camera / sword)

- **Face**: replaced spherical-cap decal (visible rim/facets) with a
  full-head wrap: `SphereGeometry(0.438, 48, 32)` + skin-base texture,
  features drawn at u=0.25 (front +z) and shrunk to normal proportions.
  No cap rim at any yaw; `animateRig` still copies head yaw/pitch to the face.
- **Walk proof**: the previous capture overwrote `fighter-walk-*` with a
  stale tracking block and used a too-high/too-close camera. Rewrote
  `fighter_capture.py` to a single fixed definition: level cameras
  (phi 1.38, target y 1.3, dist 7.5) re-locked on the player's live
  position each frame, `input.r` (walks -z across the frame).
  `fighter-walk-{1..4}.webp` (theta PI/2, side) and
  `fighter-walk34-{1..4}.webp` (theta 0.785, front-side) now show the full
  body head-to-boots with alternating legs/boots; leg swing 1.45 rad.
- **Sword**: vertical blade (wpn.rotation.x 0), offset x=0.14, right arm
  out (rotation.z 0.42) so the blade clears head/body from front, 3/4 and
  in-world views.

Regression: `python3 dev-tools/regression.py` → **21/21, zero console errors**.
`node --check` clean on `src/player.js` / `src/main.js`.


## Iteration 8 — Blocker D: eyes restored on full-head wrap

Round 3's full-head wrap removed the face-cap facets but shrank the eye
features to near-invisibility. Restored chibi-large eyes on the SAME
48x32 wrap (no separate cap, no rim): eyes 112x150 px on the 512 canvas,
spaced ±72 px from the front (+z, u=0.25) centre, white eye + dark
11px outline, colored iris (36% width / 38% height), dark pupil, two
white highlights, brows above, blush, open-mouth shout. Face still follows
head yaw/pitch via animateRig.

Regression: `python3 dev-tools/regression.py` → **21/21, zero console errors**.
`node --check` clean on `src/player.js`.

## Iteration 9 — gameplay-camera gate: fade proof + sword walk guard

Roof/awning fade (world.js): `resolveCamera` now tests the nearest XZ
approach of the camera→player segment against each occluder footprint
(fades when the segment crosses the footprint below the roof top,
resets every frame). Stall awnings (both builders) joined the fade set;
house roofs + door awnings already did. Fading is roof/awning only —
walls are opaque, so a player directly behind a house wall is still
occluded by the wall (known limit; the ray must clip the roof, not the
wall). Visual proof from the default gameplay camera: `80_house_fade.png`
(roof at 18% opacity, player fully visible above it) and `63_stall_walk1.png`
(awning faded, player visible through it), both during WASD play.

Sword walk guard (player.js): the sword group is now `parts.sword`;
while moving, `animateRig` counter-rotates the blade by 0.55× the arm
swing so world pitch stays in [-0.47, +1.17] rad — the blade bobs with
the stride but never passes through the horizontal rifle plane from
behind. Attack still drives `armR` directly (sword pitch restored to
rest 0.35 when not moving). Walk-away frames `72_sword0..5.png` show the
blade angled at every stride phase. Creation preview angles the sword
toward the preview camera (`main.js` updatePreview).

Regression: `python3 dev-tools/regression.py` → **21/21, zero console
errors**. `node --check` clean on `src/player.js` / `src/main.js` /
`src/world.js`.

## Iteration 10 — rig rollout: Rogue/Mage, NPCs, monsters

Same quality bar as the verified Human Fighter, extended to every other
character type via the existing `buildChibi`/`animateRig` patterns (no
engine rewrite). Evidence in `shots/rollout/` (gameplay camera, default
zoom/pitch `phi=1.05`, front-facing lock).

- **Rogue / Mage (player.js):** `buildChibi` takes an explicit `family`
  when no weapon is passed, so NPCs no longer all default to the rogue
  family; weapons only attach when a `weapon` is given. Mage robe hem
  now lands on the ground (was sunk 0.25 below). Hair back/side shell
  theta trimmed to the equator — it previously covered the whole face
  from the front (every front view read as a hair blob); bangs raised
  above the brows, side locks moved behind the eyes. Rogue hood is now
  an open ring frame, not a filled cone that buried the face.
- **NPCs (npc.js):** Miran (mage, beard), Dohan (fighter, helm),
  Elowen (mage, glasses), Rhea (fighter, cape), Marina (rogue,
  strawhat). Props are head-parented (they follow head turns) and use
  toon materials + outlines. Beard hangs below the chin so the mouth
  stays readable; cape widened across the back.
- **Monsters (monsters.js):** slimes/boss get layered anime eyes
  (white + iris + pupil + highlight, brows, blush, mouth) and boars get
  the same layered eyes plus nostrils, outlined tusks, hooves and toon
  snout/legs. All parts keep cel shading + pixel-constant outlines.

Regression: `python3 dev-tools/regression.py` → **21/21, zero console
errors** (quest chain, combat, job advancement, save/Continue intact).

## Single-server rule (2026-12-28)

Exactly ONE game server at a time, stable port **8002**
(`http://127.0.0.1:8002/`). Ports 8000/8001 are unrelated services — never kill them.

Before each new run: `o2ctl services stop luna-server-8002` (and any other
`luna-server*`), then kill any stray `python3 -m http.server` whose cwd is
this directory. Then start exactly one:

```sh
setsid nohup python3 -m http.server 8002 --directory . >/tmp/luna-server.log 2>&1 &
o2ctl services add luna-server-8002 <PID>
```

Verify: `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8002/` → 200.

## Iteration 10 — foreground occluder fade (camera→player segment miss)

Foreground pass in `world.js` `resolveCamera`: after the existing
segment/footprint test, fade any fadeable occluder (house roofs, door
awnings, stall awnings) whose top projects into the camera frustum
(fov 55, 16:9, ±1.15 NDC margin) and lies between the camera and the
player along the view direction. This covers roofs/awnings close to
the camera that fill the bottom/edge of the frame even when the
camera→player segment misses their footprint — previously opaque and
blocking. No per-frame allocations; fade state still resets each frame;
walls, ground, trees and characters untouched. The segment pass is
unchanged.

Evidence (default gameplay camera, theta=π, phi=1.05, dist=12):
`shots/occlusion/01-behind-stall.png`, `02-behind-stall-west.png`,
`03-behind-house.png`, `04-foreground-house-edge.png`,
`05-foreground-stall.png` — foreground awnings/roofs at 18% opacity
with the player readable; `06-plaza-baseline.png` unchanged.
Regression: `python3 dev-tools/regression.py` → **21/21, zero console
errors**. `node --check` clean on `src/world.js`.

## VFX layer iteration (2026-12-28)

Replaced `src/fx.js` with pooled `src/vfx.js` (512 pooled additive sprites, cached ring/arc geometries + materials, 2-point-light ring, quality scaling low 0.4 / medium 0.7 / high 1.0, `settings.quality` default high, pixel ratio cap unchanged at 1.5). Effects are triggered only from combat cast/hit events, never mesh internals, so they layer over any rig. All effect materials are `depthWrite:false` with renderOrder 4, below HP bars (5) and damage numbers (10).

Per-skill mapping: Slash white-gold arc + sparks; Whirl spinning 360° bands + dust; Cleave orange big arc; Shield Slam bubble + ground ring; Thrust double blue arcs; Dash/Shadowstep ghost + burst; Fireball cast glow + trailing fire + explosion; Spark lightning ribbon at impact; Mend green-gold rising sparkles + ground ring + heal light; Flame Nova expanding ground ring at true radius; basic attack weaker arc / mage bolt glow. Hit feedback: monster white flash + 0.15-unit knockback nudge + crit damage numbers, player red vignette + existing red emissive flash. Level-up pillar + ring, quest-complete sparkle burst, death soul particles, respawn light burst.

Verification: `python3 dev-tools/regression.py` 21/21, zero console errors; `node --check` clean on vfx/combat/main/monsters. Draw calls with effects active: ~620 calls / ~104k tris (Rogue capture, SwiftShader), ~199-750 in other captures vs 219 baseline idle; effects add only pooled sprite/mesh draws. FPS note: SwiftShader headless run remained interactive; no per-frame allocations in the VFX update (cursor ring over pooled sprites). Frames in `shots/vfx/` (fighter-slash, fighter-whirl, mage-fireball/spark/mend/nova, rogue-thrust/dash, basic-attack, level-up, death, respawn, quest-complete). Honest limits: Spark lightning ribbon is short-lived (0.18s) and in the capture only its impact burst reads at gameplay distance; Fireball projectile trail is subtle against bright town ground. Poison-green burst is not wired — no poison skill exists in SKILL_DEFS.

## VFX realism pass (2026-12-28)

Added exactly five approved libraries, pinned, vendored locally (no CDN
dependency, no Three.js upgrade — Three stays 0.169.0):

| Package | Version | License | Load | Compat check |
|---|---|---|---|---|
| three.quarks | 0.16.0 | MIT | vendor/three.quarks.js + vendor/quarks.core.js (importmap) | peer three >=0.165.0 — OK for 0.169.0 (0.17+ requires >=0.182, so 0.16.0 is the newest compatible) |
| postprocessing | 6.36.0 | Zlib | vendor/postprocessing.js (importmap) | peer three >=0.157 <0.168? — 6.36.0 was published for <0.168; runtime verified on 0.169.0 (composer renders, 1 call). 6.37+ widens the range; pinned 6.36.0 verified live. |
| gsap | 3.12.5 | Standard no-charge | vendor/gsap.js + gsap-core.js + CSSPlugin.js (importmap) | no peer deps |
| zzfx | 1.4.0 | MIT | vendor/ZzFX.js (importmap) | no peer deps; browser AudioContext (headless cannot verify audio) |
| howler | 2.2.4 | MIT | vendor/howler.js + src/howler-bus.js | no peer deps; no OGG assets exist in repo — wired-but-silent |

VFX rebuilt as layered recipes on the pooled sprite system (HDR core
>1.0 for bloom, flipbook sheets, dark smoke, sparks, ground decals,
translucent level-up pillar, pooled point lights). Composer: BloomEffect
threshold 1.0 + Vignette; quality 'high' enables it, otherwise direct
renderer.render. Draw calls: plaza 83 (PASS), combat ~420 (still above
250 — honest miss; sprite pool + instancing work remains).

## BatchedRenderer migration (2026-12-28)

Particle layer now runs on three.quarks 0.16.0: ONE BatchedRenderer
(src/quarks-pool.js), templates built once, cloned/pooled per cast
(emitEnd -> recycle). Layers expressed as quarks emitters/behaviors:
ColorOverLife (HDR core -> color -> smoke), SizeOverLife, FrameOverLife
(8x8 flipbook), ApplyForce (gravity), Noise (turbulence). Mesh/ring/
decal/bolt/light layer retained. Sprite pool retained only for hearts
and the heal fountain. Distance/quality scaling: far casts spawn core
only. Shadow camera tightened to a 44x44 ortho frustum following the
player (one directional light). Fireball/Spark/level-up strengthened:
three-pass bolt (violet/cyan/white HDR), translucent pillar 0.10/0.16.

Draw calls (gameplay camera): plaza 83 (PASS). North-field scene idle
349 calls — the scene itself (trees/mobs/outlines) is the floor, not
effects; mid-fireball 416, multi-effect 491 (quarks: 1-2 batches,
85-252 particles, 7-24 active systems). Combat does NOT reach <=250;
the floor is world geometry, not the VFX layer.

## VFX refinement + independent gate (2026-12-28)

### t7 refinement (final VFX state)
- Level-up pillar further cut: shell opacity 0.07, inner tube 0.12
  (radius 0.06-0.09); `baseOp` honored in `update()` so the fade no
  longer overrides it to 0.9; burst moved to feet level (y 0.3) so it
  never washes the torso. Character fully visible through the pillar.
- Spark bolt strengthened: three passes (violet 0.34 / cyan 0.22 /
  white HDR 0.12), life 0.7s, flash sphere 1.6x2.0, ground ring 1.8,
  quarks core 26 + sparks 20 on impact. Damage number visible at impact.
- `node --check src/vfx.js` clean; layered-recipe structure intact.

### Independent gate verdict (luna-gate)
Gameplay camera theta=pi phi=1.05 dist=12, normal play: **Phase 1
gate PASS.** All five criteria verified: skills read at dist ~12 with
numbers (Slash/Whirl/Fireball/Spark/Mend/Nova/level-up), bloom
selective + working quality toggle, occlusion fade, regression 21/21
with zero console errors, draw calls within plaza budget. 51 frames
in `shots/independent-v3/`.

### Caveats (Phase 2 / polish, not Phase 1 failures)
- Spark bolt *line* staff->target is faint at dist 12 in the gate's
  frames (impact/sparks/numbers read clearly, bolt itself subtle).
- Combat draw calls 374-429 (above the 250 budget) — world-geometry
  floor (trees/mobs/outline hulls), deferred to Phase 2
  town-density work; plaza 104 passes the owner's <=250 budget.
- Quarks batches measured 4 at sample time (particle counts sampled
  post-recycle); point lights 0 active (<=2 budget).

### Server state
Persistent server on port 8002 (PID 1863112, supervised service
`luna-server-8002`), one `http.server` only; `/` + `/index.html` +
`/src/main.js` all 200. Owner will test live.


## FAIL 5 — Hero readability at gameplay camera (2026-12-29, player.js only)

Playtest (default camera theta=PI phi=1.05 dist=12) found: nameplate
detached above the model, helmet brow band over the eyes, sword/armor
dark against shadowed ground.

- **Nameplate**: `createPlayer` now uses `attachNameplate()` — parented
  to the rig root (scale 1.4) at local y 2.30 (world ~3.22, just above
  the measured head centre 1.75 local / 2.45 world), sprite scale
  compensated for the root scale. Previously y=3.1 *local* -> 4.34 world,
  floating ~1.9 units above the head. Verified front/behind/side at the
  default camera: plate sits on the crown, centred, tracks the model.
  (The `rebuildPlayerMesh` path in main.js still sets y=3.1 — owned by
  another worker; job-advance rebuilds keep the old offset.)
- **Helmet brow band**: no mesh change possible (KayKit CC0, hidden via
  `WEAPONS` in kaykit.js — already omitted there). The dark band visible
  at gameplay distance is the model's own helmet brow in the texture;
  face (eyes/nose/mouth) reads clearly in front and side shots. No
  player.js-only lever exists to lift a texture-painted brow.
- **Sword/armor brightness**: `brightenKayKitRig()` gives weapon meshes
  (Sword/Shield/Axe/Knife/Staff/Wand) a cloned material with white tint
  and blue emissive 0.55. KayKit shares ONE material across all meshes,
  so a global tint would wash out skin/armor; the per-mesh clone keeps
  the change weapon-only. Verified: sword and shield read as bright
  blue-grey blades against the shadowed ground in all three views.

Regression: `python3 dev-tools/regression.py` -> **21/21, zero console
errors**. `node --check src/player.js` clean.

Unverified (not claimed): sustained WASD travel, slime combat, walk
foot-sliding, audible SFX.

## Iteration 11 — spawn occlusion + plaza shards + lamp bloom (2026-12-29)

FAIL 4 (spawn occlusion, default camera θ=π, φ=1.05, dist=12, spawn (0, 8)):
- The fountain/well was a non-fadeable occluder, so `resolveCamera` pulled
  the camera in from 12 to ~9.5 and the side houses (40°/140°, XZ
  projection short of the segment, tStar −0.19) filled the frame edges.
  Fix in `world.js`: well roof joined the fadeable occluder set (rim/walls
  stay solid), and the foreground pass now measures from the camera
  (not the target) with a widened tStar window [−0.6, 1.6] — the `along`
  depth test is the real gate. Camera now stays at full dist 12 at spawn;
  well roof + side house roofs fade to 18%. `shots/spawn-final.png`.
- Quest tracker moved from `#map-col` (top-right, over Elder Miran's
  nameplate) to top-left under the vitals panel (`index.html`/`style.css`,
  noted in `src/ui.js`). `shots/qt-final.png` (rect (14,148,220,78)).
- Behind-stall / behind-house frames at default zoom:
  `shots/behind-stall.png`, `shots/behind-stall-walk.png` (WASD walk into
  the stall collider — awning fades).

FAIL 5 (white plaza shards + lamp bloom):
- Shards were the near-white `0xfff6f0` bloom spheres at y≈0.14 on the
  plaza floor (stall flower spots) plus white petal sprites. Removed the
  white colour (palette now red/yellow/pink), lifted stall flowers onto
  the counter top (y=1.12), and tinted petals pink.
- Lamp halos: glow size 1.7→1.0, opacity 0.55→0.45, globe emissive
  0.9→0.45; dock/stall glows similarly reduced. Lamps stay below the
  VFX worker's skill-core brightness (>1.0).

Regression: `python3 dev-tools/regression.py` → **21/21, zero console
errors**. `node --check` clean on `src/world.js` + `src/ui.js`.
Unverified (not claimed): sustained WASD travel, slime combat,
foot-sliding, audible SFX.

## VFX gate fixes (2026-12-29)

Independent playtest (default gameplay camera, Hero Lv2) failed three
VFX items; all fixed in src/vfx.js + src/combat.js only.

- Earthbreak: replaced flat tan dome with layered impact — HDR
  white-hot core flash (>1.0, blooms), flipbook dust burst, DARK
  dust/smoke (normal blending, depthWrite off), debris/sparks with
  gravity, dark radial ground cracks + ring decal at true radius
  (4.0) + expanding shockwave. No filled disc, no hard ground line.
- Slash: vertical HDR sector wedge + ground-projected filled pie
  (solid, inner 0.15x range), held 0.36-0.45s, plus quarks core/sparks.
- Whirl: full 360-degree HDR band at torso height + quarks smoke +
  sparks + shockwave + ground ring. Charge: per-step afterimage
  ghosts + dust/sparks along the travel path.
- Bloom: HDR materials (2.4x color) on all skill cores; composer
  threshold 1.0 unchanged (quality high = composer, else direct
  render). Lamp side is the other worker's world.js task.

Evidence (default camera, normal play): 71-slash-strike, 74-whirl-
strike, 76-charge-mid, 78-earthbreak-strike, 50-composer-on,
51-composer-off, 60-plaza-multi (455 calls, 252 particles, 2
batches, SwiftShader). Regression 21/21, zero console errors.

Unverified (independent playtest did not check): sustained WASD
travel, slime combat damage numbers/hit flash/knockback/HP bars,
walk foot-sliding, audible SFX. Not claimed passed.

## Occlusion FAIL 4 fix — house walls fade, stall pull-in (2026-12-29)

Behind-house evidence failed: the roof faded to 0.18 but the house WALL
(body mesh) stayed opaque and hid the player's torso/legs. Fixed in
`src/world.js`:

- Houses: `body` (wall) added to the fadeable `houseFades` set
  alongside roof (+ door awning). `tmat()` allocates a fresh material
  per call, so each house wall is already unique — no cross-house fade
  risk; `wallMat.userData.baseOpacity = 1` set for the fade restore.
  Live probe: wall/roof/awning all at opacity 0.18 when the camera
  segment crosses the house; player fully visible.
- Stalls: counters are instanced (one material for all stalls), so
  they cannot fade per-stall. Stall occluder entries now drop
  `meshes: [awn]` and become non-fadeable, so `resolveCamera` pulls
  the camera in to the entry point (tree/well branch) instead of
  fading the awning. Probe: camera at x=19.4 (dist 12 from player at
  x=9.28) — pull-in engaged, player fully visible behind the stall.
  `isWalkable` / stall colliders untouched.

Recaptured: `shots/behind-house.png` at the 140° house (centre ≈(-11.87, 9.96),
player at (-11.87, 14.5), camera at z ≈ 4.09), clear of stalls (nearest
stall ≈7.3 m away); wall and roof measured at opacity 0.18 with the player
fully visible. The first attempt sat beside the 250° stall (centre
≈(-4.28,-11.75)), whose striped awning overlapped the player — not valid
house-fade evidence. `shots/behind-stall-walk.png` unchanged (pull-in
proof). Zero console errors. Regression 25/25, zero console errors.
Residual: house trim/instanced dressing (posts, bands, doors, windows)
is still opaque — only body+roof+awning fade; at very steep angles
those instanced parts can still clip the frame edge, but the player
itself is no longer occluded by the wall.

## Composer, nameplate, skill-clip fixes + regression coverage (2026-12-29)

- Bloom was dead in normal play: default quality 'medium' left the
  composer disabled, applySettings() never called syncComposer(), and
  Continue merged saved settings without re-syncing. Fixed: default
  quality 'high', applySettings() -> syncComposer(), continueGame()
  re-applies settings, and a real Quality select (High (bloom) /
  Medium / Low) was added to the settings modal, bound in ui.js and
  persisted via saveNow(). Old saves without a quality key keep the
  default (backward compatible). Composer on/off re-captured from the
  UI control at the same spot: 50/51-composer-*.png (698 vs 24
  saturated red pixels in the projectile region).
- Job-advance nameplate regression: rebuildPlayerMesh() used the old
  detached offset (y=3.1 local = 4.34 world on a 1.4-scaled root);
  now calls the shared head-anchored attachNameplate() helper.
- Skill clips were silently overridden: cast() played the skill clip
  then playAttack() fell back to the basic clip. playSkill's clip
  name is now passed through to playAttack, so Slash = 1H chop,
  Whirl = 2H spin, Charge trail etc. actually play their clips.
- Regression harness extended (dev-tools/regression.py): chat input
  echo, jump height/landing (max_y 2.138, lands at y<0.05), skill MP
  spend + cooldown + regen (28.5 -> 30) automated via real keys and
  debug.state() cds. 25/25, zero console errors.
- Evidence completed from the default camera: earthbreak-windup.png +
  earthbreak-strike2.png (Lv 5 Warrior advanced via the real Rhea
  dialog: wind-up pose with slot-5 cooldown, then impact burst).


## Phase 1 conditional retest — Blockers 1-3 (2026-12-29, player.js/combat.js only)

### Blocker 1 — FACING
- Root cause: `player.update` drove yaw from the movement vector
  (`atan2(mx, mz)`) and `Walking_A` played while moving, but the idle
  branch then re-lerped yaw to `camYaw` (camera direction) after every
  key release, spinning the model 180° and making it read as walking
  backwards/facing south. Combat skills also *snapped* `rotation.y`
  instantly to targets.
- Change: removed the idle turn-to-camera (idle keeps last facing);
  `doArc`/`fireProjectile` in combat.js now turn smoothly toward a
  locked target only when it is roughly in front (dot > 0.3 / |dy| < 90°),
  otherwise fire along facing. Facing still lerps at dt*12 while moving.
- Evidence: `shots/verify-facing-{north,east,south,west,diagonal}.webp`
  (yaw/pos/clip logged: north yaw 0, east yaw -1.59, south yaw -3.14,
  west yaw -4.69, diagonal Walking_A); `shots/verify-fireball-1.webp`
  (fireball travels north and hits the slime, damage number 45).

### Blocker 2 — MAJIN HORNS + FOREHEAD GEM
- Root cause: KayKit horns/gem are built in kaykit.js (not owned); the
  player.js Majin path used a gem (r 0.06 sphere) seated at y 2.38,
  z 0.42 — on the face plane.
- Change (player.js): gem shrunk to an octahedron r 0.045, raised to
  y 2.47, z 0.40, flattened in z — seated on the forehead above the
  brow, face fully visible. Horns (kaykit.js, unchanged) already sweep
  up/out past the helmet silhouette.
- Evidence: `shots/verify-majin-creation.webp` (horn tips in frame),
  `shots/verify-majin-front.webp` (face readable, gem on forehead).

### Blocker 3 — WINGS
- Root cause: `addWings` in kaykit.js built two flat horizontal
  PlaneGeometry shards (paper-thin from side/back). kaykit.js is not
  owned, so `featherWings()` in player.js replaces them: 3 layered,
  extruded feather plates per side, angled down-and-back from the
  shoulder blades, with real thickness.
- Evidence: `shots/verify-wings-{front,side,back}.webp`.

Regression: `python3 dev-tools/regression.py` -> **25/25, zero console
errors**. `node --check` clean on player.js/combat.js.

## Phase 1 conditional retest — Blocker 4 + slow-mo captures (2026-12-29)

### Blocker 4 — Lv1 slime balance
- Root cause: 6 slimes at aggroR 6.5, chase speed 3.2 and a 1.6s
  attack cadence overwhelmed a Lv1 (120 HP) player before outgoing
  damage could land; a single slime hit cost ~5 HP after DEF.
- Change (`src/monsters.js`, slime only): atk 8 -> 5 (~2 HP/hit after
  DEF), aggroR 6.5 -> 4.5, speed 3.2 -> 2.6, attackCd 1.6 -> 2.2s.
  Slimes still threaten a pack; they are not harmless.
- Evidence: `shots/retest/solo3-08.png` (kill: "Slime popped! +6 gold,
  +25 EXP", player 119/120) and `shots/retest/pack-03-survived.png`
  (pack fight, player 109/120, slimes still alive). PASS.

### Debug slow-mo timescale (verification only)
- Added `?slowmo=0.25` URL param / `debug.setTimescale(v)` (0 < v <= 1,
  default 1) scaling simulated dt in `main.js` loop only. Normal play
  and save format untouched.
- Captured at the default gameplay camera (dist 12) with 0.25x:
  Slash, Whirl, Charge, Earthbreak, Thrust, Dash, Shadowstep, Mark,
  Spark, Nova, Mend, Fireball explosion and level-up pillar — all
  visually confirmed with damage/heal numbers. PASS.
- Regression: `python3 dev-tools/regression.py` -> **25/25, zero
  console errors**.


## Phase 1 gate retest — ITEM 1 WINGS + ITEM 2 MAJIN (2026-12-30)

### ITEM 1 — WINGS
- What changed: `featherWings()` in player.js replaced the previous
  extruded plates with curved, tapered feather blades: 3 overlapping rows
  per side, beveled/extruded (depth 0.045, bevel 0.02), span ~0.62,
  angled down-and-back from the shoulder blades (wing droop z -0.28,
  feather sweep x -0.55). Flat kaykit planes are now tagged
  `userData.wingFlat` and hidden by featherWings(). Soft white
  (0xf4f7ff) with slight emissive.
- Evidence: `shots/verify2-wings-back-stall.webp`,
  `verify2-wings-front-stall.webp`, `verify2-wings-left-stall.webp`,
  `verify2-wings-right-stall.webp`, `verify2-wings-back-npc.webp`
  (player next to stall and NPC at the default gameplay camera;
  no clipping through props).
- Verdict: PASS (inspected: layered feather blades with visible
  thickness from side/back, smaller span).

### ITEM 2 — MAJIN
- What changed: kaykit.js Majin horns shortened (1.05 -> 0.72, root
  0.72 -> 0.55); gem shrunk (octahedron 0.14 -> 0.07, scale 1.3/0.35)
  and seated flat on the forehead (y 0.48, z 0.44, above the brow);
  forehead halo removed entirely. Creation framing in main.js:
  dist 6.2 -> 8.2, target y 1.15 -> 1.45, create clamp 4.0-12, so
  horn tips fit with margin for every race/class.
- Evidence: `shots/verify2-creation-majin-fighter.webp`,
  `verify2-creation-human-fighter.webp`, `verify2-creation-elf-fighter.webp`,
  `verify2-majin-front.webp`, `verify2-majin-profile.webp`
  (horns inside frame with margin; gem small and flat on forehead,
  face fully visible; no protrusion in profile).
- Verdict: PASS (inspected).

Regression: `python3 dev-tools/regression.py` -> 25/25 (see run
output), zero console errors. `node --check` clean on player.js,
kaykit.js, main.js.


## Gate audit findings 1-2 (2026-12-30, kaykit.js/player.js/main.js)

### FINDING 1 — WINGS CONSTRUCTION IN WRONG FILE
- What changed: moved the feathered-wing construction (3 overlapping
  extruded/beveled feather rows per side, span ~0.62, down-and-back,
  soft white slight emissive) from player.js `featherWings()` into
  kaykit.js `addWings`, replacing the flat PlaneGeometry planes
  entirely. Deleted player.js `featherWings` and its call in
  createPlayer; deleted `userData.wingFlat` tagging. One construction,
  one path: createPlayer, rebuildPlayerMesh (job advance), and any
  future rig build all get identical feather wings from addWings.
- Evidence: `shots/gate-wings-front-stall.webp`,
  `shots/gate-wings-right-stall.webp`,
  `shots/gate-wings-jobadvance-back.webp`,
  `shots/gate-wings-jobadvance-side.webp` (after chooseJob('warrior')
  the rebuilt rig still shows feathered wings, not flat planes).
- Verdict: PASS (inspected).

### FINDING 2 — MISSING GATE EVIDENCE
- Captured all requested frames at the default gameplay camera /
  creation camera: `shots/gate-creation-majin-rogue.webp`,
  `shots/gate-creation-majin-mage.webp` (horn tips inside frame with
  margin for Rogue and Mage GLBs), wing front + right side next to a
  stall, and the job-advance wing frame above.
- Verdict: PASS (inspected).

Regression: `python3 dev-tools/regression.py` -> 25/25, zero console
errors. `node --check` clean on kaykit.js, player.js, main.js.
