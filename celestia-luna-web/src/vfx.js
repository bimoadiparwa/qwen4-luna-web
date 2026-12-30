// vfx.js — layered, recipe-driven VFX on a pooled sprite system.
// Each skill is a recipe of layers: HDR core (>1.0 for bloom), flipbook
// shell, outer glow, dark smoke/dust (normal blending), sparks, ground
// decal/ring, shockwave. One shared spawner reads recipes; no per-cast
// ParticleSystem allocation. Effects never hide character/HP/numbers:
// renderOrder stays below HP bars (5) / damage numbers (10).
import * as THREE from 'three';
import { makeVFXTextures } from './vfx-textures.js';
import { SFX } from './sfx-presets.js';
import { zzfx } from 'zzfx';
import { shake as gsapShake, popNumber, expandRing } from './fx-timing.js';
import { createQuarksPool, LAYERS } from './quarks-pool.js';

const MAX_LIGHTS = 2;
const QSCALE = { low: 0.4, medium: 0.7, high: 1.0 };

export function createVFX(game) {
  const T = makeVFXTextures();
  const quarks = createQuarksPool(game, T);
  // Particle layers go through three.quarks (batched). The mesh/ring/
  // light layer below stays for decals, rings, bolts and lights.
  function qCore(pos, color, n = 16, life = 0.5) { quarks.spawn(LAYERS.core(color, n, life), pos); }
  function qFlip(pos, n = 20, life = 0.7) { quarks.spawn(LAYERS.flipbook(0xff8a3a, n, life), pos); }
  function qSmoke(pos, n = 10, life = 1.1) { quarks.spawn(LAYERS.smoke(0x4a3a32, n, life), pos); }
  function qSparks(pos, color = 0xffd94a, n = 12, life = 0.45) { quarks.spawn(LAYERS.sparks(color, n, life), pos); }
  const P_MAX = 512;
  const pool = [];
  for (let i = 0; i < P_MAX; i++) {
    const m = new THREE.SpriteMaterial({ map: T.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
    const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 4;
    game.scene.add(s);
    pool.push({ obj: s, vel: new THREE.Vector3(), grav: 0, drag: 0, t: 0, life: 1, spin: 0, base: 1, active: false, tex: 'glow', frame: 0, fadePow: 1, baseCol: new THREE.Color(1, 1, 1) });
  }
  let cursor = 0;
  const take = () => { const p = pool[cursor]; cursor = (cursor + 1) % P_MAX; p.active = false; return p; };

  const lights = [];
  for (let i = 0; i < MAX_LIGHTS; i++) {
    const l = new THREE.PointLight(0xffffff, 0, 9, 1.6); l.visible = false;
    game.scene.add(l); lights.push(l);
  }
  let lightIdx = 0;
  const active = [];
  function flashLight(pos, color, intensity = 30, dist = 10, dur = 0.3) {
    const l = lights[lightIdx]; lightIdx = (lightIdx + 1) % MAX_LIGHTS;
    l.position.set(pos.x, pos.y + 1.2, pos.z); l.color.set(color);
    l.intensity = intensity; l.distance = dist; l.visible = true;
    active.push({ obj: l, t: 0, life: dur, kind: 'light', from: intensity });
  }

  const _boltGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  const _flashGeo = new THREE.SphereGeometry(1, 12, 8);
  const ringCache = new Map();
  const ringGeo = (inner, outer) => {
    const key = `${inner}:${outer}`;
    if (!ringCache.has(key)) {
      const g = new THREE.RingGeometry(inner, outer, 40, 1);
      g.rotateX(-Math.PI / 2); ringCache.set(key, g);
    }
    return ringCache.get(key);
  };
  const matCache = new Map();
  function mat(color, opacity = 0.85, blending = THREE.AdditiveBlending) {
    const key = color + ':' + blending;
    let m = matCache.get(key);
    if (!m) { m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending, fog: true }); matCache.set(key, m); }
    m.opacity = opacity; return m;
  }
  // HDR material: color multiplied above 1.0 so the BloomEffect
  // (luminanceThreshold 1.0) blooms ONLY these cores, not the town.
  function matHDR(color, opacity = 1.0, blending = THREE.AdditiveBlending) {
    const key = 'hdr:' + color + ':' + blending;
    let m = matCache.get(key);
    if (!m) {
      const c = new THREE.Color(color).multiplyScalar(2.4);
      m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending, fog: true });
      matCache.set(key, m);
    }
    m.opacity = opacity; return m;
  }
  const meshPool = [];
  function getMesh(geo) {
    for (const m of meshPool) if (!m.visible && m.geometry === geo) return m;
    const m = new THREE.Mesh(geo, mat(0xffffff, 1)); m.renderOrder = 4; m.visible = false;
    game.scene.add(m); meshPool.push(m); return m;
  }
  function spawnMesh(geo, color, pos, life, kind, extra = {}, opacity = 0.9, blending = THREE.AdditiveBlending) {
    const m = getMesh(geo); m.visible = true;
    m.position.copy(pos); m.material = extra.hdr ? matHDR(color, opacity, blending) : mat(color, opacity, blending);
    m.scale.setScalar(extra.scale ?? 1);
    if (extra.rotY) m.rotation.y = extra.rotY; else m.rotation.y = 0;
    active.push({ obj: m, t: 0, life, kind, ...extra });
    return m;
  }
  // Expanding shockwave ring: mesh scaled from r0 to r1 by GSAP timing.
  function shockwave(pos, radius, color = 0xffe9a8, life = 0.5) {
    const m = spawnMesh(ringGeo(Math.max(0.2, radius - 0.3), radius), color, new THREE.Vector3(pos.x, 0.14, pos.z), life, 'shock', { hdr: true }, 0.9);
    return m;
  }
  const q = () => QSCALE[game.settings?.quality] ?? 0.7;
  const count = (n) => Math.max(1, Math.round(n * q()));
  const pitch = () => 0.9 + Math.random() * 0.2; // ±10%
  function sfx(name, vol = 1) {
    if (!game.settings?.sound) return;
    try { const p = [...SFX[name]]; p[1] = p[1] * vol * pitch(); zzfx(...p); } catch { /* no gesture yet */ }
  }
  // Layered burst: HDR core + main + optional dark smoke (normal blend).
  // Particle bursts now go through three.quarks (batched, 1 draw call per
  // material group). The sprite pool below is retained only for hearts
  // and the heal fountain, which need per-particle heart/glow textures.
  function burst(pos, color, n = 10, opts = {}) {
    qCore(new THREE.Vector3(pos.x, pos.y + (opts.y ?? 0.8), pos.z), color, n, opts.life ?? 0.55);
    if (opts.tex === 'fireBook') qFlip(new THREE.Vector3(pos.x, pos.y + (opts.y ?? 0.8), pos.z), Math.ceil(n / 2), opts.life ?? 0.6);
    return;
  }
  function smokeBurst(pos, n = 8, opts = {}) {
    qSmoke(new THREE.Vector3(pos.x, pos.y + (opts.y ?? 0.6), pos.z), n, opts.life ?? 1.0);
    return;
  }
  function sparks(pos, n = 10, color = 0xffd94a, opts = {}) {
    qSparks(new THREE.Vector3(pos.x, pos.y + (opts.y ?? 0.9), pos.z), color, n, opts.life ?? 0.4);
    return;
  }
  function ring(pos, radius, color = 0xffe9a8, life = 0.4) {
    spawnMesh(ringGeo(Math.max(0.15, radius - 0.25), radius), color, new THREE.Vector3(pos.x, 0.12, pos.z), life, 'ring', { radius });
  }
  function groundRing(pos, radius, color, life = 0.55) {
    spawnMesh(ringGeo(radius * 0.82, radius), color, new THREE.Vector3(pos.x, 0.14, pos.z), life, 'ring', { radius });
  }
  function arc(pos, yaw, range, arcAng, color = 0xfff2b0, life = 0.28, thick = 0.35) {
    const m = spawnMesh(ringGeo(range * 0.55, range), color, new THREE.Vector3(pos.x, 0.85, pos.z), life, 'arc', { rotY: -yaw + Math.PI / 2 });
    m.scale.setScalar(1);
  }
  function groundDecal(pos, radius, color, life = 1.6) {
    // Fading scorch/glow disc at ground level (normal blending, soft).
    spawnMesh(new THREE.CircleGeometry(radius, 24), color, new THREE.Vector3(pos.x, 0.06, pos.z), life, 'decal', { rotY: 0 }, 0.55, THREE.NormalBlending);
  }
  // --- skill effects ---
  function castGlow(pos, color, big = false) {
    burst({ x: pos.x, y: pos.y + 0.4, z: pos.z }, color, big ? 14 : 10, { y: 0.9, up: 1.2, speed: 0.9, life: 0.4, size: 0.4, grav: 0 });
    flashLight(pos, color, big ? 22 : 12, 7, 0.35);
    sfx('cast');
  }
  // Sector wedge (filled arc pie) standing vertically — reads as a blade
  // swing from the gameplay camera, unlike a flat floor ring.
  const wedgeCache = new Map();
  function wedgeGeo(inner, outer, arcAng) {
    const key = `${inner}:${outer}:${arcAng.toFixed(2)}`;
    if (!wedgeCache.has(key)) {
      // Solid pie (no hole): reads as a filled blade arc from any angle.
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.absarc(0, 0, outer, -arcAng / 2, arcAng / 2, false);
      shape.lineTo(0, 0);
      wedgeCache.set(key, new THREE.ShapeGeometry(shape, 24));
    }
    return wedgeCache.get(key);
  }
  function slash(pos, yaw, range, arcAng, color = 0xfff2b0, big = false) {
    // Vertical HDR sector wedge (blade wall) + a ground-projected sector
    // (flat, unmistakable from the elevated gameplay camera). Both read
    // as a swing at dist 12; either angle alone was too subtle.
    const wedge = spawnMesh(wedgeGeo(0.15 * range, range, arcAng), color, new THREE.Vector3(pos.x, 0.9, pos.z), big ? 0.45 : 0.36, 'arc', { rotY: -yaw, hdr: true }, 0.95);
    wedge.scale.set(1, 1, 1);
    const groundWedge = spawnMesh(wedgeGeo(0.15 * range, range, arcAng), color, new THREE.Vector3(pos.x, 0.12, pos.z), big ? 0.45 : 0.36, 'arc', { rotY: -yaw, hdr: true }, 0.9);
    groundWedge.rotation.x = -Math.PI / 2;
    groundWedge.scale.set(1, 1, 1);
    qCore(new THREE.Vector3(pos.x, pos.y + 0.9, pos.z), color, big ? 18 : 12, 0.45);
    qSparks(new THREE.Vector3(pos.x, pos.y + 0.9, pos.z), color, big ? 16 : 10, 0.4);
    if (big) ring(pos, range, color, 0.4);
    sfx('whoosh');
  }
  function whirl(pos) {
    // Full 360-degree band at torso height, HDR core + edge, held 0.55s.
    const band = spawnMesh(ringGeo(0.8, 3.4), 0xffd94a, new THREE.Vector3(pos.x, 1.0, pos.z), 0.55, 'whirl', { hdr: true }, 0.95);
    band.scale.set(1, 1, 1);
    qSmoke(new THREE.Vector3(pos.x, pos.y + 0.15, pos.z), 16, 0.8);
    qSparks(new THREE.Vector3(pos.x, pos.y + 0.6, pos.z), 0xffd94a, 14, 0.45);
    groundRing(pos, 3.4, 0xffd94a, 0.6);
    shockwave(pos, 3.4, 0xffd94a, 0.45);
    flashLight(pos, 0xffd94a, 18, 8, 0.4);
    sfx('whoosh'); sfx('impact', 0.6);
  }
  // Charge trail: HDR afterimage ghost + ground dust at each step.
  function chargeStep(pos, yaw) {
    ghost(pos, yaw);
    qSmoke(new THREE.Vector3(pos.x, pos.y + 0.2, pos.z), 2, 0.4);
    qSparks(new THREE.Vector3(pos.x, pos.y + 0.6, pos.z), 0xffe9a8, 2, 0.3);
  }
  // Earthbreak: layered impact, NOT a flat dome.
  function earthbreak(pos, radius = 4.0) {
    // 1) HDR white-hot core flash (blooms above threshold 1.0).
    const core = spawnMesh(_flashGeo, 0xffffff, new THREE.Vector3(pos.x, pos.y + 0.8, pos.z), 0.3, 'flash', { scale: 1.6, hdr: true }, 1.0);
    core.scale.set(1.6, 1.1, 1.6);
    // 2) Flipbook dust burst (8x8 sheet, FrameOverLife).
    qFlip(new THREE.Vector3(pos.x, pos.y + 0.7, pos.z), 28, 0.8);
    // 3) DARK dust/smoke (normal blending, depthWrite off) — mandatory.
    qSmoke(new THREE.Vector3(pos.x, pos.y + 0.5, pos.z), 18, 1.2);
    // 4) Debris/sparks with gravity.
    qSparks(new THREE.Vector3(pos.x, pos.y + 0.5, pos.z), 0xffd94a, 22, 0.55);
    // 5) Ground crack (dark radial cracks, normal blending) + ring
    // decal at TRUE radius + expanding shockwave. No filled disc —
    // a filled circle reads as a flat dome.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.random() * 0.3;
      const crack = spawnMesh(new THREE.PlaneGeometry(radius * 0.8, 0.22), 0x3a2a1a, new THREE.Vector3(pos.x + Math.cos(a) * radius * 0.4, 0.05, pos.z + Math.sin(a) * radius * 0.4), 2.0, 'decal', { rotY: -a }, 0.9, THREE.NormalBlending);
      crack.rotation.x = -Math.PI / 2;
    }
    groundRing(pos, radius, 0xffd94a, 0.6);
    shockwave(pos, radius, 0xffe9a8, 0.5);
    // 6) HDR dust ring at feet (height-faded, no hard disc line).
    flashLight(pos, 0xff8a3a, 34, 11, 0.4);
    sfx('impact'); sfx('whoosh', 0.6);
  }
  function shield(pos) {
    const m = spawnMesh(new THREE.SphereGeometry(1.55, 20, 14), 0x7db4e8, new THREE.Vector3(pos.x, 1.1, pos.z), 0.45, 'bubble');
    m.material.depthWrite = false;
    ring(pos, 2.0, 0x7db4e8, 0.45); groundRing(pos, 2.0, 0x7db4e8);
    burst({ x: pos.x, y: pos.y + 0.4, z: pos.z }, 0x9ad0ff, 14, { y: 1.1, up: 1.4, speed: 1.6, life: 0.5, size: 0.35, grav: 0 });
    flashLight(pos, 0x7db4e8, 20, 8, 0.4);
  }
  function ghost(pos, yaw) {
    const m = spawnMesh(new THREE.PlaneGeometry(0.9, 1.6), 0x9ad0ff, new THREE.Vector3(pos.x, 0.9, pos.z), 0.35, 'ghost', { rotY: yaw });
    m.material.opacity = 0.55;
  }
  function lightning(from, to, color = 0x9ad0ff) {
    // Jagged bolt: regenerated geometry along a zig-zag path, 3D cylinders
    // (visible from every angle), HDR white core + cyan/violet glow.
    const segs = 5; const pts = [];
    for (let i = 0; i <= segs; i++) {
      const k = i / segs;
      pts.push(new THREE.Vector3(from.x + (to.x - from.x) * k + (i && i < segs ? (Math.random() - .5) * 1.1 : 0),
        from.y + 1.1 + (to.y - from.y) * k + (i && i < segs ? Math.random() * 0.6 : 0),
        from.z + (to.z - from.z) * k + (i && i < segs ? (Math.random() - .5) * 1.1 : 0)));
    }
    const _up = new THREE.Vector3(0, 1, 0);
    // Three passes, thick and bright: violet glow shell, cyan mid,
    // white HDR core. Life 0.7s so the bolt persists across the capture
    // window and connects staff crystal -> target at dist 12.
    for (const [radius, col, op] of [[0.34, 0xb46aff, 0.65], [0.22, 0x9ad0ff, 0.85], [0.12, 0xffffff, 1.0]]) {
      for (let i = 0; i < segs; i++) {
        const a = pts[i], b = pts[i + 1];
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        const m = spawnMesh(_boltGeo, col, new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), 0.7, 'bolt', { scale: radius }, op);
        m.scale.set(radius, len, radius);
        m.quaternion.setFromUnitVectors(_up, dir.normalize());
      }
    }
    const m = spawnMesh(_flashGeo, 0xffffff, new THREE.Vector3(to.x, to.y + 1.0, to.z), 0.3, 'flash', {}, 1.0);
    m.scale.set(1.6, 2.0, 1.6);
    groundRing(to, 1.8, 0x9ad0ff, 0.45);
    qCore(new THREE.Vector3(to.x, to.y + 1.0, to.z), color, 26, 0.6);
    qSparks(new THREE.Vector3(to.x, to.y + 1.0, to.z), 0x9ad0ff, 20, 0.5);
    flashLight(to, color, 32, 11, 0.35);
    sfx('lightning');
  }
  function explosion(pos, color = 0xff8a3a, radius = 2.2) {
    // Localized quarks burst: HDR core + flipbook shell + dark smoke
    // + sparks, plus mesh flash core, ground decal, ring, pooled light.
    const core = spawnMesh(_flashGeo, 0xffffff, new THREE.Vector3(pos.x, pos.y + 1.0, pos.z), 0.22, 'flash', { scale: 1.3 }, 0.95);
    core.scale.set(1.3, 1.6, 1.3);
    qCore(new THREE.Vector3(pos.x, pos.y + 1.0, pos.z), color, 20, 0.5);
    qFlip(new THREE.Vector3(pos.x, pos.y + 1.0, pos.z), 24, 0.7);
    qSmoke(new THREE.Vector3(pos.x, pos.y + 0.7, pos.z), 12, 1.1);
    qSparks(new THREE.Vector3(pos.x, pos.y + 1.0, pos.z), 0xffb03a, 16);
    groundDecal(pos, radius, 0xff8a3a, 1.6);
    groundRing(pos, radius, color, 0.5);
    flashLight(pos, color, 40, 12, 0.4);
    sfx('impact'); sfx('whoosh', 0.5);
  }
  function nova(pos, radius, color = 0xff7a2a) {
    groundRing(pos, radius, color, 0.7); groundRing(pos, radius * 0.7, 0xffd94a, 0.6);
    qFlip(new THREE.Vector3(pos.x, pos.y + 0.6, pos.z), 24, 0.7);
    qSmoke(new THREE.Vector3(pos.x, pos.y + 0.4, pos.z), 10, 1.0);
    qSparks(new THREE.Vector3(pos.x, pos.y + 0.4, pos.z), 0xffb03a, 14);
    groundDecal(pos, radius, color, 1.8);
    flashLight(pos, color, 30, 12, 0.4);
    sfx('impact');
  }
  function hearts(pos, n = 8) {
    for (let i = 0; i < count(n); i++) {
      const p = take(); p.active = true; p.obj.visible = true;
      p.tex = 'heart'; p.obj.material.map = T.heart;
      p.obj.material.blending = THREE.AdditiveBlending;
      p.obj.position.set(pos.x + (Math.random() - .5) * 1.2, pos.y + 0.9 + Math.random() * 0.4, pos.z + (Math.random() - .5) * 1.2);
      p.vel.set((Math.random() - .5) * 0.5, 2.0 + Math.random() * 1.0, (Math.random() - .5) * 0.5);
      p.grav = -0.3; p.drag = 0; p.t = 0; p.life = 1.3 + Math.random() * 0.4;
      p.spin = (Math.random() - .5) * 1.2; p.base = 0.62; p.obj.scale.set(p.base, p.base, 1);
      p.obj.material.color.set(Math.random() < 0.5 ? 0xff5a9a : 0xffd94a); p.obj.material.opacity = 1;
    }
  }
  function heal(pos) {
    for (let i = 0; i < count(30); i++) {
      const p = take(); p.active = true; p.obj.visible = true;
      p.tex = 'glow'; p.obj.material.map = T.glow;
      p.obj.material.blending = THREE.AdditiveBlending;
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.85;
      p.obj.position.set(pos.x + Math.cos(a) * r, pos.y + 0.1, pos.z + Math.sin(a) * r);
      p.vel.set(Math.cos(a) * 0.35, 2.2 + Math.random() * 1.6, Math.sin(a) * 0.35);
      p.grav = -0.5; p.drag = 0; p.t = 0; p.life = 1.2 + Math.random() * 0.5;
      p.spin = (Math.random() - .5) * 2; p.base = 0.42 + Math.random() * 0.18; p.obj.scale.set(p.base, p.base, 1);
      p.obj.material.color.set(Math.random() < 0.55 ? 0x6affa0 : 0xffe98a); p.obj.material.opacity = 1;
    }
    groundRing(pos, 1.9, 0x6affa0, 0.8); ring(pos, 1.4, 0xffe98a, 0.6);
    const col = spawnMesh(new THREE.CylinderGeometry(0.45, 0.6, 2.6, 12, 1, true), 0x8affb0, new THREE.Vector3(pos.x, 1.3, pos.z), 0.7, 'pillar', {}, 0.3);
    col.material.side = THREE.DoubleSide;
    flashLight(pos, 0x6affa0, 22, 9, 0.5);
    hearts(pos, 14);
    sfx('heal'); sfx('sparkle', 0.7);
  }
  function hitFlash(pos, crit = false) {
    burst(pos, crit ? 0xffd94a : 0xffffff, crit ? 12 : 7, { y: 1.0, up: 2.2, speed: 2.4, life: 0.35, size: 0.3 });
    spawnMesh(new THREE.PlaneGeometry(1.2, 1.6), 0xffffff, new THREE.Vector3(pos.x, pos.y + 0.9, pos.z), 0.12, 'ghost', {});
    sfx('hitFlash');
  }
  function levelUp(pos) {
    // Edge-only pillar: thin shell (0.07) + a slim inner tube (0.12),
    // so the character's full body stays visible through it.
    const m = spawnMesh(new THREE.CylinderGeometry(0.38, 0.55, 3.4, 14, 1, true), 0xffe9a8, new THREE.Vector3(pos.x, 1.8, pos.z), 1.4, 'pillar', { baseOp: 0.07 }, 0.07);
    m.material.side = THREE.DoubleSide;
    const core = spawnMesh(new THREE.CylinderGeometry(0.06, 0.09, 3.4, 8, 1, true), 0xffffff, new THREE.Vector3(pos.x, 1.8, pos.z), 1.4, 'pillar', { baseOp: 0.12 }, 0.12);
    core.material.side = THREE.DoubleSide;
    ring(pos, 2.6, 0xffd94a, 0.6); groundRing(pos, 2.0, 0xffd94a, 0.7);
    // Burst stays low (feet level) so it never washes the torso/face.
    qCore(new THREE.Vector3(pos.x, pos.y + 0.3, pos.z), 0xffd94a, 16, 0.7);
    qSparks(new THREE.Vector3(pos.x, pos.y + 0.3, pos.z), 0xffd94a, 10, 0.5);
    hearts(pos, 10);
    flashLight(pos, 0xffd94a, 26, 10, 0.6);
    sfx('levelUp'); sfx('chime', 0.7);
  }
  function questComplete(pos) {
    burst(pos, 0xffe9a8, 20, { y: 1.4, up: 2.6, speed: 1.8, life: 0.8, size: 0.36, grav: 0 });
    ring(pos, 2.2, 0xffe9a8, 0.5); flashLight(pos, 0xffe9a8, 20, 9, 0.4);
  }
  function death(pos) {
    burst(pos, 0xb8a8e8, 24, { y: 1.2, up: 2.4, speed: 2, life: 1.1, size: 0.4, grav: -0.6 });
  }
  function respawn(pos) {
    burst(pos, 0xffffff, 20, { y: 0.4, up: 2.6, speed: 1.8, life: 0.8, size: 0.38 });
    ring(pos, 2.0, 0xffffff, 0.5); flashLight(pos, 0xffffff, 28, 10, 0.4);
  }
  let vignette = null, vigT = 0;
  function hurtFlash() {
    if (!vignette) { vignette = document.createElement('div'); vignette.id = 'hurt-vignette'; vignette.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;box-shadow:inset 0 0 140px 50px rgba(220,40,40,.85);opacity:0;transition:opacity .35s'; document.body.appendChild(vignette); }
    vignette.style.opacity = '1'; vigT = 0.28;
  }
  function update(dt) {
    quarks.update(dt);
    if (vigT > 0) { vigT -= dt; if (vigT <= 0 && vignette) vignette.style.opacity = '0'; }
    for (let i = pool.length - 1; i >= 0; i--) {
      const p = pool[i]; if (!p.active) continue;
      p.t += dt; const k = p.t / p.life;
      if (k >= 1) { p.active = false; p.obj.visible = false; continue; }
      if (p.drag) p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      // curl-ish turbulence: cheap sin/cos field so smoke rolls
      p.vel.x += Math.sin(p.t * 5 + p.base * 10) * 0.6 * dt;
      p.vel.z += Math.cos(p.t * 4.5 + p.base * 8) * 0.6 * dt;
      p.vel.y -= p.grav * dt;
      p.obj.position.addScaledVector(p.vel, dt);
      p.obj.material.rotation += p.spin * dt;
      // flipbook advance: 64 frames over life via UV offset on the sheet
      if (p.tex === 'fireBook' || p.tex === 'smokeBook') {
        const frame = Math.min(63, Math.floor(k * 64));
        if (frame !== p.frame) {
          p.frame = frame;
          const sheet = p.obj.material.map;
          if (sheet && sheet.repeat) {
            sheet.repeat.set(0.125, 0.125);
            sheet.offset.set((frame % 8) / 8, Math.floor(frame / 8) / 8);
          }
        }
      } else if (p.obj.material.map && p.obj.material.map.repeat) {
        p.obj.material.map.repeat.set(1, 1);
        p.obj.material.map.offset.set(0, 0);
      }
      // non-linear fade: fast in, slow decay; height fade near ground
      let op = Math.pow(1 - k, p.fadePow);
      const hFade = Math.min(1, p.obj.position.y / 0.35);
      p.obj.material.opacity = op * (p.obj.material.blending === THREE.NormalBlending ? 0.55 : 1) * hFade;
      const s = p.base * (1 - k * 0.4); p.obj.scale.set(s, s, 1);
    }
    for (let i = active.length - 1; i >= 0; i--) {
      const fx = active[i]; fx.t += dt; const k = Math.min(1, fx.t / fx.life);
      const fade = fx.kind === 'light' ? 1 : 1 - k;
      if (fx.kind === 'ring') { const s = 1 + k * 0.35; fx.obj.scale.set(s, 1, s); }
      else if (fx.kind === 'shock') { const s = 1 + k * 1.6; fx.obj.scale.set(s, 1, s); }
      else if (fx.kind === 'arc') fx.obj.scale.setScalar(1 + k * 0.3);
      else if (fx.kind === 'whirl') fx.obj.rotation.y += dt * 14;
      else if (fx.kind === 'pillar') fx.obj.scale.set(1 + k * 0.4, 1, 1 + k * 0.4);
      else if (fx.kind === 'light') fx.obj.intensity = fx.from * (1 - k);
      else if (fx.kind === 'ghost') fx.obj.quaternion.copy(game.camera.quaternion);
      // Pillar uses its own low opacity (fx.baseOp) so the character
      // stays visible; all other effects fade 0.9 -> 0.
      if (fx.kind !== 'light') fx.obj.material.opacity = (fx.baseOp ?? 0.9) * fade;
      if (fx.t >= fx.life) {
        if (fx.kind === 'light') { fx.obj.visible = false; fx.obj.intensity = 0; }
        else { fx.obj.visible = false; fx.obj.material.opacity = 1; }
        active.splice(i, 1);
      }
    }
  }
  return {
    burst, ring, arc, slash, whirl, shield, ghost, lightning, explosion, nova, heal, hearts,
    hitFlash, castGlow, levelUp, questComplete, death, respawn, hurtFlash, update,
    smokeBurst, sparks, groundDecal, groundRing, flashLight, earthbreak, chargeStep, shockwave,
    slashArc: (pos, yaw, range, arcAng) => arc(pos, yaw, range, arcAng, 0xfff2b0, 0.26),
    trail: (pos) => burst({ x: pos.x, y: pos.y, z: pos.z }, 0x9ad0ff, 5, { y: 0.7, up: 0.8, speed: 0.8, life: 0.3, size: 0.3, grav: 0 }),
    _activeCount: () => pool.filter(p => p.active).length,
    _quarks: () => ({ active: quarks.activeCount(), particles: quarks.particleCount(), batches: quarks.renderer.batches.length }),
  };
}
