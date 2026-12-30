// toon.js — shared cel-shading helpers: a 4-step gradient map for
// MeshToonMaterial, the toon material factory, and pixel-constant
// inverted-hull outlines (BackSide shell displaced along the view-space
// normal by a fixed on-screen thickness, so outlines stay ~constant
// width at any camera distance instead of ballooning like a scale hull).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let _gradient = null;
export function toonGradient() {
  if (_gradient) return _gradient;
  // 4 hard steps: shadow / shade / mid / highlight. NearestFilter keeps
  // the band boundaries crisp on curved surfaces.
  const data = new Uint8Array([
    40, 40, 40, 255,
    115, 115, 115, 255,
    195, 195, 195, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _gradient = tex;
  return tex;
}

export function toonMat(color, opts = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...opts });
}

let _outlineMat = null;
function outlineMaterial() {
  if (_outlineMat) return _outlineMat;
  // Single shared shader: extrude each vertex along its view-space normal
  // by `thickness` pixels (converted to view-space units via the projection
  // matrix), so on-screen outline width is constant regardless of distance.
  _outlineMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x241a2e) },
      uThickness: { value: 3.0 }, // px
      uPixelRatio: { value: 1 },
      uViewportHeight: { value: 800 },
    },
    vertexShader: /* glsl */ `
      uniform float uThickness;
      uniform float uPixelRatio;
      uniform float uViewportHeight;
      void main() {
        vec4 viewPos = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        // view-space offset along the normal: world units that project to
        // uThickness pixels at this vertex's depth
        float worldPerPx = -2.0 * viewPos.z / uViewportHeight / uPixelRatio;
        viewPos.xyz += n * (uThickness * worldPerPx);
        gl_Position = projectionMatrix * viewPos;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }`,
    side: THREE.BackSide,
  });
  return _outlineMat;
}

// Keep the shared outline material's pixel-ratio / viewport uniforms in
// sync with the renderer (called from main.js on resize).
export function syncOutlineViewport(height, pixelRatio) {
  const m = _outlineMat;
  if (!m) return;
  m.uniforms.uViewportHeight.value = height;
  m.uniforms.uPixelRatio.value = pixelRatio;
}

// Pixel-constant outline: a BackSide copy parented to the mesh itself so
// it inherits the mesh transform and stays glued through animation.
// Cost is one extra draw of the same geometry with one shared material.
export function addOutline(mesh, thickness = 3.0) {
  const hull = new THREE.Mesh(mesh.geometry, outlineMaterial());
  hull.scale.setScalar(1.0);
  hull.castShadow = false;
  hull.receiveShadow = false;
  hull.renderOrder = -1; // draw first so the body overdraws the shell interior
  mesh.add(hull);
  return hull;
}

// Merge a set of static child meshes into one mesh per material (one draw
// each). Children must be static relative to `parent` (no per-frame local
// animation); their world transforms are baked relative to the parent.
export function mergeStaticChildren(parent, meshes) {
  if (!meshes.length) return [];
  parent.updateWorldMatrix(true, false);
  const inv = parent.matrixWorld.clone().invert();
  const byMat = new Map();
  for (const m of meshes) {
    m.updateWorldMatrix(true, false);
    let g = m.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    if (!byMat.has(m.material)) byMat.set(m.material, []);
    byMat.get(m.material).push(g);
  }
  const out = [];
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos, false);
    geos.forEach(g => g.dispose());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    parent.add(mesh);
    out.push(mesh);
  }
  for (const m of meshes) { parent.remove(m); m.geometry.dispose(); }
  return out;
}
