# STYLE BIBLE — Celestia Luna Web Edition

Measurable rules derived from `reference/` (Luna Online / Aura Kingdom /
Blue Protocol direction — see `reference/REFERENCES.md` for sources and
legal note). **Deliberately not derived from the current game**: where a
rule disagrees with the current code, the bible wins and the code changes.

## 1. Palette (exact hex)

World (sky, terrain, water, roofs, walls):

| Surface | Hex | Rule |
|---|---|---|
| Sky top | `#2f8fe0` | saturated blue; gradient, never grey |
| Sky horizon | `#ffe9c4` | warm glow at horizon |
| Grass | `#67c054` | saturated green; UI more saturated than world |
| Plaza stone | `#e6d3ae` | warm cream |
| Sea | `#189ecb` | saturated turquoise |
| Sea deep | `#0b5f86` | deep blue-green |
| Roof A (red) | `#e4573d` | one of 5 roof colors, all saturated |
| Roof B (blue) | `#2f9dd6` | |
| Roof C (gold) | `#f2b632` | |
| Roof D (purple) | `#8e5ad8` | |
| Roof E (teal) | `#2fb59a` | |
| Wall A/B/C | `#fff6e2` / `#fae8cd` / `#f3e2cf` | cream block, no grey |
| Wood / trunk | `#8a6238` / `#7a5638` | warm brown |
| Lamp glow | `#ffe9a8` | warm additive |

Characters:

| Feature | Hex / rule |
|---|---|
| Skin | `#ffe0c2` base; flat-front lit, no facial shadow |
| Hair | saturated, ≥ head mass; creation palette must include pink, sky blue, mint, lavender, honey blonde, chocolate brown, black |
| Eyes | dark `#3a2c22`, vertical ovals, each ≈ 1/3 head width, **two** white highlights |
| Blush | pink, visible at normal camera distance |
| Mouth | small dark slit/oval, always present |
| Outfit | solid saturated block + gold trim; no gradients on cloth |

UI: chunky rounded panels, cream/green, thin dark border, colored HP
(pink/red) / MP (cyan) bars, square ability icons with colored glow.
Fog: warm haze only, never grey.

## 2. Proportions & face — SUPERSEDED by Gate 3 (§8)

> **Proportion tension, resolved:** this section originally specified
> head ≈ 45–50% (MapleStory-style). The owner-approved Gate 3 spec
> specifies **head ≈ ⅓ of total height** with the chibi read carried by
> oversized boots, short limbs, and hair mass ≥ head — which is what
> `reference/luna-online-dating-characters.jpg` actually shows
> (re-measured: head ≈ 35–38% on both visible characters). **§8 wins.**
> The 45–50% rule is retired; do not restore it. Face-feature targets in
> §2 (eyes ≈ 1/3 head width, no nose) are retained and made measurable in
> §8.3. Nameplate must stay clear of hair and hats (y ≥ 3.1 on current rig).

## 3. Cel shading

- **2–3 visible tone bands minimum, 4 preferred**, hard-edged
  (NearestFilter gradient, no smooth ramp). A curved surface (head,
  slime, roof) must show a band boundary in a normal screenshot.
- Directional sun dominates; hemisphere/ambient fill weak enough that
  bands survive. Current: hemi 0.35 / sun 2.2 / ambient 0.08 with a
  4-step [64,128,198,255] gradient — re-check in audit.
- Shadows: soft blob under feet; one 2048 shadow map.

## 4. Outlines

- Dark, near-black `#241a2e`, on **every** silhouette mesh (head, body,
  limbs, hair, monsters).
- Thickness **constant on screen**: ~3 px at normal view (2.5 px small
  parts, 3.5 px head/hair cap). Pure scale hulls are banned (balloon
  close-up). View-space-normal extrusion by pixel count is the approved
  technique; one shared material, no per-frame allocation.

## 5. Animation amplitudes (exaggerated by design; stills must differ)

