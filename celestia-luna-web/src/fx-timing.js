// fx-timing.js — GSAP owns effect TIMING only: wind-up/release/impact
// envelopes, camera shake, hitstop, damage-number pop, ground-ring
// expansion. Gameplay (damage, cooldowns) stays on the game clock.
// Timelines are pooled per recipe key and killed/restarted on reuse.
import { gsap } from 'gsap';

const pool = new Map();
function timelineFor(key) {
  if (!pool.has(key)) pool.set(key, gsap.timeline({ paused: true }));
  return pool.get(key);
}

/** Kill any active timeline for `key` and start a fresh one. */
export function retime(key, build) {
  const tl = timelineFor(key);
  tl.kill();
  tl.clear();
  build(tl);
  tl.play(0);
  return tl;
}

/** Camera shake: decays over `dur` seconds, amplitude in world units. */
export function shake(camera, amp = 0.12, dur = 0.25) {
  const orig = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
  const tl = retime('shake', (t) => {
    t.to(camera.position, { duration: dur, ease: 'power2.out',
      onUpdate: () => {
        const k = 1 - t.progress();
        camera.position.x = orig.x + (Math.random() - 0.5) * amp * k;
        camera.position.y = orig.y + (Math.random() - 0.5) * amp * k;
        camera.position.z = orig.z + (Math.random() - 0.5) * amp * k;
      },
      onComplete: () => camera.position.set(orig.x, orig.y, orig.z) });
  });
  return tl;
}

/** Damage-number pop: scale from 1.4 -> 1.0 with a back ease. */
export function popNumber(sprite) {
  const base = { x: sprite.scale.x, y: sprite.scale.y };
  retime('pop-' + sprite.id, (t) => {
    t.fromTo(sprite.scale, { x: base.x * 1.45, y: base.y * 1.45 },
      { x: base.x, y: base.y, duration: 0.18, ease: 'back.out(2.5)' });
  });
}

/** Ground-ring expansion: radius grows from r0 to r1 over `dur`. */
export function expandRing(mesh, r0, r1, dur = 0.45) {
  retime('ring-' + mesh.id, (t) => {
    t.fromTo(mesh.scale, { x: r0, z: r0 }, { x: r1, z: r1, duration: dur, ease: 'power2.out' });
  });
}

export function killTimelines() { for (const tl of pool.values()) tl.kill(); }
