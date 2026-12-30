#!/usr/bin/env python3
"""Splice a new Gate-3 buildChibi into src/player.js (region between the
chibi-builder banner and addJobGear). No gameplay/stats/save changes."""
from pathlib import Path

p = Path("src/player.js")
src = p.read_text()
start = src.index("// ---------- chibi builder ----------")
end = src.index("function addJobGear")
new = r'''// ---------- chibi builder ----------
// Gate-3 shaped character: H = 2.2 units, head = 33% of H, oversized
// boots, lathed chest plate + emblem, canvas-texture face, extruded-ribbon
// hair strands with a lighter top band. Returns {group, parts}.
// All silhouette meshes carry pixel-constant outlines; no per-frame alloc.
export function buildChibi({ race = 'human', hairColor = '#6b4a2b', outfitColor = '#4a7bb0', skinColor = '#ffe0c2', weapon = null, job = null, equip = null } = {}) {
  const group = new THREE.Group();
  const trimColor = '#f2a65a'; // contrasting trim (gold) for every stack
  const skin = toonMat(skinColor);
  const outfit = toonMat(outfitColor);
  const hairMat = toonMat(hairColor);
  const hairHi = toonMat(mixHex(hairColor, '#ffffff', 0.25)); // top highlight band
  const dark = toonMat('#4a3a2c');
  const trim = toonMat(trimColor);
  const isElf = race === 'elf';
  const isMajin = race === 'majin';
  const bs = isMajin ? 1.06 : (isElf ? 0.96 : 1); // subtle race scale

  // --- boots: lathed oversized boot (0.14*H tall), toe + sole band ---
  function makeBoot() {
    const pts = [];
    for (const [r, y] of [[0.01, 0], [0.14, 0.0], [0.16, 0.06], [0.15, 0.22], [0.13, 0.31], [0.10, 0.33], [0.01, 0.33]]) {
      pts.push(new THREE.Vector2(r, y));
    }
    const boot = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), dark);
    boot.position.z = 0.06; // toe forward
    const sole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.06, 10), trim);
    sole.position.set(0, 0.03, 0.06);
    const g = new THREE.Group();
    g.add(boot, sole);
    addOutline(boot, 2.5); addOutline(sole, 2.0);
    return g;
  }
  // --- legs: tapered shaft + cuff, hip pivot ---
  const legL = new THREE.Group(); legL.position.set(-0.16 * bs, 0.95, 0);
  const legR = new THREE.Group(); legR.position.set(0.16 * bs, 0.95, 0);
  for (const leg of [legL, legR]) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.55, 8), outfit);
    shaft.position.y = -0.28;
    const boot = makeBoot(); boot.position.y = -0.62;
    leg.add(shaft, boot);
    addOutline(shaft, 2.5);
    group.add(leg);
  }
  // --- torso: lathed chest plate, belt, flared skirt, shoulder guards ---
  const body = new THREE.Group(); body.position.y = 0.75; group.add(body);
  const chestProfile = [];
  for (const [r, y] of [[0.01, -0.28], [0.30, -0.26], [0.36, -0.05], [0.34, 0.18], [0.28, 0.30], [0.01, 0.34]]) {
    chestProfile.push(new THREE.Vector2(r * bs, y));
  }
  const chest = new THREE.Mesh(new THREE.LatheGeometry(chestProfile, 12), outfit);
  chest.castShadow = true; body.add(chest); addOutline(chest, 3.0);
  // emblem plate on the chest (canvas texture, own mesh + outline)
  const emblem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.62, 12, 1, true, -0.55, 1.1),
    new THREE.MeshToonMaterial({ map: emblemTex(outfitColor), gradientMap: toonGradient() }));
  emblem.position.set(0, 0.02, 0.0); emblem.scale.set(1, 1, 1);
  body.add(emblem); addOutline(emblem, 1.5);
  // belt with buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.37 * bs, 0.38 * bs, 0.10, 12), trim);
  belt.position.y = -0.26; body.add(belt); addOutline(belt, 2.0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.05), dark);
  buckle.position.set(0, -0.26, 0.37 * bs); body.add(buckle); addOutline(buckle, 1.5);
  // flared skirt (radial segments, scalloped hem)
  const skirtGeo = new THREE.CylinderGeometry(0.36 * bs, 0.50 * bs, 0.30, 12, 1, true);
  const sp = skirtGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    if (sp.getY(i) < -0.1) sp.setY(i, sp.getY(i) + Math.sin((i % 12) * 0.52) * 0.02);
  }
  skirtGeo.computeVertexNormals();
  const skirt = new THREE.Mesh(skirtGeo, outfit);
  skirt.position.y = -0.42; skirt.material.side = THREE.DoubleSide;
  body.add(skirt); addOutline(skirt, 2.5);
  // shoulder guards: extruded half-moon + spike
  function makeGuard(side) {
    const sh = new THREE.Shape();
    sh.moveTo(-0.14, 0); sh.quadraticCurveTo(0, 0.16, 0.14, 0); sh.quadraticCurveTo(0, -0.05, -0.14, 0);
    const g = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }), outfit);
    g.position.set(side * 0.34 * bs, 0.30, 0);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), trim);
    spike.position.set(side * 0.40 * bs, 0.38, 0); spike.rotation.z = -side * 0.5;
    body.add(g, spike); addOutline(g, 2.0); addOutline(spike, 1.5);
  }
  makeGuard(-1); makeGuard(1);
  // --- arms: tapered sleeve + cuff ring + hand, shoulder pivots ---
  function makeArm(side) {
    const arm = new THREE.Group(); arm.position.set(side * 0.42 * bs, 1.38, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.40, 8), outfit);
    sleeve.position.y = -0.20;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.035, 6, 10), trim);
    cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.38;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), skin);
    hand.position.y = -0.48;
    arm.add(sleeve, cuff, hand);
    addOutline(sleeve, 2.5); addOutline(hand, 2.0);
    group.add(arm);
    return arm;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);
  // --- head: ovoid (width 1.10x height) + canvas face plate ---
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.365, 18, 14), skin);
  head.position.y = 1.84; head.scale.set(1.10, 1.0, 0.98); head.castShadow = true;
  group.add(head); addOutline(head, 3.5);
  const face = new THREE.Mesh(
    new THREE.CylinderGeometry(0.395, 0.395, 0.62, 16, 1, true, -0.62, 1.24),
    new THREE.MeshToonMaterial({ map: faceTex(hairColor, outfitColor), gradientMap: toonGradient(), transparent: true }));
  face.position.y = 1.84; group.add(face); addOutline(face, 1.0);
  // --- hair: cap + lighter top band + 3 bangs + 2 side locks + 3 back strands ---
  const hairParts = [];
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  cap.position.y = 1.88; cap.scale.set(1.08, 1.0, 1.05);
  group.add(cap); addOutline(cap, 3.5); hairParts.push(cap);
  const band = new THREE.Mesh(new THREE.SphereGeometry(0.43, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.30), hairHi);
  band.position.y = 1.90; band.scale.set(1.08, 1.0, 1.05);
  group.add(band); hairParts.push(band);
  const strand = (len, w) => {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0); sh.quadraticCurveTo(-w / 2, -len * 0.5, 0, -len);
    sh.quadraticCurveTo(w / 2, -len * 0.5, w / 2, 0); sh.quadraticCurveTo(0, w * 0.4, -w / 2, 0);
    return new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false });
  };
  const bangs = [];
  for (const [bx, by, bz] of [[-0.26, 2.08, 0.34], [0, 2.10, 0.38], [0.26, 2.08, 0.34]]) {
    const b = new THREE.Mesh(strand(0.34, 0.30), hairMat);
    b.position.set(bx, by, bz); b.rotation.x = 0.35; b.rotation.z = bx * 0.8;
    group.add(b); addOutline(b, 2.0); bangs.push(b); hairParts.push(b);
  }
  const locks = [];
  for (const side of [-1, 1]) {
    const lk = new THREE.Mesh(strand(0.85, 0.22), hairMat);
    lk.position.set(side * 0.44, 2.02, 0.05); lk.rotation.z = -side * 0.18; lk.rotation.x = 0.08;
    group.add(lk); addOutline(lk, 2.0); locks.push(lk); hairParts.push(lk);
  }
  const backStrands = [];
  for (let i = -1; i <= 1; i++) {
    const s = new THREE.Mesh(strand(1.0, 0.24), hairMat);
    s.position.set(i * 0.22, 2.0, -0.34); s.rotation.x = -0.15;
    group.add(s); addOutline(s, 2.0); backStrands.push(s); hairParts.push(s);
  }
  if (isElf) { // long elf tails (extra back strands)
    for (const side of [-1, 1]) {
      const t = new THREE.Mesh(strand(1.35, 0.20), hairMat);
      t.position.set(side * 0.38, 1.95, -0.30); t.rotation.z = -side * 0.25;
      group.add(t); addOutline(t, 2.0); backStrands.push(t); hairParts.push(t);
    }
  }
  // race ears / horns (shaped, small)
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
  if (weapon === 'sword') {
    const wpn = new THREE.Group();
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.07, 0); bladeShape.lineTo(0.07, 0); bladeShape.lineTo(0, 1.6); bladeShape.closePath();
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(bladeShape, { depth: 0.04, bevelEnabled: false }), toonMat('#dfe6ee'));
    blade.position.z = -0.02;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.10), trim);
    guard.position.y = -0.03;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 6), toonMat('#8a5a2b'));
    grip.position.y = -0.15;
    wpn.add(blade, guard, grip); addOutline(blade, 1.5); addOutline(grip, 1.5);
    wpn.position.set(0.1, -0.55, 0.05); armR.add(wpn);
    // shield on the left arm: extruded disc with emblem texture
    const shShape = new THREE.Shape();
    shShape.moveTo(-0.30, 0.45); shShape.lineTo(0.30, 0.45); shShape.lineTo(0.30, -0.1);
    shShape.quadraticCurveTo(0, -0.55, -0.30, -0.1); shShape.closePath();
    const shield = new THREE.Mesh(new THREE.ExtrudeGeometry(shShape, { depth: 0.06, bevelEnabled: false }), toonMat('#8fa3bd'));
    shield.material.map = emblemTex('#8fa3bd'); shield.material.needsUpdate = true;
    shield.position.set(-0.14, -0.5, 0); shield.rotation.y = -0.4;
    armL.add(shield); addOutline(shield, 2.0);
  } else if (weapon === 'dagger') {
    const wpn = new THREE.Group();
    const dShape = new THREE.Shape();
    dShape.moveTo(-0.05, 0); dShape.lineTo(0.05, 0); dShape.lineTo(0, 1.05); dShape.closePath();
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(dShape, { depth: 0.03, bevelEnabled: false }), toonMat('#e8eef5'));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.18, 6), toonMat('#4a6b8a'));
    grip.position.y = -0.1;
    wpn.add(blade, grip); addOutline(blade, 1.5);
    wpn.position.set(0.1, -0.55, 0.05); armR.add(wpn);
  } else if (weapon === 'staff') {
    const wpn = new THREE.Group();
    const shaftPts = [new THREE.Vector2(0.01, 0), new THREE.Vector2(0.055, 0), new THREE.Vector2(0.05, 2.2), new THREE.Vector2(0.04, 2.6), new THREE.Vector2(0.01, 2.65)];
    const shaft = new THREE.Mesh(new THREE.LatheGeometry(shaftPts, 8), toonMat('#8a6a4b'));
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0),
      toonMat('#f5a623', { emissive: '#e0532a', emissiveIntensity: 0.9 }));
    crystal.position.y = 2.85;
    const ringM = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 6, 12), trim);
    ringM.rotation.x = Math.PI / 2; ringM.position.y = 2.55;
    wpn.add(shaft, crystal, ringM); addOutline(shaft, 1.5); addOutline(crystal, 1.5);
    wpn.position.set(0.1, -0.55, 0.05); armR.add(wpn);
  }
  // mage wings: two feathered extruded wings, back-mounted
  if (weapon === 'staff') {
    for (const side of [-1, 1]) {
      const wsh = new THREE.Shape();
      wsh.moveTo(0, 0); wsh.quadraticCurveTo(side * 0.9, 0.3, side * 1.05, 0.85);
      wsh.quadraticCurveTo(side * 0.7, 0.55, side * 1.0, 0.35);
      wsh.quadraticCurveTo(side * 0.6, 0.25, side * 0.95, 0.0);
      wsh.quadraticCurveTo(side * 0.5, -0.1, 0, -0.15); wsh.closePath();
      const wing = new THREE.Mesh(new THREE.ExtrudeGeometry(wsh, { depth: 0.04, bevelEnabled: false }), toonMat('#ffffff'));
      wing.position.set(side * 0.25, 1.35, -0.3); wing.rotation.y = side * 0.3;
      group.add(wing); addOutline(wing, 2.0);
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

// --- helpers: face/emblem canvas textures (created once per build; cached
// by color key so repeated builds share the same texture) ---
const _faceCache = new Map();
function faceTex(hairColor, outfitColor) {
  const key = `${hairColor}|${outfitColor}`;
  if (_faceCache.has(key)) return _faceCache.get(key);
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 512);
  const H = 512; // head height in texture space
  const eyeH = 0.34 * H, eyeW = 0.30 * 512; // head width in texture space
  const rim = '#3a2c22';
  for (const side of [-1, 1]) {
    const cx = 256 + side * 0.22 * 512;
    const cy = (1 - 0.58) * H + eyeH / 2; // y measured from chin (bottom)
    const ex = cx, ey = cy;
    // eye white: big oval
    g.fillStyle = '#ffffff';
    g.beginPath(); g.ellipse(ex, ey, eyeW / 2, eyeH / 2, 0, 0, Math.PI * 2); g.fill();
    // iris: 60% of eye height, class color
    const irisR = eyeH * 0.30;
    g.fillStyle = outfitColor;
    g.beginPath(); g.ellipse(ex, ey + eyeH * 0.04, irisR * 0.85, irisR, 0, 0, Math.PI * 2); g.fill();
    // dark rim + pupil
    g.fillStyle = rim;
    g.beginPath(); g.arc(ex, ey + eyeH * 0.04, irisR * 0.45, 0, Math.PI * 2); g.fill();
    // two highlights: large upper-outer, small lower-inner
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(ex - side * eyeW * 0.18, ey - eyeH * 0.30, eyeW * 0.22, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(ex + side * eyeW * 0.18, ey + eyeH * 0.28, eyeW * 0.10, 0, Math.PI * 2); g.fill();
    // brow: thin arc above eye, hair color darkened
    g.strokeStyle = shade(hairColor, -40); g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.ellipse(ex, ey - eyeH * 0.78, eyeW * 0.45, eyeH * 0.14, 0, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    // blush: ellipse, below eye
    g.fillStyle = 'rgba(245,120,110,0.85)';
    g.beginPath(); g.ellipse(cx + side * 0.08 * 512, ey + eyeH * 0.95, 0.18 * 512 / 2, 0.07 * H / 2, 0, 0, Math.PI * 2); g.fill();
  }
  // mouth: small cat arc
  g.strokeStyle = rim; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.arc(256, 470, 16, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  _faceCache.set(key, tex);
  return tex;
}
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

'''
p.write_text(src[:start] + new + src[end:])
print("spliced buildChibi")