| Motion | Minimum readable amplitude |
|---|---|
| Idle | body bob ≥ 0.05 units at ~2.4 rad/s; breathing scale ±5%; head look ±0.45 rad |
| Walk | limb swing ≥ ±1.0 rad (current 1.15); body bounce ≥ 0.10; lean ≥ 0.2 rad |
| Jump | squash ≤ 0.70× before takeoff; stretch ≥ 1.15× in air; landing squash; character visibly off ground (vy ≥ 9) |
| Attack | wind-up ≥ 2.4 rad behind, swing ≥ 4 rad total travel, plus weapon trail / slash arc |
| Hit | red emissive flash + squash-pop; visible in 1–2 frames |
| Slime hop | squash ±35% scale at ~9 rad/s, y peak = hopAmp×1.6 |
| NPC talk | raised-arm wave ±0.55 rad at 7 rad/s + bob; wander otherwise |

Hair/hat lag: sway ≥ 0.08 rad idle, ≥ 0.16 rad walking, lag ∝ speed.

## 6. Decoration density

- Town: props every few metres (stalls, banners, lamps, fences, trees,
  flowers, crates). An empty plaza fails the bible.
- Fields: trees/rocks/flowers at high density; horizon line + sky
  gradient, never a flat ground plane to the edge.
- Signboards carry readable text (canvas textures); fountain has
  visible water. (Audit findings on these are recorded in DEVLOG.)

## 7. Performance budget (hard)

- Pixel ratio ≤ 1.5; one shadow-casting light (2048).
- ≤ ~200 draw calls, ≤ ~25k triangles at plaza view (measured via
  `debug.info()`); outlines add one shared-material draw per mesh.
- No per-frame allocation in update loops; shared materials/geometries.

## 8. Character construction spec (Gate 3)

> **Source note — updated with the reference pack.** §8.1–8.7 originally
> derived from the owner's textual Gate 3 description plus
> `reference/luna-online-dating-characters.jpg` (the owner's first
> attached image was unavailable at that time). The owner has since
> supplied the full reference pack and three character images, persisted
> as `reference/character-mage-elf.png` (duplicated as
> `character-mage-elf-2.png` — identical file) and
> `reference/character-fighter-pair.png`. §8.8 is measured from those
> images; §8.1–8.7 are unchanged and remain the governing
> proportion/hair/face/armor-stack/accessory rules.
>
> **Hard rule:** plain primitives are **explicitly NOT acceptable for
> characters**. A final character built from a cone (hair), a sphere
> (head), and a box (body) fails Gate 3, however good the colors are.
> Characters are **shaped procedural geometry + canvas textures**:
> lathe/extruded/tapered-shaft geometry, merged strand meshes, and
> painted canvas-texture faces/armor. Primitives may remain as
> intermediate construction, never as the shipped silhouette.

### 8.1 Proportions (Gate 3 — replaces §2)

Total height `H` measured foot-bottom to crown (excl. hair tips
extending above crown by ≤ 0.12·H; staff/wings excluded).

| Measure | Target | Tolerance |
|---|---|---|
| Head height ÷ H | **0.33** | 0.30–0.36 |
| Head width ÷ head height | **1.10** | 1.05–1.15 |
| Torso (neck → hip) ÷ H | **0.22** | 0.19–0.25 |
| Leg (hip → ankle) ÷ H | **0.20** | 0.17–0.23 |
| Boot height ÷ H | **0.14** (oversized) | 0.12–0.16 — tallest single leg segment |
| Upper arm ÷ head width | **0.13** | 0.11–0.15 |
| Thigh ÷ head width | **0.24** | 0.21–0.27 |
| Shoulder width ÷ head width | **0.90** | 0.85–0.95 |
| Hair mass width ÷ head width | **≥ 1.25** | hair silhouette must exceed the head |

Chibi read comes from: head ⅓ + boots 14% of H + short limbs + hair
mass ≥ 1.25× head. Do not compensate by shrinking the head below
0.30·H (reads "normal") or growing it back to 45% (old §2, retired).

### 8.2 Hair — shaped strands, not a cone/sphere

| Rule | Value |
|---|---|
| Construction | ≥ **3 layers**: cap (shaped, ≥2 concave notches in outline), bangs, side locks / back mass. Each strand = tapered, bent mesh (e.g. extruded ribbon or lathed cone deformed), **not** a plain cone or sphere. |
| Strand count | ≥ **8 visible strands**: ≥3 bangs, ≥2 side locks, ≥3 back strands. |
| Bang tips | Bang tips land 0.35–0.50 head-heights above eye centers. |
| Highlight band | Top **30%** of hair volume, lighter cel band (mix 25% toward `#ffffff`); a distinct band boundary visible in a normal screenshot. |
| Sway | Lag **120–180 ms** behind torso; amplitude **≥ 0.08 rad** idle, **≥ 0.16 rad** walking (consistent with §5). Hair must visibly lag the body, never move rigidly with it. |

