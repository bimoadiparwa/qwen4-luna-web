# Celestia Luna — Retroactive Plan

> Written after the game was already built and verified playable. This
> document describes reality as found in the code, not the architecture or
> ambitions that were wished for. If reality disagrees with this plan, the
> plan is wrong — append a dated note (see §6) instead of silently drifting.

Date written: 2026-12-28. No build step: ES modules served statically
(`python3 -m http.server` from this folder), Three.js 0.169.0 via CDN
import map in `index.html`.

## 1. Current architecture (as it actually is)

There is one composition root, `src/main.js` (~584 lines). It creates the
renderer/scene/camera, owns the `game` object, wires every subsystem, runs
the requestAnimationFrame loop, handles all input, and exposes
`window.__game` + `window.__game.debug` for headless playtests. Subsystems
are factory functions returning plain objects; they communicate through
**callbacks and direct property access on the shared `game` object**, not
events or a bus. There is no state store, no router, no test framework in
the game code itself.

### Modules

| Module | Owns | Communicates via |
|---|---|---|
| `main.js` | Renderer/scene/camera; `game` object; mode state machine (`title` → `create` → `play`); WASD/orbit-drag/wheel input and click raycasting; `saveNow`/`beginPlay`/`teardownPlay` lifecycle; combat callbacks (`onMobKilled`, `onMobAttack`, `onLevelGained`); job choice; shop (`buyItem`); boss timer (first giant slime ~120 s, then every 150 s). | Calls every factory; mutates/reads `game.player`, `game.npcs`, `game.monsters`, `game.quests`, `game.ui`, `game.fx`, `game.audio`, `game.world`, `game.settings`. |
| `world.js` | Procedural harbor town: terrain, sea/dock, houses, trees, lamps, fences, quest board, lighting, sky/clouds, water animation, birds, petals, sparkles. Owns the collider list and `isWalkable(x, z)` (circle/rect colliders + sea/dock rule), `resolveCamera()` (occluder ray → distance multiplier), `spawnZones`, minimap data. | `createWorld(scene)` → object with `{group, colliders, addCollider, isWalkable, update, setShadows, resolveCamera, spawnZones, ...}`. NPCs/monsters register their colliders through `world.addCollider`. |
| `player.js` | `RACES`/`CLASSES`/`JOB_BONUS`/`JOB_NAMES`, `computeStats`, `expForLevel`, `buildChibi` (procedural chibi rig: body/head/hair/limbs/weapon, toon materials + outlines), `makeNameplate`, `animateRig(parts, o)`, and `createPlayer(game, save)` (movement with axis-separated `isWalkable` checks, jump, `takeDamage`, `addExp`, `addGold`, `recalcStats`, `respawn`). | Exported constants/functions imported by `ui.js`/`npc.js`/`main.js`; player instance lives on `game.player`. |
| `npc.js` | `NPC_DEFS` (5 named NPCs with fixed positions/looks), `createNpcs(game, world)` (builds each from `player.buildChibi`, adds nameplate + `!` quest marker, wandering route, soft collider), `hasMarker(npcId, game)`, `getDialog(npcId, game)` (quest/level/shop-driven dialog trees). | Dialog buttons carry `{action, data}` consumed by `main.handleDialogAction` (`accept`/`complete`/`buy`/`openjob`/`close`). |
| `monsters.js` | `MOB_TYPES` (slime, boar, boss giant slime), slime/boar builders, `createMonsters(game, world)`: wander → aggro → chase → attack state machine, boar wind-up dash charge, HP bars + name plaques, squash death, respawn timers. | Kill/attack via callbacks set on `game` (`game.onMobKilled`, `game.onMobAttack`) — see main.js. Player position read from `game.player`. |
| `combat.js` | `SKILL_DEFS`, `CLASS_SLOTS`, `JOB_SKILL`; `createCombat(game)`: basic attack, skills 1–5, projectiles, cooldowns/MP, crits, floating damage numbers, mark/stun debuffs. | `game.combat.cast(i)` from UI hotbar clicks / key handlers; `game.combat.basicAttack(mob)` from main.js click handler. |
| `quests.js` | `QUESTS` (the 3-link chain q1→q2→q3), `createQuests(game)`: `stage` (0–4), `kills`, `chainDone`; `accept`/`complete`/`giveReward`/`onMobKilled` (counts slimes only when stage 2), `restore(save)`, tracker refresh. | Calls `game.ui.*`, `game.audio.play`, `game.player.addGold/addExp`, `game.saveNow()`, `game.onLevelGained`. No DOM of its own. |
| `ui.js` | All DOM: title/create screens, HUD bars, hotbar + cooldown overlays, canvas minimap, chat, toasts, NPC dialog, quest tracker, job modal, settings modal, shop wiring. `createUI(game)`; `create` form state (`race`, `className`, `hair`, `outfit`, `name`) with `setOnChange` callback to main's 3D preview. | Reads/writes through `game` (`game.startNew`, `game.startCreate`, `game.continueGame`, `game.combat.cast`, `game.chooseJob`, `game.drinkPotion`, `game.handleDialogAction`, `game.applySettings`, `game.saveNow`). |
| `save.js` | One localStorage slot (`celestia-luna-web:save`, `SAVE_VERSION = 1`): `loadSave` (with `migrate` default-filling, rejects newer versions), `writeSave`, `clearSave`, `snapshot(game)`. | Pure functions; called only from `main.js`. No game-state knowledge beyond field names. |
| `fx.js` | Transient effects: particle bursts, slash arcs, rings, dash trails, level-up pillar. Shared geometries/materials cached at module level. | `createFX(game)`; `game.fx.burst/levelUp/...` called from main/combat. |
| `audio.js` | WebAudio synth: oscillator SFX (`tone`/`noise`) + pentatonic arpeggio music loop. Lazily creates `AudioContext` on first sound; gated by `game.settings.sound`/`music`. | `createAudio(game)`; `game.audio.play(name)` / `setMusic(bool)`. |
| `toon.js` | Shared cel-shading helpers: 4-step `DataTexture` gradient for `MeshToonMaterial`, `toonMat()`, and pixel-constant inverted-hull outlines (`addOutline`, BackSide shell displaced along view-space normal, one shared `ShaderMaterial`; `syncOutlineViewport` keeps uniforms in sync). | Imported by `player.js`, `monsters.js`, `world.js`; `main.js` calls `syncOutlineViewport` on boot/resize. |

