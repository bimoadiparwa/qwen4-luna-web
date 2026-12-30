// quarks-pool.js — ONE BatchedRenderer, ParticleSystem templates built
// once at init and pooled. Casts clone a template (cheap object copy,
// no shader/alloc in the hot path), position it, add it to the batch,
// and recycle on emitEnd. Layers are expressed as quarks emitters +
// behaviors: ColorOverLife (HDR core -> color -> smoke), SizeOverLife,
// FrameOverLife (flipbook), ApplyForce (gravity), Noise (turbulence).
import * as THREE from 'three';
import { BatchedRenderer, ParticleSystem } from 'three.quarks';
import {
  ConstantValue, ConstantColor, SphereEmitter, ApplyForce, ColorOverLife,
  SizeOverLife, FrameOverLife, PiecewiseBezier, Gradient, Vector3, Noise, Bezier,
} from 'quarks.core';

function matFor(tex, blending, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false, blending, opacity,
    side: THREE.DoubleSide, fog: true,
  });
}

function gradient(stops, alphas) {
  // stops: [[Vector3, t], ...] -> Gradient(colorKeys, alphaKeys)
  const color = stops.map(([v, t]) => [v, t]);
  const alpha = alphas.map(([a, t]) => [a, t]);
  return new Gradient(color, alpha);
}

export function createQuarksPool(game, T) {
  const renderer = new BatchedRenderer();
  game.scene.add(renderer);

  const POOL = 24;
  const idle = [];
  const live = new Set();

  function buildTemplate(layer) {
    const behaviors = [];
    const tex = T[layer.tex] ?? T.glow;
    if (layer.colorRamp) behaviors.push(new ColorOverLife(layer.colorRamp));
    if (layer.sizeRamp) behaviors.push(new SizeOverLife(layer.sizeRamp));
    if (layer.flipbook) {
      // FrameOverLife maps normalized life -> uvTile (tile index). One
      // linear bezier segment over the full life: 0 -> 63 frames.
      behaviors.push(new FrameOverLife(new PiecewiseBezier([[new Bezier(0, 0, 63, 63), 0]])));
    }
    if (layer.gravity !== undefined) behaviors.push(new ApplyForce(new Vector3(0, -1, 0), new ConstantValue(layer.gravity)));
    if (layer.turbulence) behaviors.push(new Noise(new ConstantValue(0.5), new ConstantValue(0.6), new ConstantValue(layer.turbulence), new ConstantValue(0)));
    return new ParticleSystem({
      duration: layer.duration ?? 1, looping: false,
      material: matFor(tex, layer.blending ?? THREE.AdditiveBlending, layer.opacity ?? 1),
      shape: new SphereEmitter({ radius: layer.radius ?? 0.3, thickness: layer.thickness ?? 1 }),
      startLife: new ConstantValue(layer.life ?? 0.6),
      startSpeed: layer.speed ?? new ConstantValue(2),
      startSize: layer.size ?? new ConstantValue(0.5),
      startColor: layer.startColor ?? new ConstantColor(new THREE.Vector4(2, 2, 2, 1)),
      emissionBursts: [{ time: 0, probability: 1, count: new ConstantValue(layer.count ?? 16) }],
      behaviors,
      worldSpace: true,
      uTileCount: layer.flipbook ? 8 : 1,
      vTileCount: layer.flipbook ? 8 : 1,
      blendTiles: false,
      softNearFade: 0.1, softFarFade: 0.5,
    });
  }

  // Template cache: key -> built template (built once).
  const templates = new Map();
  function templateFor(key, layer) {
    if (!templates.has(key)) templates.set(key, buildTemplate(layer));
    return templates.get(key);
  }

  function spawn(layer, pos, opts = {}) {
    // Distance/quality scaling: far casts get a simplified flash only.
    const d = game.camera.position.distanceTo(pos);
    const tier = opts.tier ?? (d < 20 ? 'full' : d < 40 ? 'medium' : 'far');
    if (tier === 'far' && layer.role !== 'core') return null;
    const template = templateFor(layer.key + ':' + layer.tex, layer);
    // Prefer a recycled system of the same layer key; clone() is cheap
    // and avoids any per-cast allocation in the hot path.
    let ps = idle.find(s => s._layerKey === layer.key);
    if (ps) { idle.splice(idle.indexOf(ps), 1); }
    else ps = template.clone();
    ps._layerKey = layer.key;
    ps.emitter.position.set(pos.x, pos.y, pos.z);
    ps.emitter.rotation.set(0, 0, 0);
    ps.restart();
    ps.play();
    game.scene.add(ps.emitter);
    renderer.addSystem(ps);
    live.add(ps);
    ps.addEventListener('emitEnd', () => {
      if (live.delete(ps)) {
        renderer.deleteSystem(ps);
        game.scene.remove(ps.emitter);
        idle.push(ps);
        if (idle.length > POOL) idle.shift();
      }
    });
    return ps;
  }

  function update(dt) { renderer.update(dt); }
  function activeCount() { return live.size; }
  function particleCount() { let n = 0; for (const ps of live) n += ps.particleNum; return n; }

  return { spawn, update, activeCount, particleCount, renderer };
}

export const LAYERS = {
  core: (color, n, life = 0.5) => ({
    key: 'core', role: 'core', tex: 'glow', count: n, life, size: new ConstantValue(0.5),
    speed: new ConstantValue(2), radius: 0.3,
    startColor: new ConstantColor(new THREE.Vector4(2, 2, 2, 1)),
    colorRamp: gradient([[new THREE.Vector3(2, 2, 2), 0], [new THREE.Vector3(1, 0.6, 0.2), 0.5], [new THREE.Vector3(0.3, 0.2, 0.1), 1]], [[1, 0], [1, 0.6], [0, 1]]),
    sizeRamp: new PiecewiseBezier([[new Bezier(0, 1, 0.5, 0.2), 0], [new Bezier(0, 0.2, 1, 1), 1]]),
  }),
  flipbook: (color, n, life = 0.7) => ({
    key: 'flipbook', role: 'main', tex: 'fireBook', flipbook: true, count: n, life,
    size: new ConstantValue(0.9), speed: new ConstantValue(3), radius: 0.4,
    startColor: new ConstantColor(new THREE.Vector4(2, 1.4, 0.7, 1)),
    colorRamp: gradient([[new THREE.Vector3(2, 1.4, 0.7), 0], [new THREE.Vector3(1.5, 0.6, 0.15), 0.5], [new THREE.Vector3(0.4, 0.3, 0.25), 1]], [[1, 0], [0.8, 0.6], [0, 1]]),
    gravity: 2,
  }),
  smoke: (color, n, life = 1.1) => ({
    key: 'smoke', role: 'smoke', tex: 'smoke', blending: THREE.NormalBlending, opacity: 0.55,
    count: n, life, size: new ConstantValue(0.9), speed: new ConstantValue(1.2), radius: 0.4,
    startColor: new ConstantColor(new THREE.Vector4(0.42, 0.42, 0.45, 1)),
    gravity: -0.8, turbulence: 1.2,
  }),
  sparks: (color, n, life = 0.45) => ({
    key: 'sparks', role: 'sparks', tex: 'spark', count: n, life,
    size: new ConstantValue(0.45), speed: new ConstantValue(4.5), radius: 0.1,
    startColor: new ConstantColor(new THREE.Vector4(2.2, 1.8, 1.0, 1)),
    gravity: 9, turbulence: 0.3,
  }),
};