### 8.3 Face — canvas texture + shaped features

Faces are drawn on a **canvas texture** (≥ 512×512, UV-mapped on the
front of the shaped head mesh) or equivalent shaped geometry; flat
colored primitives for eyes are not acceptable. Readable at normal
camera distance (character ≈ 200 px tall on screen).

| Feature | Size / position (fraction of head) |
|---|---|
| Eyes | Height **0.34** of head height, width **0.30** of head width each (h:w ≈ 2.2:1); centers at x = **±0.22** head-width, y = **0.58** from chin (upper half). |
| Iris | Fill **55–65%** of eye height; iris color from class palette (§1); dark rim `#3a2c22`, 2 px equivalent. |
| Highlights | **Exactly 2 per eye**: large dot r = **22%** of eye width at upper-outer (x +18%, y +30% of eye); small dot r = **10%** at lower-inner. |
| Eye white | `#ffffff`, ≥ **55%** of eye area. |
| Brows | **2** thin arcs, width **0.20** head-width, above eyes by 0.06 head-height, color = hair color darkened 30%. |
| Mouth | Small arc/cat-mouth, width **0.12** head-width, depth ≤ 0.04 head-height, `#3a2c22`. Never a line > 0.15 head-width. |
| Blush | Ellipse width **0.18** head-width, height **0.07** head-height, centers at x = **±0.30** head-width, y = eye-center − 0.18 head-height, pink, opacity 0.85. |
| Nose / ears | **None for Human** (chibi rule); hair covers ears. **Exception: Elf/Majin pointed ears mandatory** (≥ 0.12 head-height, ≥ 30° outward, §8.8). |
| Min on-screen size | Eye ≥ **18 px** tall, blush ≥ **10 px** wide, mouth ≥ **8 px** wide at normal distance. If smaller, fix camera distance, not the face. |

Expression variants (welcome, not required): at least **2** swappable
face textures per character (neutral + happy / surprised) sharing the
eye/blush/mouth placement above.

### 8.4 Layered armor / outfit — layer stack

Each layer is its **own shaped mesh** with its own outline (§4);
flat color blocks joined by shared geometry fail. Canvas textures
carry trim patterns, emblems, and cloth detail (≥ 256×256 per layer).

| Layer (bottom → top) | Construction | Detail |
|---|---|---|
| 1. Boots | Oversized, shaped (lathed/deformed), height 0.14·H (§8.1) | Toe cap + sole band in contrasting trim color. |
| 2. Legs / stockings | Tapered shafts | Stripe or band texture on shin. |
| 3. Skirt / belt layer | Flared shaped mesh (≥ 6 radial segments, hem scalloped or angled, not a cylinder) | Belt band with ≥ 1 buckle/emblem; trim in contrasting color. |
| 4. Torso / chest plate | Shaped plate (lathed + beveled), not a box | Chest emblem via canvas texture; center ridge or gem ≥ 0.04·H. |
| 5. Shoulder guards | One shaped guard per shoulder, distinct silhouette | ≥ 1 spike / fin / pauldron flare each; color matches chest plate. |
| 6. Arms / sleeves | Tapered shafts + cuff rings | Cuffs in trim color, width ≥ 0.05·H. |
| 7. Head / hair / face | §8.2 + §8.3 | — |

Trim rule: **≥ 2 contrasting colors** across the stack. A single-tone
character fails. Every layer edge carries the §4 outline; no layer
may z-fight or clip through the one below it at any pose in §5.

### 8.5 Iconic accessories per class / job

Silhouette must read from **far camera** (character ≈ 80 px tall):
accessory feature must be ≥ 12 px on screen at that distance.
All accessories are shaped meshes, outlined, canvas texture where noted.

