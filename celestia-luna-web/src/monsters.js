// monsters.js — mob factory: wander -> aggro -> chase -> attack, with hop
// animation, HP bars, squash death, respawn, and gold/exp loot.
// Type-parameterized: slimes hop and lunge; boars wander, then telegraph a
// wind-up and dash-charge the player (charge state machine below).

import * as THREE from 'three';
import { toonMat, addOutline, toonGradient, mergeStaticChildren } from './toon.js';

const MOB_NAMES = { slime: 'Slime', boar: 'Boar', boss: 'Giant Slime' };

// name + level plaque drawn on a canvas, floated above the HP bar
function makeMobLabel(text, color, sizeScale = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 26px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(40,28,18,0.9)';
  ctx.strokeText(text, 128, 32);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false }));
  sprite.scale.set(1.9 * sizeScale, 0.48 * sizeScale, 1);
  sprite.renderOrder = 10;
  return sprite;
}

const MOB_TYPES = {
  slime: {
    // tuned so a Lv1 player can kill one and survive a small pack: a hit
    // costs ~2 HP after DEF (was ~5), aggro reaches 4.5 (was 6.5), and
    // hits land every 2.2s (was 1.6s) at chase speed 2.6 (was 3.2).
    hp: 60, atk: 5, def: 1, exp: 25, goldMin: 6, goldMax: 14, level: 2,
    speed: 2.6, aggroR: 4.5, leash: 22, attackR: 1.7, attackCd: 2.2,
    respawn: 12, color: 0x6fc47f, emissive: 0x2a6b45, scale: 0.62,
    hopAmp: 0.3, dot: '#e86a6a',
  },
  boar: {
    hp: 95, atk: 13, def: 3, exp: 45, goldMin: 14, goldMax: 26, level: 4,
    speed: 2.6, aggroR: 8, leash: 20, attackR: 1.8, attackCd: 1.8,
    respawn: 16, color: 0x8a6a4a, emissive: 0x3a2a18, scale: 1.1,
    hopAmp: 0.12, dot: '#b0622d',
    charge: { windup: 0.55, dash: 0.7, dashSpeed: 7.5, cd: 3.0, range: 7 },
  },
  // world-event giant slime: same hop/lunge kit as a slime, far bigger stats;
  // spawns on a timer (main.js), does not respawn once killed
  boss: {
    hp: 420, atk: 14, def: 4, exp: 220, goldMin: 80, goldMax: 120, level: 7,
    speed: 2.8, aggroR: 9, leash: 30, attackR: 2.0, attackCd: 1.6,
    respawn: 0, color: 0xc07ad4, emissive: 0x6a2a8a, scale: 2.2,
    hopAmp: 0.35, dot: '#c07ad4', boss: true, noRespawn: true,
  },
};

