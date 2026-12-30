// audio.js — tiny WebAudio synth for sound effects. No audio files: every
// sound is an oscillator envelope. The context is created lazily on the
// first sound (browsers require a user gesture) and respects the sound
// setting.

export function createAudio(game) {
  let ctx = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type = 'sine', vol = 0.15, delay = 0, slideTo = null) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol = 0.12) {
    const c = ensure();
    if (!c) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const gain = c.createGain();
    gain.gain.value = vol;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    src.connect(filter).connect(gain).connect(c.destination);
    src.start();
  }

  // ---------- ambient music loop ----------
  // Gentle pentatonic arpeggio scheduled in small lookahead blocks so the
  // loop never drifts; gated by the Music setting, independent of SFX.
  let musicTimer = null, nextNote = 0, step = 0, musicWanted = false;
  const MELODY = [523, 587, 659, 784, 880, 784, 659, 587, 523, 440, 523, 659];
  function startMusic() {
    const c = ensure();
    if (!c || c.state !== 'running' || musicTimer) return false;
    nextNote = c.currentTime + 0.1;
    musicTimer = setInterval(scheduleMusic, 250);
    return true;
  }
  function scheduleMusic() {
    const c = ensure();
    if (!c || !musicWanted) return;
    while (nextNote < c.currentTime + 0.6) {
      const f = MELODY[step % MELODY.length];
      const at = Math.max(0, nextNote - c.currentTime);
      tone(f, 0.5, 'triangle', 0.04, at);
      if (step % 4 === 0) tone(f / 2, 0.9, 'sine', 0.03, at);
      nextNote += 0.42;
      step++;
    }
  }
  function setMusic(on) {
    musicWanted = !!on;
    if (!on && musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
      return;
    }
    if (on) startMusic(); // may stay pending until the first gesture unlocks ctx
  }
  // The AudioContext is created on the first gesture; retry the music
  // start then (and on every gesture, cheaply, until it takes).
  const unlock = () => { if (musicWanted) startMusic(); };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  const SFX = {
    cast: () => tone(520, 0.14, 'triangle', 0.12, 0, 760),
    hit: () => { noise(0.08, 0.1); tone(180, 0.08, 'square', 0.06, 0, 120); },
    kill: () => { tone(300, 0.12, 'triangle', 0.12, 0, 150); tone(150, 0.18, 'sine', 0.1, 0.08, 80); },
    hurt: () => tone(140, 0.2, 'sawtooth', 0.1, 0, 90),
    quest: () => { tone(660, 0.12, 'triangle', 0.12); tone(880, 0.14, 'triangle', 0.12, 0.1); },
    levelup: () => { tone(523, 0.12, 'triangle', 0.13); tone(659, 0.12, 'triangle', 0.13, 0.1); tone(784, 0.12, 'triangle', 0.13, 0.2); tone(1047, 0.25, 'triangle', 0.14, 0.3); },
    ui: () => tone(880, 0.06, 'sine', 0.08),
    coin: () => { tone(1200, 0.07, 'square', 0.05); tone(1600, 0.09, 'square', 0.05, 0.06); },
  };

  return {
    play(name) {
      if (!game.settings.sound) return;
      const fn = SFX[name];
      if (fn) fn();
    },
    setMusic,
    // test/verification handle: live state, no allocation per call
    debugState() {
      return { wanted: musicWanted, timer: !!musicTimer, ctxState: ctx ? ctx.state : 'none' };
    },
  };
}