| Class / job | Accessory | Measurable spec |
|---|---|---|
| **Mage** (all jobs) | Oversized staff + glowing crystal | Staff length **≥ 1.4·H**; head crystal ≥ 0.10·H, emissive/glowing, one hand; crystal color = class color (§1). Staff shaft shaped/tapered, not a plain cylinder. |
| **Mage / healer jobs** | Small white wings | ≥ **2** wings, white, feathered silhouette (≥ 3 feather notches per wing), span ≥ 0.9·H, back-mounted. (Matches `luna-online-dating-characters.jpg`: winged fighter + staff mage.) |
| **Fighter** | Sword + shield | Sword blade ≥ 0.9·H, shaped (pointed tip, guard); shield ≥ 0.35·H tall, emblem via canvas texture, off-hand arm. |
| **Fighter / vanguard jobs** | Shoulder spikes / larger pauldron | Guard spike height ≥ 0.06·H. |
| **Rogue** | Dagger + hood / twin daggers | Dagger blade ≥ 0.5·H; hood or hair with ≥ 1 extra side-lock layer. |
| **All classes** | Job-specific trim | ≥ 1 accessory or trim element differing between jobs of the same class, readable at 80 px. |

### 8.6 NPCs and monsters — same treatment, lower detail

No character in the game may remain a plain primitive stack. NPCs and
monsters use shaped geometry + canvas textures at reduced counts:

| Rule | NPC | Monster (e.g. slime) |
|---|---|---|
| Head ÷ H | 0.30–0.36 | n/a — squash form per §5 |
| Hair strands | ≥ **6** | n/a |
| Face | Canvas texture, §8.3 sizes (eyes/blush/mouth; brows optional) | ≥ 2 eyes + mouth on canvas texture or shaped features |
| Outfit layers | ≥ **3** distinct layers (§8.4 stack, simplified) | Body + ≥ 1 feature layer (horns, fins, shell) |
| Accessory | ≥ 1 class/profession marker (hat, tool, apron) | ≥ 1 silhouette-defining feature |
| Outline | §4, every layer | §4 on body |

### 8.7 Pass criterion — silhouette, not identical detail

Gate 3 passes by **silhouette similarity**, judged side-by-side
screenshots against `reference/character-mage-elf.png` (Mage/Elf) and
`reference/character-fighter-pair.png` (Fighter): **front + three-quarter
view**, character at normal camera distance. Required matches:

1. Head ≈ ⅓ of total height; boots visibly oversized (boot ≈ torso length).
2. Hair mass wider than head, with bangs + side locks, visible highlight band.
3. Eyes large with 2 highlights each; blush visible; layered armor with ≥ 2 contrasting trim colors.
4. Class accessory reads at far camera (staff crystal / sword+shield / wings) and the class armor family (§8.8) reads at 80 px by silhouette alone.
5. No plain cone/sphere/box silhouette anywhere in the character.

Exact feature-for-feature copying is **not** required and is forbidden
(no copied designs, names, or assets — see `reference/REFERENCES.md`).
Detail may differ; the silhouette must not.

### 8.8 Class armor families & silhouettes (reference pack)

> Sources: owner's reference pack (celestialuna.com beginners guide,
> celestia-luna.fandom.com/wiki/Classes, lunaonline.fandom.com/wiki/Robe_Armor_Sets,
> athensgamers-luna item sets) + the three attached character images now
> persisted as `reference/character-mage-elf.png`,
> `reference/character-mage-elf-2.png` (identical file — same image,
> copied twice per owner instruction), and
> `reference/character-fighter-pair.png`. The §8.1–8.7 measurable
> rules still govern proportions/hair/face/armor-stack/accessories;
> this section fixes **which** layer-1..7 materials, headwear,
> accessories, and silhouette read belongs to **which class**. All
> three classes must be distinguishable by silhouette alone at
> 80 px height (no color needed).

#### Races (faithful core)

| Race | Visual / trait rule |
|---|---|
| Human | Balanced; +crit trait. No distinguishing marker required. Default race. |
| Elf | Nimble; +dodge trait. **Pointed ears mandatory**: each ear ≥ 0.12 head-height long, angled outward ≥ 30° from head, visible in front view (see `character-mage-elf.png`: ears visible beside cheek/hair). Ears are shaped meshes, outlined, skin-colored. |
| Majin | Dark-elf-like; dual-wield; demon weapons; leather armor; move-speed trait. **Optional** in the web slice — build only if Fighter/Rogue/Mage ship first. If built: dark skin tones (`#C98A6B` base), pointed ears (as Elf), leather (not plate) armor. |

#### Fighter = HEAVY armor

