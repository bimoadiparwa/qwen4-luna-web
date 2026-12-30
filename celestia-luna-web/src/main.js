// main.js — bootstrap and game loop: renderer/scene/camera, mode state
// machine (title -> create -> play), input (WASD, orbit drag, wheel, click
// raycast, hotkeys), save/load orchestration, and subsystem wiring.

import * as THREE from 'three';
import { createWorld } from './world.js';
import { createPlayer, attachNameplate, JOB_NAMES } from './player.js';
import { createKayKitRig } from './kaykit.js';
import { createNpcs, getDialog } from './npc.js';
import { createMonsters } from './monsters.js';
import { createCombat } from './combat.js';
import { createQuests } from './quests.js';
import { createUI } from './ui.js';
import { createVFX } from './vfx.js';
import { syncOutlineViewport } from './toon.js';
import { createAudio } from './audio.js';
import { createHowlerBus } from './howler-bus.js';
import { loadSave, writeSave, clearSave, snapshot } from './save.js';

// ---------- renderer / scene / camera ----------
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe3f0);
scene.fog = new THREE.Fog(0xd8ecf4, 55, 135);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 400);
// Fixed 3/4 gameplay camera: phi ~0.66 rad => pitch ~53 deg from horizontal.
// DEFAULT_DIST 24 puts the ~1.7u avatar at ~8-9% of screen height at FOV 40.
const DEFAULT_DIST = 24;
const PLAY_MIN_DIST = DEFAULT_DIST * 0.75; // 18
const PLAY_MAX_DIST = DEFAULT_DIST * 1.5;  // 36

// ---------- game object (subsystems attach below) ----------
const game = {
  scene, camera, renderer,
  mode: 'title',
  time: 0,
  dialogOpen: false,
  activeNpc: null,
  settings: { shadows: true, sound: true, damageNumbers: true, music: true, quality: 'high' },
  player: null, world: null, npcs: [], monsters: null,
  combat: null, quests: null, ui: null, fx: null, audio: null,
};

game.fx = createVFX(game);
game.audio = createAudio(game);
game.howler = createHowlerBus(game); // file-audio buses; silent until OGGs exist
game.ui = createUI(game);

// ---------- persistent world (built once; hidden until play) ----------
game.world = createWorld(scene);
game.world.group.visible = false;
if (game.world.setFrustum) game.world.setFrustum(camera.fov, camera.aspect);

// ---------- character-creation preview ----------
const previewGroup = new THREE.Group();
previewGroup.visible = false;
scene.add(previewGroup);
{
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.5, 0.3, 28),
    new THREE.MeshStandardMaterial({ color: 0xe9dcbe, roughness: 0.9 }));
  disc.position.y = 0.15;
  disc.receiveShadow = true;
  previewGroup.add(disc);
}
let previewChar = null;
let previewToken = 0;

async function updatePreview() {
  const token = ++previewToken;
  const c = game.ui.create;
  const rig = await createKayKitRig({ className: c.className, race: c.race, job: null });
  if (token !== previewToken) { rig.dispose(); return; } // superseded by a newer pick
  if (previewChar) {
    previewGroup.remove(previewChar.group);
    previewChar.dispose();
  }
  rig.group.position.y = 0.3;
  previewChar = rig;
  previewGroup.add(rig.group);
}
game.ui.setOnChange(updatePreview);

// ---------- orbit camera ----------
const orbit = { theta: Math.PI, phi: 0.66, dist: DEFAULT_DIST };
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
// Test-only camera lock: when set, the orbit camera tracks a FIXED world
// point instead of following the player — used by headless captures so
// front/side angles hold while the character moves. Harmless in play:
// nothing sets it outside debug hooks.
const camLock = { on: false, x: 0, y: 1.3, z: 0 };

