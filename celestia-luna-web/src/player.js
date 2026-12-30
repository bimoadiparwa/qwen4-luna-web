// player.js — chibi character construction (shared with NPC/preview),
// stats/progression, camera-relative movement, jump, and the nameplate.

import * as THREE from 'three';
import { toonMat, addOutline, toonGradient, mergeStaticChildren } from './toon.js';
import { createKayKitRig, basicClip, clipForSkill } from './kaykit.js';

export const RACES = {
  human: { label: 'Human', critBonus: 5, dodgeBonus: 0, speedBonus: 0, blurb: '+5% crit' },
  elf: { label: 'Elf', critBonus: 0, dodgeBonus: 6, speedBonus: 0, blurb: '+6% dodge' },
  majin: { label: 'Majin', critBonus: 0, dodgeBonus: 0, speedBonus: 0.10, blurb: '+10% move speed' },
};

export const CLASSES = {
  fighter: { label: 'Fighter', hp: 120, mp: 30, atk: 14, def: 6, spd: 6.0, crit: 5, blurb: 'blade & vigor' },
  rogue: { label: 'Rogue', hp: 95, mp: 40, atk: 12, def: 4, spd: 6.4, crit: 8, blurb: 'fang & fleetness' },
  mage: { label: 'Mage', hp: 80, mp: 70, atk: 16, def: 3, spd: 5.8, crit: 5, blurb: 'ember & mercy' },
};

// per-level growth
const GROWTH = {
  fighter: { hp: 14, mp: 3, atk: 3, def: 2 },
  rogue: { hp: 9, mp: 5, atk: 3, def: 1 },
  mage: { hp: 7, mp: 9, atk: 4, def: 1 },
};

// job bonuses applied once at advancement
export const JOB_BONUS = {
  warrior: { atk: 4, def: 3 },
  guard: { hp: 25, def: 6 },
  voyager: { spd: 0.4, crit: 5 },
  archer: { atk: 5, crit: 3 },
  cleric: { mp: 20, def: 2 },
  wizard: { atk: 6, mp: 12 },
};

export const JOB_NAMES = {
  warrior: 'Warrior', guard: 'Guard', voyager: 'Voyager',
  archer: 'Archer', cleric: 'Cleric', wizard: 'Wizard',
};

// EXP needed to go from `level` to `level+1`
export function expForLevel(level) {
  return 40 + (level - 1) * 45;
}

export function computeStats(race, className, level, job, equip) {
  const c = CLASSES[className];
  const g = GROWTH[className];
  const r = RACES[race];
  const s = {
    maxHp: c.hp + g.hp * (level - 1),
    maxMp: c.mp + g.mp * (level - 1),
    atk: c.atk + g.atk * (level - 1),
    def: c.def + g.def * (level - 1),
    spd: c.spd * (1 + r.speedBonus),
    crit: c.crit + r.critBonus,
    dodge: 3 + r.dodgeBonus,
  };
  if (job && JOB_BONUS[job]) {
    for (const [k, v] of Object.entries(JOB_BONUS[job])) {
      if (k === 'hp') s.maxHp += v;
      else if (k === 'mp') s.maxMp += v;
      else s[k] += v;
    }
  }
  if (equip) {
    if (equip.whetstone) s.atk += 2;
    if (equip.cloak) s.def += 4;
  }
  s.hp = s.maxHp;
  s.mp = s.maxMp;
  return s;
}