| Element | Measurable rule |
|---|---|
| Chest | Plate chest (§8.4 layer 4) in **brown/tan** base (`#B08954` / `#8A6238`) — the `character-fighter-pair.png` fighter reads tan/brown plate, not bright steel. |
| Pauldrons | **Big** pauldrons: width ≥ 0.22 head-width each, ≥ 1 spike/fin (≥ 0.06·H, §8.5). |
| Gauntlets | Oversized hand/glove: hand width ≥ **0.20 head-width** (≥ 2× a normal hand), plated fingers. Raised gauntlet in idle/attack pose reads from far camera. |
| Boots | Plate boots, height 0.14·H (§8.1). |
| Headwear | Helmet **or** circlet; hair visible at front (§8.2). |
| Cape | **Default, not an equip option**: cape present in every Fighter render, length ≥ 0.55·H, color **red** (`#C0392B`) contrasting the tan base, hanging from shoulders, sway ≥ 0.06 rad idle. |
| Weapons | 1H/2H sword, mace, axe, shield, gun. Sword/shield sizes per §8.5. |
| Jobs | **Guard** (shield/protect) or **Warrior** (two-handed). Job must change silhouette: Guard = shield + 1H; Warrior = 2H weapon, no shield. |
| Expression | Open-mouth shout / determined (see §8.8 expression rule). |

#### Rogue = LIGHT / leather

| Element | Measurable rule |
|---|---|
| Chest | Fitted leather chest (layer 4), **dark blue/purple** (`#3B4A8F` / `#5B4A8F`); silver hair option (`#E8E8F0`) permitted. |
| Arms | Arm guards (layer 6) + **belt pouches** (layer 3): ≥ 2 pouches on belt, each ≥ 0.04·H. |
| Legs | Long boots (height ≥ 0.16·H — longest boot of any class). |
| Headwear | **Hood or headband** (default one of the two; hood frames face, headband across forehead), or scarf/cloak. |
| Weapons | Bow (oversized, length ≥ 1.2·H) or dual daggers (≥ 0.5·H each, §8.5), or dagger + shield. |
| Jobs | **Voyager** (bow) or **Ruffian** (dagger). Job must change silhouette: bow held = Voyager; dual daggers = Ruffian. |
| Silhouette | Agile: narrow shoulders (≤ 0.85 head-width), lean torso, no cape. |

> **Naming discrepancy — FLAG, do not fix here:** the current game uses
> Rogue → Voyager / **Archer** (original build spec). The official tree
> says **Voyager / Ruffian**. This bible now specifies Voyager/Ruffian
> and the Voyager (bow) / Ruffian (dagger) silhouette split. Changing
> game code (class names, job data) is a separate owner decision — the
> bible does not authorize it.

#### Mage = ROBES

| Element | Measurable rule |
|---|---|
| Robe | Flowing robe, **wide sleeves**: sleeve opening width ≥ 0.35 head-width (≥ 2× Fighter sleeve), hem to ankle (robe covers legs; no separate leg layer visible). Warm **cream/orange** base (`#F2D5A0` / `#E8934A`) — `character-mage-elf.png` reads cream/orange, not blue/purple. |
| Sash / belt | Sash or belt (layer 3) in contrasting trim color, width ≥ 0.05·H. |
| Headwear | Circlet / turban / hat (default one). Ponytail option: hair mass includes ≥ 1 ponytail strand (≥ 0.6 head-height) tied with a band (green in reference, any contrasting color). |
| Weapon | Staff with glowing orb/crystal (length ≥ 1.4·H, orb ≥ 0.10·H, §8.5) **or** wand + shield. Staff orb color from class palette (blue orb in reference). |
| Hands | Glowing magic: ≥ 1 hand with additive glow (pink/purple `#FF7BD5` / `#B57BFF` in reference) when casting. |
| Jobs | **Cleric** (support/heal) or **Wizard** (offense). Job must change silhouette: Cleric = white wings (§8.5) or staff + shield; Wizard = staff + robe trim in accent color. |
| Iconic extras | Small white wings (§8.5, span ≥ 0.9·H); **heart effects above head** (≥ 2 floating hearts, pink, ≥ 0.04·H) when idle/healing. |

#### Cross-class visual rules (all classes)

