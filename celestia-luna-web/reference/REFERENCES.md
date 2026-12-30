# Reference — STYLE DIRECTION ONLY

> **Legal / scope note:** These images are screenshots of third-party games (Luna Online, Aura Kingdom). They are
> **not** game assets, artwork, names, or code for Celestia Luna. Use them only to calibrate *measurable style
> direction* — palette saturation, head:body ratio, lighting bands, UI chrome. Every Celestia Luna asset must
> remain original and procedural (Three.js primitives). Do not copy character designs, palettes verbatim,
> logos, names, or screenshots into the game.

Local copies downloaded 2026-12-28 (network was available):

| File | Game | Source |
|---|---|---|
| `Luna-online-screenshot-game.jpg` (1920×1080) | Luna Online — field combat | https://mmohuts.com/review/luna-online?nggpage=2 |
| `luna-online-dating-characters.jpg` (900×675) | Luna Online — characters / social | https://mmos.com/review/luna-online |
| `Aura-Kingdom-001.jpg` (1920×1080) | Aura Kingdom — field | https://mmos.com/review/aura-kingdom |
| `ss_65b349fb2ee895601b28cbbe62c7e8e057db44eb.1920x1080.jpg` | Aura Kingdom — Steam capsule shot | https://cdn.akamai.steamstatic.com/steam/apps/268420/ss_65b349fb2ee895601b28cbbe62c7e8e057db44eb.1920x1080.jpg (via https://ensigame.com/games/aura-kingdom) |

**Owner-supplied reference pack (2026-12-28, Gate 3 §8.8 source):**

| File | Content | Notes |
|---|---|---|
| `character-mage-elf.png` (233×205 PNG) | Blonde elf mage, ponytail, blue-orb staff, cream/orange robe, pointed ears, closed-eye smile, glowing pink/purple hand magic | Primary Mage/Elf target. |
| `character-mage-elf-2.png` (233×205 PNG) | **Byte-identical duplicate** of `character-mage-elf.png` (same md5) — copied per owner instruction (IMG1 = IMG2). | Keep both files; do not treat as two sources. |
| `character-fighter-pair.png` (232×216 PNG) | Black-haired fighter, tan/brown plate, red cape, oversized raised gauntlet, open-mouth shout; red-haired companion with sword, red outfit, blue eyes | Primary Fighter target. |

Additional sources consulted (no local copy — see notes):

- Luna Online screenshots gallery: https://www.mmorpg.com/luna-online/screens
- Luna Online review / party UI: https://mmohuts.com/review/luna-online
- Luna Online Asia — Alker Harbor Town (harbor-town naming/context only): https://www.lunaonline.io/guides/10
- Aura Kingdom review: https://mmos.com/review/aura-kingdom ; MMOHuts: https://mmohuts.com/review/aura-kingdom
- Blue Protocol (toono-shader cel look, trading-city start): https://www.4gamer.net/games/467/G046741/20230711008 , https://dengekionline.com/articles/8403
- MapleStory-style chibi proportions (general, well-known): https://www.maplestory.com (style direction only)

**Owner reference pack — class / armor sources (STYLE_BIBLE §8.8):**

- Celestia Luna beginners guide: https://celestialuna.com — class/job overview, Blue Land towns (Alker Harbor, Nera Castle, Zakandia Outpost, Gate of Alker).
- Classes: https://celestia-luna.fandom.com/wiki/Classes — Fighter/Rogue/Mage, Guard/Warrior, Voyager/Ruffian, Cleric/Wizard, races Human/Elf/Majin.
- Robe armor sets: https://lunaonline.fandom.com/wiki/Robe_Armor_Sets — Mage robe family (wide sleeves, sash, circlet/hat).
- Item sets: https://athensgamers-luna.com (athensgamers-luna item sets) — heavy plate, leather, and robe set silhouettes.

---

## R1 — Luna Online, field combat (`Luna-online-screenshot-game.jpg`)

**What to steal (direction only):** chunky chibi bodies; green UI chrome; saturated magic FX.

- **Proportions:** heads are ~35–40% of total character height (field view, small figures);
  short legs, wide torsos in oversized costumes. Faces are small ovals; eyes read as dark
  vertical ovals even at field distance. See R2 for the re-measured 35–38% Gate 3 target.
- **Palette impressions:** flat, *saturated* green UI (party frames, minimap, hotbar) against a
  muted olive-green ground — the UI is far more saturated than the world. Hair: pastel pink,
  blonde, black, red-brown. Skin: pale peach, little shading. Costumes: bright solid blocks
  (blue, red, white) with gold trim.
- **Lighting:** baked/flat — characters have almost no cast shadow, but effects (yellow/blue
  starbursts, glowing arcs) are high-contrast and additive. Ground is flat texture, no sky
  gradient visible in top-down view. **Lesson for us:** saturation and FX contrast carry the
  "anime" feel; flat ground alone does not.
- **UI:** chunky rounded-corner green panels, thin dark border, white/black text, square
  ability icons with colored glow borders. Party list: portrait thumbnail + pink HP / cyan MP bars.
  Minimap: green square, rounded corners, white border.
- **Density:** many small props scattered (stones, grass tufts) but the field itself is
  intentionally empty green — the *town* references (R2) are what carry density.

## R2 — Luna Online, characters / social (`luna-online-dating-characters.jpg`)

