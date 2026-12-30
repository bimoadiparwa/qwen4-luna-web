// kaykit.js — KayKit Adventurers (CC0, Kay Lousberg) GLB rig wrapper.
// Loads one GLB per class, caches it, and hands out cloned skinned rigs.
// Clones share geometries/materials with the cached source (SkeletonUtils).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

export const CLASS_MODEL = {
  fighter: 'Knight', rogue: 'Rogue', mage: 'Mage',
  barbarian: 'Barbarian', rogue_hooded: 'Rogue_Hooded',
};
const NPC_MODELS = ['barbarian', 'rogue_hooded', 'knight', 'mage'];
const CAPES = ['Knight_Cape', 'Mage_Cape', 'Rogue_Cape', 'Barbarian_Cape'];

// Weapon / accessory node names shown per class. Everything else that is a
// named child of a handslot / chest / head is hidden by default.
const ALL_NODES = [
  '1H_Sword', '2H_Sword', '1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield',
  'Round_Shield', 'Spike_Shield', 'Knight_Helmet', 'Knight_Cape',
  '1H_Wand', '2H_Staff', 'Spellbook', 'Spellbook_open', 'Mage_Hat', 'Mage_Cape',
  '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable', 'Knife_Offhand', 'Rogue_Cape',
  '1H_Axe', '2H_Axe', 'Mug', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Barbarian_Hat', 'Barbarian_Cape',
];

const WEAPONS = {
  // Headgear (Knight_Helmet / Mage_Hat) intentionally omitted: at the
  // gameplay camera (dist ~12) it covers the face and buries the eyes.
  // Class identity now comes from armor, weapons, cape and wings.
  fighter: (job) => job === 'warrior'
    ? ['2H_Sword', 'Knight_Cape']
    : ['1H_Sword', 'Round_Shield', 'Knight_Cape'],
  rogue: () => ['Knife', 'Knife_Offhand'],
  mage: () => ['2H_Staff', 'Mage_Cape'],
  barbarian: () => ['Barbarian_Cape'],
  rogue_hooded: () => ['Rogue_Cape'],
};

const loader = new GLTFLoader();
const cache = new Map(); // className -> Promise<GLTF>

export function loadKayKit(className) {
  if (!cache.has(className)) {
    cache.set(className, new Promise((resolve, reject) => {
      loader.load(`assets/kaykit/${CLASS_MODEL[className] || 'Knight'}.glb`, resolve, undefined, reject);
    }));
  }
  return cache.get(className);
}

// Skill / action -> clip name. Real clip names from the KayKit pack.
export function clipForSkill(skillId, className, job) {
  switch (skillId) {
    case 'slash': return '1H_Melee_Attack_Chop';
    case 'whirl': return '2H_Melee_Attack_Spin';
    case 'charge': return 'Dodge_Forward';
    case 'earthbreak': return '2H_Melee_Attack_Chop';
    case 'thrust': return '1H_Melee_Attack_Stab';
    case 'dash': return 'Dodge_Forward';
    case 'mark': return '1H_Melee_Attack_Stab';
    case 'shadowstep': return 'Dodge_Forward';
    case 'fireball': case 'spark': case 'flamenova': return 'Spellcast_Shoot';
    case 'mend': return 'Spellcast_Raise';
    case 'cleave': return '2H_Melee_Attack_Chop';
    case 'slam': return 'Block_Attack';
    case 'throwknife': return 'Throw';
    case 'volley': return '1H_Ranged_Shoot';
    case 'holylight': return 'Spellcast_Raise';
    case 'meteor': return 'Spellcast_Long';
    default: return null;
  }
}

export function basicClip(className) {
  return className === 'mage' ? 'Spellcast_Shoot'
    : className === 'rogue' ? 'Dualwield_Melee_Attack_Chop'
    : '1H_Melee_Attack_Chop';
}