- **Oversized hands/weapons/gauntlets**: hands ≥ 0.18 head-width wide in every class (Fighter ≥ 0.20, §8.8); weapons oversized per §8.5 / §8.8.
- **Hair**: large volume (≥ 1.25× head width, §8.1), layered bangs + side locks, ponytail option, highlight band (§8.2), saturated color (blonde/brown/red/silver).
- **Face**: §8.3 sizes; iris color per class/race; brows present. **Expression variants required**: at least 3 swappable face textures per character — open-mouth shout, determined, closed-eye smile (neutral allowed as a 4th). `character-fighter-pair.png` shows the open-mouth shout; `character-mage-elf.png` shows closed-eye smile.
- **Trim contrasts base**: ≥ 2 contrasting colors across the armor stack (§8.4); Fighter = red trim/cape on tan base, Rogue = silver trim on dark-blue/purple, Mage = dark trim on cream/orange.
- **Palette**: saturated warm overall; no washed-out pastel (see §10).
- **UI**: glossy blue panels with colorful skill icons (Luna UI direction; §1 UI hexes still govern — no new hex set introduced here).

### 8.9 Fighter proportions — measured (H = 2.2 units, 3 head-units)

> Playtest gate: layers/props on wrong base proportions and misaligned
> face planes failed. This section is the **build-to spec** for the
> Human Fighter rebuild; §8.1/§8.4/§8.8 values that conflict lose here
> for the Fighter only. All values in multiples of total height H.
> Code must place meshes at these y-centers (feet at y=0, crown ≈ H).

| Part | Spec |
|---|---|
| Total height | **3 head-units**; H = 2.2 world units. Head = 1 unit, torso = 1 unit, legs+boots = 1 unit. |
| Head | Sphere r = 0.35·H (0.77), **center y = 2.5·H = 1.83**. Diameter ≈ 0.7·H. |
| Torso | Chest plate width 0.4·H (0.88), height 0.5·H (1.10), **center y ≈ 1.3·H = 1.01**. Waist narrower: 0.3·H (0.66) at belt. No egg: separate chest + waist meshes. |
| Legs | 2 cylinders/boxes, Ø 0.15·H (0.33), len 0.4·H (0.88), **y ≈ 0.5·H = 1.10**, x = ±0.10·H (0.22). **Visible front/side/camera** — skirt must be split plates, never a cone. |
| Boots | Oversized 0.2·H wide (0.44), 0.25·H tall (0.55), bottom of legs, **y ≈ 0.1·H**. Visible. |
| Face | Canvas decal **on** head surface (plane at z = r·0.99, curved by the head, never floating behind/in front). Eyes at **y ≈ 2.5·H (head center)**, spaced 0.15·H (0.33) apart. |
| Hair | Bangs: 3 strands **above** eyes, y ≈ 2.6·H (1.96). Side locks: 2 strands at x = ±0.3·H (0.66... clamped to head surface). Back volume: sphere/lathe behind head, r ≈ 0.4·H. Highlight band across top. Not a helmet/cone/sphere covering the face. |
| Armor | Each layer its own mesh + §4 outline: chest plate front+back, 2 pauldrons 0.25·H (0.55) wide, gauntlets 0.2·H (0.44), belt at y ≈ 1.0·H (0.92), **skirt-armor: 4–6 separate trapezoid plates from belt, NOT a cone**, greaves on legs, oversized boots. Trim red/silver on tan base. |
| Cape | **2–3 cloth planes** (PlaneGeometry/thin boxes), 0.5·H wide × 0.6·H tall, shoulders y ≈ 1.5·H (1.15), swaying. Never a solid cone; never hides legs/walk. |
| Weapons | Sword ~1.2·H (2.64) long, right hand; shield 0.5·H (1.10) diameter, shaped (not flat circle), canvas emblem, left hand. |
| Wings | Omitted unless curved/feathered — Fighter uses cape only. |
| Outfit color | Player `outfitColor` must visibly tint armor/cloth (≥ 0.5 mix). Hair color visibly applied. |

#### Lore / towns (flavor only)

World name **"Blue Land"**. Towns: **Alker Harbor** (harbor town, job trainers), **Nera Castle**, **Zakandia Outpost**, **Gate of Alker** (slime/fungus/turtle mobs). Job change compressed to **level 5** in the web slice (official jobs: Guard/Warrior, Voyager/Ruffian, Cleric/Wizard). **Do not rename existing NPCs** to match this lore without a separate owner decision.