// primitive-only silhouettes, one per type; all parts live in `rig` so the
// shared squash/death/opacity code can treat both types identically
function buildSlime(rig, t) {
  const bodyMat = toonMat(t.color, {
    emissive: t.emissive, emissiveIntensity: 0.25,
    transparent: true, opacity: 0.95,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.75 * t.scale, 14, 10), bodyMat);
  body.scale.y = 0.88;
  body.position.y = 0.42 * t.scale;
  body.castShadow = true;
  rig.add(body);
  addOutline(body, 3.5);

  // Anime eyes as separate 3D meshes (white + iris + pupil + highlight),
  // parented to the rig in front of the body surface — same language as
  // buildChibi's face. Boss (scale 2.2) inherits the size.
  const eyeWhite = toonMat('#ffffff');
  const irisMat = toonMat('#2c8a4d');
  const darkMat = toonMat('#2c1d16');
  const blushMat = new THREE.MeshToonMaterial({ color: '#f27d6e', transparent: true, opacity: 0.6, gradientMap: toonGradient() });
  const faceMeshes = [];
  for (const side of [-1, 1]) {
    // Body surface at this x/y is z≈0.62-0.68 (radius 0.75, squash 0.72):
    // keep the eye base near the surface, layers step forward from there.
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), eyeWhite);
    eye.scale.set(0.9, 1.3, 0.35); eye.position.set(side * 0.26 * t.scale, 0.66 * t.scale, 0.68 * t.scale);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), irisMat);
    iris.scale.set(1, 1.35, 0.35); iris.position.set(side * 0.26 * t.scale, 0.66 * t.scale, 0.73 * t.scale);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), darkMat);
    pupil.scale.set(1, 1.3, 0.35); pupil.position.set(side * 0.26 * t.scale, 0.66 * t.scale, 0.745 * t.scale);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), eyeWhite);
    hi.position.set(side * 0.26 * t.scale - 0.02 * t.scale, 0.73 * t.scale, 0.76 * t.scale);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.14 * t.scale, 0.03 * t.scale, 0.03), darkMat);
    brow.position.set(side * 0.26 * t.scale, 0.92 * t.scale, 0.62 * t.scale); brow.rotation.z = -side * 0.12;
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.06 * t.scale, 10, 8), blushMat);
    blush.scale.set(1.2, 0.6, 0.3); blush.position.set(side * 0.42 * t.scale, 0.48 * t.scale, 0.63 * t.scale);
    rig.add(eye, iris, pupil, hi, brow, blush); faceMeshes.push(eye, iris, pupil, hi, brow, blush);

  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.07 * t.scale, 0.015 * t.scale, 6, 12, Math.PI), darkMat);
  mouth.position.set(0, 0.42 * t.scale, 0.73 * t.scale); mouth.rotation.z = Math.PI;
  rig.add(mouth); faceMeshes.push(mouth);
  mergeStaticChildren(rig, faceMeshes);
  // feature layers (Gate 3 §8.6): horn nubs + back fins so the silhouette
  // is not a bare sphere; fins are shaped extruded triangles
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07 * t.scale, 0.24 * t.scale, 6), toonMat('#f3ead8'));
    horn.position.set(side * 0.3 * t.scale, 1.05 * t.scale, 0.1 * t.scale);
    horn.rotation.z = -side * 0.4;
    rig.add(horn); addOutline(horn, 2.0);
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0); finShape.lineTo(0.22 * t.scale, 0.16 * t.scale); finShape.lineTo(0, 0.3 * t.scale); finShape.closePath();
    const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(finShape, { depth: 0.04, bevelEnabled: false }), bodyMat);
    fin.position.set(side * 0.45 * t.scale, 0.85 * t.scale, -0.3 * t.scale);
    fin.rotation.y = side * 0.6;
    rig.add(fin); addOutline(fin, 2.0);
  }
}