// ---------- chibi builder ----------
// Gate-3/§8.8 shaped character: H = 2.2 units, head = 33% of H. Three
// armor families by class: Fighter = tan plate + red cape + oversized
// gauntlets + sword/shield (Guard) or 2H (Warrior); Rogue = dark
// blue/purple leather, hood, pouches, long boots, bow (Voyager) or
// dual daggers (Archer); Mage = cream/orange robe + wide sleeves,
// staff with glowing orb, wings, floating hearts. Returns {group, parts}.
// All silhouette meshes carry pixel-constant outlines; no per-frame alloc.
export function buildChibi({ race = 'human', hairColor = '#6b4a2b', outfitColor = '#4a7bb0', skinColor = '#ffe0c2', weapon = null, job = null, equip = null, family = null } = {}) {
  const group = new THREE.Group();
  // NPCs pass `family` without a weapon (no weapon mesh); players pass a
  // weapon and the family follows it.
  const fam = family || (weapon === 'sword' ? 'fighter' : weapon === 'staff' ? 'mage' : 'rogue');
  const isMajinRace = (r) => r === 'majin';
  const skin = toonMat(isMajinRace(race) ? '#c98a6b' : skinColor);
  const hairMat = toonMat(hairColor);
  const hairHi = toonMat(mixHex(hairColor, '#ffffff', 0.25));
  const dark = toonMat('#4a3a2c');
  const isElf = race === 'elf';
  const isMajin = race === 'majin';
  const bs = isMajin ? 1.06 : (isElf ? 0.96 : 1);
  // class palettes (§8.8); player-selected outfitColor tints the base
  const base = fam === 'fighter' ? '#B08954' : fam === 'rogue' ? '#3B4A8F' : '#F2D5A0';
  const trim = fam === 'fighter' ? '#C0392B' : fam === 'rogue' ? '#E8E8F0' : '#E8934A';
  const outfit = toonMat(fam === 'fighter' ? mixHex(outfitColor, base, 0.45) : fam === 'mage' ? mixHex(outfitColor, '#F2D5A0', 0.55) : mixHex(outfitColor, base, 0.6));
  const trimMat = toonMat(trim);

  const strand = (len, w) => {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0); sh.quadraticCurveTo(-w / 2, -len * 0.5, 0, -len);
    sh.quadraticCurveTo(w / 2, -len * 0.5, w / 2, 0); sh.quadraticCurveTo(0, w * 0.4, -w / 2, 0);
    return new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false });
  };
  const lathe = (profile, seg) => new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);

  // --- boots: lathed oversized boot, height 0.14*H (0.16*H rogue) ---
  function makeBoot() {
    const tall = fam === 'fighter' ? 0.48 : fam === 'rogue' ? 0.38 : 0.33;
    const k = tall / 0.33;
    const pts = [[0.01, tall], [0.10, tall], [0.13, tall - 0.06 * k], [0.15, 0.22 * k], [0.16, 0.06 * k], [0.14, 0], [0.01, 0]];
    const boot = new THREE.Mesh(lathe(pts, 10), toonMat('#4a3a2c', { side: THREE.DoubleSide }));
    boot.position.z = 0.06;
    const sole = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.06, 10), trimMat);
    sole.position.set(0, 0.03, 0.06);
    const g = new THREE.Group(); g.add(boot, sole);
    addOutline(boot, 2.5);
    return g;
  }
  // --- legs (skipped for mage: robe hem covers them) ---
  const legL = new THREE.Group(); legL.position.set(-0.22 * bs, 0.87, 0);
  const legR = new THREE.Group(); legR.position.set(0.22 * bs, 0.87, 0);
  if (fam !== 'mage') {
    for (const leg of [legL, legR]) {
      const shaftR = fam === 'fighter' ? 0.165 : 0.12;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(shaftR * 0.85, shaftR, 0.55, 8), fam === 'rogue' ? trimMat : outfit);
      shaft.position.y = -0.28;
      const boot = makeBoot(); boot.position.y = -0.87; // boot base on ground (y=0), §8.9
      leg.add(shaft, boot); addOutline(shaft, 2.5);
      if (fam === 'fighter') { // greaves: shin guard over lower shaft
        const gr = new THREE.Mesh(new THREE.CylinderGeometry(shaftR + 0.035, shaftR + 0.045, 0.34, 8), trimMat);
        gr.position.y = -0.55; leg.add(gr); addOutline(gr, 2.0);
      }
      group.add(leg);
    }
  } else { group.add(legL, legR); }

  // --- torso / body group (animateRig drives body.position.y/rotation/scale) ---
  const body = new THREE.Group(); body.position.y = 0.87; group.add(body);
  const partsRef = {}; let capePlanes = null;
  const capeMat = toonMat('#C0392B', { side: THREE.DoubleSide });
  if (fam === 'fighter') {
    // Chest plate: front+back separate shallow plates over a slim waist core.
    // Body origin at 0.87 world (belt), chest plate center ≈1.17 (torso third).
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.28, 0.62, 10), outfit);
    core.position.y = 0.30; body.add(core); addOutline(core, 2.5);
    const plateShape = new THREE.Shape();
    plateShape.moveTo(-0.44, 0); plateShape.lineTo(0.44, 0); plateShape.lineTo(0.38, 0.48);
    plateShape.quadraticCurveTo(0, 0.62, -0.38, 0.48); plateShape.lineTo(-0.44, 0);
    const plateGeo = new THREE.ExtrudeGeometry(plateShape, { depth: 0.09, bevelEnabled: false });
    const chestF = new THREE.Mesh(plateGeo, outfit); chestF.position.set(0, 0.30, 0.30); chestF.castShadow = true;
    const chestB = new THREE.Mesh(plateGeo, outfit); chestB.position.set(0, 0.30, -0.39); chestB.rotation.y = Math.PI;
    body.add(chestF, chestB); addOutline(chestF, 3.0); addOutline(chestB, 3.0);
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16),
      new THREE.MeshToonMaterial({ map: emblemTex(outfitColor), gradientMap: toonGradient() }));
    emblem.rotation.x = Math.PI / 2; emblem.position.set(0, 0.55, 0.42); body.add(emblem);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.33 * bs, 0.34 * bs, 0.11, 12), trimMat);
    belt.position.y = 0.0; body.add(belt); addOutline(belt, 2.0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.05), dark);
    buckle.position.set(0, 0.0, 0.35 * bs); body.add(buckle);
    // Skirt-armor: 5 separate trapezoid plates hanging from belt, gap between plates
    const skirtParts = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const shp = new THREE.Shape();
      shp.moveTo(-0.12, 0); shp.lineTo(0.12, 0); shp.lineTo(0.16, -0.32); shp.lineTo(-0.16, -0.32); shp.closePath();
      const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(shp, { depth: 0.045, bevelEnabled: false }), outfit);
      plate.position.set(Math.sin(a) * 0.30 * bs, -0.05, Math.cos(a) * 0.30 * bs);
      plate.rotation.y = a; body.add(plate); skirtParts.push(plate);
    }
    // Big pauldrons (0.55 wide) + spike, on shoulder pivots at y≈1.15 world
    const pauld = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set(side * 0.44 * bs, 0.72, 0); body.add(pivot);
      const sh = new THREE.Shape();
      sh.moveTo(-0.28, 0); sh.quadraticCurveTo(0, 0.20, 0.28, 0); sh.quadraticCurveTo(0, -0.10, -0.28, 0);
      const g = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false }), outfit);
      g.position.y = 0.05; pivot.add(g); addOutline(g, 2.0);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.20, 6), trimMat);
      spike.position.set(side * 0.06, 0.22, 0); spike.rotation.z = -side * 0.5; pivot.add(spike);
      pauld.push(pivot);
    }
    // Cape: 3 cloth planes, hinged at shoulders, swaying in animateRig
    capePlanes = [];
    for (let i = -1; i <= 1; i++) {
      const cp = new THREE.Group(); cp.position.set(i * 0.18, 0.55, -0.36); body.add(cp);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.62, 1, 4), capeMat);
      cloth.position.set(0, -0.31, 0); cloth.rotation.x = 0.15;
      cp.add(cloth); capePlanes.push(cp);
    }
    partsRef.pauldrons = pauld; partsRef.skirt = skirtParts;
  } else if (fam === 'rogue') {
    // fitted leather chest (narrow shoulders <= 0.85 head-width)
    const chest = new THREE.Mesh(lathe([[0.01, 0.34], [0.24, 0.30], [0.28, 0.18], [0.30, -0.05], [0.26, -0.26], [0.01, -0.28]], 12), toonMat('#3B4A8F', { side: THREE.DoubleSide }));
    chest.castShadow = true; body.add(chest); addOutline(chest, 3.0);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * bs, 0.33 * bs, 0.10, 12), trimMat);
    belt.position.y = -0.26; body.add(belt); addOutline(belt, 2.0);
    for (const side of [-1, 1]) { // >= 2 belt pouches
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.08), dark);
      pouch.position.set(side * 0.22, -0.32, 0.30); body.add(pouch);
    }
    for (const side of [-1, 1]) { // arm guards
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.30, 8), trimMat);
      guard.position.set(side * 0.40 * bs, 0.28, 0); body.add(guard);
    }
  } else { // mage: flowing robe, wide sleeves, sash, hem to ankle
    // hem lands at body.y(0.87) + (-0.15) - 1.45/2 ≈ 0.0 — on the ground,
    // not sunk through it (previous 1.55/-0.35 sank 0.25 below ground).
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.55, 1.45, 12, 1, true), outfit);
    robe.position.y = -0.15; robe.material.side = THREE.DoubleSide;
    body.add(robe); addOutline(robe, 2.5);
    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.35, 0.12, 12), trimMat);
    sash.position.y = 0.08; body.add(sash);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.33, 0.09, 12), dark);
    belt.position.y = -0.05; body.add(belt); addOutline(belt, 2.0);
  }
  // --- arms: sleeve + cuff + hand (fighter: oversized gauntlet) ---
  function makeArm(side) {
    const arm = new THREE.Group(); arm.position.set(side * (fam === 'rogue' ? 0.38 : 0.44) * bs, 1.62, 0);
    const sleeveR = fam === 'mage' ? 0.17 : fam === 'fighter' ? 0.13 : 0.09;
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(sleeveR, sleeveR + 0.02, 0.42, 8), outfit);
    sleeve.position.y = -0.21;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(sleeveR + 0.01, 0.04, 6, 10), trimMat);
    cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.40;
    const handR = fam === 'fighter' ? 0.22 : 0.13;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(handR, 8, 6), fam === 'fighter' ? dark : skin);
    hand.position.y = -0.50; hand.scale.set(1.15, 1.25, 1.15);
    arm.add(sleeve, cuff, hand);
    addOutline(sleeve, 2.5); addOutline(hand, 2.0);
    group.add(arm);
    return arm;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);
  // --- head: §8.9 r=0.77 (0.35*H), center y=1.83 (2.5*H scaled), face on surface ---
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.435, 20, 16), skin);
  head.position.y = 2.175; head.scale.set(1.10, 1.0, 0.98); head.castShadow = true;
  group.add(head); addOutline(head, 3.5);
  // Face: separate 3D features parented to the head, on the front (+z)
  // surface. No UV wrap: eyes stay whole/symmetric at any yaw.
  const face = null;
  const faceMeshes = [];
  const eyeMat = toonMat('#ffffff');
  const irisMat = toonMat(outfitColor);
  const darkMat = toonMat('#2c1d16');
  const blushMat = new THREE.MeshToonMaterial({ color: '#f27d6e', transparent: true, opacity: 0.75, gradientMap: toonGradient() });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), eyeMat);
    eye.scale.set(0.9, 1.25, 0.35); eye.position.set(side * 0.165, 0.03, 0.405); head.add(eye); faceMeshes.push(eye);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), irisMat);
    iris.scale.set(1, 1.3, 0.35); iris.position.set(side * 0.165, 0.03, 0.435); head.add(iris); faceMeshes.push(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), darkMat);
    pupil.scale.set(1, 1.25, 0.35); pupil.position.set(side * 0.165, 0.03, 0.463); head.add(pupil); faceMeshes.push(pupil);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), eyeMat);
    hi.position.set(side * 0.165 - 0.015, 0.065, 0.478); head.add(hi); faceMeshes.push(hi);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.025, 0.03), hairMat);
    brow.position.set(side * 0.165, 0.15, 0.42); brow.rotation.z = -side * 0.12; head.add(brow); faceMeshes.push(brow);
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), blushMat);
    blush.scale.set(1.2, 0.6, 0.3); blush.position.set(side * 0.27, -0.07, 0.38); head.add(blush); faceMeshes.push(blush);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI), darkMat);
  mouth.position.set(0, -0.13, 0.425); mouth.rotation.z = Math.PI; head.add(mouth); faceMeshes.push(mouth);
  mergeStaticChildren(head, faceMeshes);
  // --- hair: cap + highlight band + bangs + side locks + back strands ---
  const hairParts = [];
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.48, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.36), hairMat);
  cap.position.y = 2.22; cap.scale.set(1.10, 1.0, 1.06);
  group.add(cap); addOutline(cap, 3.5); hairParts.push(cap);
  // Crown cap: full ring above the equator, guarantees no bald top.
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.47, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.44), hairMat);
  crown.position.y = 2.20; crown.scale.set(1.10, 1.0, 1.06);
  group.add(crown); addOutline(crown, 3.0); hairParts.push(crown);
  // Back/side shell: phi centred on -z (phi=pi/2 in Three.js sphere
  // coords), theta stops AT the equator (0.5pi) — past the equator the
  // shell covered the front face (eyes at head y≈0.03, just below the
  // equator) and every front view read as a hair blob. phiStart 0.1pi,
  // length 0.9pi => 18°..180° around the sides/back.
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.465, 20, 14, Math.PI * 0.1, Math.PI * 0.9, 0, Math.PI * 0.5), hairMat);
  shell.position.y = 2.20; shell.scale.set(1.10, 1.0, 1.06);
  group.add(shell); addOutline(shell, 3.0); hairParts.push(shell);
  const band = new THREE.Mesh(new THREE.SphereGeometry(0.475, 18, 6, 0, Math.PI * 2, 0, Math.PI * 0.12), hairHi);
  band.position.y = 2.26; band.scale.set(1.10, 1.0, 1.06);
  group.add(band); hairParts.push(band);
  // Bangs hang from the crown, well above the brows (brows at y=2.33, z=0.42);
  // the previous y=2.58 strands covered the whole face from the front.
  for (const [bx, by, bz] of [[-0.18, 2.52, 0.30], [0, 2.54, 0.33], [0.18, 2.52, 0.30]]) {
    const b = new THREE.Mesh(strand(0.22, 0.30), hairMat);
    b.position.set(bx, by, bz); b.rotation.x = 0.10; b.rotation.z = bx * 0.45;
    group.add(b); addOutline(b, 2.0); hairParts.push(b);
  }
  for (const side of [-1, 1]) {
    // Side locks stay on the sides of the head (x=±0.44) — behind the
    // eyes, not hanging over the cheeks.
    const lk = new THREE.Mesh(strand(0.70, 0.22), hairMat);
    lk.position.set(side * 0.46, 2.12, -0.08); lk.rotation.z = -side * 0.12; lk.rotation.x = 0.06;
    group.add(lk); addOutline(lk, 2.0); hairParts.push(lk);
  }
  for (let i = -1; i <= 1; i++) {
    const s = new THREE.Mesh(strand(0.95, 0.24), hairMat);
    s.position.set(i * 0.18, 2.25, -0.40); s.rotation.x = -0.10;
    group.add(s); addOutline(s, 2.0); hairParts.push(s);
  }
  if (fam === 'mage') { // ponytail >= 0.6 head-height, tied with a band
    const pony = new THREE.Mesh(strand(0.9, 0.26), hairMat);
    pony.position.set(0.18, 2.1, -0.36); pony.rotation.x = -0.35; pony.rotation.z = -0.25;
    group.add(pony); addOutline(pony, 2.0); hairParts.push(pony);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 6, 10), trimMat);
    tie.position.set(0.10, 2.12, -0.33); tie.rotation.x = Math.PI / 2; tie.rotation.y = 0.4;
    group.add(tie); addOutline(tie, 1.5);
  }
  if (fam === 'rogue') {
    // Hood frame: open cone ring around the face — never a filled cone
    // (that buried the whole face). Ring follows the head via group parent
    // at the same pivot the head uses; animateRig's hair sway only moves
    // the strand list, so the hood stays glued to the head.
    const hoodRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.09, 8, 20, Math.PI * 1.5), trimMat);
    hoodRing.position.set(0, 2.18, -0.05); hoodRing.rotation.x = 0.15;
    group.add(hoodRing); addOutline(hoodRing, 2.0); hairParts.push(hoodRing);
  }
  // Merge all hairMat hair parts into one mesh (same sway transform).
  {
    const _hair = [];
    for (const h of hairParts) if (h.material === hairMat) _hair.push(h);
    if (_hair.length > 1) {
      const _merged = mergeStaticChildren(group, _hair);
      for (const m of _merged) { m.castShadow = true; }
      // replace entries in hairParts with the single merged mesh
      const _kept = hairParts.filter(h => h.material !== hairMat);
      hairParts.length = 0; hairParts.push(..._kept, ..._merged);
      // outlines on merged hair would double-draw silhouette; keep one outline
      if (_merged.length === 1) addOutline(_merged[0], 3.0);
    }
  }
  // (rogue hood frame is built above, next to the hair; no filled cone)
  // race ears / horns
  if (isElf) {
    const earGeo = new THREE.ConeGeometry(0.07, 0.32, 6);
    const earL = new THREE.Mesh(earGeo, skin); earL.position.set(-0.48, 2.15, 0); earL.rotation.z = Math.PI / 2 - 0.35;
    const earR = earL.clone(); earR.position.x = 0.48; earR.rotation.z = -Math.PI / 2 + 0.35;
    group.add(earL, earR);
  } else if (isMajin) {
    const hornGeo = new THREE.ConeGeometry(0.09, 0.42, 6);
    const hornL = new THREE.Mesh(hornGeo, toonMat('#e8dcc8')); hornL.position.set(-0.30, 2.72, 0); hornL.rotation.z = 0.45;
    const hornR = hornL.clone(); hornR.position.x = 0.30; hornR.rotation.z = -0.45;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), toonMat('#ff3b3b', { emissive: '#cc2222', emissiveIntensity: 0.7 }));
    gem.position.set(0, 2.47, 0.40);
    gem.scale.set(1, 1.3, 0.6);
    group.add(hornL, hornR, gem);
    const tail = new THREE.Mesh(strand(0.5, 0.12), toonMat('#c98a6b'));
    tail.position.set(0.15, 1.0, -0.35); tail.rotation.x = -0.5; tail.rotation.z = -0.3;
    group.add(tail); hairParts.push(tail);
  }
  // --- class accessories ---
    const swordBlade = (len) => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.11, 0); sh.lineTo(0.11, 0); sh.lineTo(0, len); sh.closePath();
    const b = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }), toonMat('#dfe6ee'));
    addOutline(b, 1.5); return b;
  };
  if (fam === 'fighter' && weapon) {
    const wpn = new THREE.Group();
    const blade = swordBlade(job === 'warrior' ? 2.10 : 1.55);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.10), trimMat); guard.position.y = -0.03;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 6), toonMat('#8a5a2b')); grip.position.y = -0.15;
    wpn.add(blade, guard, grip);
    wpn.position.set(0.10, -0.52, 0.06); wpn.rotation.set(0.35, 0, -0.55); armR.add(wpn);
    partsRef.sword = wpn;
    if (job !== 'warrior') { // Guard / base: shield + 1H
      const shShape = new THREE.Shape();
      shShape.moveTo(-0.38, 0.38); shShape.lineTo(0.38, 0.38); shShape.lineTo(0.38, -0.10);
      shShape.quadraticCurveTo(0, -0.52, -0.38, -0.10); shShape.closePath();
      const shield = new THREE.Mesh(new THREE.ExtrudeGeometry(shShape, { depth: 0.05, bevelEnabled: false }), new THREE.MeshToonMaterial({ map: emblemTex('#8fa3bd'), gradientMap: toonGradient() }));
      shield.position.set(-0.08, -0.46, 0.22); shield.rotation.y = 0.20; shield.rotation.x = -0.12;
      armL.add(shield); addOutline(shield, 2.0);
    }
  } else if (fam === 'rogue' && weapon) {
    if (job === 'voyager') { // bow >= 1.2*H (2.6 units) on the left arm
      const bowPts = [new THREE.Vector2(0.01, 0), new THREE.Vector2(0.06, 0), new THREE.Vector2(0.06, 2.6), new THREE.Vector2(0.01, 2.65)];
      const bow = new THREE.Mesh(new THREE.LatheGeometry(bowPts, 6), toonMat('#a0763e'));
      bow.position.set(-0.2, -0.5, 0); armL.add(bow);
      const d = swordBlade(1.1); // dagger in right hand
      d.position.set(0.1, -0.55, 0.05); armR.add(d);
    } else { // Archer: dual daggers >= 0.5*H (1.1 units)
      for (const arm of [armL, armR]) {
        const d = swordBlade(1.1);
        d.position.set(0.1, -0.55, 0.05); arm.add(d);
      }
    }
  } else if (fam === 'mage' && weapon) { // mage: staff >= 1.4*H with glowing orb >= 0.10*H
    const wpn = new THREE.Group();
    const shaft = new THREE.Mesh(lathe([[0.01, 2.65], [0.04, 2.6], [0.05, 2.2], [0.055, 0], [0.01, 0]], 8), toonMat('#8a6a4b', { side: THREE.DoubleSide }));
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0),
      toonMat('#7ec8ff', { emissive: '#4aa8ff', emissiveIntensity: 1.2 }));
    crystal.position.y = 2.85;
    const ringM = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 12), trimMat);
    ringM.rotation.x = Math.PI / 2; ringM.position.y = 2.55;
    wpn.add(shaft, crystal, ringM);
    wpn.position.set(0.1, -0.55, 0.05); armR.add(wpn);
    // glowing hand magic accent on the free hand
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6),
      toonMat('#FF7BD5', { emissive: '#FF7BD5', emissiveIntensity: 1.4 }));
    orb.position.set(0, -0.55, 0.05); armL.add(orb);
    // white wings: 3 layered feather plates, angled down-and-back from
    // the shoulder blades, extruded for side/back thickness.
    const wingScale = job === 'cleric' ? 1.15 : 1.0;
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.18, 1.55, -0.28);
      wing.rotation.y = side * 0.35; wing.rotation.z = -side * 0.35;
      for (let f = 0; f < 3; f++) {
        const wsh = new THREE.Shape();
        const tipX = side * (0.95 - f * 0.12), tipY = 0.55 - f * 0.22;
        wsh.moveTo(0, 0);
        wsh.quadraticCurveTo(side * 0.55, tipY * 0.4, tipX, tipY);
        wsh.quadraticCurveTo(side * 0.6, -0.15 - f * 0.12, 0, -0.22 - f * 0.1);
        wsh.closePath();
        const feather = new THREE.Mesh(
          new THREE.ExtrudeGeometry(wsh, { depth: 0.05, bevelEnabled: false }), toonMat('#ffffff'));
        feather.position.set(0, -f * 0.16, -f * 0.08);
        feather.rotation.x = -0.35 - f * 0.12;
        wing.add(feather); addOutline(feather, 1.5);
      }
      wing.scale.setScalar(wingScale);
      group.add(wing);
    }
    // floating hearts above head (>= 2, pink, >= 0.04*H)
    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, -0.1); heartShape.bezierCurveTo(-0.12, 0.02, -0.08, 0.12, 0, 0.04);
    heartShape.bezierCurveTo(0.08, 0.12, 0.12, 0.02, 0, -0.1);
    for (const [hx, hy] of [[-0.3, 2.65], [0.3, 2.8]]) {
      const h = new THREE.Mesh(new THREE.ExtrudeGeometry(heartShape, { depth: 0.03, bevelEnabled: false }), toonMat('#FF7BD5'));
      h.position.set(hx, hy, 0); group.add(h);
    }
  }
  const hatParts = job ? addJobGear(group, job, armR) : [];
  if (equip && equip.cloak) {
    const cape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.62, 1.05, 10, 1, true, Math.PI * 0.55, Math.PI * 0.9),
      toonMat('#f2ede2', { side: THREE.DoubleSide }));
    cape.position.set(0, 0.85, -0.12); group.add(cape);
  }
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return {
    group,
    parts: { head, face, body, armL, armR, legL, legR, hair: hairParts, hat: hatParts, cape: capePlanes, pauldrons: partsRef.pauldrons || null, skirt: partsRef.skirt || null, sword: partsRef.sword || null, flashMats: [skin, outfit, hairMat, dark] },
  };
}

