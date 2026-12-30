// howler-bus.js — Howler owns file-audio buses + future sprites.
// NO OGG assets exist in this repo (assets/ contains only KayKit GLBs),
// so this layer is wired but silent: play() no-ops until a src is
// registered. ZzFX remains the audible layer. Do NOT download audio.
import * as HowlerModule from 'howler';

const Howler = HowlerModule.Howler;
const Howl = HowlerModule.Howl;

const buses = { master: 1.0, music: 0.7, sfx: 0.9 };
const registered = new Map(); // name -> Howl

export function createHowlerBus(game) {
  if (Howler) { Howler.volume(buses.master); Howler.mute(false); }
  function setVolume(bus, v) {
    buses[bus] = Math.max(0, Math.min(1, v));
    if (Howler) Howler.volume(bus === 'master' ? buses.master : buses.master * buses[bus]);
  }
  function mute(on) { if (Howler) Howler.mute(on); }
  function register(name, src, opts = {}) {
    // Only real file sources; never fetch remote audio.
    if (!src || !/^assets\//.test(src)) return null;
    const h = new Howl({ src: [src], loop: !!opts.loop, volume: buses[opts.bus || 'sfx'], sprite: opts.sprite || undefined, html5: false });
    registered.set(name, h);
    return h;
  }
  function play(name, opts = {}) {
    const h = registered.get(name);
    if (!h) return false; // wired-but-silent: no OGG registered
    if (opts.position && h.stereo) h.stereo(opts.position);
    return h.play(opts.spriteId);
  }
  return {
    setVolume, mute, register, play,
    isAvailable: () => !!Howler,
    hasAsset: (name) => registered.has(name),
    buses,
  };
}