function buildBoar(rig, t) {
  const s = t.scale;
  const fur = toonMat(t.color, {
    emissive: t.emissive, emissiveIntensity: 0.2,
    transparent: true, opacity: 0.95,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5 * s, 12, 9), fur);
  body.scale.set(1.0, 0.85, 1.5);
  body.position.y = 0.62 * s;
  body.castShadow = true;
  rig.add(body);
  addOutline(body, 3.0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3 * s, 10, 8), fur);
  head.position.set(0, 0.66 * s, 0.7 * s);
  rig.add(head);
  addOutline(head, 3.0);

  const snout = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11 * s, 0.15 * s, 0.24 * s, 8),
    toonMat('#5d4433', { transparent: true, opacity: 0.95 }));
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.58 * s, 0.98 * s);
  rig.add(snout);

  const tuskMat = toonMat('#f3ead8', { transparent: true, opacity: 0.95 });
  const tuskGeo = new THREE.ConeGeometry(0.05 * s, 0.3 * s, 6);
  const t1 = new THREE.Mesh(tuskGeo, tuskMat);
  t1.position.set(-0.15 * s, 0.52 * s, 0.95 * s);
  t1.rotation.x = -1.0;
  const t2 = t1.clone(); t2.position.x = 0.15 * s;
  rig.add(t1, t2);

  const earGeo = new THREE.ConeGeometry(0.09 * s, 0.2 * s, 6);
  const e1 = new THREE.Mesh(earGeo, fur); e1.position.set(-0.18 * s, 0.95 * s, 0.5 * s);
  const e2 = e1.clone(); e2.position.x = 0.18 * s;
  addOutline(e1, 2.5);
  addOutline(e2, 2.5);
  rig.add(e1, e2);

  const legMat = toonMat('#6d4f38', { transparent: true, opacity: 0.95 });
  const legGeo = new THREE.CylinderGeometry(0.08 * s, 0.1 * s, 0.5 * s, 6);
  const hoofGeo = new THREE.CylinderGeometry(0.11 * s, 0.11 * s, 0.1 * s, 6);
  const hoofMat = toonMat('#2c1d16', { transparent: true, opacity: 0.95 });
  for (const [lx, lz] of [[-0.32, 0.42], [0.32, 0.42], [-0.32, -0.42], [0.32, -0.42]]) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(lx * s, 0.25 * s, lz * s);
    leg.castShadow = true;
    addOutline(leg, 2.5);
    const hoof = new THREE.Mesh(hoofGeo, hoofMat);
    hoof.position.set(lx * s, 0.05 * s, lz * s);
    rig.add(hoof);
    rig.add(leg);
  }

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07 * s, 0.3 * s, 6), fur);
  tail.rotation.x = 2.2;
  tail.position.set(0, 0.7 * s, -0.85 * s);
  rig.add(tail); addOutline(tail, 2.0);
  // boar horns: curved shaped feature layer
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06 * s, 0.3 * s, 6), toonMat('#f3ead8'));
    horn.position.set(side * 0.24 * s, 0.88 * s, 0.55 * s);
    horn.rotation.z = -side * 0.7; horn.rotation.x = -0.4;
    rig.add(horn); addOutline(horn, 2.0);
  }

  // Same layered anime eyes as slimes, smaller to fit the boar head.
  const darkMat = toonMat('#2c1d16');
  const irisMat = toonMat('#ffb03a');
  const faceMeshes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09 * s, 12, 10), toonMat('#ffffff'));
    eye.scale.set(0.9, 1.3, 0.35); eye.position.set(side * 0.16 * s, 0.76 * s, 0.88 * s);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 10, 8), irisMat);
    iris.scale.set(1, 1.35, 0.35); iris.position.set(side * 0.16 * s, 0.76 * s, 0.93 * s);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.025 * s, 8, 6), darkMat);
    pupil.scale.set(1, 1.3, 0.35); pupil.position.set(side * 0.16 * s, 0.76 * s, 0.95 * s);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(0.018 * s, 6, 5), toonMat('#ffffff'));
    hi.position.set(side * 0.16 * s - 0.02 * s, 0.8 * s, 0.96 * s);
    rig.add(eye, iris, pupil, hi); faceMeshes.push(eye, iris, pupil, hi);

  }
  // nostrils on the snout tip
  for (const side of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.03 * s, 6, 5), darkMat);
    nostril.position.set(side * 0.06 * s, 0.56 * s, 1.11 * s);
    rig.add(nostril); faceMeshes.push(nostril);
  }
  mergeStaticChildren(rig, faceMeshes);
}

const _parentQuat = new THREE.Quaternion();
const _hpBgGeo = new THREE.PlaneGeometry(1.1, 0.14);
const _hpBgMat = new THREE.MeshBasicMaterial({ color: 0x3a2c22, depthTest: false, transparent: true, opacity: 0.85 });
const _hpFgGeo = new THREE.PlaneGeometry(1.06, 0.1);
_hpFgGeo.translate(0.53, 0, 0); // anchor left edge
const _hpFgMat = new THREE.MeshBasicMaterial({ color: 0xe86a6a, depthTest: false });