// Day->dusk rig: world.js exposes only resolveCamera/update, so the lights
// are found by type among scene children (added by createWorld). Driven
// from the main loop; never goes pitch-black (floor ~45% sun, warm floor).
const dayLights = {
  sun: scene.children.find((o) => o.isDirectionalLight),
  hemi: scene.children.find((o) => o.isHemisphereLight),
  amb: scene.children.find((o) => o.isAmbientLight),
};
const _cDay = new THREE.Color(), _cDusk = new THREE.Color(), _tmpC = new THREE.Color();
function updateDayCycle() {
  const phase = (game.time % 300) / 300; // 5-min cycle, day -> dusk -> day
  const b = 0.7 + 0.3 * Math.cos(phase * Math.PI * 2); // 1.0 day .. 0.4 dusk floor
  if (dayLights.sun) {
    dayLights.sun.intensity = 2.6 * (0.45 + 0.55 * b);
    dayLights.sun.color.copy(_tmpC.copy(_cDay.set(0xfff0cf)).lerp(_cDusk.set(0xff9a5c), 1 - b));
  }
  if (dayLights.hemi) {
    dayLights.hemi.intensity = 0.22 + 0.25 * b;
    dayLights.hemi.color.copy(_tmpC.copy(_cDay.set(0x9fd8f2)).lerp(_cDusk.set(0xffb98a), 1 - b));
  }
  if (dayLights.amb) dayLights.amb.intensity = 0.05 + 0.08 * (1 - b);
  scene.fog.color.copy(_tmpC.copy(_cDay.set(0xdff0f6)).lerp(_cDusk.set(0xf2c9a0), 1 - b));
  renderer.toneMappingExposure = 1.0 + 0.15 * (1 - b); // lifts lantern emissive/glow at dusk
  // Lantern/lamp globes: boost emissive at dusk so they read in normal play.
  // Boost ONLY world.js-tagged lamp materials (userData._isLantern === true);
  // no color heuristic — pale player parts (wings, horns) must not match.
  // If the tag is missing, lamps simply stay unboosted (safe failure).
  scene.traverse((o) => {
    if (o.isMesh && o.material?.userData?._isLantern === true) {
      if (o.material.userData._emBase === undefined) {
        o.material.userData._emBase = o.material.emissiveIntensity ?? 1;
      }
      o.material.emissiveIntensity = o.material.userData._emBase * (1 + 1.6 * (1 - b));
    }
  });
}

function updateCamera(dt, snap = false) {
  // Hard clamps here (not just in the drag/wheel handlers) so debug hooks,
  // restores, and future callers can never put the camera under the ground
  // or straight overhead, or outside the zoom range.
  // Play mode: phi is polar from +Y, so pitch below horizontal is
  // 90° - phi: 0.58-0.78 rad => 45°-57° down (52° at default phi 0.66)
  // so orbit drag can never go flat/overhead and break facing/occlusion
  // readability. Yaw (theta) orbit is kept; only pitch is restricted.
  orbit.phi = game.mode === 'create'
    ? Math.max(0.25, Math.min(1.45, orbit.phi))
    : Math.max(0.58, Math.min(0.78, orbit.phi));
  const minD = game.mode === 'create' ? 4.0 : PLAY_MIN_DIST;
  const maxD = game.mode === 'create' ? 12 : PLAY_MAX_DIST;
  orbit.dist = Math.max(minD, Math.min(maxD, orbit.dist));
  if (game.mode === 'create') {
    camTarget.set(-0.7, 1.45, 0); // shift right of creation panel; y 1.45 centres horns+boots
  } else if (camLock.on) {
    camTarget.set(camLock.x, camLock.y, camLock.z);
  } else if (game.player) {
    const p = game.player.group.position;
    camTarget.set(p.x, p.y + 1.3, p.z);
    // Look-ahead: shift target up to ~1.2u toward current velocity so the
    // avatar stays readable while moving (smoothed via camera lerp below).
    const hv = Math.hypot(game.player.vel.x, game.player.vel.z);
    if (hv > 0.5) {
      camTarget.x += (game.player.vel.x / hv) * 1.2;
      camTarget.z += (game.player.vel.z / hv) * 1.2;
    }
  } else return;
  const sp = Math.sin(orbit.phi), cp = Math.cos(orbit.phi);
  camPos.set(
    camTarget.x + orbit.dist * sp * Math.sin(orbit.theta),
    camTarget.y + orbit.dist * cp,
    camTarget.z + orbit.dist * sp * Math.cos(orbit.theta),
  );
  // never clip into roofs: pull the camera in front of occluders
  const occlT = game.world.resolveCamera(camTarget.x, camTarget.y, camTarget.z, camPos.x, camPos.y, camPos.z);
  if (occlT < 1) camPos.sub(camTarget).multiplyScalar(occlT).add(camTarget);
  if (camPos.y < 0.5) camPos.y = 0.5; // never under the ground
  if (snap) camera.position.copy(camPos);
  else camera.position.lerp(camPos, Math.min(1, dt * 12));
  camera.lookAt(camTarget);
}