// Build race props on a chest-anchored mount. The head mesh is skinned
// (not a bone), so head-bone coordinates are unreliable; chest-space
// measurements from the GLBs put the face plane at z≈0.5 and the helmet
// half-width ≈0.57, hat brim radius ≈1.05. Mounting at chest keeps the
// props rigidly on the head (helmet/hat share the head bone, so their
// relative geometry is fixed) while following body animation.
function addRaceProps(bones, race) {
  const mat = (color, rough = 0.6) => new THREE.MeshStandardMaterial({ color, roughness: rough });
  const mount = new THREE.Group();
  mount.position.set(0, 0.67, 0); // chest y 1.08 -> head centre y 1.75 (measured from GLB head bounds)
  bones.chest.add(mount);
  if (race === 'elf') {
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.62, 6), mat(0xffd9b8, 0.5));
      // well outside the helmet silhouette (x 0.75 > 0.57 half-width) and
      // above the hat-brim plane, swept up-back: visible from front, side,
      // and behind. Tall enough that the tip clears the helmet top.
      ear.position.set(side * 0.75, 0.38, -0.12);
      ear.rotation.set(-0.45, 0, -side * 1.25);
      ear.scale.set(0.9, 1, 0.4);
      mount.add(ear);
    }
  } else if (race === 'majin') {
    for (const side of [-1, 1]) {
      // Big ivory horns rooted at the temples and swept up/out past the
      // silhouette so they read from front, side and back at dist 12.
      // Headgear is hidden now, so the horns sit clear of any hat brim.
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 8), new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.35, emissive: 0x332211, emissiveIntensity: 0.4 }));
      horn.position.set(side * 0.30, 0.55, 0.02);
      horn.rotation.set(-0.10, 0, -side * 0.45);
      mount.add(horn);
      // dark horn base band so the horn root is not lost against hair
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.14, 8), mat(0x5a3a2a, 0.5));
      band.position.set(side * 0.30, 0.26, 0.02);
      band.rotation.z = -side * 0.55;
      mount.add(band);
    }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshStandardMaterial({ color: 0xff2244, roughness: 0.2, emissive: 0xff1133, emissiveIntensity: 1.0 }));
    // Small (r 0.07), seated flat on the forehead above the brow (y 0.48).
    // Face plane is z≈0.5; centre at z 0.52 with a flattened depth so the
    // front tip clears the face/helmet front (~0.54) while the back embeds
    // into the head instead of protruding in profile. Tilted back to match
    // the forehead slope. No halo: the halo covered the face.
    gem.position.set(0, 0.48, 0.52);
    gem.rotation.x = -0.25;
    gem.scale.set(1, 1.3, 0.35);
    mount.add(gem);
  }
  if (race === 'majin' && bones.hips) {
    // Demon tail: long, canted outward and down-and-back with a bright
    // pink tip, so it clears the body/cape silhouette from the elevated
    // gameplay camera. Parent to hips so it follows the walk cycle.
    const tail = new THREE.Group();
    const segMat = new THREE.MeshStandardMaterial({ color: 0x8a2a3a, roughness: 0.55, emissive: 0x330008, emissiveIntensity: 0.5 });
    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.62, 10), segMat);
    seg1.position.y = 0.31;
    const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.55, 10), segMat);
    seg2.position.set(0.16, 0.72, -0.12);
    seg2.rotation.z = -0.45; seg2.rotation.x = -0.25;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0xff5a8a, roughness: 0.35, emissive: 0xaa1133, emissiveIntensity: 1.2 }));
    tip.position.set(0.36, 1.12, -0.22);
    tip.rotation.z = -0.55; tip.rotation.x = -0.35;
    tail.add(seg1, seg2, tip);
    // start the tail out to the side and behind the hips, angled outward
    tail.position.set(0.28, 0.05, -0.42);
    tail.rotation.z = -0.55; tail.rotation.x = 0.55;
    bones.hips.add(tail);
  }
}

// Luna-style hair for the Knight (the only KayKit head with no hair).
// Chest-mounted head group (same anchor as race props: mount y 0.67
// = head centre). The cap sits above the eyes; bangs stop well above
// eye level (y 0.28); side locks clear the face plane (z 0.5).
function addKnightHair(bones) {
  const hair = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.6 });
  const mount = new THREE.Group();
  mount.position.set(0, 0.67, 0);
  bones.chest.add(mount);
  // skull cap: hemisphere shell over the crown, back-biased
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), hair);
  cap.position.set(0, 0.28, -0.04);
  cap.scale.set(1.05, 0.95, 1.1);
  mount.add(cap);
  // bangs: three flattened wedges above the eyes (y 0.28..0.34, z 0.42)
  for (const dx of [-0.18, 0, 0.18]) {
    const bang = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.1), hair);
    bang.position.set(dx, 0.30, 0.44);
    bang.rotation.x = 0.35; bang.rotation.z = dx * -0.4;
    mount.add(bang);
  }
  // side locks down past the jaw, clear of the face plane
  for (const side of [-1, 1]) {
    const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.55, 8), hair);
    lock.position.set(side * 0.31, 0.02, 0.1);
    lock.rotation.z = side * 0.12;
    mount.add(lock);
  }
  // back volume: a flattened shell behind the head
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), dark);
  back.position.set(0, 0.22, -0.18);
  back.scale.set(1.05, 1.15, 0.75);
  mount.add(back);
  // highlight band on the crown
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.045, 6, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0xd9a95a, roughness: 0.4 }));
  band.position.set(0, 0.5, -0.02);
  band.rotation.x = -0.25;
  mount.add(band);
}

