// sfx-presets.js — one named ZzFX parameter array per sound layer.
// ZzFX is the audible layer (no audio files exist in this repo; Howler
// is wired but silent until OGG assets arrive). Pitch is randomized
// ±10% per cast by the caller. Format:
// [type, vol, freq, detune, speed, attack, decay, sustain, vibrato,
//  decayVol, slide, noise, bit, stage, jump, slideVol, ringMod, delay, tremolo]
export const SFX = {
  whoosh:   [1, 0.30, 320, 0.2, 0.8, 0.02, 0.18, 0.1, 0.1, 0.2, -40, 1, 0, 0, 0, 0, 0, 0, 0],
  cast:     [0, 0.22, 660, 0.1, 1.2, 0.01, 0.12, 0.1, 0, 0.1, 180, 0, 0, 0, 0, 0, 0, 0, 0],
  impact:   [1, 0.45, 120, 0.3, 0.6, 0.005, 0.22, 0.2, 0.2, 0.3, -50, 1, 0, 0, 0, 0, 0, 0, 0],
  hitFlash: [2, 0.25, 900, 0.15, 1.5, 0.005, 0.08, 0.1, 0, 0.1, -200, 0, 0, 0, 0, 0, 0, 0, 0],
  sparkle:  [0, 0.18, 1320, 0.1, 1.4, 0.01, 0.35, 0.1, 0.2, 0.15, 240, 0, 0, 0, 0, 0, 0, 0, 0],
  chime:    [0, 0.20, 1046, 0.05, 1.0, 0.01, 0.5, 0.15, 0.1, 0.2, 120, 0, 0, 0, 0, 0, 0, 0, 0],
  levelUp:  [0, 0.28, 523, 0.05, 1.0, 0.01, 0.6, 0.2, 0.1, 0.25, 392, 0, 0, 0, 0, 0, 0, 0, 0],
  fireBurn: [1, 0.18, 200, 0.4, 0.5, 0.03, 0.4, 0.2, 0.3, 0.3, -30, 1, 0, 0, 0, 0, 0, 0, 0],
  lightning:[2, 0.35, 1400, 0.3, 1.8, 0.003, 0.15, 0.1, 0.3, 0.2, -800, 1, 0, 0, 0, 0, 0, 0, 0],
  heal:     [0, 0.16, 880, 0.05, 1.1, 0.01, 0.4, 0.12, 0.1, 0.15, 220, 0, 0, 0, 0, 0, 0, 0, 0],
};
