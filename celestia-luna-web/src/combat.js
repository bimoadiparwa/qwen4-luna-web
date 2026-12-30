// combat.js — skill system: per-class hotbar skills, job skill on key 5,
// basic attack, projectiles, cooldowns, MP costs, crits, floating damage
// numbers, and the mark/stun debuffs mobs can carry.

import * as THREE from 'three';

// kind: 'arc' (cone in front) | 'aoe' (around self) | 'proj' (projectile)
//       | 'dash' (slide forward) | 'heal' | 'mark' | 'nova' handled via aoe
export const SKILL_DEFS = {
  // --- Fighter ---
  slash: { name: 'Slash', icon: 'ico-slash', kind: 'arc', range: 2.9, arc: 2.2, mult: 1.35, cd: 1.2, mp: 2 },
  whirl: { name: 'Whirl', icon: 'ico-spin', kind: 'aoe', range: 3.4, mult: 1.6, cd: 5, mp: 6 },
  charge: { name: 'Charge', icon: 'ico-charge', kind: 'dash', range: 7, mult: 1.1, cd: 6, mp: 5 },
  earthbreak: { name: 'Earthbreak', icon: 'ico-break', kind: 'aoe', range: 4.0, mult: 2.1, cd: 10, mp: 12 },
  // --- Rogue ---
  thrust: { name: 'Thrust', icon: 'ico-dagger', kind: 'arc', range: 2.6, arc: 1.6, mult: 1.3, cd: 1.0, mp: 2 },
  dash: { name: 'Dash', icon: 'ico-dash', kind: 'dash', range: 8, mult: 0, cd: 4, mp: 5 },
  mark: { name: 'Mark', icon: 'ico-mark', kind: 'mark', range: 10, mult: 0, cd: 8, mp: 4 },
  shadowstep: { name: 'Shadowstep', icon: 'ico-shadow', kind: 'dash', range: 9, mult: 1.5, cd: 8, mp: 10 },
  // --- Mage ---
  fireball: { name: 'Fireball', icon: 'ico-fire', kind: 'proj', range: 15, speed: 16, mult: 1.5, cd: 1.6, mp: 6, aoe: 2.2 },
  mend: { name: 'Mend', icon: 'ico-heal', kind: 'heal', frac: 0.35, cd: 6, mp: 10 },
  spark: { name: 'Spark', icon: 'ico-spark', kind: 'proj', range: 12, speed: 20, mult: 0.9, cd: 0.8, mp: 2 },
  flamenova: { name: 'Flame Nova', icon: 'ico-nova', kind: 'aoe', range: 4.2, mult: 1.8, cd: 9, mp: 14 },
  // --- Job skills (key 5) ---
  cleave: { name: 'Cleave', icon: 'ico-cleave', kind: 'arc', range: 3.4, arc: 2.6, mult: 2.0, cd: 4, mp: 8 },
  slam: { name: 'Shield Slam', icon: 'ico-shield', kind: 'arc', range: 2.8, arc: 2.0, mult: 1.4, stun: 1.4, cd: 5, mp: 8 },
  throwknife: { name: 'Throw Knife', icon: 'ico-knife', kind: 'proj', range: 13, speed: 18, mult: 1.3, cd: 1.4, mp: 4 },
  volley: { name: 'Volley', icon: 'ico-arrow', kind: 'proj', range: 15, speed: 18, mult: 1.05, pierce: 3, cd: 3.5, mp: 8 },
  holylight: { name: 'Holy Light', icon: 'ico-holy', kind: 'heal', frac: 0.6, cd: 8, mp: 14 },
  meteor: { name: 'Meteor', icon: 'ico-meteor', kind: 'proj', range: 13, speed: 12, mult: 2.4, aoe: 4, cd: 7, mp: 16 },
};

export const CLASS_SLOTS = {
  fighter: ['slash', 'whirl', 'charge', 'earthbreak'],
  rogue: ['thrust', 'dash', 'mark', 'shadowstep'],
  mage: ['fireball', 'mend', 'spark', 'flamenova'],
};

export const JOB_SKILL = {
  warrior: 'cleave', guard: 'slam', voyager: 'throwknife',
  archer: 'volley', cleric: 'holylight', wizard: 'meteor',
};

