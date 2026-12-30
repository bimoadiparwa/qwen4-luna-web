// world.js — the harbor town: terrain, sea + dock, houses, trees, lamps,
// fences, quest board, lighting, and walkability collision.
// All geometry is procedural Three.js primitives in a bright pastel palette.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toonMat } from './toon.js';

const PAL = {
  grass: 0x67c054,
  plaza: 0xe6d3ae,
  path: 0xcdb287,
  sand: 0xf6d98d,
  sea: 0x189ecb,
  seaDeep: 0x0b5f86,
  trunk: 0x7a5638,
  leafA: 0x3fa65c,
  leafB: 0x59c163,
  leafC: 0x2f9478,
  roofA: 0xe4573d,
  roofB: 0x2f9dd6,
  roofC: 0xf2b632,
  roofD: 0x8e5ad8,
  roofE: 0x2fb59a,
  wallA: 0xfff6e2,
  wallB: 0xfae8cd,
  wallC: 0xf3e2cf,
  wood: 0x8a6238,
  lampGlow: 0xffe9a8,
  fence: 0xb98d5e,
};



export function createWorld(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const colliders = []; // {type:'circle'|'rect', x, z, r | hw, hd}
  const addCollider = (c) => { colliders.push(c); return c; };

  // ---------- lighting ----------
  const hemi = new THREE.HemisphereLight(0x9fd8f2, 0x7fc47f, 0.22);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0cf, 2.6);
  sun.position.set(45, 70, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  // 44x44 ortho shadow frustum centred on the player (updated in
  // world.update) instead of the whole 140x140 map: the shadow pass
  // then only draws nearby geometry, halving combat draw calls.
  sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 10; sc.far = 200;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  scene.add(sun.target);
  scene.add(new THREE.AmbientLight(0xffffff, 0.05));

  // Toon everywhere: roofs, trees, walls and props all get visible cel bands.
  // (Flat ground/plaza stay single-tone by geometry — no curved surface.)
  const mat = (color, opts = {}) => toonMat(color, opts);
  const tmat = (color, opts = {}) => toonMat(color, opts);

  // ---------- sky: vertical gradient + drifting cloud puffs ----------
  {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#2f8fe0');
    grad.addColorStop(0.55, '#8fd0f0');
    grad.addColorStop(0.85, '#cfeef8');
    grad.addColorStop(1, '#ffe9c4');
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    scene.background = tex;
    scene.fog = new THREE.Fog(0xdff0f6, 60, 150);
  }
  const clouds = [];
  {
    const cc = document.createElement('canvas');
    cc.width = 128; cc.height = 64;
    const g = cc.getContext('2d');
    g.fillStyle = 'rgba(255,255,255,0.92)';
    for (const [x, y, r] of [[40, 40, 22], [64, 32, 26], [90, 42, 20], [52, 46, 18], [78, 46, 16]]) {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    const tex = new THREE.CanvasTexture(cc);
    tex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
      const a = (i / 7) * Math.PI * 2;
      const r = 70 + (i % 3) * 18;
      s.position.set(Math.cos(a) * r, 26 + (i % 4) * 5, Math.sin(a) * r);
      s.scale.set(26 + (i % 3) * 8, 11 + (i % 2) * 4, 1);
      scene.add(s);
      clouds.push({ s, a, r, speed: 0.008 + (i % 3) * 0.004 });
    }
  }
  // additive glow sprites (lamp globes, dock lanterns) — pooled, no per-frame alloc
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,236,170,0.95)');
    grad.addColorStop(0.4, 'rgba(255,214,120,0.35)');
    grad.addColorStop(1, 'rgba(255,200,90,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();
  const glows = [];
  const _glowMat = new THREE.SpriteMaterial({
    map: glowTex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false,
  });
  function addGlow(x, y, z, size = 1.6, opacity = 0.55) {
    // Per-sprite material (cloned) so opacity can be tuned per glow without
    // affecting the shared halo texture/blending.
    const s = new THREE.Sprite(_glowMat.clone());
    s.material.opacity = opacity;
    s.position.set(x, y, z);
    s.scale.set(size, size, 1);
    scene.add(s);
    glows.push(s);
    return s;
  }
  // houses/trees the orbit camera must not clip into (see resolveCamera)
  const occluders = []; // {x,z,r,top, meshes:[Mesh]} — meshes fade when between camera and player
  const fadeMats = new WeakSet(); // base materials cloned per-roof so fading one roof doesn't affect others

  // ---------- terrain ----------
  // Ground is a 130x130 shape with a rectangular hole over the sea, so the
  // animated water plane (y=-0.25) actually shows instead of being hidden
  // under grass at y=0. Hole: seaRect widened 0.2 west (under the beach
  // strip, which sits at y=0.015) and out to the ground's east edge, so no
  // grass strip remains over the seabed. Shape Y maps to -world Z under
  // rotateX(-PI/2); the hole is symmetric in Z so the mapping is safe.
  {
    const shape = new THREE.Shape();
    shape.moveTo(-65, -65); shape.lineTo(65, -65); shape.lineTo(65, 65); shape.lineTo(-65, 65); shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(25.8, -60.2); hole.lineTo(65, -60.2); hole.lineTo(65, 60.2); hole.lineTo(25.8, 60.2); hole.closePath();
    shape.holes.push(hole);
    const ground = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(PAL.grass));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);
  }

  // town plaza (bright stone circle)
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(19, 40), mat(PAL.plaza));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.02;
  plaza.receiveShadow = true;
  group.add(plaza);

  // stone-pattern paths (canvas cobbles, tiled)
  const cobbleE = _cobbleTex.clone();
  cobbleE.needsUpdate = true;
  cobbleE.repeat.set(3, 1.5);
  const pathE = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), mat(0xffffff, { map: cobbleE }));
  pathE.rotation.x = -Math.PI / 2;
  pathE.position.set(21, 0.03, 0);
  pathE.receiveShadow = true;
  group.add(pathE);

  const cobbleN = _cobbleTex.clone();
  cobbleN.needsUpdate = true;
  cobbleN.repeat.set(1.5, 8);
  const pathN = new THREE.Mesh(new THREE.PlaneGeometry(5, 40), mat(0xffffff, { map: cobbleN }));
  pathN.rotation.x = -Math.PI / 2;
  pathN.position.set(0, 0.03, -36);
  pathN.receiveShadow = true;
  group.add(pathN);

  // ---------- sea, beach, dock ----------
  const seaRect = { x: 43, z: 0, hw: 17, hd: 60 };   // center + half extents
  const dockRect = { x: 30, z: 0, hw: 9, hd: 3.2 };

  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(40, 120), mat(PAL.seaDeep));
  seabed.rotation.x = -Math.PI / 2;
  seabed.position.set(46, -1.2, 0);
  group.add(seabed);

  const beach = new THREE.Mesh(new THREE.PlaneGeometry(7, 120), mat(PAL.sand));
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(22.5, 0.015, 0);
  beach.receiveShadow = true;
  group.add(beach);

  const waterGeo = new THREE.PlaneGeometry(34, 120, 22, 30);
  waterGeo.rotateX(-Math.PI / 2);
  const waterBase = waterGeo.attributes.position.array.slice();
  const water = new THREE.Mesh(waterGeo, mat(PAL.sea, { transparent: true, opacity: 0.85 }));
  water.position.set(43, -0.25, 0);
  group.add(water);

  // dock: planks + posts over the water (instanced: 2 draws for 18 parts)
  const dock = new THREE.Group();
  const plankMat = mat(PAL.wood);
  const dockPlankGeo = new THREE.BoxGeometry(1.6, 0.18, 6.4);
  const dockPlanks = new THREE.InstancedMesh(dockPlankGeo, plankMat, 12);
  const dummy0 = new THREE.Object3D();
  for (let i = 0; i < 12; i++) {
    dummy0.position.set(21.5 + i * 1.55, 0.1, 0);
    dummy0.rotation.set(0, 0, 0); dummy0.scale.set(1, 1, 1);
    dummy0.updateMatrix();
    dockPlanks.setMatrixAt(i, dummy0.matrix);
  }
  dockPlanks.castShadow = true; dockPlanks.receiveShadow = true;
  dock.add(dockPlanks);
  const dockPostGeo = new THREE.CylinderGeometry(0.22, 0.26, 1.6, 8);
  const dockPosts = new THREE.InstancedMesh(dockPostGeo, plankMat, 6);
  let dpi = 0;
  for (const px of [23, 29, 35]) {
    for (const pz of [-2.8, 2.8]) {
      dummy0.position.set(px, -0.4, pz);
      dummy0.rotation.set(0, 0, 0); dummy0.scale.set(1, 1, 1);
      dummy0.updateMatrix();
      dockPosts.setMatrixAt(dpi++, dummy0.matrix);
    }
  }
  dock.add(dockPosts);
  group.add(dock);

  // ---------- houses ----------
  // ring around the plaza; angles avoid the east dock road and north path.
  // Every house varies: footprint, height, roof colour, awning, window boxes.
  const houseAngles = [40, 85, 140, 200, 250, 310];
  const housePositions = [];
  const roofPalette = [PAL.roofA, PAL.roofB, PAL.roofC, PAL.roofD, PAL.roofE, PAL.roofA];
  const hrng = mulberry32(97531);
  const windowFlowers = []; // world-space spots for the instanced flower beds
  // Instanced house dressing: trim posts, bands, doors, windows, flower boxes
  // share one unit-box geometry/material, placed via per-house matrices.
  const houseDressing = { trim: [], band: [], door: [], win: [], box: [] };
  const sharedWoodMat = tmat(PAL.wood);
  const sharedWindowMat = mat(0x9fd8f2, { emissive: 0x6fb8d8, emissiveIntensity: 0.35 });
  const _dm = new THREE.Object3D();
  // World transform for a house-local box: house only translates + yaws.
  const _houseWorld = (hx, hz, yaw, lx, ly, lz, sx, sy, sz) => {
    _dm.position.set(hx + lx * Math.cos(yaw) + lz * Math.sin(yaw), ly,
      hz - lx * Math.sin(yaw) + lz * Math.cos(yaw));
    _dm.rotation.set(0, yaw, 0);
    _dm.scale.set(sx, sy, sz);
    _dm.updateMatrix();
    return _dm.matrix.clone();
  };
  houseAngles.forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * 15.5;
    const z = Math.sin(a) * 15.5;
    housePositions.push({ x, z });
    const s = 0.9 + hrng() * 0.3;          // footprint scale
    // Houses 4-6x character height (~2.45 world units): walls 4.5-5.6,
    // plus a 3-4.1 tall roof -> total ~7.5-9.7.
    const h = 1.5 + hrng() * 0.37;         // wall height scale
    const roofH = 3.0 + hrng() * 1.1;      // roof pitch
    const house = new THREE.Group();
    // tmat() allocates a fresh material per call, so each house wall is
    // already unique -- fading one wall never touches another house.
    const wallMat = tmat([PAL.wallA, PAL.wallB, PAL.wallC][i % 3]);
    wallMat.userData.baseOpacity = 1;
    const roofMat = tmat(roofPalette[i % roofPalette.length], { transparent: true, depthWrite: true });
    roofMat.userData.baseOpacity = 1;
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.6 * s, 3 * h, 4.2 * s), wallMat);
    body.position.y = 1.5 * h;
    body.castShadow = true; body.receiveShadow = true;
    house.add(body);
    // timber trim / doors / windows / flower boxes -> instanced (5 draws total)
    houseDressing.trim.push(
      { x: x, z: z, yaw: -a + Math.PI / 2, lx: -2.2 * s, ly: 1.5 * h, lz: 2.1 * s, sx: 0.18, sy: 3 * h, sz: 0.18 },
      { x: x, z: z, yaw: -a + Math.PI / 2, lx: 2.2 * s, ly: 1.5 * h, lz: 2.1 * s, sx: 0.18, sy: 3 * h, sz: 0.18 });
    houseDressing.band.push({ x, z, yaw: -a + Math.PI / 2, lx: 0, ly: 2.5 * h, lz: 2.1 * s, sx: 4.6 * s, sy: 0.16, sz: 0.16 });
    houseDressing.door.push({ x, z, yaw: -a + Math.PI / 2, lx: 0, ly: 0.9, lz: 2.12 * s, sx: 1, sy: 1.8, sz: 0.12 });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6 * s, roofH, 4), roofMat);
    roof.position.y = 3 * h + roofH / 2 - 0.05;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    house.add(roof);
    const houseFades = [body, roof]; // wall + roof (+ awning) fade when between camera and player
    for (const wx of [-1.4, 1.4]) {
      houseDressing.win.push({ x, z, yaw: -a + Math.PI / 2, lx: wx, ly: 1.9 * h, lz: 2.12 * s, sx: 0.9, sy: 0.9, sz: 0.1 });
      houseDressing.box.push({ x, z, yaw: -a + Math.PI / 2, lx: wx, ly: 1.42 * h, lz: 2.2 * s, sx: 1.1, sy: 0.24, sz: 0.34 });
    }
    // striped awning over the door on most houses
    if (hrng() < 0.7) {
      const awn = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 1.0),
        tmat(0xffffff, { map: stripeTex(i % 2 ? '#e4573d' : '#2f9dd6') }));
      awn.position.set(0, 2.15 * h, 2.6 * s);
      awn.rotation.x = -0.28;
      awn.castShadow = true;
      awn.material = awn.material.clone(); awn.material.transparent = true; awn.material.userData.baseOpacity = 1;
      house.add(awn); houseFades.push(awn);
    }
    house.position.set(x, 0, z);
    house.rotation.y = -a + Math.PI / 2; // face the plaza
    group.add(house);
    occluders.push({ x, z, r: 3.6, top: 3 * h + roofH, meshes: houseFades });
    addCollider({ type: 'circle', x, z, r: 3.4 });
    // window-box bloom spots in world space (house is yaw-rotated toward plaza)
    const yaw = -a + Math.PI / 2;
    for (const wx of [-1.4, 1.4]) {
      for (let f = 0; f < 3; f++) {
        const lx = wx - 0.35 + f * 0.35, lz = 2.25 * s;
        windowFlowers.push({
          x: x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
          z: z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
          y: 1.6 * h,
        });
      }
    }
  });

  // ---------- trees: KayKit Forest Nature Pack (CC0) ----------
  // Loaded async; procedural cones/spheres are the fallback if any GLTF
  // fails. Pack models are single-mesh GLTFs, so each variant becomes
  // ONE InstancedMesh (1 draw per model, shared material/geometry).
  // Targets: tall pines ~8.6, round trees ~6.6 world units (3-5x char).
  const treePositions = [];
  const packBase = 'assets/kaykit-forest/KayKit_Forest_Nature_Pack_1.0_FREE/Assets/gltf';
  // name -> native height (accessor max y), scale to reach target height
  const packModels = {
    Tree_1_C: { file: 'Tree_1_C_Color1.gltf', h: 7.42, target: 8.6 },
    Tree_2_D: { file: 'Tree_2_D_Color1.gltf', h: 7.69, target: 8.6 },
    Tree_3_C: { file: 'Tree_3_C_Color1.gltf', h: 5.4, target: 6.6 },
    Tree_4_C: { file: 'Tree_4_C_Color1.gltf', h: 10.42, target: 8.6 },
    Tree_1_A: { file: 'Tree_1_A_Color1.gltf', h: 3.9, target: 6.6 },
    Rock_1_D: { file: 'Rock_1_D_Color1.gltf', h: 1.13, target: 1.4 },
    Bush_1_G: { file: 'Bush_1_G_Color1.gltf', h: 0.98, target: 1.6 },
    Bush_2_E: { file: 'Bush_2_E_Color1.gltf', h: 1.33, target: 1.8 },
  };
  const packSpots = []; // {model, x, z, ry}
  const rng = mulberry32(20261227);
  const pineSpots = [];
  for (let i = 0; i < 26; i++) {
    const x = -46 + rng() * 60, z = -50 + rng() * 26;
    if (Math.abs(x) < 5 && z > -40) continue; // keep the north path clear
    pineSpots.push({ x, z });
  }
  const roundSpots = [
    { x: -9, z: 12 }, { x: 9, z: 12 }, { x: -14, z: -8 }, { x: 13, z: -9 },
    { x: 30, z: 14 }, { x: 34, z: -12 },
  ];
  // Alternate tall/round models; colliders + occluders identical to the
  // old procedural trees (r 1.1, tops 8.6 / 6.6).
  const tallNames = ['Tree_1_C', 'Tree_2_D', 'Tree_4_C'];
  pineSpots.forEach((p, i) => {
    packSpots.push({ model: tallNames[i % tallNames.length], x: p.x, z: p.z, ry: (p.x * 7 + p.z * 13) % Math.PI });
    treePositions.push({ x: p.x, z: p.z });
    occluders.push({ x: p.x, z: p.z, r: 1.6, top: 8.6 });
    addCollider({ type: 'circle', x: p.x, z: p.z, r: 1.1 });
  });
  const roundNames = ['Tree_3_C', 'Tree_1_A'];
  roundSpots.forEach((p, i) => {
    packSpots.push({ model: roundNames[i % roundNames.length], x: p.x, z: p.z, ry: (p.x * 7 + p.z * 13) % Math.PI });
    treePositions.push({ x: p.x, z: p.z });
    occluders.push({ x: p.x, z: p.z, r: 1.6, top: 6.6 });
    addCollider({ type: 'circle', x: p.x, z: p.z, r: 1.1 });
  });
  // bushes along the field edges (collider r 0.8, no occluder: low)
  const bushSpots = [
    { x: -18, z: -30 }, { x: -12, z: -44 }, { x: 8, z: -30 }, { x: 20, z: -40 },
    { x: -34, z: 2 }, { x: -28, z: -10 }, { x: 24, z: -18 }, { x: -20, z: 8 },
  ];
  bushSpots.forEach((p, i) => {
    packSpots.push({ model: i % 2 ? 'Bush_1_G' : 'Bush_2_E', x: p.x, z: p.z, ry: i * 0.9 });
    addCollider({ type: 'circle', x: p.x, z: p.z, r: 0.8 });
  });
  // rocks replace the procedural dodecahedra (same 9 spots, r 0.8*s)
  const rockSpots = [
    { x: -14, z: -32, s: 1.3 }, { x: -8, z: -40, s: 0.8 }, { x: 12, z: -36, s: 1.5 },
    { x: 18, z: -44, s: 1.0 }, { x: -20, z: -38, s: 0.9 }, { x: 4, z: -48, s: 1.4 },
    { x: -30, z: 4, s: 1.2 }, { x: 22, z: -14, s: 1.0 }, { x: 16, z: 16, s: 1.1 },
  ];
  rockSpots.forEach((p, i) => {
    packSpots.push({ model: 'Rock_1_D', x: p.x, z: p.z, ry: i * 0.7, s: p.s });
    addCollider({ type: 'circle', x: p.x, z: p.z, r: 0.8 * p.s });
  });
  const _packLoader = new GLTFLoader();
  const buildPackInstances = async () => {
    const _d = new THREE.Object3D();
    const byModel = {};
    for (const s of packSpots) (byModel[s.model] ??= []).push(s);
    for (const [name, spots] of Object.entries(byModel)) {
      const def = packModels[name];
      try {
        const gltf = await _packLoader.loadAsync(`${packBase}/${def.file}`);
        const src = gltf.scene.children.find((c) => c.isMesh) || gltf.scene.children[0];
        const geo = src.geometry.clone();
        // Bake the model's min-y to 0 so instancing at y=0 sits on ground.
        geo.computeBoundingBox();
        geo.translate(0, -geo.boundingBox.min.y, 0);
        const im = new THREE.InstancedMesh(geo, src.material, spots.length);
        spots.forEach((p, i) => {
          _d.position.set(p.x, 0, p.z);
          _d.rotation.set(0, p.ry, 0);
          _d.scale.setScalar((p.s ?? 1) * (def.target / def.h));
          _d.updateMatrix(); im.setMatrixAt(i, _d.matrix);
        });
        im.instanceMatrix.needsUpdate = true;
        im.castShadow = true; im.receiveShadow = true;
        group.add(im);
      } catch (e) {
        // Fallback: one procedural cone/sphere per missing model spot so a
        // failed GLTF never leaves the field empty.
        for (const p of spots) {
          const isTree = name.startsWith('Tree');
          const m = new THREE.Mesh(
            isTree ? new THREE.ConeGeometry(1.5, 5, 8) : new THREE.DodecahedronGeometry(0.6, 0),
            mat(isTree ? PAL.leafA : 0x9aa0a8));
          m.position.set(p.x, isTree ? 2.5 : 0.3, p.z);
          m.rotation.y = p.ry; m.castShadow = true;
          group.add(m);
        }
      }
    }
  };
  buildPackInstances();
  // House dressing instanced after all houses were recorded.
  {
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const _place = (list, m) => {
      const im = new THREE.InstancedMesh(unitBox, m, list.length);
      list.forEach((p, i) => { im.setMatrixAt(i, _houseWorld(p.x, p.z, p.yaw, p.lx, p.ly, p.lz, p.sx, p.sy, p.sz)); });
      im.instanceMatrix.needsUpdate = true; group.add(im);
    };
    _place(houseDressing.trim, sharedWoodMat); _place(houseDressing.band, sharedWoodMat);
    _place(houseDressing.door, sharedWoodMat); _place(houseDressing.box, sharedWoodMat);
    _place(houseDressing.win, sharedWindowMat);
  }

  // ---------- lamps (instanced poles + globes: 2 draws) ----------
  const lampPositions = [];
  {
    const _d = new THREE.Object3D();
    const lampGeo = new THREE.CylinderGeometry(0.09, 0.12, 3.2, 6);
    const globeGeo = new THREE.SphereGeometry(0.32, 10, 8);
    const poles = new THREE.InstancedMesh(lampGeo, mat(0x6b5a45), 6);
    const globeMat = mat(PAL.lampGlow, { emissive: PAL.lampGlow, emissiveIntensity: 0.45 });
    globeMat.userData._isLantern = true; // main.js dusk boost keys off this tag only
    const globes = new THREE.InstancedMesh(globeGeo, globeMat, 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      const x = Math.cos(a) * 10.5, z = Math.sin(a) * 10.5;
      lampPositions.push({ x, z });
      _d.rotation.set(0, 0, 0); _d.scale.set(1, 1, 1);
      _d.position.set(x, 1.6, z); _d.updateMatrix(); poles.setMatrixAt(i, _d.matrix);
      _d.position.set(x, 3.3, z); _d.updateMatrix(); globes.setMatrixAt(i, _d.matrix);
      addCollider({ type: 'circle', x, z, r: 0.35 });
    }
    poles.instanceMatrix.needsUpdate = globes.instanceMatrix.needsUpdate = true;
    poles.castShadow = true; group.add(poles, globes);
  }

  // ---------- fences (north field edge + west edge) ----------
  const fenceMat = mat(PAL.fence);
  const fencePostSpots = []; const fenceRails = [];
  const addFenceRun = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const n = Math.max(2, Math.round(len / 2));
    const ang = Math.atan2(dz, dx);
    for (let i = 0; i <= n; i++) fencePostSpots.push({ x: x0 + (dx * i) / n, z: z0 + (dz * i) / n });
    fenceRails.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, len, ang });
    addCollider({ type: 'rect', x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: Math.abs(dx) / 2 + 0.1, hd: Math.abs(dz) / 2 + 0.1 });
  };
  addFenceRun(-48, -22, -6, -22);
  addFenceRun(6, -22, 48, -22);
  // west run split below with a gate opening at z=-4

  // ---------- quest board ----------
  const boardPos = { x: -5, z: 9 };
  const board = new THREE.Group();
  const bp1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.2, 6), mat(PAL.wood));
  bp1.position.set(-0.8, 1.1, 0);
  const bp2 = bp1.clone(); bp2.position.x = 0.8;
  board.add(bp1, bp2);
  const boardFace = new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, 0.12), mat(0xb98d5e));
  boardFace.position.y = 1.7;
  boardFace.castShadow = true;
  board.add(boardFace);
  // drawn quest poster: slime + exclamation + scroll lines on canvas
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.1),
    tmat(0xffffff, { map: signTex('quest') }));
  poster.position.set(0, 1.72, 0.075);
  board.add(poster);
  board.position.set(boardPos.x, 0, boardPos.z);
  board.rotation.y = 0.4;
  group.add(board);
  addCollider({ type: 'circle', x: boardPos.x, z: boardPos.z, r: 0.8 });

  // ---------- lived-in town decoration ----------
  // market stalls ring the plaza between the houses
  const stallAngles = [15, 62, 115, 232, 282, 335];
  const stallPositions = [];
  // Stalls are recorded in world space and instanced once all are known
  // (counter/post/goods -> 3 draws per colour instead of 4 draws per stall).
  const stallParts = { counters: [], posts: [], goods: [] };
  const _w2 = (x, z, yaw, lx, ly, lz) => ({ x: x + lx*Math.cos(yaw) + lz*Math.sin(yaw), y: ly, z: z - lx*Math.sin(yaw) + lz*Math.cos(yaw), yaw });
  const _recordStall = (x, z, yaw, goodsColor) => {
    stallParts.counters.push(_w2(x, z, yaw, 0, 0.4, 0));
    for (const px of [-0.95, 0.95]) stallParts.posts.push(_w2(x, z, yaw, px, 0.9, -0.42));
    stallParts.goods.push({ ..._w2(x, z, yaw, 0.3, 0.96, 0.1), color: goodsColor });
  };
  stallAngles.forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * 12.5, z = Math.sin(a) * 12.5;
    stallPositions.push({ x, z });
    const stall = new THREE.Group();
    _recordStall(x, z, Math.atan2(-x, -z), [0xff5a5a, 0xffd23e, 0x2fb59a, 0x8e5ad8, 0xff7aa2, 0x2f9dd6][i % 6]);
    const awn = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.5),
      tmat(0xffffff, { map: stripeTex(i % 2 ? '#e4573d' : '#2f9dd6') }));
    awn.position.set(0, 1.78, 0.1);
    awn.rotation.x = -0.2;
    awn.castShadow = true;
    awn.material = awn.material.clone(); awn.material.transparent = true; awn.material.userData.baseOpacity = 1;
    stall.add(awn);
    stall.position.set(x, 0, z);
    stall.rotation.y = Math.atan2(-x, -z); // face the plaza
    group.add(stall);
    // Stall counters are instanced (one material for all), so the counter
    // cannot fade per-stall. Pull the camera in instead (tree/well branch):
    // no `meshes`, so resolveCamera pulls the camera to the entry point
    // and the player stays fully visible. The awning mesh itself is left
    // visible; the foreground fade pass is skipped for non-fadeable entries.
    occluders.push({ x, z, r: 1.5, top: 1.85 });
    addCollider({ type: 'circle', x, z, r: 1.4 });
  });

  // well / fountain at the plaza centre: animated shader water disc + jet
  const well = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.8, 14, 1, true), tmat(0xc9bfae));
  rim.position.y = 0.4;
  rim.castShadow = true;
  well.add(rim);
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.14, 8, 20), tmat(0xc9bfae));
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 0.8;
  well.add(rimRing);
  const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.72, 14, 1, true),
    tmat(0xa89a8a, { side: THREE.BackSide }));
  innerWall.position.y = 0.44;
  well.add(innerWall);
  const basinFloor = new THREE.Mesh(new THREE.CircleGeometry(1.42, 14), tmat(0x8fa8b8));
  basinFloor.rotation.x = -Math.PI / 2;
  basinFloor.position.y = 0.08;
  well.add(basinFloor);
  const fountainUniforms = { uTime: { value: 0 } };
  const fountainWaterMat = new THREE.ShaderMaterial({
    uniforms: fountainUniforms, transparent: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv; varying float vWave;
      void main() {
        vUv = uv;
        vec2 c = uv - 0.5;
        float r = length(c) * 2.0;
        vWave = sin(r * 9.0 - uTime * 3.2) * 0.5 + 0.5;
        vec3 p = position;
        p.y += (sin(r * 9.0 - uTime * 3.2) * 0.035 + sin(r * 17.0 - uTime * 5.0) * 0.015) * (1.0 - r);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv; varying float vWave;
      void main() {
        vec3 deep = vec3(0.043, 0.373, 0.525);
        vec3 lite = vec3(0.094, 0.624, 0.796);
        vec3 col = mix(deep, lite, vWave);
        // ripple rings sweeping outward from the jet
        float ring = sin(length(vUv - 0.5) * 28.0 - uTime * 6.0) * 0.5 + 0.5;
        col = mix(col, vec3(0.55, 0.9, 1.0), smoothstep(0.65, 0.95, ring) * 0.35);
        float sparkle = smoothstep(0.86, 1.0, sin(vUv.x * 40.0 + vUv.y * 23.0 + vWave * 6.0));
        col += sparkle * 0.35;
        gl_FragColor = vec4(col, 0.94);
      }`,
  });
  const wellWaterGeo = new THREE.CircleGeometry(1.38, 32, 0, Math.PI * 2);
  wellWaterGeo.rotateX(-Math.PI / 2);
  const wellWater = new THREE.Mesh(wellWaterGeo, fountainWaterMat);
  wellWater.position.y = 0.74;
  well.add(wellWater);
  // central jet: column of water + falling ring of droplets (pool, no alloc)
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 1.4, 8),
    mat(0x7ed4f0, { transparent: true, opacity: 0.75 }));
  jet.position.y = 1.4;
  well.add(jet);
  const jetTop = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8),
    mat(0x9fe8ff, { transparent: true, opacity: 0.9 }));
  jetTop.position.y = 2.2;
  well.add(jetTop);
  for (const px of [-1.25, 1.25]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.3, 6), tmat(PAL.wood));
    post.position.set(px, 1.15, 0);
    well.add(post);
  }
  const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.0, 4), tmat(PAL.roofA));
  wellRoof.position.y = 3.15;
  wellRoof.rotation.y = Math.PI / 4;
  wellRoof.castShadow = true;
  wellRoof.material = wellRoof.material.clone();
  wellRoof.material.transparent = true; wellRoof.material.userData.baseOpacity = 1;
  well.add(wellRoof);
  group.add(well);
  addCollider({ type: 'circle', x: 0, z: 0, r: 1.8 });
  // Fadeable: the well sits between camera and player at spawn — fading
  // the roof (rim/walls stay solid) keeps the default view unobstructed.
  occluders.push({ x: 0, z: 0, r: 1.9, top: 3.3, meshes: [wellRoof] });

  // waving banners on poles around the plaza
  const banners = [];
  const bannerPoleSpots = []; const bannerCrossSpots = [];
  const bannerColors = [0xe4573d, 0x2f9dd6, 0xf2b632, 0x8e5ad8, 0x2fb59a, 0xff7aa2];
  const bannerAngles = [30, 75, 105, 150, 210, 265, 300, 340];
  bannerAngles.forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * 17.5, z = Math.sin(a) * 17.5;
    bannerPoleSpots.push({ x, z }); bannerCrossSpots.push({ x, z, yaw: Math.atan2(-x, -z) });
    const pivot = new THREE.Group();
    pivot.position.set(x, 2.95, z);
    const bannerUniforms = {
      uTime: { value: 0 }, uPhase: { value: i * 0.9 },
      uColor: { value: new THREE.Color(bannerColors[i % bannerColors.length]) },
    };
    const clothGeo = new THREE.PlaneGeometry(0.85, 1.55, 10, 12);
    const clothMat = new THREE.ShaderMaterial({
      uniforms: bannerUniforms, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uPhase;
        varying vec3 vNormal; varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float hang = 1.0 - uv.y; // 0 at top bar, 1 at hem
          p.z += sin(p.x * 7.0 + uTime * 5.0 + uPhase) * 0.14 * hang * hang;
          p.x += sin(p.y * 3.0 + uTime * 4.0 + uPhase) * 0.02 * hang;
          vNormal = normal;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          // cloth banding: a darker hem stripe like a pennant edge
          vec3 col = uColor * (vUv.y < 0.12 ? 0.55 : 1.0);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.position.y = -0.8;
    pivot.add(cloth);
    pivot.rotation.y = Math.atan2(-x, -z);
    group.add(pivot);
    banners.push({ pivot, phase: i * 0.9, uniforms: bannerUniforms });
    addCollider({ type: 'circle', x, z, r: 0.25 });
  });

  {
    const _d = new THREE.Object3D();
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6), tmat(PAL.wood), bannerPoleSpots.length);
    bannerPoleSpots.forEach((p, i) => { _d.position.set(p.x, 1.6, p.z); _d.rotation.set(0, 0, 0); _d.scale.set(1, 1, 1); _d.updateMatrix(); poles.setMatrixAt(i, _d.matrix); });
    poles.instanceMatrix.needsUpdate = true; poles.castShadow = true; group.add(poles);
    const crosses = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 6), tmat(PAL.wood), bannerCrossSpots.length);
    bannerCrossSpots.forEach((p, i) => { _d.position.set(p.x, 2.95, p.z); _d.rotation.set(0, p.yaw, Math.PI / 2); _d.scale.set(1, 1, 1); _d.updateMatrix(); crosses.setMatrixAt(i, _d.matrix); });
    crosses.instanceMatrix.needsUpdate = true; group.add(crosses);
  }
  // lamp glows + dock lantern glows
  // Lamp halos stay gentle: small and dim so they never out-bloom skill cores.
  for (const lp of lampPositions) addGlow(lp.x, 3.3, lp.z, 1.0, 0.45);
  addGlow(35, 1.3, 2.8, 0.9, 0.45);
  addGlow(35, 1.3, -2.8, 0.9, 0.45);

  // ---------- hero lantern at plaza centre (over the fountain) ----------
  // Big emissive lantern on a stone pedestal, ringed by 4 small lanterns
  // with additive halos. Spawn (0, 6) and Continue restores are far from
  // the fountain collider (r 1.8) — clear of this prop.
  const lanternGroup = new THREE.Group();
  // NOTE: keep the hero lantern group OUT of the blob-shadow scan path
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.0, 10), tmat(0xcbb28a));
  ped.position.y = 0.5; ped.castShadow = true; lanternGroup.add(ped);
  const lanternMat = mat(PAL.lampGlow, { emissive: 0xffd977, emissiveIntensity: 1.6 });
  lanternMat.userData._isLantern = true; // shared by hero + satellite lanterns
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.7), lanternMat);
  lantern.position.y = 1.45; lantern.castShadow = true; lanternGroup.add(lantern);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.45, 4), tmat(PAL.roofA));
  cap.position.y = 2.15; cap.rotation.y = Math.PI / 4; lanternGroup.add(cap);
  lanternGroup.position.set(5, 0, 9.5);
  group.add(lanternGroup);
  addCollider({ type: 'circle', x: 5, z: 9.5, r: 0.8 });
  occluders.push({ x: 5, z: 9.5, r: 0.8, top: 2.4 });
  addGlow(5, 1.45, 9.5, 2.6, 0.7);
  // diagonals, not cardinals: a cardinal at (0, 6.9) would wall off the
  // spawn's W path (spawn 0,8 -> north), so keep the lane x~0 clear
  for (const a of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
    const x = 5 + Math.cos(a) * 2.6, z = 9.5 + Math.sin(a) * 2.6;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.6, 6), tmat(PAL.wood));
    post.position.set(x, 0.8, z); post.castShadow = true; group.add(post);
    const small = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.4), lanternMat);
    small.position.set(x, 1.85, z); group.add(small);
    addGlow(x, 1.85, z, 1.2, 0.55);
    addCollider({ type: 'circle', x, z, r: 0.3 });
  }
  // Lane guard (shared by every clutter pass below): no clutter or its
  // collider within 1.9 of the spawn->Rhea / spawn->Miran walking segments.
  const _laneDist = (x, z, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - (ax + t * dx), z - (az + t * dz));
  };
  const onQuestLane = (x, z) =>
    _laneDist(x, z, 0, 8, -12.5, 4.5) < 3.0 || _laneDist(x, z, 0, 8, -6.5, 7) < 3.0;
  // instanced extra clutter: crates / barrels / buckets at 3 scales
  {
    const spots = [
      { x: 3.2, z: 9.4, s: 1 }, { x: 3.8, z: 10.0, s: 1 }, { x: 3.5, z: 9.7, s: 0.7, y: 0.75 },
      { x: 6.6, z: -3.4, s: 1 }, { x: -6.6, z: 3.2, s: 1 }, { x: 8.0, z: 6.0, s: 1.3 },
      { x: 23.5, z: 4.2, s: 1 }, { x: -22.5, z: 4.5, s: 0.9 }, { x: -22.5, z: -4.5, s: 1.1 },
    ];
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, 0.75, 0.75), tmat(PAL.wood), spots.length);
    const _d = new THREE.Object3D();
    spots.forEach((p, i) => {
      _d.position.set(p.x, (p.y || 0) + 0.375 * p.s, p.z);
      _d.rotation.set(0, ((i * 37) % 10) * 0.3, 0);
      _d.scale.setScalar(p.s); _d.updateMatrix(); im.setMatrixAt(i, _d.matrix);
      if (!p.y) addCollider({ type: 'circle', x: p.x, z: p.z, r: 0.5 * p.s });
    });
    im.instanceMatrix.needsUpdate = true; im.castShadow = true; group.add(im);
    const buckSpots = [
      { x: 2.2, z: 8.4, s: 1 }, { x: 2.6, z: 8.2, s: 0.7 },
      { x: 23.2, z: 3.2, s: 1 }, { x: -6.9, z: 2.5, s: 0.8 },
    ];
    const buckets = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.22, 0.45, 8), tmat(0x2f9dd6), buckSpots.length);
    buckSpots.forEach((p, i) => {
      _d.position.set(p.x, 0.225 * p.s, p.z); _d.rotation.set(0, 0, 0);
      _d.scale.setScalar(p.s); _d.updateMatrix(); buckets.setMatrixAt(i, _d.matrix);
      addCollider({ type: 'circle', x: p.x, z: p.z, r: 0.32 * p.s });
    });
    buckets.instanceMatrix.needsUpdate = true; group.add(buckets);
  }
  // instanced grass tufts + flower beds (3 draw calls for ~500 blooms/tufts)
  const frng = mulberry32(4242);
  const tuftGeo = new THREE.ConeGeometry(0.09, 0.34, 4);
  const tufts = new THREE.InstancedMesh(tuftGeo, tmat(PAL.leafB), 380);
  const dummy = new THREE.Object3D();
  let ti = 0;
  for (let tries = 0; tries < 3000 && ti < 380; tries++) {
    const x = -50 + frng() * 100, z = -50 + frng() * 100;
    if (Math.hypot(x, z) < 20.5) continue;                 // plaza stays stone
    if (x > 19 && Math.abs(z) < 60) continue;              // beach/dock/sea
    if (Math.abs(x) < 3 && z < 0 && z > -56) continue;     // north path
    if (Math.abs(z) < 3 && x > 15) continue;               // east path
    let blocked = false;
    for (const hp of housePositions) if (Math.hypot(x - hp.x, z - hp.z) < 4.6) { blocked = true; break; }
    if (!blocked) for (const sp of stallPositions) if (Math.hypot(x - sp.x, z - sp.z) < 1.9) { blocked = true; break; }
    if (!blocked) for (const tp of treePositions) if (Math.hypot(x - tp.x, z - tp.z) < 1.3) { blocked = true; break; }
    if (blocked) continue;
    dummy.position.set(x, 0.17, z);
    dummy.rotation.y = frng() * Math.PI;
    const s = 0.8 + frng() * 0.7;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    tufts.setMatrixAt(ti++, dummy.matrix);
  }
  tufts.count = ti;
  tufts.instanceMatrix.needsUpdate = true;
  group.add(tufts);

  const flowerGeo = new THREE.SphereGeometry(0.1, 6, 5);
  const flowerSpots = [];
  for (const wf of windowFlowers) flowerSpots.push(wf);
  for (const sp of stallPositions) {
    const yaw = Math.atan2(-sp.x, -sp.z);
    // On the counter top (y 0.96) rather than on the ground beside it.
    flowerSpots.push({ x: sp.x + Math.sin(yaw) * 0.4, y: 1.12, z: sp.z + Math.cos(yaw) * 0.4 });
    flowerSpots.push({ x: sp.x - Math.sin(yaw) * 0.4, y: 1.12, z: sp.z - Math.cos(yaw) * 0.4 });
  }
  for (let i = 0; i < 90; i++) {
    const a = frng() * Math.PI * 2, r = 20.5 + frng() * 9;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (x > 19 && Math.abs(z) < 60) continue;
    if (onQuestLane(x, z)) continue; // ground flowers: no lane dressing
    flowerSpots.push({ x, y: 0.13, z });
  }
  // No near-white bloom colour: at y≈0.14 on the plaza floor a white
  // sphere reads as a flat white paper shard. Keep all three saturated.
  const flowerColors = [0xff5a5a, 0xffd23e, 0xff7aa2];
  for (let ci = 0; ci < 3; ci++) {
    const spots = flowerSpots.filter((_, i) => i % 3 === ci);
    const im = new THREE.InstancedMesh(flowerGeo, tmat(flowerColors[ci]), spots.length);
    spots.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      const s = 0.8 + frng() * 0.5;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  }

  // crates and barrels (instanced)
  const crateGeo = new THREE.BoxGeometry(0.75, 0.75, 0.75);
  const crateSpots = [];
  for (const sp of stallPositions) {
    const yaw = Math.atan2(-sp.x, -sp.z);
    const cx = sp.x - Math.sin(yaw) * 1.5, cz = sp.z - Math.cos(yaw) * 1.5;
    if (!onQuestLane(cx, cz)) crateSpots.push({ x: cx, z: cz });
  }
  for (const p of [{ x: 24, z: 2.4 }, { x: 26.5, z: -2.3 }, { x: -8.5, z: 12.5 }]) {
    if (!onQuestLane(p.x, p.z)) crateSpots.push(p);
  }
  const crates = new THREE.InstancedMesh(crateGeo, tmat(PAL.wood), crateSpots.length);
  crateSpots.forEach((p, i) => {
    dummy.position.set(p.x, 0.375, p.z);
    dummy.rotation.set(0, frng() * Math.PI, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    crates.setMatrixAt(i, dummy.matrix);
  });
  crates.instanceMatrix.needsUpdate = true;
  crates.castShadow = true;
  group.add(crates);
  const barrelGeo = new THREE.CylinderGeometry(0.34, 0.4, 0.85, 10);
  const barrelSpots = [
    { x: 26, z: 2.6 }, { x: 33, z: 2.4 }, { x: 33, z: -2.4 },
    { x: 22.5, z: 8 }, { x: 22.5, z: -7 }, { x: 36.5, z: -4.5 },
  ].filter((p) => !onQuestLane(p.x, p.z));
  const barrels = new THREE.InstancedMesh(barrelGeo, tmat(0x9a6a3e), barrelSpots.length);
  barrelSpots.forEach((p, i) => {
    dummy.position.set(p.x, 0.42, p.z);
    dummy.rotation.set(0, frng() * Math.PI, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    barrels.setMatrixAt(i, dummy.matrix);
  });
  barrels.instanceMatrix.needsUpdate = true;
  barrels.castShadow = true;
  group.add(barrels);

  // wayfinder signboards with drawn icons
  const signDock = new THREE.Group();
  const sp1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 6), tmat(PAL.wood));
  sp1.position.y = 0.75;
  signDock.add(sp1);
  const face1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.08),
    tmat(0xffffff, { map: signTex('dock') }));
  face1.position.y = 1.35;
  signDock.add(face1);
  signDock.position.set(16.5, 0, 4.5);
  signDock.rotation.y = -Math.PI / 2;
  group.add(signDock);
  addCollider({ type: 'circle', x: 16.5, z: 4.5, r: 0.35 });
  const signField = new THREE.Group();
  const sp2 = sp1.clone();
  signField.add(sp2);
  const face2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.08),
    tmat(0xffffff, { map: signTex('field') }));
  face2.position.y = 1.35;
  signField.add(face2);
  signField.position.set(2.6, 0, -14);
  group.add(signField);
  addCollider({ type: 'circle', x: 2.6, z: -14, r: 0.35 });

  // gate across the north fence gap
  for (const gx of [-6, 6]) {
    const gp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.8, 0.35), tmat(PAL.wood));
    gp.position.set(gx, 0.9, -22);
    gp.castShadow = true;
    group.add(gp);
    addCollider({ type: 'circle', x: gx, z: -22, r: 0.4 });
  }
  const arch = new THREE.Mesh(new THREE.BoxGeometry(12.7, 0.3, 0.35), tmat(PAL.wood));
  arch.position.set(0, 2.0, -22);
  arch.castShadow = true;
  group.add(arch);
  for (const side of [-1, 1]) {
    const leafPivot = new THREE.Group();
    leafPivot.position.set(side * 5.8, 0, -22);
    leafPivot.rotation.y = side * 0.85; // gates stand open
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.08), tmat(PAL.fence));
    leaf.position.set(side * -1.3, 0.75, 0);
    leafPivot.add(leaf);
    group.add(leafPivot);
  }

  // a boat moored beside the dock end, bobbing on the water
  const boat = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.6, 1.5), tmat(PAL.wood));
  hull.position.y = 0.3;
  hull.castShadow = true;
  boat.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.1, 4), tmat(PAL.wood));
  bow.rotation.z = -Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(2.1, 0.3, 0);
  boat.add(bow);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 6), tmat(PAL.wood));
  mast.position.set(-0.5, 1.6, 0);
  boat.add(mast);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.4),
    tmat(0xfff4e0, { side: THREE.DoubleSide }));
  sail.position.set(0.15, 1.8, 0);
  sail.rotation.y = Math.PI / 2;
  boat.add(sail);
  boat.position.set(36.5, -0.35, 5.0);
  boat.rotation.y = 0.5;
  group.add(boat);

  // birds circling the harbour
  const birds = [];
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 6), tmat(0x4a5568));
    body.rotation.x = Math.PI / 2;
    b.add(body);
    const wingGeo = new THREE.PlaneGeometry(0.8, 0.28);
    const wingMat = tmat(0x5a6a7d, { side: THREE.DoubleSide });
    const w1 = new THREE.Mesh(wingGeo, wingMat);
    w1.position.set(0.45, 0, 0);
    const w2 = new THREE.Mesh(wingGeo, wingMat);
    w2.position.set(-0.45, 0, 0);
    b.add(w1, w2);
    scene.add(b);
    birds.push({ b, w1, w2, a: i * 2.1, r: 13 + i * 3, y: 10 + i * 2, speed: 0.25 + i * 0.05 });
  }

  // floating petals/pollen over town (one Points cloud, no per-frame alloc)
  const petalCount = 70;
  const petalPos = new Float32Array(petalCount * 3);
  const petalSeed = new Float32Array(petalCount);
  for (let i = 0; i < petalCount; i++) {
    petalPos[i * 3] = -20 + frng() * 45;
    petalPos[i * 3 + 1] = frng() * 8;
    petalPos[i * 3 + 2] = -20 + frng() * 40;
    petalSeed[i] = frng() * Math.PI * 2;
  }
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  // Soft round sprite texture so petals read as glowing pollen, not squares.
  const petalTex = (() => {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    // Pink-tinted (not white): white soft sprites read as paper flakes
    // drifting over the plaza. Colour tint keeps them as petals.
    grad.addColorStop(0, 'rgba(255,214,232,1)');
    grad.addColorStop(0.45, 'rgba(255,214,232,0.85)');
    grad.addColorStop(1, 'rgba(255,214,232,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();
  const petals = new THREE.Points(petalGeo, new THREE.PointsMaterial({
    map: petalTex, color: 0xffd7e8, size: 0.28, transparent: true, opacity: 0.85,
    depthWrite: false, sizeAttenuation: true, alphaTest: 0.02,
  }));
  scene.add(petals);

  // water sparkle pool: a few sprites flashing on the sea in rotation
  const sparkTex = (() => {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(16, 16, 1, 16, 16, 14);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();
  const sparkles = [];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sparkTex, transparent: true, depthWrite: false, fog: false, opacity: 0,
    }));
    s.scale.set(0.9, 0.9, 1);
    scene.add(s);
    sparkles.push({ s, next: i * 0.7, t: 0 });
  }

  // ---------- plaza dressing: planter beds, flower ring, extra stalls ----------
  const planterMat = tmat(0x9a6a3e);
  const soilMat = mat(0x5c4326);
  const bedPositions = [
    { x: 0, z: 10.5, ry: 0 }, { x: 0, z: -7.5, ry: 0 },
    { x: 7.5, z: 0, ry: Math.PI / 2 }, { x: -7.5, z: 0, ry: Math.PI / 2 },
  ];
  const bedFlowerSpots = [];
  const bedBoxes = []; const bedSoils = [];
  for (const bed of bedPositions) {
    bedBoxes.push(bed); bedSoils.push(bed);
    for (let f = 0; f < 10; f++) {
      const lx = -1.4 + f * 0.31, lz = (f % 2 ? 0.3 : -0.3);
      bedFlowerSpots.push({
        x: bed.x + lx * Math.cos(bed.ry) + lz * Math.sin(bed.ry),
        y: 0.62, z: bed.z - lx * Math.sin(bed.ry) + lz * Math.cos(bed.ry),
      });
    }
    addCollider({ type: 'rect', x: bed.x, z: bed.z, hw: bed.ry ? 0.75 : 1.8, hd: bed.ry ? 1.8 : 0.75 });
  }
  {
    const _d = new THREE.Object3D();
    const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 0.45, 1.3), planterMat, bedBoxes.length);
    bedBoxes.forEach((b, i) => { _d.position.set(b.x, 0.22, b.z); _d.rotation.set(0, b.ry, 0); _d.scale.set(1, 1, 1); _d.updateMatrix(); boxes.setMatrixAt(i, _d.matrix); });
    boxes.instanceMatrix.needsUpdate = true; boxes.castShadow = true; group.add(boxes);
    const soils = new THREE.InstancedMesh(new THREE.BoxGeometry(3.1, 0.1, 1.0), soilMat, bedSoils.length);
    bedSoils.forEach((b, i) => { _d.position.set(b.x, 0.45, b.z); _d.rotation.set(0, b.ry, 0); _d.scale.set(1, 1, 1); _d.updateMatrix(); soils.setMatrixAt(i, _d.matrix); });
    soils.instanceMatrix.needsUpdate = true; group.add(soils);
  }
  const flowerRingGeo = new THREE.SphereGeometry(0.11, 6, 5);
  for (let ci = 0; ci < 3; ci++) {
    const spots = bedFlowerSpots.filter((_, i) => i % 3 === ci);
    const im = new THREE.InstancedMesh(flowerRingGeo, tmat(flowerColors[ci]), spots.length);
    spots.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      const s = 0.9 + ((i * 37) % 10) / 25;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  }
  // three more market stalls (different angles + goods colours)
  [195, 250, 335].forEach((deg, k) => {
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * 12.5, z = Math.sin(a) * 12.5;
    const stall = new THREE.Group();
    _recordStall(x, z, Math.atan2(-x, -z), [0xff5a5a, 0x2fb59a, 0xffd23e][k]);
    const awn = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.5),
      tmat(0xffffff, { map: stripeTex(k % 2 ? '#2fb59a' : '#f2b632') }));
    awn.position.set(0, 1.78, 0.1); awn.rotation.x = -0.2; awn.castShadow = true;
    awn.material = awn.material.clone(); awn.material.transparent = true; awn.material.userData.baseOpacity = 1;
    stall.add(awn);
    stall.position.set(x, 0, z);
    stall.rotation.y = Math.atan2(-x, -z);
    group.add(stall);
    // Same as the ring stalls: instanced counters cannot fade, so pull the
    // camera in instead of fading the awning.
    occluders.push({ x, z, r: 1.5, top: 1.85 });
    addCollider({ type: 'circle', x, z, r: 1.4 });
    addGlow(x, 2.1, z, 0.8, 0.45);
  });

  // instanced stall bodies (awning meshes above stay individual: fadeable occluders)
  {
    const _d = new THREE.Object3D();
    const counters = new THREE.InstancedMesh(new THREE.BoxGeometry(2.0, 0.8, 0.9), tmat(PAL.wood), stallParts.counters.length);
    stallParts.counters.forEach((q, i) => { _d.position.set(q.x, q.y, q.z); _d.rotation.set(0, q.yaw, 0); _d.scale.set(1, 1, 1); _d.updateMatrix(); counters.setMatrixAt(i, _d.matrix); });
    counters.instanceMatrix.needsUpdate = true; counters.castShadow = true; group.add(counters);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 6), tmat(PAL.wood), stallParts.posts.length);
    stallParts.posts.forEach((q, i) => { _d.position.set(q.x, q.y, q.z); _d.rotation.set(0, q.yaw, 0); _d.scale.set(1, 1, 1); _d.updateMatrix(); posts.setMatrixAt(i, _d.matrix); });
    posts.instanceMatrix.needsUpdate = true; group.add(posts);
    const goodsColors = [...new Set(stallParts.goods.map(g => g.color))];
    for (const c of goodsColors) {
      const list = stallParts.goods.filter(g => g.color === c);
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.32, 0.45), tmat(c), list.length);
      list.forEach((q, i) => { _d.position.set(q.x, q.y, q.z); _d.rotation.set(0, q.yaw, 0); _d.scale.set(1, 1, 1); _d.updateMatrix(); im.setMatrixAt(i, _d.matrix); });
      im.instanceMatrix.needsUpdate = true; group.add(im);
    }
  }
  // ---------- more signboards: potion, guild, field, dock icons ----------
  const signKinds = [
    { kind: 'potion', x: -11, z: 5, ry: 0.5 },
    { kind: 'guild', x: 11, z: -6, ry: -0.6 },
    { kind: 'field', x: -8, z: -11, ry: 0.9 },
  ];
  const signPostSpots = [];
  for (const s of signKinds) {
    const sg = new THREE.Group();
    signPostSpots.push(s);
    const face = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.08),
      tmat(0xffffff, { map: signTex(s.kind) }));
    face.position.y = 1.35; sg.add(face);
    sg.position.set(s.x, 0, s.z);
    sg.rotation.y = s.ry;
    group.add(sg);
    addCollider({ type: 'circle', x: s.x, z: s.z, r: 0.35 });
  }
  {
    const _d = new THREE.Object3D();
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 6), tmat(PAL.wood), signPostSpots.length);
    signPostSpots.forEach((s, i) => { _d.position.set(s.x, 0.75, s.z); _d.rotation.set(0, s.ry, 0); _d.scale.set(1, 1, 1); _d.updateMatrix(); posts.setMatrixAt(i, _d.matrix); });
    posts.instanceMatrix.needsUpdate = true; group.add(posts);
  }
  // west fence gate opening: split run into two + an open leaf pair
  addFenceRun(-48, 2, -48, 20);
  addFenceRun(-48, -22, -48, -6);
  // fence posts + rails as two InstancedMeshes (2 draws for ~110 parts)
  {
    const _d = new THREE.Object3D();
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 1, 0.18), fenceMat, fencePostSpots.length);
    fencePostSpots.forEach((p, i) => { _d.position.set(p.x, 0.5, p.z); _d.rotation.set(0, 0, 0); _d.scale.set(1, 1, 1); _d.updateMatrix(); posts.setMatrixAt(i, _d.matrix); });
    posts.instanceMatrix.needsUpdate = true; posts.castShadow = true; group.add(posts);
    const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 0.1), fenceMat, fenceRails.length);
    fenceRails.forEach((r, i) => { _d.position.set(r.x, 0.72, r.z); _d.rotation.set(0, -r.ang, 0); _d.scale.set(r.len, 1, 1); _d.updateMatrix(); rails.setMatrixAt(i, _d.matrix); });
    rails.instanceMatrix.needsUpdate = true; group.add(rails);
  }
  for (const side of [-1, 1]) {
    const leafPivot = new THREE.Group();
    leafPivot.position.set(-48, 0, side > 0 ? 2 : -6);
    leafPivot.rotation.y = side * 0.9;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.08), tmat(PAL.fence));
    leaf.position.set(side * -1.3, 0.75, 0);
    leafPivot.add(leaf);
    group.add(leafPivot);
  }

  // Plaza mid-ring dressing: barrel clusters + a flower barrow + stone ring
  const plazaBarrelGeo = new THREE.CylinderGeometry(0.34, 0.4, 0.85, 10);
  const plazaBarrels = [
    { x: 4.2, z: 4.2 }, { x: 4.9, z: 3.6 }, { x: 4.2, z: 3.5, y: 0.85 },
    { x: -4.2, z: 4.2 }, { x: -4.9, z: 3.6 }, { x: -4.2, z: 3.5, y: 0.85 },
    { x: 4.2, z: -4.2 }, { x: -4.2, z: -4.2 },
  ].filter((p) => !onQuestLane(p.x, p.z));
  const pb = new THREE.InstancedMesh(plazaBarrelGeo, tmat(0x9a6a3e), plazaBarrels.length);
  plazaBarrels.forEach((p, i) => {
    dummy.position.set(p.x, (p.y || 0) + 0.42, p.z);
    dummy.rotation.set(0, ((i * 47) % 10) * 0.3, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pb.setMatrixAt(i, dummy.matrix);
  });
  pb.instanceMatrix.needsUpdate = true;
  pb.castShadow = true;
  group.add(pb);
  for (const p of plazaBarrels) if (!p.y) addCollider({ type: 'circle', x: p.x, z: p.z, r: 0.45 });
  const ringGeo = new THREE.TorusGeometry(4.9, 0.16, 6, 28);
  const ring = new THREE.Mesh(ringGeo, tmat(0xcbb28a));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.08;
  group.add(ring);
  const barrow = new THREE.Group();
  const bBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 0.8), tmat(PAL.wood));
  bBox.position.y = 0.5; bBox.castShadow = true;
  barrow.add(bBox);
  for (const dx of [-0.55, 0.55]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 10), tmat(0x5c4326));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(dx, 0.32, 0.45);
    barrow.add(wheel);
  }
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 6), tmat(PAL.wood));
  handle.rotation.x = 0.8;
  handle.position.set(0, 0.55, -0.55);
  barrow.add(handle);
  barrow.position.set(-4.9, 0, -4.9);
  barrow.rotation.y = 2.35;
  group.add(barrow);
  addCollider({ type: 'circle', x: -4.9, z: -4.9, r: 0.9 });

  // ---------- plaza ring fill: instanced clutter + paved patches ----------
  // The default camera looks straight down the plaza ring; keep every gap
  // dressed with low clutter (crates/barrels/flowers) while preserving
  // the x~0 spawn lane, the east path, and all prop footprints.
  {
    const avoid = [...housePositions, ...stallPositions, ...lampPositions, ...bannerPoleSpots,
      { x: -6.5, z: 7 }, { x: -12.5, z: 4.5 }];
    const clutter = []; // {x, z, kind}
    const crng = mulberry32(777);
    // Distance from a point to the spawn->Rhea / spawn->Miran walking
    // segments: clutter (and its colliders) must stay 1.9 off these lanes
    // so the quest route never wedges (PLAYER_R 0.5 + collider 0.45 + margin).
    const laneDist = (x, z, ax, az, bx, bz) => {
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - (ax + t * dx), z - (az + t * dz));
    };
    // 3.0 (not 1.9): the auto-walk steers with a 0.9-unit probe plus
    // lateral slide offsets, so a collider merely 1.9 off the segment
    // still wedges it. The direct segment sweep stays clear at 3.0.
    const onLane = (x, z) => laneDist(x, z, 0, 8, -12.5, 4.5) < 3.0 || laneDist(x, z, 0, 8, -6.5, 7) < 3.0;
    const ok = (x, z) => {
      if (Math.abs(x) < 2.3) return false;              // spawn N/S lane
      if (x > 11 && Math.abs(z) < 2.3) return false;    // east path
      if (Math.hypot(x, z) < 3.4) return false;         // well / lantern core
      if (onLane(x, z)) return false;                   // spawn -> Rhea / Miran lanes
      for (const p of avoid) if (Math.hypot(x - p.x, z - p.z) < 2.2) return false;
      for (const p of clutter) if (Math.hypot(x - p.x, z - p.z) < 1.7) return false;
      return true;
    };
    for (const r of [7.6, 9.8, 13.2, 16.2]) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + r * 0.37 + crng() * 0.3;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (!ok(x, z)) continue;
        clutter.push({ x, z, kind: crng() < 0.5 ? 'crate' : (crng() < 0.5 ? 'barrel' : 'flower') });
      }
    }
    const solids = clutter.filter(c => c.kind !== 'flower');
    const flowers = clutter.filter(c => c.kind === 'flower');
    const _d = new THREE.Object3D();
    const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), tmat(PAL.wood), Math.max(1, solids.filter(c => c.kind === 'crate').length));
    const crateList = solids.filter(c => c.kind === 'crate');
    crateList.forEach((p, i) => {
      _d.position.set(p.x, 0.35, p.z); _d.rotation.set(0, ((i * 41) % 10) * 0.3, 0);
      _d.scale.set(1, 1, 1); _d.updateMatrix(); crates.setMatrixAt(i, _d.matrix);
      addCollider({ type: 'circle', x: p.x, z: p.z, r: 0.45 });
    });
    crates.instanceMatrix.needsUpdate = true; crates.castShadow = true; group.add(crates);
    const barrelList = solids.filter(c => c.kind === 'barrel');
    const barrels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.38, 0.8, 10), tmat(0x9a6a3e), Math.max(1, barrelList.length));
    barrelList.forEach((p, i) => {
      _d.position.set(p.x, 0.4, p.z); _d.rotation.set(0, 0, 0);
      _d.scale.set(1, 1, 1); _d.updateMatrix(); barrels.setMatrixAt(i, _d.matrix);
      addCollider({ type: 'circle', x: p.x, z: p.z, r: 0.42 });
    });
    barrels.instanceMatrix.needsUpdate = true; barrels.castShadow = true; group.add(barrels);
    const flowerIm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 6, 5), tmat(0xff7aa2), Math.max(1, flowers.length));
    flowers.forEach((p, i) => {
      _d.position.set(p.x, 0.14, p.z); _d.rotation.set(0, 0, 0);
      _d.scale.set(1, 1, 1); _d.updateMatrix(); flowerIm.setMatrixAt(i, _d.matrix);
    });
    flowerIm.instanceMatrix.needsUpdate = true; group.add(flowerIm);
    // paved patches (cobble) under the clutter rings — 3 flat discs, no depth fight
    for (const [x, z, r] of [[-9, 6, 3.2], [10, -5, 3.0], [-6, -10, 2.8]]) {
      const patch = new THREE.Mesh(new THREE.CircleGeometry(r, 18), mat(0xffffff, { map: _cobbleTex }));
      patch.rotation.x = -Math.PI / 2; patch.position.set(x, 0.025, z);
      patch.receiveShadow = true; group.add(patch);
    }
  }

  // ---------- plaza ring fill #2: dense flower ring + bush ring ----------
  // First pass left long bare arcs between props; this pass walks every
  // radius 5.5..17.5 in fine angular steps and dresses every gap, keeping
  // the x~0 lane, east path, well core, all prop/NPC footprints clear.
  {
    const avoid = [...housePositions, ...stallPositions, ...lampPositions, ...bannerPoleSpots,
      { x: -6.5, z: 7 }, { x: -9, z: -3 }, { x: 11.5, z: 1.5 }, { x: -12.5, z: 4.5 }, { x: 28, z: 1.5 },
      { x: -5, z: 9 }, { x: 5, z: 9.5 }];
    const flowers = [], bushes = [];
    const fr = mulberry32(31337);
    for (let ri = 0; ri < 5; ri++) {
      const r = 5.8 + ri * 3.1; // 5.8, 8.9, 12.0, 15.1, 18.2 (18.2 spills past plaza edge: clamp)
      const rr = Math.min(r, 17.6);
      for (let a = 0; a < Math.PI * 2; a += 0.22) {
        const x = Math.cos(a + ri * 0.31) * rr, z = Math.sin(a + ri * 0.31) * rr;
        if (Math.abs(x) < 2.0) continue;            // spawn lane
        if (x > 11 && Math.abs(z) < 2.0) continue;  // east path
        if (Math.hypot(x, z) < 3.2) continue;       // well
        // Same lane rule as pass 1: no flowers/bushes (incl. bush colliders)
        // within 1.9 of the spawn->Rhea / spawn->Miran segments.
        const _laneDist = (px, pz, ax, az, bx, bz) => {
          const dx = bx - ax, dz = bz - az;
          const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
          return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
        };
        if (_laneDist(x, z, 0, 8, -12.5, 4.5) < 3.0 || _laneDist(x, z, 0, 8, -6.5, 7) < 3.0) continue;
        let bad = false;
        for (const p of avoid) if (Math.hypot(x - p.x, z - p.z) < 2.0) { bad = true; break; }
        if (bad) continue;
        for (const p of flowers) if (Math.hypot(x - p.x, z - p.z) < 1.5) { bad = true; break; }
        if (bad) continue;
        (fr() < 0.35 ? bushes : flowers).push({ x, z });
      }
    }
    const _d = new THREE.Object3D();
    const fGeo = new THREE.SphereGeometry(0.16, 6, 5);
    const flowerIm = new THREE.InstancedMesh(fGeo, tmat(0xff5a5a), Math.max(1, flowers.length));
    flowers.forEach((p, i) => {
      _d.position.set(p.x, 0.16, p.z); _d.rotation.set(0, 0, 0);
      _d.scale.set(1, 1, 1); _d.updateMatrix(); flowerIm.setMatrixAt(i, _d.matrix);
    });
    flowerIm.instanceMatrix.needsUpdate = true; group.add(flowerIm);
    const bushIm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.45, 0), tmat(PAL.leafB), Math.max(1, bushes.length));
    bushes.forEach((p, i) => {
      _d.position.set(p.x, 0.3, p.z); _d.rotation.set(0, fr() * Math.PI, 0);
      _d.scale.set(1, 0.8, 1); _d.updateMatrix(); bushIm.setMatrixAt(i, _d.matrix);
      addCollider({ type: 'circle', x: p.x, z: p.z, r: 0.35 });
    });
    bushIm.instanceMatrix.needsUpdate = true; bushIm.castShadow = true; group.add(bushIm);
    for (const [x, z, r] of [[9, 9, 2.6], [-9, -9, 2.6], [12, -8, 2.4], [-12, 8, 2.4]]) {
      const patch = new THREE.Mesh(new THREE.CircleGeometry(r, 18), mat(0xffffff, { map: _cobbleTex }));
      patch.rotation.x = -Math.PI / 2; patch.position.set(x, 0.025, z);
      patch.receiveShadow = true; group.add(patch);
    }
  }

  // ---------- walkability ----------
  const BOUNDS = 54;
  const PLAYER_R = 0.5;
  function isWalkable(x, z) {
    if (Math.abs(x) > BOUNDS || Math.abs(z) > BOUNDS) return false;
    // sea blocks everything except the dock planks
    const inSea = x > seaRect.x - seaRect.hw;
    const onDock = Math.abs(x - dockRect.x) <= dockRect.hw && Math.abs(z - dockRect.z) <= dockRect.hd;
    if (inSea && !onDock) return false;
    for (const c of colliders) {
      if (c.type === 'circle') {
        const dx = x - c.x, dz = z - c.z;
        if (dx * dx + dz * dz < (c.r + PLAYER_R) * (c.r + PLAYER_R)) return false;
      } else {
        const dx = x - c.x, dz = z - c.z;
        if (Math.abs(dx) < c.hw + PLAYER_R && Math.abs(dz) < c.hd + PLAYER_R) return false;
      }
    }
    return true;
  }

  // ---------- blob shadows (player + monsters, follow each frame) ----------
  // Real-time shadows stay for props; a soft dark disc under each character
  // keeps grounding readable when the shadow camera follows elsewhere.
  const blobTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(30,25,20,0.5)');
    grad.addColorStop(0.6, 'rgba(30,25,20,0.35)');
    grad.addColorStop(1, 'rgba(30,25,20,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
  const blobs = [];
  function blobFor() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), blobMat);
    m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
    group.add(m); blobs.push(m); return m;
  }
  function placeBlobs() {
    const g = window.__game;
    if (!g || !g.player || !g.world?.group.visible) { for (const b of blobs) b.visible = false; return; }
    let idx = 0;
    const take = (x, z, r) => {
      const b = blobs[idx] || blobFor(); idx++;
      b.visible = true; b.position.set(x, 0.04, z); b.scale.setScalar(r / 0.8);
    };
    take(g.player.group.position.x, g.player.group.position.z, 1.1);
    if (g.monsters) for (const m of g.monsters.mobs) {
      if (m.alive && m.group.visible) take(m.group.position.x, m.group.position.z, 0.9 * (m.def.scale || 1));
    }
    for (; idx < blobs.length; idx++) blobs[idx].visible = false;
  }

  // ---------- water animation ----------
  // Follow the player with the shadow frustum (sun direction fixed,
  // so the ortho box just translates with the player).
  let _lastSunPos = null;
  function followShadowCamera(px, pz) {
    if (_lastSunPos && Math.abs(_lastSunPos.x - px) < 1 && Math.abs(_lastSunPos.z - pz) < 1) return;
    _lastSunPos = { x: px, z: pz };
    sun.position.set(px + 45, 70, pz + 25);
    sun.target.position.set(px, 0, pz);
    sun.target.updateMatrixWorld();
    sun.shadow.camera.updateProjectionMatrix();
  }
  function update(dt, t) {
    // Lantern halos / lamp glows brighten toward dusk (game.time is the
    // day clock; main.js drives the light rig, this only brightens props).
    // Same 300s period, phase, and cosine as main.js's day->dusk rig
    // (b = 0.7 + 0.3*cos(phase*2pi), floor b=0.4 at phase 0.5), so halos
    // brighten exactly as the sun warms/dims and dim back with it.
    const phase = (t % 300) / 300;
    const b = 0.7 + 0.3 * Math.cos(phase * Math.PI * 2);
    const dusk = THREE.MathUtils.clamp((0.7 - b) / 0.3, 0, 1);
    for (const g of glows) g.material.opacity = 0.45 + dusk * 0.4;
    placeBlobs();
    const pos = waterGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = waterBase[i * 3];
      const z = waterBase[i * 3 + 2];
      pos.setY(i, Math.sin(x * 0.55 + t * 1.4) * 0.1 + Math.cos(z * 0.4 + t * 1.1) * 0.08);
    }
    pos.needsUpdate = true;
    waterGeo.computeVertexNormals();

    // clouds drift around the town
    for (const c of clouds) {
      c.a += c.speed * dt;
      c.s.position.x = Math.cos(c.a) * c.r;
      c.s.position.z = Math.sin(c.a) * c.r;
    }
    // boat rocks on the swell (base y -0.35: hull bottom sits at/below
    // the waterline instead of floating on grass)
    boat.position.y = -0.35 + Math.sin(t * 1.1) * 0.06;
    boat.rotation.z = Math.sin(t * 0.9) * 0.05;
    // fountain water ripples + jet bobs (shader time drives the surface)
    fountainUniforms.uTime.value = t;
    jetTop.position.y = 2.2 + Math.sin(t * 3.2) * 0.07;
    jet.scale.x = jet.scale.z = 1 + Math.sin(t * 3.2) * 0.08;
    // banners wave (vertex shader + a visible pole-top sway)
    for (const b of banners) {
      b.uniforms.uTime.value = t;
      b.pivot.rotation.z = Math.sin(t * 2.1 + b.phase) * 0.07;
    }
    // birds circle the harbour, wings flapping
    for (const bd of birds) {
      bd.a += bd.speed * dt;
      bd.b.position.set(36 + Math.cos(bd.a) * bd.r, bd.y + Math.sin(bd.a * 2) * 0.6, Math.sin(bd.a) * bd.r);
      bd.b.rotation.y = -bd.a + Math.PI / 2;
      const flap = Math.sin(t * 9 + bd.a * 3) * 0.6;
      bd.w1.rotation.z = flap;
      bd.w2.rotation.z = -flap;
    }
    // petals sink and drift; recycle at the top
    const pp = petalGeo.attributes.position;
    for (let i = 0; i < petalCount; i++) {
      let y = pp.getY(i) - dt * 0.35;
      if (y < 0.1) y = 7 + (i % 5);
      pp.setY(i, y);
      pp.setX(i, pp.getX(i) + Math.sin(t * 0.8 + petalSeed[i]) * dt * 0.4);
    }
    pp.needsUpdate = true;
    // sea sparkles flash in rotation (pooled sprites)
    for (const sp of sparkles) {
      sp.t += dt;
      if (sp.t >= sp.next) {
        sp.t = 0;
        sp.next = 1.2 + Math.random() * 1.5;
        sp.s.position.set(28 + Math.random() * 28, -0.1, -50 + Math.random() * 100);
      }
      sp.s.material.opacity = sp.t < 0.5 ? Math.sin((sp.t / 0.5) * Math.PI) * 0.9 : 0;
    }
  }

  // Pull the orbit camera in when a house/tree/well would sit between it and
  // the player. Returns a distance multiplier in (0, 1]; 1 = nothing occluded.
  function resolveCamera(tx, ty, tz, px, py, pz) {
    const dx = px - tx, dy = py - ty, dz = pz - tz;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.001) return 1;
    const vl2 = dx * dx + dz * dz;
    let t = 1;
    // Reset every frame: a roof fades only while the segment actually
    // intersects its footprint volume at a height below its top.
    for (const o of occluders) o._fade = 1;
    if (vl2 > 1e-6) {
      for (const o of occluders) {
        // Nearest XZ approach of the camera->player segment to the
        // occluder centre, and the segment parameter s* at that approach.
        const tStar = ((o.x - tx) * dx + (o.z - tz) * dz) / vl2;
        if (tStar <= 0.02 || tStar >= 0.98) continue;
        const qx = tx + dx * tStar, qz = tz + dz * tStar;
        const miss = Math.hypot(qx - o.x, qz - o.z);
        if (miss >= o.r + 0.4) continue; // segment clears the footprint
        const cy = ty + dy * tStar; // height of the segment at closest approach
        if (cy >= o.top + 0.3) continue; // passes above the roof
        if (o.meshes && o.meshes.length) { o._fade = 0.18; continue; }
        // Non-fadeable occluder (tree/well): pull camera in to entry point.
        const ox = tx - o.x, oz = tz - o.z;
        const b = 2 * (ox * dx + oz * dz);
        const c = ox * ox + oz * oz - o.r * o.r;
        const disc = b * b - 4 * vl2 * c;
        if (disc > 0) {
          const s1 = (-b - Math.sqrt(disc)) / (2 * vl2);
          if (s1 > 0 && s1 < t) t = Math.max(s1 - 0.04, 0.25);
        }
      }
    }
    // Foreground pass: a fadeable occluder between camera and player can
    // fill the bottom/edge of the frame even when the segment misses its
    // footprint (lateral offset > r+0.4). Project the occluder top into
    // the camera frustum (from setFrustum: camera fov/aspect, default
    // 40 / 16:9) and fade if it lands in-frame
    // and lies no farther than the player along the view direction.
    if (vl2 > 1e-6) {
      const fl = -1 / len; // view direction: camera -> target
      const fx = dx * fl, fy = dy * fl, fz = dz * fl;
      // right = fwd x worldUp, normalized (fwd is never vertical here)
      const rl = Math.hypot(fz, fx) || 1;
      const rx = fz / rl, rz = -fx / rl;
      const ux = rz * fy, uy = rx * fz - rz * fx, uz = -rx * fy; // up = fwd x right
      const tanV = frustum.tanV, tanH = frustum.tanH;
      for (const o of occluders) {
        if (!o.meshes || !o.meshes.length || o._fade < 1) continue;
        const tStar = ((o.x - tx) * dx + (o.z - tz) * dz) / vl2;
        // Wide window: side houses project into the frustum even though
        // their XZ projection falls short of the segment (tStar < 0);
        // the `along` depth test below is the real gate.
        if (tStar < -0.6 || tStar > 1.6) continue;
        // Measure from the camera (px,py,pz), not the target: the
        // occluder must be within the camera's own frustum, however
        // close to the camera it is (e.g. the house behind the spawn
        // camera — its top projects past the target's centre).
        const vx = o.x - px, vy = o.top - py, vz = o.z - pz;
        // Horizontal gate: only fade when the occluder is genuinely
        // between camera and player in XZ. A steep downward view
        // compresses depth, so a house BEHIND the player can project
        // in-frame at shallow view-depth while occluding nothing;
        // its XZ distance from the camera is greater than the
        // target's, so it stays opaque.
        if (Math.hypot(vx, vz) >= Math.sqrt(vl2)) continue;
        const along = vx * fx + vy * fy + vz * fz;
        if (along < 0.5 || along > len + 2) continue;
        const ndcX = (vx * rx + vz * rz) / (along * tanH);
        const ndcY = (vx * ux + vy * uy + vz * uz) / (along * tanV);
        if (Math.abs(ndcX) < 1.15 && Math.abs(ndcY) < 1.15) o._fade = 0.18;
      }
    }
    // Restore / fade occluder meshes. Called each frame via updateCamera.
    for (const o of occluders) {
      if (!o.meshes) continue;
      const target = (o._fade != null && o._fade < 1) ? o._fade : 1;
      o._fade = target;
      for (const m of o.meshes) {
        const mat = m.material;
        if (!mat) continue;
        const base = mat.userData.baseOpacity ?? 1;
        mat.opacity = base * target;
        mat.transparent = mat.opacity < 0.999;
        mat.depthWrite = mat.opacity >= 0.999;
        mat.needsUpdate = true;
      }
    }
    return t;
  }

  // Camera frustum for the foreground-pass NDC in-frame gate. Defaults to
  // the gameplay camera (FOV 40, 16:9) so the gate is correct before any
  // setter call; main.js re-sets it on resize.
  const frustum = { tanV: Math.tan((40 * Math.PI / 180) / 2), tanH: Math.tan((40 * Math.PI / 180) / 2) * (16 / 9) };
  function setFrustum(fovDeg, aspect) {
    frustum.tanV = Math.tan((fovDeg * Math.PI / 180) / 2);
    frustum.tanH = frustum.tanV * aspect;
  }

  function setShadows(on) {
    sun.castShadow = on;
    // three.js needs the shadow map rebuilt when toggling
    scene.traverse((o) => { if (o.isMesh) o.material && (o.material.needsUpdate = true); });
  }

  // data the minimap and spawn system consume
  const spawnZones = [
    { x: 0, z: -38, r: 12 },   // north fields (slimes) — kept clear of the gate at z=-22
    { x: -36, z: 6, r: 9 },    // west grove (later mobs)
    { x: 0, z: -44, r: 9 },    // boss home: deep in the fields, never near the gate
  ];

  return {
    group, colliders, addCollider, isWalkable, update, setShadows, resolveCamera, setFrustum,
    followShadowCamera,
    spawnZones, plazaR: 19,
    housePositions, treePositions,
    seaRect, dockRect,
  };
}

// cached canvas textures: striped awnings and cobblestone paths
const _stripeCache = {};
function stripeTex(color) {
  if (_stripeCache[color]) return _stripeCache[color];
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? color : '#fff6e2';
    g.fillRect(i * 8, 0, 8, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  _stripeCache[color] = tex;
  return tex;
}

const _cobbleTex = (() => {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b39769';
  g.fillRect(0, 0, 128, 128);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const ox = (y % 2) * 16;
      const shade = 190 + Math.floor(rnd() * 40);
      g.fillStyle = `rgb(${shade},${shade - 25},${shade - 60})`;
      g.beginPath();
      g.roundRect(x * 32 + ox + 2 - (ox ? 0 : 0), y * 32 + 2, 28, 28, 8);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
})();
const _signCache = {};
function signTex(kind) {
  if (_signCache[kind]) return _signCache[kind];
  const c = document.createElement('canvas');
  c.width = 128; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#f6e7c8';
  g.fillRect(0, 0, 128, 96);
  g.strokeStyle = '#8a6238';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 122, 90);
  g.fillStyle = '#8a6238';
  if (kind === 'potion') {
    // potion flask + star
    g.fillStyle = '#e4573d';
    g.beginPath(); g.ellipse(48, 60, 18, 20, 0, 0, Math.PI * 2); g.fill();
    g.fillRect(42, 28, 12, 20);
    g.fillStyle = '#8a6238';
    g.fillRect(40, 20, 16, 8);
    g.fillStyle = '#f2b632';
    g.beginPath();
    g.moveTo(92, 20); g.lineTo(98, 36); g.lineTo(114, 36); g.lineTo(101, 46);
    g.lineTo(106, 62); g.lineTo(92, 52); g.lineTo(78, 62); g.lineTo(83, 46);
    g.lineTo(70, 36); g.lineTo(86, 36); g.closePath(); g.fill();
  } else if (kind === 'guild') {
    // shield + sword crossing
    g.fillStyle = '#2f9dd6';
    g.beginPath(); g.moveTo(34, 22); g.lineTo(74, 22); g.lineTo(74, 52);
    g.quadraticCurveTo(74, 74, 54, 80); g.quadraticCurveTo(34, 74, 34, 52);
    g.closePath(); g.fill();
    g.fillStyle = '#fff6e2';
    g.fillRect(50, 28, 8, 32);
    g.fillRect(42, 60, 24, 6);
  } else if (kind === 'dock') {
    // fish + arrow east
    g.beginPath();
    g.ellipse(48, 48, 26, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(72, 48); g.lineTo(92, 34); g.lineTo(92, 62);
    g.closePath(); g.fill();
    g.fillStyle = '#fff6e2';
    g.beginPath(); g.arc(36, 44, 4, 0, Math.PI * 2); g.fill();
  } else if (kind === 'quest') {
    // slime blob + big exclamation + scroll lines
    g.fillStyle = '#3fa65c';
    g.beginPath(); g.ellipse(40, 62, 22, 16, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2c3a30';
    g.beginPath(); g.arc(33, 58, 3, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(47, 58, 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e4573d';
    g.fillRect(86, 22, 10, 34);
    g.fillRect(86, 62, 10, 10);
    g.fillStyle = '#8a6238';
    g.fillRect(16, 84, 60, 5);
    g.fillRect(16, 92, 44, 5);
  } else {
    // sword + arrow north
    g.fillRect(44, 20, 10, 44);
    g.fillRect(32, 64, 34, 8);
    g.fillRect(45, 72, 8, 14);
    g.beginPath();
    g.moveTo(92, 30); g.lineTo(106, 52); g.lineTo(78, 52);
    g.closePath(); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _signCache[kind] = tex;
  return tex;
}

// tiny deterministic RNG so the town layout is identical every load
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}