// ---------- input ----------
const input = { f: false, b: false, l: false, r: false, jumpQueued: false };
let dragging = false, dragMoved = 0, lastX = 0, lastY = 0;
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (game.mode === 'play' && (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow'))) stopAutoWalk();
  if (game.mode === 'play') {
    if (k === 'enter') { game.ui.openChat(); e.preventDefault(); }
    if (k === 'w' || k === 'arrowup') input.f = true;
    if (k === 's' || k === 'arrowdown') input.b = true;
    if (k === 'a' || k === 'arrowleft') input.l = true;
    if (k === 'd' || k === 'arrowright') input.r = true;
    if (k === ' ') { input.jumpQueued = true; e.preventDefault(); }
    if (k === 'escape') { game.ui.closeDialog(); game.ui.closeJobModal(); }
    if (k === 'f' && !game.dialogOpen && !game.chatOpen) talkNearestNpc();
    if (!game.dialogOpen && k >= '1' && k <= '5') {
      game.combat.cast(parseInt(k, 10) - 1);
      game.audio.play('ui');
    }
    if (!game.dialogOpen && (k === 'q' || k === 'e')) game.drinkPotion(k === 'q' ? 'health' : 'mana');
  } else if (game.mode === 'create' && k === 'enter') {
    game.ui.create.name = document.getElementById('inp-name').value.trim() || 'Hero';
    game.startCreate(game.ui.create);
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w' || k === 'arrowup') input.f = false;
  if (k === 's' || k === 'arrowdown') input.b = false;
  if (k === 'a' || k === 'arrowleft') input.l = false;
  if (k === 'd' || k === 'arrowright') input.r = false;
});

canvas.addEventListener('pointerdown', (e) => {
  dragging = true; dragMoved = 0;
  lastX = e.clientX; lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  dragMoved += Math.abs(dx) + Math.abs(dy);
  orbit.theta -= dx * 0.0055;
  // Play mode: keep pitch in the steep band (see updateCamera); create keeps full range.
  const [lo, hi] = game.mode === 'create' ? [0.25, 1.45] : [0.58, 0.78];
  orbit.phi = Math.max(lo, Math.min(hi, orbit.phi - dy * 0.0045));
});
canvas.addEventListener('pointerup', (e) => {
  dragging = false;
  if (dragMoved < 6 && game.mode === 'play') handleClick(e.clientX, e.clientY);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const min = game.mode === 'create' ? 4.0 : PLAY_MIN_DIST;
  const max = game.mode === 'create' ? 12 : PLAY_MAX_DIST;
  orbit.dist = Math.max(min, Math.min(max, orbit.dist + e.deltaY * 0.012));
}, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- click-to-move / click-target auto-walk ----------
// Reuses player.update's camera-relative WASD model: each frame the loop
// derives f/b/l/r from the world-space desired direction and camYaw.
const autoWalk = { active: false, x: 0, z: 0, kind: null, npcId: null, mob: null, lastX: 0, lastZ: 0, stuckT: 0, bestDist: Infinity, stopDist: 1.2, side: 0 };
// Tangential sidestep headings, same-sign first (committed side), opposite side as fallback.
const SIDESTEP_OFFS = {
  1: [1.1, 1.8, 2.4, 0.6, -0.6, -1.2, -1.8, -2.4],
  '-1': [-1.1, -1.8, -2.4, -0.6, 0.6, 1.2, 1.8, 2.4],
};
function setAutoWalk(x, z, { kind = null, npcId = null, mob = null, stopDist = 1.2 } = {}) {
  autoWalk.active = true; autoWalk.x = x; autoWalk.z = z; autoWalk.kind = kind;
  autoWalk.npcId = npcId; autoWalk.mob = mob; autoWalk.stopDist = stopDist;
  autoWalk.lastX = game.player.group.position.x; autoWalk.lastZ = game.player.group.position.z;
  autoWalk.stuckT = 0; autoWalk.side = 0; autoWalk.bestDist = Math.hypot(autoWalk.x - autoWalk.lastX, autoWalk.z - autoWalk.lastZ);
}
function stopAutoWalk() { autoWalk.active = false; input.f = input.b = input.l = input.r = false; }
function updateAutoWalk(dt) {
  if (!autoWalk.active || !game.player) return;
  let tx = autoWalk.x, tz = autoWalk.z;
  if (autoWalk.kind === 'npc') { const n = game.npcs.find((n) => n.id === autoWalk.npcId); if (!n) return stopAutoWalk(); tx = n.group.position.x; tz = n.group.position.z; }
  if (autoWalk.kind === 'mob') { if (!autoWalk.mob || !autoWalk.mob.alive) return stopAutoWalk(); tx = autoWalk.mob.group.position.x; tz = autoWalk.mob.group.position.z; }
  const p = game.player.group.position;
  const dx = tx - p.x, dz = tz - p.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= autoWalk.stopDist) {
    stopAutoWalk();
    if (autoWalk.kind === 'npc' && game.player.group.position.distanceTo(new THREE.Vector3(tx, 0, tz)) <= 7) {
      game.activeNpc = autoWalk.npcId; game.ui.openDialog(getDialog(autoWalk.npcId, game)); game.audio.play('ui');
    } else if (autoWalk.kind === 'mob' && autoWalk.mob?.alive) game.combat.basicAttack(autoWalk.mob);
    return;
  }
  // Stuck: no meaningful progress toward target for ~1s (house corner slide).
  if (dist < autoWalk.bestDist - 0.25) { autoWalk.bestDist = dist; autoWalk.stuckT = 0; }
  else autoWalk.stuckT += dt;
  if (autoWalk.stuckT >= 1) { stopAutoWalk(); game.ui.chat('Path blocked — try walking around.', 'sys'); return; }
  // Steer around plaza clutter: if the straight probe ahead is blocked
  // (crates/buckets ring the spawn lane), take the first rotated probe
  // that is walkable instead of running into the collider and stalling.
  let wx = dx / dist, wz = dz / dist;
  const base = Math.atan2(dx, dz);
  if (game.world.isWalkable(p.x + wx * 0.9, p.z + wz * 0.9)) {
    autoWalk.side = 0; // forward clear (collider passed): re-decide freely
  } else {
    // Sticky tangential sidestep: choose a side once (smaller first-walkable
    // offset = more clearance), then commit to it while forward stays blocked.
    // Re-deciding per frame oscillates around a circle collider.
    if (!autoWalk.side) {
      let best = Infinity, sign = 1;
      for (const s of [1, -1]) {
        for (const m of [0.6, 1.2, 1.8, 2.4]) {
          if (game.world.isWalkable(p.x + Math.sin(base + s * m) * 0.9, p.z + Math.cos(base + s * m) * 0.9)) {
            if (m < best) { best = m; sign = s; }
            break;
          }
        }
      }
      autoWalk.side = sign;
    }
    // Commit: tangential heading, then same-sign wider turns if still blocked.
    for (const off of SIDESTEP_OFFS[autoWalk.side]) {
      if (game.world.isWalkable(p.x + Math.sin(base + off) * 0.9, p.z + Math.cos(base + off) * 0.9)) {
        wx = Math.sin(base + off); wz = Math.cos(base + off); break;
      }
    }
  }
  // Convert world desired dir to camera-relative input flags.
  const camYaw = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
  const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
  const fwd = -(wx * sin + wz * cos); // projection on screen-forward (-sin,-cos)
  const right = wx * cos - wz * sin;  // screen-right (cos,-sin)
  input.f = fwd > 0.35; input.b = fwd < -0.35; input.l = right < -0.35; input.r = right > 0.35;
  if (!input.f && !input.b && !input.l && !input.r) input.f = true;
}
game.walkToQuestTarget = () => {
  if (!game.player || !game.quests) return;
  const stage = game.quests.stage;
  const target = stage === 1 ? game.npcs.find((n) => n.id === 'miran')
    : stage === 2 ? null
    : stage === 3 ? game.npcs.find((n) => n.id === 'rhea') : null;
  if (stage === 2) setAutoWalk(0, -36); // north fields
  else if (target) setAutoWalk(target.group.position.x, target.group.position.z, { kind: 'npc', npcId: target.id, stopDist: 1.6 });
};
game.stopAutoWalk = stopAutoWalk;

function handleClick(cx, cy) {
  ndc.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const targets = [];
  for (const n of game.npcs) targets.push(n.group);
  for (const m of game.monsters.mobs) if (m.group.visible) targets.push(m.group);
  const hits = raycaster.intersectObjects(targets, true);
  if (!hits.length) {
    // Ground click -> auto-walk (ray-plane at y=0).
    const hit = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    let target = null;
    if (hit && game.world.isWalkable(hit.x, hit.z)) target = hit;
    else if (hit) {
      // Clicked a collider's footprint (crate/barrel/house edge): snap to the
      // nearest walkable ground point instead of silently doing nothing.
      for (let r = 0.5; r <= 3 && !target; r += 0.5) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + r * 0.7;
          const px = hit.x + Math.cos(a) * r, pz = hit.z + Math.sin(a) * r;
          if (game.world.isWalkable(px, pz)) { target = { x: px, z: pz }; break; }
        }
      }
      if (!target) game.ui.chat('Path blocked — try walking around.', 'sys');
    }
    if (target) setAutoWalk(target.x, target.z);
    if (game.debug) game.debug.lastClick = { kind: null, hit: hit ? [hit.x, hit.z] : null, walkable: !!target };
    return;
  }
  let obj = hits[0].object;
  while (obj && !obj.userData.kind) obj = obj.parent;
  if (!obj) return;
  const p = game.player.group.position;
  if (game.debug) game.debug.lastClick = {
    kind: obj.userData.kind, npcId: obj.userData.npcId || null,
    mobHp: obj.userData.mob ? obj.userData.mob.hp : null,
    dist: +p.distanceTo(obj.position).toFixed(2),
  };
  if (obj.userData.kind === 'npc') {
    const n = game.npcs.find((n) => n.id === obj.userData.npcId);
    if (n && p.distanceTo(n.group.position) > 7) setAutoWalk(n.group.position.x, n.group.position.z, { kind: 'npc', npcId: obj.userData.npcId, stopDist: 1.6 });
    else { game.player?.playInteract(); game.activeNpc = obj.userData.npcId; game.ui.openDialog(getDialog(obj.userData.npcId, game)); game.audio.play('ui'); }
  } else if (obj.userData.kind === 'mob') {
    const mob = obj.userData.mob;
    if (p.distanceTo(mob.group.position) > 3.5) setAutoWalk(mob.group.position.x, mob.group.position.z, { kind: 'mob', mob, stopDist: 2.2 });
    else game.combat.basicAttack(mob);
  }
}