### Things that are NOT in the code (found by reading, not assumed)

- No F-key talk prompt: `main.js` key handling covers WASD/arrows, Enter
  (chat), Space (jump), hotkeys 1–5, Q/E potions. NPC talk is click-only
  (raycast, ≤7 units). An F-key prompt is a remaining-scope feature, not
  existing behavior.
- Collision is axis-separated sliding in `player.js` (move X if walkable,
  else zero X velocity; same for Z) — "slide" is already the mechanism,
  though it has not been playtest-verified for quality.
- Camera roof-clipping is already mitigated: `world.resolveCamera` pulls
  the orbit camera in when an occluder (house/tree/well) lies between
  camera and player. Whether it suffices at all angles is a visual gate.
- Outlines and toon shading already exist (`toon.js`) and are used by
  characters, mobs, and most world props — the "flat" look is a matter of
  degree/consistency, not a greenfield addition.

## 2. Verified-working list — regression gates

These were established by independent playtests and are **gates for all
future work**: any change that breaks one is a regression, no exceptions.
Automated coverage is in `dev-tools/regression.py` (run it before and
after every change; see §5).

| Gate | Status | Harness check |
|---|---|---|
| Full 3-quest chain completes end-to-end (Rhea accept q1 → Miran complete q1 → 5 slimes → Miran complete q2 → Rhea complete q3) | ✅ verified | quest-chain checks |
| Level-5 job advancement works (Fighter → Warrior, skill on key 5) | ✅ verified | job-advancement checks |
| Combat works (basic attack, skills, damage numbers, death/respawn) | ✅ verified | kill→EXP/gold plumbing via `debug.killAllSlimes()` (hit feel is manual — see §5) |
| Save / Continue restores exactly (character, level, gold, quest state, job, position) | ✅ verified | save/Continue checks |
| Zero console errors during load and play | ✅ verified | zero-console-errors check |

Current harness baseline (2026-12-28): **21/21 passed** on the unmodified
game. See `dev-tools/regression-report.txt` for the per-check detail.

## 3. Remaining scope and explicit exclusions

### In scope for this iteration (visual gates + small functional fixes)

Visual:
- Outlines: consistency/visibility audit across characters, mobs, and
  world props; uniform on-screen thickness.
- Cel shading: confirm 4-step bands read on curved surfaces; fix any
  material left on `MeshStandardMaterial` that should be `toonMat`.
- Chibi faces/hair: faces and hair shapes must read in close-up captures.
- Animation readability: idle/walk/attack amplitude must be readable in
  frame sequences, not only in live motion.
- Town density: plaza/dock prop density and dressing, without breaking
  collision or the camera.
