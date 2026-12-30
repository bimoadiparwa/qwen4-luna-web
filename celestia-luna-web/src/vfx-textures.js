// vfx-textures.js — all VFX textures generated procedurally on canvas at
// load: radial glow, flipbook sheets (fire/smoke), spark streak, heart,
// smoke puff, ring, noise. No external assets. Shared atlas where
// practical; each texture is one CanvasTexture.
import * as THREE from 'three';

function makeTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function radialGlow(stops) {
  return makeTex(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [o, col] of stops) grad.addColorStop(o, col);
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  });
}

export function makeVFXTextures() {
  // Soft white-hot core glow (HDR tint applied per-sprite, not baked).
  const glow = radialGlow([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
  // Spark: elongated streak with hot center and soft falloff.
  const spark = makeTex(64, 16, (g) => {
    const grad = g.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath(); g.ellipse(32, 8, 30, 5, 0, 0, Math.PI * 2); g.fill();
  });
  // Smoke puff: noisy blob, alpha from distance + per-pixel noise.
  const smoke = makeTex(64, 64, (g) => {
    const img = g.createImageData(64, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const dx = x - 32, dy = y - 32;
      const d = Math.hypot(dx, dy) / 32;
      const n = Math.sin(x * 0.7 + y * 0.31) * Math.cos(y * 0.5 - x * 0.2) * 0.18 + Math.sin(x * 0.13) * 0.1;
      const a = Math.max(0, 1 - d) * (1 + n);
      const i = (y * 64 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, a)));
    }
    g.putImageData(img, 0, 0);
  });
  // Flipbook sheet: 8x8 frames of a noise blob whose hole grows with the
  // frame index (erosion). White on transparent; tinted per-particle.
  function flipbook(erosion) {
    return makeTex(256, 256, (g) => {
      for (let f = 0; f < 64; f++) {
        const fx = (f % 8) * 32, fy = Math.floor(f / 8) * 32;
        const t = f / 63;
        for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
          const dx = (x - 16) / 16, dy = (y - 16) / 16;
          const d = Math.hypot(dx, dy);
          const n = Math.sin(x * 0.9 + f * 1.7) * Math.cos(y * 0.8 - f) * 0.22 + Math.sin((x + y) * 0.35 + f * 0.4) * 0.15;
          const hole = erosion * t + 0.08;
          const a = Math.max(0, 1 - d) - hole * (0.5 + n);
          const i = (y * 256 + x) * 4;
          // draw into the sheet via a temp image is awkward; use rects
          g.fillStyle = a > 0 ? `rgba(255,255,255,${Math.round(255 * Math.max(0, Math.min(1, a)))})` : 'rgba(0,0,0,0)';
          g.fillRect(fx + x, fy + y, 1, 1);
        }
      }
    });
  }
  const fireBook = flipbook(0.55);
  const smokeBook = flipbook(0.35);
  // Heart: pink heart shape.
  const heart = makeTex(64, 64, (g) => {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(32, 54);
    g.bezierCurveTo(6, 32, 12, 8, 32, 18);
    g.bezierCurveTo(52, 8, 58, 32, 32, 54);
    g.fill();
  });
  // Ring: thin annulus for ground rings.
  const ring = makeTex(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 52, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.7, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  });
  return { glow, spark, smoke, fireBook, smokeBook, heart, ring };
}