// nearest NPC within click-to-talk range (7); shared by F and the prompt
function nearestNpcInRange() {
  if (!game.player) return null;
  const p = game.player.group.position;
  let best = null, bestD = 7;
  for (const n of game.npcs) {
    const d = Math.hypot(p.x - n.group.position.x, p.z - n.group.position.z);
    if (d <= bestD) { best = n; bestD = d; }
  }
  return best;
}

function talkNearestNpc() {
  const n = nearestNpcInRange();
  if (!n) return;
  game.player?.playInteract();
  game.activeNpc = n.id;
  game.ui.openDialog(getDialog(n.id, game));
  game.audio.play('ui');
}

// tag npc / mob groups for raycasting
function tagInteractives() {
  for (const n of game.npcs) {
    n.group.userData.kind = 'npc';
    n.group.userData.npcId = n.id;
  }
  for (const m of game.monsters.mobs) {
    m.group.userData.kind = 'mob';
    m.group.userData.mob = m;
  }
}

// ---------- mode transitions ----------
function showTitle() {
  game.mode = 'title';
  game.ui.showScreen('title');
  game.ui.setContinueEnabled(!!loadSave());
  previewGroup.visible = false;
  game.world.group.visible = false;
}
game.showTitle = showTitle;

function startNew() {
  game.mode = 'create';
  game.ui.showScreen('create');
  previewGroup.visible = true;
  game.world.group.visible = false;
  orbit.dist = 8.2; orbit.phi = 1.12; orbit.theta = 0; // Majin horns reach ~2.9 world units; full figure + horns fit with margin
  updatePreview();
  updateCamera(0.016, true);
}
game.startNew = startNew;