// --- NPC identity props (chest-space head mount, same technique as race props) ---
function headMount(bones) {
  const mount = new THREE.Group();
  mount.position.set(0, 0.67, 0);
  bones.chest.add(mount);
  return mount;
}
function addNpcProp(bones, prop) {
  const mat = (color, rough = 0.6) => new THREE.MeshStandardMaterial({ color, roughness: rough });
  const mount = headMount(bones);
  if (prop === 'beard') {
    // Dohan: white beard hanging below the chin, stops above the mouth.
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 10), mat(0xe8e2d4));
    beard.position.set(0, -0.52, 0.26); beard.scale.set(1.0, 1.35, 0.55);
    mount.add(beard);
  } else if (prop === 'hat') {
    // Miran: small elder cap sitting ON TOP of the head — no wide brim
    // over the eyes. The face stays fully visible.
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x7a6a8a));
    cap.position.set(0, 0.42, 0);
    cap.scale.set(1.05, 0.75, 1.05);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 8), mat(0xe8e2d4));
    tuft.position.set(0, 0.66, 0);
    mount.add(cap, tuft);
  } else if (prop === 'glasses') {
    // Elowen: round rims at eye height (eyes at z≈0.52, x≈±0.17).
    const gm = mat(0x3a2c22, 0.4);
    const ring = new THREE.TorusGeometry(0.12, 0.03, 6, 14);
    for (const side of [-1, 1]) {
      const g = new THREE.Mesh(ring, gm); g.position.set(side * 0.17, 0.02, 0.53); mount.add(g);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.03), gm);
    bridge.position.set(0, 0.05, 0.53); mount.add(bridge);
  } else if (prop === 'sign') {
    // Rhea: guild sign on the chest (not head) — reads from the front.
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.05), mat(0x8a6a4a));
    board.position.set(0, 0.42, 0.47);
    bones.chest.add(board);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshStandardMaterial({ color: 0xffd94a, emissive: 0xaa8800, emissiveIntensity: 0.5, roughness: 0.3 }));
    gem.position.set(0, 0.42, 0.52); bones.chest.add(gem);
  } else if (prop === 'fishinghat') {
    // Marina: small straw cap (no wide brim over the eyes) + fish charm.
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe8d9a0));
    cap.position.set(0, 0.42, 0);
    cap.scale.set(1.05, 0.75, 1.05);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.07, 12), mat(0x7db4e8));
    band.position.set(0, 0.42, 0);
    mount.add(cap, band);
    const fish = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 8), mat(0x7db4e8));
    fish.position.set(0, 0.28, 0.44); fish.rotation.x = Math.PI / 2;
    bones.chest.add(fish);
  }
}

// Small white wings on the chest, angled up-back so they clear the body
// (and the cape) during walk/attack/jump. Feather planes, no clipping.
function addWings(bones) {
  // Curved, tapered feather blades: 3 overlapping rows per side, each
  // extruded with a bevel for rounded tips and real thickness, angled
  // down-and-back from the shoulder blades. Span kept small (~0.62) so
  // wings clear nearby stalls/lamps/fences at the gameplay camera.
  const mat = new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x8aa0cc, emissiveIntensity: 0.35 });
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.06, 0.34, -0.30);
    wing.rotation.y = side * -0.30;
    wing.rotation.z = -side * 0.28; // droop down-and-back
    for (let row = 0; row < 3; row++) {
      const len = 0.62 - row * 0.11;
      const w = 0.20 - row * 0.03;
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.quadraticCurveTo(side * len * 0.55, w * 0.55, side * len, -w * 0.35); // rounded tip
      sh.quadraticCurveTo(side * len * 0.55, -w * 0.75, 0, -w * 0.9);
      sh.closePath();
      const blade = new THREE.Mesh(
        new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, steps: 4 }),
        mat);
      blade.position.set(0, -row * 0.11, -row * 0.06);
      blade.rotation.x = -0.55 - row * 0.12; // sweep down-and-back
      wing.add(blade);
    }
    bones.chest.add(wing);
  }
}

// Emissive crystal at the top of the 2H_Staff (mesh max y 1.25).
function addStaffCrystal(staffNode) {
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14),
    new THREE.MeshStandardMaterial({ color: 0x9ad0ff, emissive: 0x66aaff, emissiveIntensity: 1.2, roughness: 0.15 }));
  crystal.position.set(0, 1.32, 0);
  crystal.scale.set(0.8, 1.5, 0.8);
  staffNode.add(crystal);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0x9ad0ff, transparent: true, opacity: 0.18, depthWrite: false }));
  halo.position.copy(crystal.position);
  staffNode.add(halo);
}