export function createMonsters(game, world) {
  const mobs = [];

  function spawn(type, zone) {
    const t = MOB_TYPES[type];
    const group = new THREE.Group();
    const rig = new THREE.Group();
    group.add(rig);
    if (type === 'boar') buildBoar(rig, t); else buildSlime(rig, t);

    // HP bar: two thin planes, foreground scales from the left edge
    const barGroup = new THREE.Group();
    const bg = new THREE.Mesh(_hpBgGeo, _hpBgMat);
    const fg = new THREE.Mesh(_hpFgGeo, _hpFgMat);
    fg.position.x = -0.53;
    barGroup.add(bg, fg);
    barGroup.position.y = 1.5 * t.scale;
    barGroup.scale.setScalar(t.scale); // bars read at the same scale on big mobs
    barGroup.renderOrder = 5;
    group.add(barGroup);

    // name + level plaque above the bar so mobs read at a glance
    const label = makeMobLabel(`${MOB_NAMES[type]} Lv ${t.level}`, t.dot, t.scale < 1 ? 0.7 : 1);
    label.position.y = 1.5 * t.scale + (t.scale < 1 ? 0.35 : 0.6);
    group.add(label);

    const home = randomPointInZone(zone);
    group.position.copy(home);
    game.scene.add(group);

    const mob = {
      type, def: t, group, body: rig, fg, barGroup,
      home, zone,
      hp: t.hp, maxHp: t.hp,
      state: 'wander', // wander | chase | attack | death | dead
      target: { x: home.x, y: home.y, z: home.z },
      retargetIn: rand(1, 4),
      attackCd: 0,
      hopPhase: 0,
      deathT: 0,
      respawnIn: 0,
      alive: true,
      markedUntil: 0, // +25% damage taken window (Rogue Mark)
      stunUntil: 0,   // frozen window (Shield Slam)
      chargeT: 0, chargeCd: 0, chargeHit: false,
      chargeDir: { x: 0, z: 1 },

      update(dt) {
        if (this.flashT > 0) {
          this.flashT -= dt;
          const k = Math.max(0, this.flashT) / 0.15;
          this.body.traverse((o) => { if (o.isMesh) o.material.emissiveIntensity = 1.4 * k; });
          if (this.flashT <= 0) this.body.traverse((o) => { if (o.isMesh) o.material.emissiveIntensity = 0.25; });
        }
        if (this.state === 'dead') {
          this.respawnIn -= dt;
          if (this.respawnIn <= 0) this.respawn();
          return;
        }
        if (game.time < this.stunUntil && this.state !== 'death' && this.state !== 'dead') {
          // stunned: freeze in place, keep the HP bar billboarding
          this.updateHpBar();
          return;
        }
        // charge cooldown ticks outside the dash itself
        if (this.chargeCd > 0 && this.state !== 'charge') this.chargeCd -= dt;

        // boar charge machine: wind-up telegraph, then a locked-direction dash
        if (this.def.charge) {
          if (this.state === 'windup') {
            this.chargeT -= dt;
            const k = Math.min(1, this.chargeT / this.def.charge.windup);
            this.body.scale.y = 1 - 0.15 * Math.sin(k * Math.PI); // rear back
            this.updateHpBar();
            if (this.chargeT <= 0) this.chargeStrike();
            return;
          }
          if (this.state === 'charge') {
            this.chargeT -= dt;
            this.chargeCd -= dt;
            const step = this.def.charge.dashSpeed * dt;
            const nx = this.group.position.x + this.chargeDir.x * step;
            const nz = this.group.position.z + this.chargeDir.z * step;
            if (game.world.isWalkable(nx, nz)) {
              this.group.position.x = nx;
              this.group.position.z = nz;
            } else {
              this.chargeT = 0; // hit a tree/wall: charge ends early
            }
            this.hopPhase += dt * 14;
            this.group.position.y = Math.abs(Math.sin(this.hopPhase)) * this.def.hopAmp * 1.6;
            if (!this.chargeHit && this.group.position.distanceToSquared(game.player.group.position) < 2.56) {
              this.chargeHit = true;
              game.onMobAttack(this, 1.6);
            }
            this.updateHpBar();
            if (this.chargeT <= 0) { this.state = 'chase'; this.group.position.y = 0; }
            return;
          }
        }
        if (this.state === 'death') {
          this.deathT += dt;
          const k = Math.min(1, this.deathT / 0.45);
          this.body.scale.set(1 + k * 0.5, 1 - k * 0.85, 1 + k * 0.5);
          this.bodyMatOpacity(k);
          this.barGroup.visible = false;
          if (k >= 1) {
            this.state = 'dead';
            this.group.visible = false;
            this.respawnIn = this.def.noRespawn ? Infinity : this.def.respawn + rand(0, 4);
          }
          return;
        }

        const p = game.player.group.position;
        const distP = this.group.position.distanceTo(p);
        const distHome = Math.hypot(this.group.position.x - this.home.x, this.group.position.z - this.home.z);

        // Gate leash: mobs homed north of the z=-22 fence (slime field /
        // boss home) never enter the plaza. If the player is south of the
        // gate line, chasing mobs de-aggro and walk home; positions are
        // also clamped at the gate in stepToward.
        const gateLeashed = this.home.z < -22 && (p.z > -22 || this.group.position.z > -22);
        if (gateLeashed && this.state !== 'wander') {
          this.state = 'wander';
          this.target = { x: this.home.x, y: this.home.y, z: this.home.z };
          this.retargetIn = rand(2, 5);
        }
        // the giant slime is leashed to the fields: it stops chasing when
        // the player is inside the town boundary (or when the boss itself
        // wanders near the gate) and returns home instead of mobbing it
        const leashed = this.def.boss && (Math.hypot(p.x, p.z) < 24 || Math.hypot(this.group.position.x, this.group.position.z) < 26);
        if (this.def.boss && this.state !== 'wander' && leashed) {
          this.state = 'wander';
          this.target = { x: this.home.x, y: this.home.y, z: this.home.z };
          this.retargetIn = rand(2, 5);
        }

        // state transitions (a leashed boss never re-aggros inside the boundary)
        if (this.state === 'wander' && !leashed && !gateLeashed && distP < this.def.aggroR && game.player.stats.hp > 0) {
          this.state = 'chase';
        }
        if (this.state !== 'wander' && (distHome > this.def.leash || game.player.stats.hp <= 0)) {
          this.state = 'wander';
          this.target = { x: this.home.x, y: this.home.y, z: this.home.z };
          this.retargetIn = rand(2, 5);
        }

        let moving = false;
        if (this.state === 'chase') {
          if (this.def.charge && distP < this.def.charge.range && distP > this.def.attackR && this.chargeCd <= 0) {
            this.chargeWindup();
            return;
          }
          if (distP > this.def.attackR) {
            this.stepToward(p, dt, this.def.speed);
            moving = true;
          } else {
            this.attackCd -= dt;
            if (this.attackCd <= 0) {
              this.attackCd = this.def.attackCd;
              this.lunge();
              game.onMobAttack(this);
            }
          }
        } else {
          this.retargetIn -= dt;
          if (this.retargetIn <= 0) {
            this.retargetIn = rand(3, 6);
            const tp = randomPointInZone(this.zone);
            this.target.x = tp.x; this.target.y = tp.y; this.target.z = tp.z;
          }
          if (this.group.position.distanceToSquared(this.target) > 0.16) {
            this.stepToward(this.target, dt, this.def.speed * 0.45);
            moving = true;
          }
        }

        // hop / gallop animation
        if (moving) {
          // squash-and-stretch hop: fast cycle, deep squash at ground
          // contact, strong stretch at the peak — reads clearly in frames
          this.hopPhase += dt * 9;
          const ph = Math.sin(this.hopPhase);
          this.group.position.y = Math.abs(ph) * this.def.hopAmp * 1.6;
          const sq = 1 + ph * 0.35;
          this.body.scale.set(1 / sq, sq, 1 / sq);
        } else {
          this.group.position.y *= 0.85;
          const idle = 1 + Math.sin(this.hopPhase * 0.7) * 0.05;
          this.body.scale.y += (idle - this.body.scale.y) * Math.min(1, dt * 8);
          this.body.scale.x += (1 / idle - this.body.scale.x) * Math.min(1, dt * 8);
          this.body.scale.z += (1 / idle - this.body.scale.z) * Math.min(1, dt * 8);
        }
        // face movement / player
        const lookAt = this.state === 'chase' ? p : this.target;
        const dx = lookAt.x - this.group.position.x;
        const dz = lookAt.z - this.group.position.z;
        if (Math.abs(dx) + Math.abs(dz) > 0.01) {
          const targetYaw = Math.atan2(dx, dz);
          let dy = targetYaw - this.group.rotation.y;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          this.group.rotation.y += dy * Math.min(1, dt * 8);
        }

        this.updateHpBar();
      },

      stepToward(to, dt, speed) {
        const dx = to.x - this.group.position.x;
        const dz = to.z - this.group.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.05) return;
        this.group.position.x += (dx / d) * speed * dt;
        this.group.position.z += (dz / d) * speed * dt;
        // Gate clamp: north-homed mobs stop at the fence line (z=-22.3).
        if (this.home.z < -22 && this.group.position.z > -22.3) {
          this.group.position.z = -22.3;
          if (this.state !== 'wander') {
            this.state = 'wander';
            this.target = { x: this.home.x, y: this.home.y, z: this.home.z };
            this.retargetIn = rand(2, 5);
          }
        }
      },

      lunge() {
        // squash-stretch toward the player as a telegraph
        this.body.scale.set(1.45, 0.45, 1.45);
        const p = game.player.group.position;
        const dx = p.x - this.group.position.x, dz = p.z - this.group.position.z;
        const d = Math.hypot(dx, dz) || 1;
        this.group.position.x += (dx / d) * 0.5;
        this.group.position.z += (dz / d) * 0.5;
      },

      chargeWindup() {
        this.state = 'windup';
        this.chargeT = this.def.charge.windup;
      },

      chargeStrike() {
        const p = game.player.group.position;
        const dx = p.x - this.group.position.x, dz = p.z - this.group.position.z;
        const d = Math.hypot(dx, dz) || 1;
        this.chargeDir = { x: dx / d, z: dz / d };
        this.chargeT = this.def.charge.dash;
        this.chargeCd = this.def.charge.cd;
        this.chargeHit = false;
        this.state = 'charge';
      },

      bodyMatOpacity(k) {
        this.body.traverse((o) => {
          if (o.isMesh) o.material.opacity = 0.95 * (1 - k);
        });
      },

      updateHpBar() {
        const ratio = Math.max(0, this.hp / this.maxHp);
        this.fg.scale.x = ratio;
        this.barGroup.visible = ratio < 1 || this.state === 'chase';
        // billboard in world space: barGroup is a child of the yawed mob
        // group, so convert the camera quaternion into local space
        this.group.getWorldQuaternion(_parentQuat);
        _parentQuat.invert().multiply(game.camera.quaternion);
        this.barGroup.quaternion.copy(_parentQuat);
      },

      damage(n) {
        if (!this.alive || this.state === 'death' || this.state === 'dead') return 0;
        const dmg = Math.max(1, Math.round(n - this.def.def));
        this.hp -= dmg;
        // hit feedback: white flash + knockback nudge away from the player
        this.flashT = 0.15;
        if (game.player) {
          const dx = this.group.position.x - game.player.group.position.x;
          const dz = this.group.position.z - game.player.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          this.group.position.x += (dx / d) * 0.15; this.group.position.z += (dz / d) * 0.15;
        }
        this.updateHpBar();
        if (this.hp <= 0) {
          this.hp = 0;
          this.alive = false;
          this.state = 'death';
          this.deathT = 0;
          game.onMobKilled(this);
        }
        return dmg;
      },

      respawn() {
        this.alive = true;
        this.hp = this.maxHp;
        this.state = 'wander';
        this.home = randomPointInZone(this.zone);
        this.group.position.copy(this.home);
        this.group.visible = true;
        this.body.scale.set(1, 1, 1);
        this.bodyMatOpacity(0);
        this.barGroup.visible = false;
        this.attackCd = 0;
        this.chargeCd = 0;
      },
    };

    mobs.push(mob);
    return mob;
  }

  // initial population: slimes in the north fields, boars in the west grove
  for (let i = 0; i < 6; i++) spawn('slime', world.spawnZones[0]);
  for (let i = 0; i < 3; i++) spawn('boar', world.spawnZones[1]);

  return {
    mobs,
    spawn,
    update(dt) { for (const m of mobs) m.update(dt); },
    aliveCount() { return mobs.filter((m) => m.alive).length; },
    spawnBoss() { return spawn('boss', world.spawnZones[2]); },
    bossAlive() { return mobs.some((m) => m.def.boss && m.alive); },
  };
}

function randomPointInZone(zone) {
  const a = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * zone.r * 0.85;
  return new THREE.Vector3(zone.x + Math.cos(a) * r, 0, zone.z + Math.sin(a) * r);
}

function rand(a, b) { return a + Math.random() * (b - a); }