function startCreate(createData) {
  const save = {
    name: createData.name, race: createData.race, className: createData.className,
    hair: createData.hair, outfit: createData.outfit,
    level: 1, exp: 0, gold: 0,
    questStage: 0, questKills: 0, chainDone: false, job: null,
    pos: { x: 0, z: 8 },
    settings: { ...game.settings },
  };
  writeSave(save);
  beginPlay(save);
}
game.startCreate = startCreate;

function continueGame() {
  const save = loadSave();
  if (!save) { showTitle(); return; }
  if (save.settings) game.settings = { ...game.settings, ...save.settings };
  game.applySettings();
  beginPlay(save);
}
game.continueGame = continueGame;

function teardownPlay() {
  if (game.player) {
    scene.remove(game.player.group);
    game.player.rig?.dispose();
    game.player.group.traverse((o) => { if (o.isSprite && o.material.map) o.material.map.dispose(); });
  }
  for (const n of game.npcs) {
    scene.remove(n.group);
    n.rig?.dispose();
    n.group.traverse((o) => { if (o.isSprite && o.material.map) o.material.map.dispose(); });
  }
  if (game.monsters) {
    for (const m of game.monsters.mobs) {
      scene.remove(m.group);
      m.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    }
  }
  if (game.combat) game.combat.dispose();
  game.player = null; game.npcs = []; game.monsters = null; game.combat = null; game.quests = null;
}

async function beginPlay(save) {
  teardownPlay();
  game.world.group.visible = true;
  previewGroup.visible = false;

  const pending = createPlayer(game, save); // async GLB load; UI shows loading
  game.ui.toast('Loading hero…', '');
  game.player = await pending;
  game.npcs = await createNpcs(game, game.world);
  game.monsters = createMonsters(game, game.world);
  game.combat = createCombat(game);
  game.quests = createQuests(game);
  game.quests.restore(save);
  tagInteractives();

  game.ui.buildHotbar();
  game.ui.showScreen('hud');
  game.ui.syncSettingsUI();
  game.ui.refreshHud();
  game.mode = 'play';
  game.applySettings();

  orbit.theta = Math.PI; orbit.phi = 0.66; orbit.dist = DEFAULT_DIST;
  stopAutoWalk();
  updateCamera(0.016, true);

  game.ui.chat(`Welcome to Luna Harbor, ${save.name}!`, 'sys');
  if (!save.chainDone && save.questStage === 0) {
    game.ui.chat('Hint: look for the golden "!" — Guildmaster Rhea by the west lamps has work for you.', 'sys');
  }
  game.saveNow();
}

// ---------- dialog actions ----------
game.handleDialogAction = (action, data) => {
  switch (action) {
    case 'accept':
      game.quests.accept(data);
      refreshActiveDialog();
      break;
    case 'complete':
      game.quests.complete(data);
      if (game.player) game.fx.questComplete(game.player.group.position);
      refreshActiveDialog();
      break;
    case 'buy':
      game.buyItem(data);
      refreshActiveDialog();
      break;
    case 'openjob':
      game.ui.closeDialog();
      game.ui.openJobModal();
      break;
  }
};

function refreshActiveDialog() {
  if (game.activeNpc) game.ui.openDialog(getDialog(game.activeNpc, game));
}

