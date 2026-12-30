#!/usr/bin/env python3
"""Rewrite buildChibi as a class-family builder (STYLE_BIBLE §8.8).
Keeps animateRig contract: parts {head, body, armL, armR, legL, legR,
hair, hat, flashMats}. No gameplay/stats/save changes."""
from pathlib import Path

p = Path("src/player.js")
src = p.read_text()
start = src.index("// Gate-3 shaped character:")
end = src.index("// --- helpers: face/emblem canvas textures")
new = r'''// Gate-3/§8.8 shaped character: H = 2.2 units, head = 33% of H. Three
// armor families by class: Fighter = tan plate + red cape + oversized
// gauntlets + sword/shield (Guard) or 2H (Warrior); Rogue = dark
// blue/purple leather, hood, pouches, long boots, bow (Voyager) or
// dual daggers (Archer); Mage = cream/orange robe + wide sleeves,
// staff with glowing orb, wings, floating hearts. Returns {group, parts}.
// All silhouette meshes carry pixel-constant outlines; no per-frame alloc.
export function buildChibi({ race = 'human', hairColor = '#6b4a2b', outfitColor = '#4a7bb0', skinColor = '#ffe0c2', weapon = null, job = null, equip = null } = {}) {
  const group = new THREE.Group();
  const fam = weapon === 'sword' ? 'fighter' : weapon === 'staff' ? 'mage' : 'rogue';
  const skin = toonMat(skinColor);
  const hairMat = toonMat(hairColor);
  const hairHi = toonMat(mixHex(hairColor, '#ffffff', 0.25));
  const dark = toonMat('#4a3a2c');
  const isElf = race === 'elf';
  const isMajin = race === 'majin';
  const bs = isMajin ? 1.06 : (isElf ? 0.96 : 1);
  // class palettes (§8.8); player-selected outfitColor tints the base
  const base = fam === 'fighter' ? '#B08954' : fam === 'rogue' ? '#3B4A8F' : '#F2D5A0';
  const trim = fam === 'fighter' ? '#C0392B' : fam === 'rogue' ? '#E8E8F0' : '#E8934A';
  const outfit = toonMat(fam === 'mage' ? mixHex(outfitColor, '#F2D5A0', 0.55) : mixHex(outfitColor, base, 0.6));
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
    const tall = fam === 'rogue' ? 0.38 : 0.33;
    const pts = [[0.01, 0], [0.14, 0], [0.16, 0.06], [0.15, 0.22], [0.13, tall - 0.06], [0.10, tall], [0.01, tall]];
    const boot = new THREE.Mesh(lathe(pts, 10), dark);
    boot.position.z = 0.06;
    const sole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.06, 10), trimMat);
    sole.position.set(0, 0.03, 0.06);
    const g = new THREE.Group(); g.add(boot, sole);
    addOutline(boot, 2.5); addOutline(sole, 2.0);
    return g;
  }
  // --- legs (skipped for mage: robe hem covers them) ---
  const legL = new THREE.Group(); legL.position.set(-0.16 * bs, 0.95, 0);
  const legR = new THREE.Group(); legR.position.set(0.16 * bs, 0.95, 0);
  if (fam !== 'mage') {
    for (const leg of [legL, legR]) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.55, 8), fam === 'rogue' ? trimMat : outfit);
      shaft.position.y = -0.28;
      const boot = makeBoot(); boot.position.y = -0.62;
      leg.add(shaft, boot); addOutline(shaft, 2.5);
      group.add(leg);
    }
  } else { group.add(legL, legR); }

  // --- torso / body group (animateRig drives body.position.y/rotation/scale) ---
  const body = new THREE.Group(); body.position.y = 0.75; group.add(body);
  if (fam === 'fighter') {
    const chest = new THREE.Mesh(lathe([[0.01, -0.28], [0.30, -0.26], [0.37, -0.05], [0.35, 0.18], [0.29, 0.30], [0.01, 0.34]], 12), outfit);
    chest.castShadow = true; body.add(chest); addOutline(chest, 3.0);
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.62, 12, 1, true, -0.55, 1.1),
      new THREE.MeshToonMaterial({ map: emblemTex(base), gradientMap: toonGradient() }));
    body.add(emblem); addOutline(emblem, 1.5);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.37 * bs, 0.38 * bs, 0.10, 12), trimMat);
    belt.position.y = -0.26; body.add(belt); addOutline(belt, 2.0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.05), dark);
    buckle.position.set(0, -0.26, 0.37 * bs); body.add(buckle); addOutline(buckle, 1.5);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.36 * bs, 0.50 * bs, 0.30, 12, 1, true), outfit);
    skirt.position.y = -0.42; skirt.material.side = THREE.DoubleSide;
    body.add(skirt); addOutline(skirt, 2.5);
    // big pauldrons >= 0.22 head-width + spike
    for (const side of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(-0.17, 0); sh.quadraticCurveTo(0, 0.17, 0.17, 0); sh.quadraticCurveTo(0, -0.05, -0.17, 0);
      const g = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }), outfit);
      g.position.set(side * 0.36 * bs, 0.30, 0);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), trimMat);
      spike.position.set(side * 0.42 * bs, 0.40, 0); spike.rotation.z = -side * 0.5;
      body.add(g, spike); addOutline(g, 2.0); addOutline(spike, 1.5);
    }
    // DEFAULT red cape >= 0.55*H, hangs from shoulders
    const cape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.30, 0.62, 1.25, 12, 1, true, Math.PI * 0.5, Math.PI),
      toonMat('#C0392B', { side: THREE.DoubleSide }));
    cape.position.set(0, 0.45, -0.18); body.add(cape); addOutline(cape, 2.0);
  } else if (fam === 'rogue') {
    // fitted leather chest (narrow shoulders <= 0.85 head-width)
    const chest = new THREE.Mesh(lathe([[0.01, -0.28], [0.26, -0.26], [0.30, -0.05], [0.28, 0.18], [0.24, 0.30], [0.01, 0.34]], 12), outfit);
    chest.castShadow = true; body.add(chest); addOutline(chest, 3.0);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * bs, 0.33 * bs, 0.10, 12), trimMat);
    belt.position.y = -0.26; body.add(belt); addOutline(belt, 2.0);
    for (const side of [-1, 1]) { // >= 2 belt pouches
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.08), dark);
      pouch.position.set(side * 0.22, -0.32, 0.30); body.add(pouch); addOutline(pouch, 1.5);
    }
    for (const side of [-1, 1]) { // arm guards
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.30, 8), trimMat);
      guard.position.set(side * 0.40 * bs, 0.28, 0); body.add(guard); addOutline(guard, 2.0);
    }
  } else { // mage: flowing robe, wide sleeves, sash, hem to ankle
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.55, 1.55, 12, 1, true), outfit);
    robe.position.y = -0.35; robe.material.side = THREE.DoubleSide;
    body.add(robe); addOutline(robe, 2.5);
    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.35, 0.12, 12), trimMat);
    sash.position.y = 0.08; body.add(sash); addOutline(sash, 2.0);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.33, 0.09, 12), dark);
    belt.position.y = -0.05; body.add(belt); addOutline(belt, 2.0);
  }
  // --- arms: sleeve + cuff + hand (fighter: oversized gauntlet) ---
  function makeArm(side) {
    const arm = new THREE.Group(); arm.position.set(side * (fam === 'rogue' ? 0.38 : 0.42) * bs, 1.38, 0);
    const sleeveR = fam === 'mage' ? 0.17 : fam === 'fighter' ? 0.11 : 0.09;
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(sleeveR, sleeveR + 0.02, 0.40, 8), outfit);
    sleeve.position.y = -0.20;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(sleeveR + 0.01, 0.035, 6, 10), trimMat);
    cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.38;
    const handR = fam === 'fighter' ? 0.17 : 0.13; // fighter gauntlet >= 0.20 head-width
    const hand = new THREE.Mesh(new THREE.SphereGeometry(handR, 8, 6), fam === 'fighter' ? dark : skin);
    hand.position.y = -0.48;
    arm.add(sleeve, cuff, hand);
    addOutline(sleeve, 2.5); addOutline(hand, 2.0);
    group.add(arm);
    return arm;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);
  // --- head: ovoid + canvas face decal ---
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.365, 18, 14), skin);
  head.position.y = 1.84; head.scale.set(1.10, 1.0, 0.98); head.castShadow = true;
  group.add(head); addOutline(head, 3.5);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62),
    new THREE.MeshToonMaterial({ map: faceTex(hairColor, outfitColor, fam), gradientMap: toonGradient(), transparent: true }));
  face.position.set(0, 2.02, 0.36); group.add(face); addOutline(face, 1.0);
  // --- hair: cap + highlight band + bangs + side locks + back strands ---
  const hairParts = [];
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  cap.position.y = 1.88; cap.scale.set(1.08, 1.0, 1.05);
  group.add(cap); addOutline(cap, 3.5); hairParts.push(cap);
  const band = new THREE.Mesh(new THREE.SphereGeometry(0.43, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.30), hairHi);
  band.position.y = 1.90; band.scale.set(1.08, 1.0, 1.05);
  group.add(band); hairParts.push(band);
  for (const [bx, by, bz] of [[-0.26, 2.16, 0.30], [0, 2.18, 0.34], [0.26, 2.16, 0.30]]) {
    const b = new THREE.Mesh(strand(0.22, 0.26), hairMat);
    b.position.set(bx, by, bz); b.rotation.x = 0.35; b.rotation.z = bx * 0.8;
    group.add(b); addOutline(b, 2.0); hairParts.push(b);
  }
  for (const side of [-1, 1]) {
    const lk = new THREE.Mesh(strand(0.85, 0.22), hairMat);
    lk.position.set(side * 0.44, 2.02, 0.05); lk.rotation.z = -side * 0.18; lk.rotation.x = 0.08;
    group.add(lk); addOutline(lk, 2.0); hairParts.push(lk);
  }
  for (let i = -1; i <= 1; i++) {
    const s = new THREE.Mesh(strand(1.0, 0.24), hairMat);
    s.position.set(i * 0.22, 2.0, -0.34); s.rotation.x = -0.15;
    group.add(s); addOutline(s, 2.0); hairParts.push(s);
  }
  if (isElf) {
    for (const side of [-1, 1]) {
      const t = new THREE.Mesh(strand(1.35, 0.20), hairMat);
      t.position.set(side * 0.38, 1.95, -0.30); t.rotation.z = -side * 0.25;
      group.add(t); addOutline(t, 2.0); hairParts.push(t);
    }
  }
  if (fam === 'mage') { // ponytail >= 0.6 head-height, tied with a band
    const pony = new THREE.Mesh(strand(0.9, 0.26), hairMat);
    pony.position.set(0.18, 2.1, -0.36); pony.rotation.x = -0.35; pony.rotation.z = -0.25;
    group.add(pony); addOutline(pony, 2.0); hairParts.push(pony);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 6, 10), trimMat);
    tie.position.set(0.10, 2.12, -0.33); tie.rotation.x = Math.PI / 2; tie.rotation.y = 0.4;
    group.add(tie); addOutline(tie, 1.5);
  }
  if (fam === 'rogue') { // hood (default) framing the face
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.5, 10, 1, true), trimMat);
    hood.position.set(0, 2.18, -0.06); hood.rotation.x = 0.15;
    group.add(hood); addOutline(hood, 2.0); hairParts.push(hood);
  }
  // race ears / horns
  if (isElf) {
    const earGeo = new THREE.ConeGeometry(0.07, 0.32, 6);
    const earL = new THREE.Mesh(earGeo, skin); earL.position.set(-0.42, 1.92, 0); earL.rotation.z = Math.PI / 2 - 0.35;
    const earR = earL.clone(); earR.position.x = 0.42; earR.rotation.z = -Math.PI / 2 + 0.35;
    group.add(earL, earR); addOutline(earL, 1.5); addOutline(earR, 1.5);
  } else if (isMajin) {
    const hornGeo = new THREE.ConeGeometry(0.07, 0.26, 6);
    const hornL = new THREE.Mesh(hornGeo, toonMat('#d8b7a0')); hornL.position.set(-0.24, 2.18, 0); hornL.rotation.z = 0.35;
    const hornR = hornL.clone(); hornR.position.x = 0.24; hornR.rotation.z = -0.35;
    group.add(hornL, hornR); addOutline(hornL, 1.5); addOutline(hornR, 1.5);
  }
  // --- class accessories ---
  const swordBlade = (len) => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.07, 0); sh.lineTo(0.07, 0); sh.lineTo(0, len); sh.closePath();
    const b = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }), toonMat('#dfe6ee'));
    addOutline(b, 1.5); return b;
  };
  if (fam === 'fighter') {
    const wpn = new THREE.Group();
    const blade = swordBlade(job === 'warrior' ? 2.0 : 1.6); // 2H for Warrior
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.10), trimMat); guard.position.y = -0.03;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 6), toonMat('#8a5a2b')); grip.position.y = -0.15;
    wpn.add(blade, guard, grip); addOutline(grip, 1.5);
    wpn.position.set(0.1, -0.55, 0.05); armR.add(wpn);
    if (job !== 'warrior') { // Guard / base: shield + 1H
      const shShape = new THREE.Shape();
      shShape.moveTo(-0.30, 0.45); shShape.lineTo(0.30, 0.45); shShape.lineTo(0.30, -0.1);
      shShape.quadraticCurveTo(0, -0.55, -0.30, -0.1); shShape.closePath();
      const shield = new THREE.Mesh(new THREE.ExtrudeGeometry(shShape, { depth: 0.06, bevelEnabled: false }), toonMat('#8fa3bd'));
      shield.material.map = emblemTex('#8fa3bd'); shield.material.needsUpdate = true;
      shield.position.set(-0.14, -0.5, 0); shield.rotation.y = -0.4;
      armL.add(shield); addOutline(shield, 2.0);
    }
  } else if (fam === 'rogue') {
    if (job === 'voyager') { // bow >= 1.2*H (2.6 units) on the left arm
      const bowPts = [new THREE.Vector2(0.01, 0), new THREE.Vector2(0.06, 0), new THREE.Vector2(0.06, 2.6), new THREE.Vector2(0.01, 2.65)];
      const bow = new THREE.Mesh(new THREE.LatheGeometry(bowPts, 6), toonMat('#a0763e'));
      bow.position.set(-0.2, -0.5, 0); armL.add(bow); addOutline(bow, 1.5);
      const d = swordBlade(1.1); // dagger in right hand
      d.position.set(0.1, -0.55, 0.05); armR.add(d);
    } else { // Archer: dual daggers >= 0.5*H (1.1 units)
      for (const arm of [armL, armR]) {
        const d = swordBlade(1.1);
        d.position.set(0.1, -0.55, 0.05); arm.add(d);
      }
    }
  } else { // mage: staff >= 1.4*H with glowing orb >= 0.10*H
    const wpn = new THREE.Group();
    const shaft = new THREE.Mesh(lathe([[0.01, 0], [0.055, 0], [0.05, 2.2], [0.04, 2.6], [0.01, 2.65]], 8), toonMat('#8a6a4b'));
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0),
      toonMat('#7ec8ff', { emissive: '#4aa8ff', emissiveIntensity: 1.2 }));
    crystal.position.y = 2.85;
    const ringM = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 12), trimMat);
    ringM.rotation.x = Math.PI / 2; ringM.position.y = 2.55;
    wpn.add(shaft, crystal, ringM); addOutline(shaft, 1.5); addOutline(crystal, 1.5);
    wpn.position.set(0.1, -0.55, 0.05); armR.add(wpn);
    // glowing hand magic accent on the free hand
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6),
      toonMat('#FF7BD5', { emissive: '#FF7BD5', emissiveIntensity: 1.4 }));
    orb.position.set(0, -0.55, 0.05); armL.add(orb);
    // white wings, span >= 0.9*H (Cleric: bigger wings + halo)
    const wingScale = job === 'cleric' ? 1.15 : 1.0;
    for (const side of [-1, 1]) {
      const wsh = new THREE.Shape();
      wsh.moveTo(0, 0); wsh.quadraticCurveTo(side * 0.9, 0.3, side * 1.05, 0.85);
      wsh.quadraticCurveTo(side * 0.7, 0.55, side * 1.0, 0.35);
      wsh.quadraticCurveTo(side * 0.6, 0.25, side * 0.95, 0.0);
      wsh.quadraticCurveTo(side * 0.5, -0.1, 0, -0.15); wsh.closePath();
      const wing = new THREE.Mesh(new THREE.ExtrudeGeometry(wsh, { depth: 0.04, bevelEnabled: false }), toonMat('#ffffff'));
      wing.position.set(side * 0.25, 1.35, -0.3); wing.rotation.y = side * 0.3;
      wing.scale.setScalar(wingScale);
      group.add(wing); addOutline(wing, 2.0);
    }
    // floating hearts above head (>= 2, pink, >= 0.04*H)
    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, -0.1); heartShape.bezierCurveTo(-0.12, 0.02, -0.08, 0.12, 0, 0.04);
    heartShape.bezierCurveTo(0.08, 0.12, 0.12, 0.02, 0, -0.1);
    for (const [hx, hy] of [[-0.3, 2.65], [0.3, 2.8]]) {
      const h = new THREE.Mesh(new THREE.ExtrudeGeometry(heartShape, { depth: 0.03, bevelEnabled: false }), toonMat('#FF7BD5'));
      h.position.set(hx, hy, 0); group.add(h); addOutline(h, 1.5);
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
    parts: { head, body, armL, armR, legL, legR, hair: hairParts, hat: hatParts, flashMats: [skin, outfit, hairMat, dark] },
  };
}

'''
p.write_text(src[:start] + new + src[end:])
print("rebuilt buildChibi as class families")