// --- helpers: emblem canvas texture (cached by base colour) ---
const _emblemCache = new Map();
function emblemTex(base) {
  if (_emblemCache.has(base)) return _emblemCache.get(base);
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#f2a65a'; g.lineWidth = 10;
  g.beginPath(); g.arc(128, 128, 80, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#f2a65a';
  g.beginPath(); g.moveTo(128, 70); g.lineTo(160, 130); g.lineTo(128, 190); g.lineTo(96, 130); g.closePath(); g.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  _emblemCache.set(base, tex);
  return tex;
}
function mixHex(a, b, t) {
  const pa = new THREE.Color(a), pb = new THREE.Color(b);
  pa.lerp(pb, t); return `#${pa.getHexString()}`;
}
function shade(hex, amt) {
  const c = new THREE.Color(hex);
  c.r = Math.max(0, Math.min(1, c.r + amt / 255));
  c.g = Math.max(0, Math.min(1, c.g + amt / 255));
  c.b = Math.max(0, Math.min(1, c.b + amt / 255));
  return `#${c.getHexString()}`;
}

function addJobGear(group, job, armR) {
  const gold = toonMat('#f5c542');
  const gear = [];
  if (job === 'warrior' || job === 'guard') {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      toonMat(job === 'guard' ? '#8fa3bd' : '#b0c0d4'));
    helm.position.y = 1.72;
    group.add(helm);
    gear.push(helm);
    if (job === 'warrior') {
      const hornGeo = new THREE.ConeGeometry(0.07, 0.3, 6);
      const h1 = new THREE.Mesh(hornGeo, gold); h1.position.set(-0.5, 1.95, 0); h1.rotation.z = 0.6;
      const h2 = h1.clone(); h2.position.x = 0.5; h2.rotation.z = -0.6;
      group.add(h1, h2);
      gear.push(h1, h2);
    } else {
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 12), toonMat('#8fa3bd'));
      shield.rotation.z = Math.PI / 2;
      shield.position.set(-0.55, 0.85, -0.15);
      group.add(shield);
    }
  } else if (job === 'voyager') {
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.55, 10), toonMat('#6fae8f'));
    hood.position.y = 2.0;
    group.add(hood);
    gear.push(hood);
  } else if (job === 'archer') {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 6, 14, Math.PI), toonMat('#a0763e'));
    bow.position.set(-0.5, 0.9, -0.2);
    bow.rotation.y = Math.PI / 2;
    group.add(bow);
  } else if (job === 'cleric') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 8, 20), gold);
    halo.position.y = 2.35;
    halo.rotation.x = Math.PI / 2;
    group.add(halo);
    gear.push(halo);
  } else if (job === 'wizard') {
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.85, 10), toonMat('#7a5b9a'));
    hat.position.y = 2.3;
    group.add(hat);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 12), toonMat('#7a5b9a'));
    brim.position.y = 1.92;
    group.add(brim);
    gear.push(hat, brim);
  }
  return gear;
}