- Particle sprites: confirm `fx.js` bursts read at gameplay distance.

Small functional fixes:
- Camera clamp/zoom: verify `resolveCamera` + wheel clamp (create
  2.6–8, play 5–28) at roof-adjacent angles; fix clipping if found.
- Collision slide: verify axis-separated sliding feels correct at corners.
- F-key talk prompt: add proximity prompt + F to talk (currently
  click-only; do not remove click-to-talk).
- Monster HP bars: confirm visible/readable above mobs at normal zoom.
- Harbor route difficulty: tune north-fields / dock route pacing only
  (no new content).
- Music: verify loop plays in play mode and respects the Music setting.

### Explicitly out of scope

- No gameplay redesign. No new quests, NPCs, systems, classes, or jobs.
- No save schema changes: `SAVE_VERSION` stays 1; `save.js` defaults
  must remain backward compatible with existing saves.
- No build step, bundler, framework, or new runtime dependencies.
- No `STYLE_BIBLE.md`, `reference/`, or `DEVLOG.md` work (another worker
  owns those).

## 4. Top risks for the visual work — and early detection

| Risk | Early-detection method (run before finishing any visual change) |
|---|---|
| **Performance with outlines/decoration** — every outlined mesh is a second draw call; added props add geometry, shadows, and per-frame CPU (water/banners/petals already animate per frame). | `window.__game.debug.info()` before/after: record draw calls + triangles. Gate: draw calls must not grow by more than ~10% over the 2026-12-28 baseline (201 calls / 24,306 tris at 1280×720). Also watch `game.debug.state()` fps subjectively in SwiftShader; any frame-rate drop in the harness run must be investigated, not waved through. |
| **Animation amplitude too subtle** — a rig change can look fine live but invisible in screenshots. | Capture ≥4 frames per motion at fixed `debug.setCam` (idle, walk, attack) and diff them; if consecutive frames are visually identical, amplitude is too low. Use `capture.py`-style frame sequences, not single stills. |
| **Camera collision / roof clipping** — new props or taller houses break the occluder ray in `resolveCamera`. | Fixed camera sweep: `debug.setCam(theta, phi, dist)` over 8 azimuths × 2 elevations with the player at plaza center and at the dock; screenshot each; any roof occluding the player = fail. Verify `resolveCamera` returns < 1 exactly when a house is in the ray. |
| **Save compatibility** — visual rebuilds (`rebuildPlayerMesh`) or stat changes silently drop fields. | `dev-tools/regression.py` save/Continue gate must stay green, and a pre-change save (exported from `localStorage`) must still load after the change via Continue. `SAVE_VERSION` stays 1; `migrate()` default-fill must not be weakened. |

## 5. Verification plan (written before building)

Screenshot spots (fixed `debug.setCam` where possible, 1280×720):

1. Town plaza — establishing shot, player at spawn, all 5 NPCs in frame.
2. Character close-up — idle, then walking (≥4 frames per motion).
3. NPC conversation — dialog open with Rhea, quest marker visible.
4. Combat with slime — slime in attack range, HP bar visible, damage number.
5. Harbor/dock — Marina, dock planks, sea, boat.

Frame-capture method: ≥4 frames per motion (idle loop, walk cycle, attack),
captured ~0.25 s apart at a fixed camera; compare consecutive frames for
visible change (see §4, animation risk).

Headless playtest path (exact steps):

```sh
cd celestia-luna-web
python3 dev-tools/regression.py   # starts its own http.server on a free port
```

The harness drives a real Chromium (SwiftShader WebGL) through the UI:
New Game → Fighter → Set Sail → WASD move → Rhea/Miran dialog flow →
`debug.killAllSlimes()` → job advancement via `debug.giveExp()` →
save → reload → Continue → exact-state assertion. It writes
`dev-tools/regression-report.txt` and exits non-zero on any failure.

**Automated vs manual.** Automated: title/creation/play entry, movement,
quest chain, job advancement, save/Continue restore, zero console errors,
render-info snapshot. Manual (not asserted headlessly): genuine
combat feel (walk-up click attack range, skill cooldowns/MP, boar charge
telegraph), visual quality (outlines, cel bands, faces/hair, density,
particles, music), camera clipping by eye, and the new F-key prompt.

## 6. Dated notes

Append here whenever reality disagrees with this plan. Do not edit earlier
sections to hide the drift — add a note.

- 2026-12-28 — Plan written retroactively against the verified-playable
  state. Baseline harness run: 21/21 passed. Outlines/cel shading already
  exist in `toon.js`; no F-key handler exists yet (click-only talk).