// ---------- shop (Marina at the dock) ----------
const SHOP_ITEMS = {
  hpPot: { name: 'Health Potion', cost: 30, type: 'potion', kind: 'health' },
  mpPot: { name: 'Mana Potion', cost: 25, type: 'potion', kind: 'mana' },
  whetstone: { name: 'Whetstone', cost: 120, type: 'equip', flag: 'whetstone' },
  cloak: { name: 'Gull Cloak', cost: 120, type: 'equip', flag: 'cloak' },
};

game.buyItem = (id) => {
  const item = SHOP_ITEMS[id];
  const p = game.player;
  if (!item) return;
  if (item.type === 'equip' && p.equip[item.flag]) { game.ui.chat(`${item.name} is already yours.`, 'sys'); return; }
  if (p.gold < item.cost) { game.ui.chat(`Not enough gold — ${item.name} costs ${item.cost}g.`, 'sys'); return; }
  p.gold -= item.cost;
  game.audio.play('coin');
  if (item.type === 'potion') {
    p.potions[item.kind]++;
    game.ui.chat(`Bought ${item.name}. Drink with ${item.kind === 'health' ? 'Q' : 'E'}.`, 'loot');
  } else {
    p.equip[item.flag] = true;
    p.recalcStats(true); // keep hp/mp ratio; buying gear must not heal
    rebuildPlayerMesh();
    game.ui.toast(`${item.name} equipped — ${item.flag === 'whetstone' ? '+2 ATK' : '+4 DEF'}.`, 'lvl-toast');
    game.ui.chat(`Marina fits the ${item.name} onto you.`, 'loot');
  }
  game.ui.refreshHud();
  game.saveNow();
};

game.drinkPotion = (kind) => {
  const p = game.player;
  const got = p.drinkPotion(kind);
  if (got === -1) {
    game.ui.chat(kind === 'health' ? 'No health potions left — Marina sells more at the dock.' : 'No mana potions left — Marina sells more at the dock.', 'sys');
    return;
  }
  if (got === 0) {
    game.ui.chat(kind === 'health' ? 'HP already full — potion saved.' : 'MP already full — potion saved.', 'sys');
    return;
  }
  game.combat.spawnNumber(p.group.position, `+${got}`, false, kind === 'health' ? '#7ed0a0' : '#7db4e8', true);
  game.audio.play('ui');
  game.ui.chat(kind === 'health' ? `Health Potion: +${got} HP.` : `Mana Potion: +${got} MP.`, 'loot');
  game.ui.refreshHud();
  game.saveNow();
};

// Rebuild the player mesh in place (job gear changes weapons only).
async function rebuildPlayerMesh() {
  const p = game.player;
  const pos = p.group.position.clone();
  const yaw = p.group.rotation.y;
  scene.remove(p.group);
  p.rig?.dispose();
  const rig = await createKayKitRig({ className: p.className, race: p.race, job: p.job, wings: true, staffCrystal: p.className === 'mage' });
  p.group = rig.group;
  p.rig = rig; p.parts = rig;
  p.group.position.copy(pos);
  p.group.rotation.y = yaw;
  attachNameplate(p.group, p.name, '#fffbe8');
  scene.add(p.group);
}

game.chooseJob = (jobId) => {
  const p = game.player;
  p.job = jobId;
  rebuildPlayerMesh();
  p.recalcStats(false);
  p.stats.hp = p.stats.maxHp;
  p.stats.mp = p.stats.maxMp;

  game.ui.buildHotbar();
  game.ui.toast(`Job advanced: ${JOB_NAMES[jobId]}!`, 'lvl-toast');
  game.ui.chat(`You are now a ${JOB_NAMES[jobId]}! A new skill awaits on key 5.`, 'sys');
  game.audio.play('levelup');
  game.fx.levelUp(p.group.position);
  game.saveNow();
};

// ---------- combat callbacks ----------
game.onMobKilled = (mob) => {
  game.quests.onMobKilled(mob);
  const gold = mob.def.goldMin + Math.floor(Math.random() * (mob.def.goldMax - mob.def.goldMin + 1));
  game.player.addGold(gold);
  const gained = game.player.addExp(mob.def.exp);
  game.combat.showLoot(mob.group.position, gold);
  game.ui.chat(mob.def.boss
    ? `Giant slime down! +${gold} gold, +${mob.def.exp} EXP.`
    : mob.type === 'boar'
      ? `Boar routed! +${gold} gold, +${mob.def.exp} EXP.`
      : `Slime popped! +${gold} gold, +${mob.def.exp} EXP.`, 'loot');
  if (mob.def.boss) {
    game.player.potions.health++;
    game.ui.toast('The giant slime is down — the harbor cheers!', 'event-toast');
    game.ui.chat('The giant slime pops in a shower of goo and drops a Health Potion!', 'loot');
    game.ui.refreshHud();
    game.saveNow();
  }
  game.audio.play('kill');
  game.audio.play('coin');
  game.fx.burst(mob.group.position, mob.def.color, 14);
  if (gained > 0) game.onLevelGained(gained);
};