// ---------- nameplate ----------
// Head-anchored nameplate: parented to the rig root (scale 1.4) at the
// Root is scaled 1.4, so local 1.75 -> world 2.45 (head centre).
// Sprite height 0.55 -> bottom edge at ~2.17, just above the head.
export function attachNameplate(group, text, color = '#ffffff') {
  const plate = makeNameplate(text, color);
  plate.position.set(0, 2.30, 0);
  plate.scale.set(2.2 / 1.4, 0.55 / 1.4, 1);
  group.add(plate);
  return plate;
}

export function makeNameplate(text, color = '#ffffff') {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 30px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(60,45,30,0.85)';
  ctx.strokeText(text, 128, 32);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.scale.set(2.2, 0.55, 1);
  sprite.renderOrder = 10; // never buried by hair/hats in front of it
  return sprite;
}

// ---------- shared chibi animation ----------
// Sinusoidal joint rotations + scale curves driven by one clock. No
// per-frame allocations: everything mutates existing transforms in place.
// Used by the player and by NPCs (monsters have their own hop/charge rigs).
export function animateRig(parts, o) {
  const { legL, legR, armL, armR, body, head, hair, hat } = parts;
  if (o.moving) {
    // exaggerated chibi walk: huge limb swing, deep bounce, lean into motion
    const s = Math.sin(o.walkPhase) * 1.45;
    legL.rotation.x = s;
    legR.rotation.x = -s;
    armL.rotation.x = -s * 1.05;
    if (o.atkT <= 0) {
      // Sword walk guard: arm swings fully, blade is partly
      // counter-rotated (factor 0.55) so the blade still bobs with the
      // stride but its world pitch stays in [-0.47, +1.17] rad and
      // never crosses the horizontal rifle plane (blade forward/down
      // at its lowest). Attack overwrites armR directly below.
      armR.rotation.x = s * 1.05;
      if (parts.sword) parts.sword.rotation.x = -0.55 * s * 1.05 + 0.35;
    }
    body.position.y = 0.87 + Math.abs(Math.sin(o.walkPhase)) * 0.14;
    body.rotation.x = 0.22 * o.speedN;
    head.rotation.x = -0.1;
    head.rotation.z = Math.sin(o.walkPhase) * 0.08;
    body.scale.y += (1 - body.scale.y) * Math.min(1, o.dt * 10);
  } else if (o.grounded) {
    legL.rotation.x *= 0.85;
    legR.rotation.x *= 0.85;
    if (o.atkT <= 0) { armL.rotation.x *= 0.85; armR.rotation.x *= 0.85; armL.rotation.z = -0.22; armR.rotation.z = 0.42; armR.rotation.x = -0.30 + armR.rotation.x * 0.85; armL.rotation.x = -0.18 + armL.rotation.x * 0.85; }
    body.position.y += (0.87 - body.position.y) * Math.min(1, o.dt * 10);
    body.rotation.x *= 0.9;
    // idle: visible breathing bob + big look-around
    body.scale.y = 1 + Math.sin(o.t * 2.4 + o.lookSeed) * 0.05;
    body.position.y = 0.87 + Math.abs(Math.sin(o.t * 2.4 + o.lookSeed)) * 0.07;
    head.rotation.y = Math.sin(o.t * 0.5 + o.lookSeed) * 0.45 + Math.sin(o.t * 0.23 + o.lookSeed) * 0.3;
    head.rotation.x = Math.sin(o.t * 0.9 + o.lookSeed) * 0.12;
    head.rotation.z *= 0.85;
    armR.rotation.z *= 0.85;
    if (o.talking) {
      // gesture while speaking: big wave, bobbing, head nodding
      armR.rotation.x = -2.4 + Math.sin(o.t * 7) * 0.55;
      armR.rotation.z = Math.sin(o.t * 7) * 0.25;
      armL.rotation.x = -0.5 + Math.sin(o.t * 5 + 1) * 0.3;
      head.rotation.y = Math.sin(o.t * 1.4) * 0.3;
      head.rotation.x = -0.1 + Math.sin(o.t * 5) * 0.06;
      body.position.y = 0.87 + Math.abs(Math.sin(o.t * 5)) * 0.06;
    }
  } else {
    // airborne: tuck legs, arms up — makes "leaving the ground" obvious
    legL.rotation.x = 0.85;
    legR.rotation.x = -0.45;
    if (o.atkT <= 0) { armL.rotation.x = -0.9; armR.rotation.x = -0.9; }
    body.rotation.x = 0.15;
  }
  // attack wind-up and swing (melee) or raised cast (spells/heals)
  if (o.atkT > 0 && o.atkDur > 0) {
    const k = 1 - o.atkT / o.atkDur;
    if (o.atkKind === 'cast') {
      armR.rotation.x = -2.6 * Math.sin(k * Math.PI);
      armL.rotation.x = -0.6 * Math.sin(k * Math.PI);
      head.rotation.x = -0.28 * Math.sin(k * Math.PI);
    } else {
      if (k < 0.4) { armR.rotation.x = -2.4 * (k / 0.4); armL.rotation.x = -0.5 * (k / 0.4); } // wind-up
      else { armR.rotation.x = -2.4 + 4.4 * ((k - 0.4) / 0.6); armL.rotation.x = -0.5 + 1.2 * ((k - 0.4) / 0.6); } // swing
      body.rotation.y = Math.sin(k * Math.PI) * 0.5;
      body.rotation.x = -0.15 * Math.sin(k * Math.PI);
    }
  } else {
    body.rotation.y *= 0.85;
    body.rotation.z *= 0.85;
  }
  // Idle/airborne: restore the rest sword pitch (walk guard only applies
  // while moving; attack writes armR directly and never touches sword.x).
  if (!o.moving && parts.sword) parts.sword.rotation.x = 0.35;
  // hair, tails and hats lag behind the body
  const sway = o.moving ? Math.sin(o.walkPhase + 1.1) * 0.20 : Math.sin(o.t * 2.2 + o.lookSeed) * 0.11;
  if (parts.cape) for (let i = 0; i < parts.cape.length; i++) { const c = parts.cape[i]; c.rotation.x = 0.15 + (o.moving ? Math.sin(o.walkPhase + 1.1 + i * 0.6) * 0.30 : Math.sin(o.t * 2.2 + i * 0.7 + o.lookSeed) * 0.15); c.rotation.z = Math.sin(o.t * 1.8 + i) * (o.moving ? 0.12 : 0.06); }
  const lag = -0.12 * o.speedN;
  for (const h of hair) { h.rotation.x = sway + lag; h.rotation.z = Math.sin(o.t * 2.0 + o.lookSeed) * (o.moving ? 0.05 : 0.03); }
  for (const h of hat) { h.rotation.x = sway * 0.7 + lag; h.rotation.z = Math.sin(o.t * 2.6 + o.lookSeed) * 0.05; }
}

