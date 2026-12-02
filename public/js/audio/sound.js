// All sounds are generated live with the Web Audio API: no audio files.
// iOS only allows audio to start from a tap, so call unlock() from a button handler.

export function createSound(settings) {
  let ctx = null, master, sfxBus, musicBus;
  let engine = null, grass = null, musicTimer = null;

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // Let sound play even when the iPhone's silent switch is on (Safari 16.4+).
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    ctx = new AC();
    master = ctx.createGain(); master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.35; musicBus.connect(master);
    applySettings();
  }

  function applySettings() {
    if (!ctx) return;
    master.gain.value = settings.sound ? 0.8 : 0;
    musicBus.gain.value = settings.music ? 0.35 : 0;
  }

  function noiseBuffer(seconds = 1) {
    const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  // A short note: type, frequency (or [from, to] slide), length, volume, start delay.
  function tone(type, freq, len, vol = 0.2, delay = 0, bus = sfxBus) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    if (Array.isArray(freq)) { o.frequency.setValueAtTime(freq[0], t); o.frequency.exponentialRampToValueAtTime(freq[1], t + len); }
    else o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + len + 0.05);
  }

  // ---------- continuous sounds: engine + grass rumble ----------
  // Deep engine: low sawtooth + square, a sub-bass sine an octave below,
  // a "chug" pulse (amplitude wobble at the cylinder firing rate),
  // light distortion for grit, and a resonant low-pass for growl.
  function distortionCurve(amount) {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; c[i] = ((1 + amount) * x) / (1 + amount * Math.abs(x)); }
    return c;
  }
  function startLoops() {
    if (!ctx || engine) return;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
    const o2 = ctx.createOscillator(); o2.type = 'square';
    const sub = ctx.createOscillator(); sub.type = 'sine';
    const g2 = ctx.createGain(); g2.gain.value = 0.35;
    const gSub = ctx.createGain(); gSub.gain.value = 0.9;

    const mix = ctx.createGain();
    o1.connect(mix); o2.connect(g2); g2.connect(mix);

    // chug: an LFO wobbling the volume
    const chug = ctx.createGain(); chug.gain.value = 0.65;
    const lfo = ctx.createOscillator(); lfo.type = 'triangle';
    const lfoDepth = ctx.createGain(); lfoDepth.gain.value = 0.35;
    lfo.connect(lfoDepth); lfoDepth.connect(chug.gain);
    mix.connect(chug);

    const shaper = ctx.createWaveShaper(); shaper.curve = distortionCurve(4); shaper.oversample = '2x';
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 300; filter.Q.value = 5;
    const gain = ctx.createGain(); gain.gain.value = 0;
    chug.connect(shaper); shaper.connect(filter); filter.connect(gain);
    sub.connect(gSub); gSub.connect(gain);
    gain.connect(sfxBus);
    for (const o of [o1, o2, sub, lfo]) o.start();
    engine = { o1, o2, sub, lfo, gain, filter, nodes: [o1, o2, sub, lfo] };

    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(2); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 400; bp.Q.value = 0.8;
    const gg = ctx.createGain(); gg.gain.value = 0;
    src.connect(bp); bp.connect(gg); gg.connect(sfxBus);
    src.start();
    grass = { src, gain: gg };
  }

  function stopLoops() {
    if (!engine) return;
    for (const n of [...engine.nodes, grass.src]) { try { n.stop(); } catch {} }
    engine = grass = null;
  }

  // Called every frame while racing. speedFrac 0..1, throttle 0..1 (GO = 1).
  function updateKart(speedFrac, onGrass, throttle = 0) {
    if (!engine) return;
    const t = ctx.currentTime, f = Math.max(0, Math.min(1.2, Math.abs(speedFrac)));
    const roar = throttle >= 1 ? 1 : 0;
    const base = 36 + f * 62 + roar * 6;                   // ~36 Hz idle .. ~100 Hz flat out
    engine.o1.frequency.setTargetAtTime(base, t, 0.12);
    engine.o2.frequency.setTargetAtTime(base * 1.5 + 1.5, t, 0.12);   // a fifth above: fuller
    engine.sub.frequency.setTargetAtTime(base / 2, t, 0.12);
    engine.lfo.frequency.setTargetAtTime(base / 4, t, 0.12);          // chug rate follows revs
    engine.filter.frequency.setTargetAtTime(260 + f * 700 + roar * 500, t, 0.15);
    engine.gain.gain.setTargetAtTime(0.07 + f * 0.06 + roar * 0.05, t, 0.15);
    grass.gain.gain.setTargetAtTime(onGrass ? 0.12 * f : 0, t, 0.05);
  }

  // ---------- one-shot effects ----------
  const sfx = {
    tap: () => tone('triangle', 880, 0.08, 0.15),
    bump: () => { tone('sine', [180, 50], 0.25, 0.5); tone('square', [90, 40], 0.12, 0.12); },
    lap: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, 0.18, 0.25, i * 0.09)),
    finish: () => {
      const notes = [523, 523, 523, 659, 784, 0, 659, 784, 1047];
      notes.forEach((f, i) => f && tone('square', f, i === notes.length - 1 ? 0.7 : 0.14, 0.15, i * 0.13));
      notes.forEach((f, i) => f && tone('triangle', f / 2, 0.14, 0.15, i * 0.13));
    },
  };

  // ---------- background music: a small original loop ----------
  // Simple step sequencer scheduled slightly ahead of time.
  const BPM = 132, STEP = 60 / BPM / 2;     // eighth notes
  const N = (s) => (s ? 440 * Math.pow(2, (s - 69) / 12) : 0);
  // MIDI numbers, 0 = rest. 32 steps (4 bars).
  const melody = [72, 0, 76, 79, 81, 0, 79, 76, 74, 0, 76, 74, 72, 0, 67, 0,
                  72, 0, 76, 79, 84, 0, 83, 81, 79, 0, 76, 79, 81, 79, 76, 74];
  const bass   = [48, 48, 55, 48, 53, 53, 60, 53, 55, 55, 62, 55, 48, 48, 55, 48,
                  48, 48, 55, 48, 53, 53, 60, 53, 55, 55, 62, 55, 43, 43, 50, 55];
  let step = 0, nextTime = 0;
  function startMusic() {
    if (!ctx || musicTimer) return;
    step = 0; nextTime = ctx.currentTime + 0.1;
    musicTimer = setInterval(() => {
      while (nextTime < ctx.currentTime + 0.2) {
        const d = nextTime - ctx.currentTime;
        const i = step % 32;
        if (melody[i]) tone('square', N(melody[i]), STEP * 0.9, 0.06, d, musicBus);
        tone('triangle', N(bass[i]), STEP * 0.95, 0.18, d, musicBus);
        if (i % 4 === 0) tone('sine', [150, 45], 0.12, 0.35, d, musicBus);                   // kick
        if (i % 4 === 2) tone('square', [2500, 1800], 0.03, 0.03, d, musicBus);             // hat
        step++; nextTime += STEP;
      }
    }, 50);
  }
  function stopMusic() { clearInterval(musicTimer); musicTimer = null; }

  return {
    unlock() { init(); if (ctx && ctx.state !== 'running') ctx.resume(); },
    raceStart() { this.unlock(); startLoops(); startMusic(); },
    raceStop() { stopLoops(); stopMusic(); },
    quiet() { if (engine) updateKart(0, false); if (engine) engine.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3); stopMusic(); },
    updateKart,
    applySettings,
    ...Object.fromEntries(Object.entries(sfx).map(([k, f]) => [k, () => ctx && f()])),
  };
}