export function createCombat(game) {
  const projectiles = [];
  const numbers = [];
  const cooldowns = [0, 0, 0, 0, 0];
  let basicCd = 0;
  // Shared projectile geometry/materials (identical appearance, allocated once).
  // Projectile meshes are only removed from the scene — never disposed — so
  // these stay valid for the whole session.
  const METEOR_GEO = new THREE.SphereGeometry(0.45, 10, 8);
  const BOLT_GEO = new THREE.SphereGeometry(0.28, 10, 8);
  const PIERCE_GEO = new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6);
  PIERCE_GEO.rotateX(Math.PI / 2); // lay the shaft along +z so lookAt aims it
  const BOLT_SMALL_GEO = new THREE.SphereGeometry(0.2, 8, 6);
  const projMats = new Map();
  const projMat = (color) => {
    let m = projMats.get(color);
    if (!m) { m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 }); projMats.set(color, m); }
    return m;
  };
  const _look = new THREE.Vector3(); // reused scratch for fireProjectile lookAt

  function slots() {
    const s = CLASS_SLOTS[game.player.className].slice();
    s[4] = game.player.job ? JOB_SKILL[game.player.job] : null;
    return s;
  }

  function forward() {
    const yaw = game.player.group.rotation.y;
    return new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  }

  // nearest living mob within `range` of the player, optionally within a cone
  function pickTarget(range, coneDot = -1) {
    const p = game.player.group.position;
    const fwd = forward();
    let best = null, bestD = range;
    for (const m of game.monsters.mobs) {
      if (!m.alive || m.state === 'death' || m.state === 'dead') continue;
      const dx = m.group.position.x - p.x;
      const dz = m.group.position.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > bestD) continue;
      if (coneDot > -1 && d > 0.5) {
        if ((dx * fwd.x + dz * fwd.z) / d < coneDot) continue;
      }
      best = m; bestD = d;
    }
    return best;
  }

  function computeDamage(mob, mult) {
    let base = game.player.stats.atk * mult * (0.9 + Math.random() * 0.2);
    const crit = Math.random() * 100 < game.player.stats.crit;
    if (crit) base *= 1.8;
    if (mob.markedUntil > game.time) base *= 1.25;
    return { dmg: Math.max(1, Math.round(base)), crit };
  }

  function hitMob(mob, mult, sourcePos) {
    const { dmg, crit } = computeDamage(mob, mult);
    mob.damage(dmg);
    spawnNumber(mob.group.position, dmg, crit);
    game.fx.hitFlash(mob.group.position, crit);
    return dmg;
  }

  function doArc(range, arc, mult, stun = 0, skillId = '') {
    // Aim only at a target already roughly in front of the current facing
    // (dot > 0.3); otherwise fire along facing. Never snap the model 180 deg.
    const t = pickTarget(range + 1.2, 0.3);
    if (t) {
      const dx = t.group.position.x - game.player.group.position.x;
      const dz = t.group.position.z - game.player.group.position.z;
      const d = Math.hypot(dx, dz) || 1;
      const yaw = Math.atan2(dx, dz);
      let dy = yaw - game.player.group.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      if (Math.abs(dy) < 1.2) {
        // smooth turn toward the locked target (no snap)
        game.player.group.rotation.y += dy * 0.6;
      }
    }
    const fwd = forward();
    const p = game.player.group.position;
    const cosHalf = Math.cos(arc / 2);
    let hits = 0;
    for (const m of game.monsters.mobs) {
      if (!m.alive || m.state === 'death' || m.state === 'dead') continue;
      const dx = m.group.position.x - p.x;
      const dz = m.group.position.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > range + 0.8) continue;
      if (d > 0.5 && (dx * fwd.x + dz * fwd.z) / d < cosHalf) continue;
      hitMob(m, mult);
      if (stun > 0) m.stunUntil = game.time + stun;
      hits++;
    }
    if (skillId === 'cleave') game.fx.slash(p, game.player.group.rotation.y, range, arc, 0xff8a3a, true);
    else if (skillId === 'thrust') { game.fx.slash(p, game.player.group.rotation.y - 0.35, range, arc, 0x9ad0ff); game.fx.slash(p, game.player.group.rotation.y + 0.35, range, arc, 0x9ad0ff); }
    else if (skillId === 'slam') game.fx.shield(p);
    else game.fx.slash(p, game.player.group.rotation.y, range, arc, 0xfff2b0, skillId === 'slash');
    return hits;
  }

  function doAoe(range, mult, skillId = '') {
    const p = game.player.group.position;
    const maxD2 = (range + 0.8) * (range + 0.8);
    let hits = 0;
    for (const m of game.monsters.mobs) {
      if (!m.alive || m.state === 'death' || m.state === 'dead') continue;
      const dx = m.group.position.x - p.x;
      const dz = m.group.position.z - p.z;
      if (dx * dx + dz * dz <= maxD2) { hitMob(m, mult); hits++; }
    }
    if (skillId === 'whirl') game.fx.whirl(p);
    else if (skillId === 'flamenova') game.fx.nova(p, range);
    else if (skillId === 'earthbreak') game.fx.earthbreak(p, range);
    else game.fx.ring(p, range);
    return hits;
  }

  function doDash(range, mult, skillId = '') {
    const p = game.player.group.position;
    const fwd = forward();
    // slide forward, colliding per-step; damage mobs brushed along the way
    const steps = 10;
    const hitSet = new Set();
    for (let i = 1; i <= steps; i++) {
      const nx = p.x + (fwd.x * range) / steps;
      const nz = p.z + (fwd.z * range) / steps;
      if (!game.world.isWalkable(nx, nz)) break;
      p.x = nx; p.z = nz;
      game.fx.chargeStep(p, game.player.group.rotation.y);
      if (mult > 0) {
        for (const m of game.monsters.mobs) {
          if (!m.alive || m.state === 'death' || m.state === 'dead' || hitSet.has(m)) continue;
          const dx = m.group.position.x - p.x;
          const dz = m.group.position.z - p.z;
          if (dx * dx + dz * dz < 1.96) { hitSet.add(m); hitMob(m, mult); }
        }
      }
    }
    game.fx.trail(p);
    game.fx.ghost(p, game.player.group.rotation.y);
    if (skillId === 'shadowstep') game.fx.burst(p, 0x9ad0ff, 10, { y: 0.9, up: 1.5, speed: 1.5, life: 0.4, size: 0.35, grav: 0 });
  }

  function doHeal(frac) {
    const amount = Math.round(game.player.stats.maxHp * frac);
    game.player.heal(amount);
    spawnNumber(game.player.group.position, amount, false, '#7ed0a0', true);
    // burst() reads x/z and sets y to pos.y + 0.6; raise by 1 to match the
    // original clone().setY(1) call without allocating
    const hp = game.player.group.position;
    game.fx.heal(hp);
  }

  function doMark(range) {
    const t = pickTarget(range, 0.5);
    if (!t) { game.ui.chat('No enemy in sight to mark.', 'sys'); return; }
    t.markedUntil = game.time + 6;
    spawnNumber(t.group.position, 'MARK', false, '#ffd94a');
  }

  function fireProjectile(def, targetMob, skillId = '') {
    const p = game.player.group.position;
    // One allocation per shot (the projectile retains its direction); the
    // previous code allocated twice in the no-target branch (forward() + clone).
    const dir = new THREE.Vector3();
    if (targetMob) {
      const dx = targetMob.group.position.x - p.x;
      const dz = targetMob.group.position.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      const yaw = Math.atan2(dx, dz);
      let dy = yaw - game.player.group.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      if (Math.abs(dy) < Math.PI / 2) {
        // turn toward the locked target (smoothed, no snap) and fire at it
        game.player.group.rotation.y += dy * 0.6;
        dir.set(dx / d, 0, dz / d);
      } else {
        // target behind: fire along facing (movement direction)
        dir.set(Math.sin(game.player.group.rotation.y), 0, Math.cos(game.player.group.rotation.y));
      }
    } else {
      const yaw = game.player.group.rotation.y;
      dir.set(Math.sin(yaw), 0, Math.cos(yaw)); // == forward()
    }
    const isMeteor = def.aoe > 0;
    const color = isMeteor ? 0xe0532a : def.pierce ? 0xdfe6ee : 0xf5a623;
    const geo = isMeteor ? METEOR_GEO : def.pierce ? PIERCE_GEO : BOLT_GEO;
    if (skillId === 'fireball') game.fx.castGlow(p, 0xff8a3a, true);
    const mesh = new THREE.Mesh(geo, projMat(color));
    mesh.position.set(p.x, 1.2, p.z);
    _look.set(p.x + dir.x, 1.2, p.z + dir.z);
    mesh.lookAt(_look);
    game.scene.add(mesh);
    projectiles.push({
      mesh, dir, speed: def.speed, dist: 0, maxDist: def.range, skillId,
      mult: def.mult, pierce: def.pierce || 1, aoe: def.aoe || 0, hitSet: new Set(),
    });
  }

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      const step = pr.speed * dt;
      pr.mesh.position.addScaledVector(pr.dir, step);
      pr.dist += step;
      if (pr.trailAcc === undefined) pr.trailAcc = 0;
      pr.trailAcc += step;
      if (pr.trailAcc > 0.55) { pr.trailAcc = 0; const isFire = pr.mesh.material.emissive && pr.mesh.material.emissive.getHex() === 0xf5a623; game.fx.burst(pr.mesh.position, isFire ? 0xff8a3a : 0x9ad0ff, 2, { y: 0.1, up: 0.4, speed: 0.5, life: 0.35, size: 0.3, grav: 0 }); }
      let consumed = false;
      for (const m of game.monsters.mobs) {
        if (!m.alive || m.state === 'death' || m.state === 'dead' || pr.hitSet.has(m)) continue;
        // horizontal distance only: projectiles fly at body height over ground-level mobs
        const dx = m.group.position.x - pr.mesh.position.x;
        const dz = m.group.position.z - pr.mesh.position.z;
        if (dx * dx + dz * dz < 0.81) {
          pr.hitSet.add(m);
          if (pr.aoe > 0) {
            // impact explosion
            const center = pr.mesh.position;
            const aoe2 = pr.aoe * pr.aoe;
            for (const m2 of game.monsters.mobs) {
              if (!m2.alive || m2.state === 'death' || m2.state === 'dead') continue;
              const dx = m2.group.position.x - center.x;
              const dz = m2.group.position.z - center.z;
              const dy = m2.group.position.y - center.y;
              if (dx * dx + dy * dy + dz * dz <= aoe2) hitMob(m2, pr.mult);
            }
            game.fx.explosion(center, 0xe0532a, pr.aoe);
            consumed = true;
          } else {
            if (pr.skillId === 'spark') {
              // Bolt from the staff tip (player position) to the target,
              // held 0.32s, plus a blue impact flash.
              game.fx.lightning(game.player.group.position, new THREE.Vector3(m.group.position.x, 0, m.group.position.z));
              game.fx.burst(m.group.position, 0x9ad0ff, 8, { y: 1.0, up: 2.4, speed: 2.6, life: 0.4, size: 0.4 });
            }
            hitMob(m, pr.mult);
            if (pr.skillId === 'fireball') game.fx.explosion(pr.mesh.position, 0xff8a3a, 2.2);
            if (pr.pierce > 1 || pr.aoe === 0) game.fx.burst(m.group.position, 0x9ad0ff, 4, { y: 1.0, up: 2, speed: 2, life: 0.3, size: 0.3 });
            pr.pierce--;
            if (pr.pierce <= 0) { consumed = true; }
          }
          break;
        }
      }
      if (consumed || pr.dist >= pr.maxDist || pr.mesh.position.y < 0) {
        game.scene.remove(pr.mesh); // geometry/material are shared, never disposed
        projectiles.splice(i, 1);
      }
    }
  }

  // floating damage / status numbers — staggered into 3 horizontal slots
  // above the HP bar so simultaneous hits stack side-by-side instead of
  // piling on top of each other and the nameplate.
  function spawnNumber(pos, text, crit, color = null, isHeal = false) {
    if (!game.settings.damageNumbers && !isHeal) return;
    if (numbers.length > 12) return; // cap: drop newest rather than clutter
    // pick the least-used slot for this target area
    const counts = [0, 0, 0];
    for (const n of numbers) if (Math.hypot(n.sprite.position.x - pos.x, n.sprite.position.z - pos.z) < 2) counts[n.slot] = (counts[n.slot] || 0) + 1;
    const slot = counts.indexOf(Math.min(...counts));
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.font = `bold ${crit ? 42 : 32}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(40,28,18,0.9)';
    const label = String(text);
    ctx.strokeText(label, 64, 32);
    ctx.fillStyle = color || (isHeal ? '#6affa0' : crit ? '#ffd94a' : '#ffffff');
    ctx.fillText(label, 64, 32);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sprite.scale.set(crit ? 1.9 : 1.5, crit ? 0.95 : 0.75, 1);
    // HP bars sit ~1.5*scale above the ground; start numbers above them.
    const offs = [-0.55, 0, 0.55];
    sprite.position.set(pos.x + offs[slot], pos.y + 2.2 + (counts[slot] % 2) * 0.32, pos.z);
    sprite.renderOrder = 10;
    game.scene.add(sprite);
    numbers.push({ sprite, life: 0.9, t: 0, slot, vy: 1.5 + (slot === 1 ? 0.25 : 0) });
  }

  function updateNumbers(dt) {
    for (let i = numbers.length - 1; i >= 0; i--) {
      const n = numbers[i];
      n.t += dt;
      n.sprite.position.y += dt * n.vy;
      n.sprite.material.opacity = Math.max(0, 1 - n.t / n.life);
      if (n.t >= n.life) {
        game.scene.remove(n.sprite);
        n.sprite.material.map.dispose();
        n.sprite.material.dispose();
        numbers.splice(i, 1);
      }
    }
  }

  const combat = {
    slots,
    // test-only: live projectile positions for capture diagnosis
    _projectiles: () => projectiles.map(p => ({ x: +p.mesh.position.x.toFixed(2), z: +p.mesh.position.z.toFixed(2), dist: +p.dist.toFixed(2), max: p.maxDist, skill: p.skillId })),
    cast(slotIndex) {
      const s = slots()[slotIndex];
      if (!s) return;
      const def = SKILL_DEFS[s];
      if (cooldowns[slotIndex] > 0) return;
      if (game.player.stats.mp < def.mp) {
        game.ui.chat(`Not enough MP for ${def.name}.`, 'sys');
        return;
      }
      game.player.stats.mp -= def.mp;
      cooldowns[slotIndex] = def.cd;
      game.audio.play('cast');
      const clip = game.player.playSkill(s);
      game.player.playAttack(
        def.kind === 'heal' || def.kind === 'proj' || def.kind === 'mark' ? 'cast' : 'melee', def.cd * 0.4, clip);
      if (def.kind === 'proj' || def.kind === 'heal' || def.kind === 'mark') game.fx.castGlow(game.player.group.position, s === 'fireball' ? 0xff8a3a : s === 'spark' ? 0x9ad0ff : s === 'mend' || s === 'holylight' ? 0x7ed0a0 : 0xffe9a8);
      switch (def.kind) {
        case 'arc': doArc(def.range, def.arc, def.mult, def.stun || 0, s); break;
        case 'aoe': doAoe(def.range, def.mult, s); break;
        case 'dash': doDash(def.range, def.mult, s); break;
        case 'heal': doHeal(def.frac); break;
        case 'mark': doMark(def.range); break;
        case 'proj': {
          const t = pickTarget(def.range, 0.6);
          fireProjectile(def, t, s);
          break;
        }
      }
    },

    basicAttack(mob) {
      if (basicCd > 0 || !mob || !mob.alive) return;
      basicCd = 0.9;
      const p = game.player.group.position;
      const d = p.distanceTo(mob.group.position);
      if (game.player.className === 'mage') {
        game.fx.castGlow(p, 0x9ad0ff);
        // short-range bolt for the staff
        const dx = mob.group.position.x - p.x;
        const dz = mob.group.position.z - p.z;
        const d = Math.hypot(dx, dz) || 1;
        const dir = new THREE.Vector3(dx / d, 0, dz / d);
        game.player.group.rotation.y = Math.atan2(dir.x, dir.z);
        const mesh = new THREE.Mesh(BOLT_SMALL_GEO, projMat(0x9ad0ff));
        mesh.position.set(p.x, 1.2, p.z);
        game.scene.add(mesh);
        projectiles.push({ mesh, dir, speed: 18, dist: 0, maxDist: 3.2, mult: 0.9, pierce: 1, aoe: 0, hitSet: new Set() });
      } else {
        if (d > 3.2) { game.ui.chat('Too far — move closer.', 'sys'); basicCd = 0; return; }
        doArc(3.2, 1.8, 1.0);
      }
      game.player.playAttack(game.player.className === 'mage' ? 'cast' : 'melee', 0.4);
      game.audio.play('hit');
    },

    update(dt) {
      for (let i = 0; i < cooldowns.length; i++) cooldowns[i] = Math.max(0, cooldowns[i] - dt);
      basicCd = Math.max(0, basicCd - dt);
      updateProjectiles(dt);
      updateNumbers(dt);
    },

    spawnNumber,

    showLoot(pos, gold) {
      spawnNumber(pos, `+${gold}g`, false, '#ffd94a');
    },

    // remove every transient object from the scene (used when tearing down a run)
    dispose() {
      for (const pr of projectiles) game.scene.remove(pr.mesh); // shared geometry/material
      projectiles.length = 0;
      for (const n of numbers) {
        game.scene.remove(n.sprite);
        n.sprite.material.map.dispose();
        n.sprite.material.dispose();
      }
      numbers.length = 0;
    },

    cooldowns,
  };

  return combat;
}