// ---------- player ----------

// Brighten dark KayKit steel at gameplay distance. KayKit shares materials
// across clones (SkeletonUtils), so run this on the cached source once:
// the cached GLB is mutated in place and every clone inherits it. Guarded
// by a flag on the material so it runs exactly once per material.
export function brightenKayKitRig(root) {
  // KayKit meshes share ONE material (single knight_texture), so a
  // material-level tint would wash out armor, skin and weapons alike.
  // Instead, give weapon meshes their own bright material (cloned once,
  // on first build only) so the blade reads against shadowed ground
  // while armor/skin keep their texture. Guarded by userData so a
  // rebuild never re-clones.
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    if (!/Sword|Shield|Axe|Knife|Staff|Wand/.test(o.name)) return;
    if (o.userData._fail5WeaponLit) return;
    o.userData._fail5WeaponLit = true;
    const m = o.material.clone();
    m.color.setHex(0xffffff);
    if (m.emissive) { m.emissive.setHex(0x8fb4d8); m.emissiveIntensity = 0.55; }
    o.material = m;
  });
}


export async function createPlayer(game, save) {
  const equip = save.equip || { whetstone: false, cloak: false };
  const rig = await createKayKitRig({ className: save.className, race: save.race, job: save.job, wings: true, staffCrystal: save.className === 'mage' });
  brightenKayKitRig(rig.group);
  const group = rig.group;
  group.position.set(save.pos.x, 0, save.pos.z);
  game.scene.add(group);

  attachNameplate(group, save.name, '#fffbe8');

  const player = {
    group,
    rig,
    parts: rig, // live rig refs; rebuildPlayerMesh() reassigns both
    name: save.name,
    race: save.race,
    className: save.className,
    job: save.job,
    hairColor: save.hair,
    outfitColor: save.outfit,
    level: save.level,
    exp: save.exp,
    gold: save.gold,
    potions: save.potions || { health: 0, mana: 0 },
    equip,
    stats: computeStats(save.race, save.className, save.level, save.job, equip),
    vel: new THREE.Vector3(),
    grounded: true,
    walkPhase: 0,
    hitTimer: 0, // time since last hit (HP regen gate)
    animT: 0,
    atkT: 0, atkDur: 0, atkKind: '',
    squash: 0, takeoffT: 0,
    hitFlash: 0,
    lookSeed: Math.random() * 10,

    playAttack(kind, dur = 0.45, clipName = null) {
      this.atkT = dur; this.atkDur = dur; this.atkKind = kind;
      if (this.rig && clipName) this.rig.playClip(clipName, { loop: false, fade: 0.08 });
      else if (this.rig) this.rig.playClip(basicClip(this.className), { loop: false, fade: 0.08 });
    },

    playSkill(skillId) {
      const clip = clipForSkill(skillId, this.className, this.job);
      if (clip && this.rig) this.rig.playClip(clip, { loop: false, fade: 0.08 });
      return clip;
    },

    playInteract() { if (this.rig) this.rig.playClip('Interact', { loop: false, fade: 0.1 }); },

    playHit() { if (this.rig) this.rig.playClip('Hit_A', { loop: false, fade: 0.06 }); },

    playDeath() { if (this.rig) this.rig.playClip('Death_A', { loop: false, fade: 0.1 }); },

    recalcStats(keepRatio = true) {
      const hpR = keepRatio && this.stats ? this.stats.hp / this.stats.maxHp : 1;
      const mpR = keepRatio && this.stats ? this.stats.mp / this.stats.maxMp : 1;
      this.stats = computeStats(this.race, this.className, this.level, this.job, this.equip);
      this.stats.hp = Math.max(1, Math.round(this.stats.maxHp * hpR));
      this.stats.mp = Math.min(this.stats.maxMp, Math.round(this.stats.maxMp * mpR));
    },

    // consume a potion; -1 = none left, 0 = already full (not consumed),
    // >0 = amount restored
    drinkPotion(kind) {
      if (this.potions[kind] <= 0) return -1;
      const max = kind === 'health' ? this.stats.maxHp : this.stats.maxMp;
      const cur = kind === 'health' ? this.stats.hp : this.stats.mp;
      if (cur >= max) return 0;
      this.potions[kind]--;
      if (kind === 'health') {
        const amount = Math.round(this.stats.maxHp * 0.4);
        const before = this.stats.hp;
        this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + amount);
        return Math.round(this.stats.hp - before);
      }
      const amount = Math.round(this.stats.maxMp * 0.5);
      const before = this.stats.mp;
      this.stats.mp = Math.min(this.stats.maxMp, this.stats.mp + amount);
      return Math.round(this.stats.mp - before);
    },

    update(dt, input, world, camYaw) {
      // camera-relative movement direction
      const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
      // forward on screen = -z in camera space; camYaw is the orbit angle
      let mx = 0, mz = 0;
      if (input.f) { mx += -sin; mz += -cos; }
      if (input.b) { mx += sin; mz += cos; }
      if (input.l) { mx += -cos; mz += sin; }
      if (input.r) { mx += cos; mz += -sin; }
      const len = Math.hypot(mx, mz);
      const speed = this.stats.spd * (this.grounded ? 1 : 0.85);
      let tx = 0, tz = 0;
      if (len > 0) {
        tx = (mx / len) * speed;
        tz = (mz / len) * speed;
        // face movement direction
        const g = this.group;
        const targetYaw = Math.atan2(mx, mz);
        let dy = targetYaw - g.rotation.y;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        g.rotation.y += dy * Math.min(1, dt * 12);
      } // idle: keep last facing (no turn-to-camera)
      // accelerate toward target velocity
      const accel = this.grounded ? 14 : 5;
      this.vel.x += (tx - this.vel.x) * Math.min(1, dt * accel);
      this.vel.z += (tz - this.vel.z) * Math.min(1, dt * accel);

      // jump: squash wind-up, launch, stretch in air (edge-triggered; a tap
      // between frames still lands, a mid-air press buffers until touchdown)
      if (input.jumpQueued && this.grounded && this.takeoffT <= 0) {
        input.jumpQueued = false;
        this.takeoffT = 0.14;
      }
      if (this.takeoffT > 0) {
        this.takeoffT -= dt;
        if (this.takeoffT <= 0) {
          this.vel.y = 9.5;
          this.grounded = false;
        }
      }
      this.vel.y -= 19 * dt;

      const wasAirborne = !this.grounded;
      // integrate with axis-separated collision (slide along walls)
      const p = this.group.position;
      const nx = p.x + this.vel.x * dt;
      if (world.isWalkable(nx, p.z)) p.x = nx; else this.vel.x = 0;
      const nz = p.z + this.vel.z * dt;
      if (world.isWalkable(p.x, nz)) p.z = nz; else this.vel.z = 0;
      p.y += this.vel.y * dt;
      if (p.y <= 0) {
        if (!this.grounded) this.squash = 0.16; // landing squash
        p.y = 0; this.vel.y = 0; this.grounded = true;
      }

      // ---- KayKit animation: rig drives limbs; group scale stays 1 so
      // the clip stride matches travel speed (no foot sliding) ----
      this.animT += dt;
      const speedN = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / this.stats.spd);
      const moving = speedN > 0.12 && this.grounded;
      if (moving) this.walkPhase += dt * 9;
      if (this.atkT > 0) this.atkT -= dt;
      if (this.rig) {
        this.rig.update(dt, {
          moving, grounded: this.grounded,
          airborne: !this.grounded,
          takeoff: this.takeoffT > 0 && this.grounded,
          landed: wasAirborne && this.grounded,
          dead: this.stats.hp <= 0,
          speed: Math.hypot(this.vel.x, this.vel.z),
        });
      }
      if (this.hitFlash > 0) this.hitFlash -= dt;

      // passive regen
      this.hitTimer += dt;
      if (this.hitTimer > 4) this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 1.2 * dt);
      const mpRegen = this.className === 'mage' ? 4 : 2.5;
      this.stats.mp = Math.min(this.stats.maxMp, this.stats.mp + mpRegen * dt);
    },

    takeDamage(raw) {
      if (Math.random() * 100 < this.stats.dodge) return { dodged: true, died: false };
      const dmg = Math.max(1, Math.round(raw - this.stats.def * 0.6));
      this.stats.hp -= dmg;
      this.hitTimer = 0;
      this.hitFlash = 0.35; // flinch: red emissive pop
      // hit pop: squashed + widened briefly, restored by the landing code path
      this.squash = Math.max(this.squash, 0.14);
      const died = this.stats.hp <= 0;
      if (died) { this.stats.hp = 0; this.playDeath(); }
      else this.playHit();
      return { dodged: false, dmg, died };
    },

    respawn(world) {
      this.stats.hp = this.stats.maxHp;
      this.stats.mp = this.stats.maxMp;
      this.group.position.set(0, 0, 6);
      this.vel.set(0, 0, 0);
      this.gold = Math.max(0, Math.round(this.gold * 0.95));
    },

    heal(n) {
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + n);
    },

    addGold(n) { this.gold += n; },

    addExp(n) {
      this.exp += n;
      let gained = 0;
      while (this.exp >= expForLevel(this.level)) {
        this.exp -= expForLevel(this.level);
        this.level++;
        gained++;
      }
      if (gained > 0) {
        this.recalcStats(false);
        this.stats.hp = this.stats.maxHp;
        this.stats.mp = this.stats.maxMp;
      }
      return gained;
    },
  };

  return player;
}