- **Proportions (re-measured 2026-12-28 for Gate 3):** head ≈ **35–38%** of total height on both
  visible characters — *not* 45–50%. The chibi read comes from short torso/legs, oversized
  boots (boot ≈ torso length), wide shoulders, and hair mass larger than the head itself
  (twins/drills, long flowing locks). Faces: huge eyes (each eye ≈ 1/3 head width), double
  highlight dots, pink blush, small mouth. This is the source of STYLE_BIBLE §8.1's head ≈ ⅓ rule.
- **Armor / accessories (Gate 3 evidence):** left character = winged fighter (white feathered
  back wings, red chest plate + shoulder guards, sword + shield, oversized red boots); right
  character = mage (oversized staff with glowing blue crystal, red dress + belt, short legs,
  oversized boots). Layered plates, shoulder guards, skirt/belt, and contrasting trim are all
  visible at normal distance — the §8.4–8.5 layer stack and class map derive from this shot.
- **Palette:** pastel-but-saturated hair palette (pink, sky blue, mint, lavender, honey blonde,
  chocolate brown, black); skin `#FFDDB8`-ish pale peach; costumes white/pastel with ribbon and
  frill accents.
- **Lighting:** soft diffuse with a bright rim on hair; faces are lit flat-front (no facial
  shadow) — the cel look comes from *color blocking*, not shading.
- **UI / presentation:** characters posed on a clean bright background — the game's
  character-creator / social framing. Teaches: character readability at close range depends on
  face features + hair silhouette, not body detail.

## R3 — Aura Kingdom field (`Aura-Kingdom-001.jpg`)

- **Proportions:** similar chibi range (head ≈ 40–45%), but *taller* than Luna: longer hair,
  more visible legs, slimmer torsos. Eyes are large anime ovals with 2–3 highlights.
- **Palette:** high-saturation sky-blue / sunset-orange gradients; lush green field with
  yellow-green accent grass; characters in vivid costumes (crimson, azure, gold).
- **Lighting:** strong directional sun + warm hemisphere; visible cel bands on skin/hair
  (bright / mid / shadow step). Shadows are soft blobs under feet.
- **Town / world:** fields dotted with trees, rocks, flowers at high density; a distinct
  horizon line with sky gradient — the opposite of a flat ground plane.

## R4 — Aura Kingdom Steam shot (`ss_65b349fb…jpg`)

- **Lighting / palette:** golden-hour saturated palette; sky gradient from pale cyan top to
  warm peach horizon; water/grass reflections in saturated turquoise/green. This is the
  *sky/ambient* reference: horizon must glow, not grey.
- **Characters:** back-3/4 view, hair volume dominant, idle sway visible in hair strands.
- **UI:** minimal in this shot — but note the absence of grey fog: atmosphere is *warm haze*,
  not desaturated grey.

## R5 — Blue Protocol (web only)

- Toon/cel-shader look: hard-edged shadow bands on skin and clothes, dark outline on
  silhouettes, saturated sky gradient, trading-city start (Asteliese) with dense stalls,
  banners, and varied houses. Confirms: cel bands + outline + dense harbor town = the target
  cluster. (No screenshot saved; descriptive only.)

## R6 — MapleStory-ish chibi (general knowledge, no asset)

- Head ≈ 50% of total height; faces are mostly *eyes + blush + mouth* with no nose/ears;
  simple 2-tone hair with big silhouette shapes. Confirms the upper bound for chibi ratio.

## R7 — Owner reference pack: Mage/Elf (`character-mage-elf.png`, duplicate `character-mage-elf-2.png`)

- **Proportions:** head ≈ ⅓ total height; short torso/legs; oversized boots (hidden under robe hem — robe covers legs).
- **Hair:** blonde, large volume, layered bangs + side locks, **ponytail** tied with a green band; highlight band visible on top strands.
- **Face:** closed-eye smile (expression variant), small mouth, blush; pointed **elf ears** visible beside the hair.
- **Outfit:** warm cream/orange **robe** with wide sleeves, sash/belt, circlet/hat (none shown — ponytail instead); staff with large **blue glowing orb**, oversized hand.
- **Magic:** pink/purple glow in the open hand; heart effects above the head in related shots (see §8.8 Mage).

## R8 — Owner reference pack: Fighter pair (`character-fighter-pair.png`)

- **Proportions:** head ≈ ⅓ total height; short torso/legs; **oversized gauntlet** raised (hand ≈ 2× normal), oversized boots.
- **Hair:** black, layered bangs + side locks (fighter); red, long flowing hair (companion).
- **Face:** **open-mouth shout** (fighter), blue eyes, brows, blush; companion: red eyes, small smile.
- **Outfit:** tan/brown **plate chest** + shoulder guards, **red cape** (fighter); red outfit + sword (companion). Trim contrasts base (red/silver).
- **Palette:** saturated warm; UI in related shots is glossy blue panels with colorful skill icons.

---

## What the references collectively say (and the current game does NOT)

1. **Saturation is the signal.** UI and hair are *more* saturated than the world. A washed-out
   pastel game reads as "flat", not "anime".
2. **Head ≈ 35% (⅓) of height** (Gate 3, §8.1 — re-measured from R2), hair mass ≥ head,
   oversized boots carry the chibi read, eyes ≈ 1/3 head width with double highlights.
3. **Cel bands + dark outline**, not smooth PBR-ish gradients. Directional light dominates;
   hemisphere fill is weak so bands read.
4. **Sky is a gradient with a glowing horizon**; fog (if any) is warm, never grey.
5. **Towns are dense**: banners, stalls, varied houses, props every few meters. Empty plaza =
   wrong, from every angle.
6. **UI is chunky green/cream panels** with rounded corners, dark borders, colored HP/MP bars.