game.onMobAttack = (mob, mult = 1) => {
  const result = game.player.takeDamage(Math.round(mob.def.atk * mult));
  if (result.dodged) {
    game.combat.spawnNumber(game.player.group.position, 'DODGE', false, '#9ad0ff');
    return;
  }
  game.combat.spawnNumber(game.player.group.position, result.dmg, false, '#ff8a8a');
  game.audio.play('hurt');
  game.fx.hurtFlash();
  if (result.died) {
    stopAutoWalk();
    game.fx.death(game.player.group.position);
    game.player.respawn(game.world);
    game.player.rig?.playClip('Idle', { loop: true, fade: 0.15 });
    game.fx.respawn(game.player.group.position);
    game.ui.toast('You fell… the harbor folk carried you home.', '');
    game.ui.chat('You were defeated. A small purse of gold was lost in the tumble.', 'sys');
    game.saveNow();
  }
};

game.onLevelGained = (gained) => {
  for (let i = 0; i < gained; i++) {
    game.ui.toast(`Level ${game.player.level}!`, 'lvl-toast');
    game.ui.chat(`Level up! You are now level ${game.player.level}.`, 'sys');
    game.audio.play('levelup');
    game.fx.levelUp(game.player.group.position);
  }
  if (game.player.level >= 5 && !game.player.job) {
    game.ui.chat('Guildmaster Rhea can forge your job path now — look for her "!".', 'sys');
  }
  game.saveNow();
};

// ---------- settings / save ----------
game.applySettings = () => {
  game.world.setShadows(game.settings.shadows);
  game.audio.setMusic(game.settings.music && game.mode === 'play');
  syncComposer();
};

game.saveNow = () => {
  if (!game.player) return;
  const snap = snapshot(game);
  snap.settings = { ...game.settings };
  writeSave(snap);
};

game.resetSave = () => {
  clearSave();
  window.location.reload();
};

window.addEventListener('beforeunload', () => game.saveNow());
document.addEventListener('visibilitychange', () => { if (document.hidden) game.saveNow(); });

// ---------- main loop ----------
// world boss event: first giant slime ~2 min in, then one at a time every 150s
let bossTimer = 120;

let last = performance.now();
// Debug-only verification slow-motion: ?slowmo=0.25 or debug.setTimescale().
// Default 1 — normal play is unaffected and the save format is untouched.
// Scales only the simulated dt below; the render loop itself is unchanged.
let timescale = (() => {
  const v = parseFloat(new URLSearchParams(location.search).get('slowmo'));
  return Number.isFinite(v) && v > 0 && v <= 1 ? v : 1;
})();
window.__setTimescale = (v) => { timescale = Number.isFinite(v) && v > 0 && v <= 1 ? v : 1; };
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000) * timescale;
  last = now;
  game.time += dt;

  if (game.mode === 'play' && game.player) {
    updateDayCycle();
    if (game.dialogOpen) {
      // Cancel, don't pause: auto-walk must not resume after a dialog.
      stopAutoWalk();
    } else {
      updateAutoWalk(dt);
      // movement uses the camera's ACTUAL yaw (it lags orbit.theta while the
      // position lerps) so WASD always matches what is on screen
      const pp = game.player.group.position;
      game.player.update(dt, input, game.world, Math.atan2(camera.position.x - pp.x, camera.position.z - pp.z));
    }
    game.monsters.update(dt);
    for (const n of game.npcs) n.update(dt, game.time);
    game.combat.update(dt);
    if (game.player) game.world.followShadowCamera(game.player.group.position.x, game.player.group.position.z);
    game.world.update(dt, game.time);
    bossTimer -= dt;
    if (bossTimer <= 0) {
      bossTimer = 150;
      if (!game.monsters.bossAlive()) {
        const b = game.monsters.spawnBoss();
        game.ui.toast(`World event: a Lv ${b.def.level} giant slime oozes out of the north fields!`, 'event-toast');
        game.ui.chat(`World event: a Lv ${b.def.level} giant slime has appeared in the north fields. It will not follow you into town.`, 'sys');
        game.audio.play('quest');
      }
    }
    game.fx.update(dt);
    updateCamera(dt);
    game.ui.setTalkPrompt(!game.dialogOpen && !game.chatOpen && !!nearestNpcInRange());
    game.ui.refreshHud();
    game.ui.updateHotbar();
    game.ui.drawMinimap();
  } else if (game.mode === 'create') {
    if (previewChar) {
      previewChar.group.rotation.y = Math.sin(performance.now() * 0.00045) * 0.45;
      previewChar.update(dt, { moving: false });
    }
    updateCamera(dt);
    game.fx.update(dt);
  }

  if (composerEnabled) composer.render();
  else renderer.render(scene, camera);
}

function syncOutline() {
  syncOutlineViewport(window.innerHeight, Math.min(window.devicePixelRatio, 1.5));
}
syncOutline();
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (game.world.setFrustum) game.world.setFrustum(camera.fov, camera.aspect);
  renderer.setSize(window.innerWidth, window.innerHeight);
  syncOutline();
  syncComposer();
});