// NPC / flavor extras, parented to bones so they follow animation.
// `options`: { hideWeapons, npcProp, wings, staffCrystal }
export async function createKayKitRig({ className, race = 'human', job = null, scale = 1.4, hideWeapons = false, npcProp = null, wings = false, staffCrystal = false }) {
  const gltf = await loadKayKit(className);
  const root = cloneSkeleton(gltf.scene);
  root.scale.setScalar(scale);

  const bones = {};
  const nodeByName = new Map();
  root.traverse((o) => {
    nodeByName.set(o.name, o);
    if (['hips', 'spine', 'chest', 'head', 'hand.l', 'hand.r'].includes(o.name)) bones[o.name] = o;
    if (o.isMesh) o.castShadow = true;
  });

  // Hide every weapon/accessory, then show only this class/job's set.
  for (const name of ALL_NODES) { const n = nodeByName.get(name); if (n) n.visible = false; }
  if (hideWeapons) {
    // NPCs: no weapons, no face-covering headgear. Identity comes from the
    // cape, armor, scale and the one non-face prop (cap / glasses / beard /
    // sign / fish charm).
    for (const name of CAPES) { const n = nodeByName.get(name); if (n) n.visible = true; }
  } else {
    for (const name of WEAPONS[className](job)) { const n = nodeByName.get(name); if (n) n.visible = true; }
  }

  addRaceProps(bones, race);
  if (className === 'fighter') addKnightHair(bones);
  if (npcProp) addNpcProp(bones, npcProp);
  if (wings) addWings(bones);
  if (staffCrystal && nodeByName.get('2H_Staff')) addStaffCrystal(nodeByName.get('2H_Staff'));

  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map();
  for (const clip of gltf.animations) {
    const a = mixer.clipAction(clip);
    a.enabled = true;
    actions.set(clip.name, a);
  }

  const rig = {
    group: root, mixer, bones, className, race, job,
    _current: null, _oneShot: false, _oneShotEnd: 0,

    playClip(name, { loop = true, fade = 0.15 } = {}) {
      const next = actions.get(name);
      if (!next || this._current === next) return false;
      const prev = this._current;
      next.enabled = true; next.loop = loop ? THREE.LoopRepeat : THREE.LoopOnce;
      next.clampWhenFinished = !loop;
      next.setEffectiveWeight(1);
      next.reset().fadeIn(fade).play();
      if (prev && prev !== next) prev.fadeOut(fade);
      this._current = next;
      this._oneShot = !loop;
      this._oneShotEnd = next.getClip().duration;
      return true;
    },
    currentName() { return this._current?.getClip().name || null; },
    setLoopSpeed(rate) { if (this._current) this._current.setEffectiveTimeScale(rate); },
    update(dt, ctx = {}) {
      // Airborne interrupts the Jump_Start one-shot into Jump_Idle.
      if (ctx.airborne && this._oneShot && (this.currentName() === 'Jump_Start' || this.currentName() === 'Jump_Land')) {
        this._oneShot = false; this._current = null;
      }
      // State machine: one-shots (attacks/jumps) win; then airborne; then move; else idle.
      if (!this._oneShot) {
        if (ctx.dead) this.playClip('Death_A', { loop: false, fade: 0.1 });
        else if (ctx.airborne) this.playClip('Jump_Idle', { loop: true, fade: 0.1 });
        else if (ctx.takeoff) this.playClip('Jump_Start', { loop: false, fade: 0.08 });
        else if (ctx.landed) this.playClip('Jump_Land', { loop: false, fade: 0.08 });
        else if (ctx.moving) {
          this.playClip('Walking_A', { loop: true, fade: 0.12 });
          // Walk clip is 1.07s per 2 steps; at scale 1.4 a step covers ~1.26
          // world units, i.e. ~2.35 units/s at 1x. Speed up the clip to match
          // travel speed so the feet do not slide at the gameplay camera.
          this.setLoopSpeed(Math.min(3, Math.max(1, (ctx.speed || 3.2) / 2.35)));
        } else this.playClip('Idle', { loop: true, fade: 0.2 });
      } else {
        // One-shot finished -> fall back to locomotion state.
        if (!this._current || !this._current.isRunning()) {
          this._oneShot = false;
          this._current = null;
        }
      }
      mixer.update(dt);
    },
    dispose() {
      mixer.stopAllAction();
      root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } });
    },
  };
  rig.playClip('Idle', { loop: true, fade: 0 });
  return rig;
}