// Post-processing composer: HDR-threshold bloom (>1.0 only) + vignette.
// Quality 'high' uses the composer; anything else falls back to direct
// renderer.render so the toggle is real and measurable.
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect } from 'postprocessing';
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new EffectPass(camera, new BloomEffect({ luminanceThreshold: 1.0, luminanceSmoothing: 0.15, intensity: 0.9, radius: 0.6 }));
const vignettePass = new EffectPass(camera, new VignetteEffect({ offset: 0.28, darkness: 0.32 }));
composer.addPass(bloomPass);
composer.addPass(vignettePass);
let composerEnabled = game.settings.quality === 'high';
function syncComposer() { composerEnabled = game.settings.quality === 'high'; if (composerEnabled) composer.setSize(window.innerWidth, window.innerHeight); }
syncComposer();

// ---------- boot ----------
showTitle();
requestAnimationFrame(loop);

// ---------- debug hooks (used by the headless playtest; harmless in play) ----------
window.__game = game;
window.__game.debug = {
  input,
  setPos(x, z) {
    if (game.player) {
      game.player.group.position.set(x, 0, z);
      updateCamera(1, true); // snap so raycast tests are stable at low fps
    }
  },
  setCam(theta, phi, dist) {
    orbit.theta = theta; orbit.phi = phi; orbit.dist = dist;
    updateCamera(1, true);
  },
  // Test-only: hold the camera on a fixed world point (x, y, z) at the
  // given orbit angle/height/distance. Pass null to release the lock.
  // Used by headless captures to hold front/side angles while the
  // character moves. No effect on gameplay state.
  setCamLocked(x, y, z, theta, phi, dist) {
    if (x == null) { camLock.on = false; updateCamera(1, true); return; }
    camLock.on = true; camLock.x = x; camLock.y = y; camLock.z = z;
    orbit.theta = theta; orbit.phi = phi; orbit.dist = dist;
    updateCamera(1, true);
  },
  input,
  autoWalk: () => ({ ...autoWalk }),
  screenPos(x, z) { const v = new THREE.Vector3(x, 0, z).project(camera); return [((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight]; },
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
  giveExp(n) { const g = game.player.addExp(n); game.onLevelGained(g); },
  setQuality(q) { game.settings.quality = q; syncComposer(); },
  // Debug-only: scale simulated dt (0 < v <= 1; 1 = normal speed).
  setTimescale(v) { window.__setTimescale(v); return timescale; },
  cast(slot) { game.combat.cast(slot); },
  basicAttack() { const m = game.monsters.mobs.find(m => m.alive); if (m) game.combat.basicAttack(m); },
  // Test-only: face the player toward a world point (so pickTarget's
  // forward cone locks the intended mob). Also holds the yaw for 2s so
  // the idle turn-to-camera does not drift the aim before the cast.
  face(x, z) {
    if (game.player) {
      const p = game.player.group.position;
      game.player.group.rotation.y = Math.atan2(x - p.x, z - p.z);
      game.player._faceHoldUntil = performance.now() / 1000 + 2;
    }
  },
  // Test-only: kill every mob except one, then teleport that mob to (x,z)
  // in open ground so a single target is guaranteed for a cast capture.
  teleportMob(x, z) {
    const alive = game.monsters.mobs.filter(m => m.alive);
    if (!alive.length) return null;
    const keep = alive[0];
    // Park the others BEHIND the player (no damage -> no XP cascade) so
    // exactly one mob is in the cast lane and no parked mob can be picked.
    const p = game.player.group.position;
    for (const m of alive) if (m !== keep) m.group.position.set(p.x - (p.x - x) * 2, 0, p.z - (p.z - z) * 2);
    keep.group.position.set(x, 0, z);
    keep.state = 'wander';
    // Freeze EVERY mob (stunned mobs do not move/aggro) so the target
    // holds its lane position and no other mob wanders into the shot.
    for (const m of alive) m.stunUntil = game.time + 30;
    return { x: keep.group.position.x, z: keep.group.position.z };
  },
  getDialog(id) { return getDialog(id, game); },
  killAllSlimes() { for (const m of game.monsters.mobs) if (m.alive) m.damage(99999); },
  spawnBoss() { return game.monsters.spawnBoss(); },
  bossTimerSet(n) { bossTimer = n; },
  state() {
    return {
      mode: game.mode, level: game.player?.level, exp: game.player?.exp,
      gold: game.player?.gold, hp: game.player?.stats.hp, mp: game.player?.stats.mp,
      job: game.player?.job, questStage: game.quests?.stage, kills: game.quests?.kills,
      chainDone: game.quests?.chainDone, pos: game.player ? { x: game.player.group.position.x, z: game.player.group.position.z, y: game.player.group.position.y } : null,
      mobsAlive: game.monsters?.aliveCount(), dialogOpen: game.dialogOpen,
      cds: game.combat ? game.combat.cooldowns : [],
    };
  },
};