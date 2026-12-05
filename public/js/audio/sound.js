// All sounds are generated live with the Web Audio API: no audio files.
// iOS only allows audio to start from a tap, so call unlock() from a button handler.
//
// Mix (loudest -> quietest): music, character voices, effects, wheels, engine.
// Every bus has one number below, so the balance is easy to tune.

const MIX = {
  music: 1.6,
  voice: 0.6,
  fx: 0.5,
  wheels: 0.8,
  engine: 0.13,
};

export function createSound(settings) {
  let ctx = null, master, bus = {};
  let loops = null, musicTimer = null, noise = null;
  let vehicle = 'kart', song = 'sunny';
  const lastSaid = {};

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // Let sound play even when the iPhone's silent switch is on (Safari 16.4+).
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    ctx = new AC();
    // A gentle compressor on the master keeps everything even and avoids clipping.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3;
    master = ctx.createGain();
    master.connect(comp); comp.connect(ctx.destination);
    for (const name of Object.keys(MIX)) {
      bus[name] = ctx.createGain();
      bus[name].gain.value = MIX[name];
      bus[name].connect(master);
    }
    noise = noiseBuffer(2);
    applySettings();
    window.__atlasAudio = { ctx, bus };   // for debugging / mix checks
  }

  function applySettings() {
    if (!ctx) return;
    master.gain.value = settings.sound ? 0.9 : 0;
    bus.music.gain.value = settings.music ? MIX.music : 0;
  }

  function noiseBuffer(seconds) {
    const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  // A short note: type, frequency (or [from, to] slide), length, volume, start delay, bus.
  function tone(type, freq, len, vol = 0.2, delay = 0, out = bus.fx) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    if (Array.isArray(freq)) { o.frequency.setValueAtTime(freq[0], t); o.frequency.exponentialRampToValueAtTime(freq[1], t + len); }
    else o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + len + 0.05);
  }

  // A short burst of filtered noise (snare, whoosh, skid).
  function hiss(len, vol, freq, q = 1, delay = 0, out = bus.fx, type = 'bandpass') {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    if (Array.isArray(freq)) { f.frequency.setValueAtTime(freq[0], t); f.frequency.exponentialRampToValueAtTime(freq[1], t + len); }
    else f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(t, Math.random()); src.stop(t + len + 0.05);
  }

  // ---------- character voices ----------
  // A tiny "talking" synth: a buzzy tone shaped by two vowel filters (formants).
  const VOWELS = { ee: [300, 2500], ih: [400, 2000], eh: [550, 1850], ah: [750, 1200], oh: [550, 900], oo: [330, 850], w: [300, 650], m: [280, 1100] };
  // '_' is a short silence (for laughs). Lines a voice doesn't have are skipped;
  // EXTRAS below add sound effects on top of (or instead of) the voice.
  const LINES = {
    tree: {   // Harold: jolly and silly
      hi:     [['oh', 0.1, 0.9], ['_', 0.05], ['oh', 0.1, 1.0], ['_', 0.05], ['oh', 0.18, 1.1]],         // "ho ho ho!"
      go:     [['w', 0.05, 1.0], ['ee', 0.12, 1.3], ['_', 0.03], ['ee', 0.1, 1.5], ['_', 0.03], ['ee', 0.2, 1.7]],
      whee:   [['ee', 0.07, 1.5, 1.3], ['_', 0.04], ['ee', 0.07, 1.6, 1.35], ['_', 0.04], ['ee', 0.09, 1.7, 1.4]],   // giggle
      giggle: [['ee', 0.06, 1.5, 1.3], ['_', 0.04], ['ih', 0.06, 1.6, 1.35], ['_', 0.04], ['ee', 0.06, 1.7, 1.4], ['_', 0.04], ['ee', 0.12, 1.8, 1.3]],
      oof:    [['oh', 0.18, 1.2, 0.6]],
      uhoh:   [['ah', 0.12, 1.1], ['oh', 0.22, 0.8]],
      yay:    [['eh', 0.07, 1.0], ['ee', 0.12, 1.4], ['_', 0.04], ['ee', 0.08, 1.6], ['_', 0.04], ['ee', 0.14, 1.8]],
      woohoo: [['ah', 0.12, 0.75], ['_', 0.06], ['ah', 0.12, 0.8], ['_', 0.06], ['ah', 0.12, 0.85], ['_', 0.06], ['ah', 0.12, 0.95], ['_', 0.06], ['oh', 0.35, 1.1, 0.7]],   // big belly laugh
    },
    catgirl: {   // Filomena: sweet mews
      hi:     [['m', 0.06, 1.0], ['ee', 0.12, 1.3], ['oo', 0.14, 1.05]],
      go:     [['m', 0.05, 1.0], ['ee', 0.22, 1.45]],
      oof:    [['m', 0.04, 0.9], ['ee', 0.1, 1.1, 0.8]],
      uhoh:   [['m', 0.05, 1.0], ['ah', 0.12, 1.1], ['oo', 0.18, 0.8]],
      yay:    [['m', 0.05, 1.0], ['ee', 0.14, 1.35], ['oo', 0.14, 1.15]],
      woohoo: [['m', 0.05, 1.0], ['ee', 0.1, 1.4], ['_', 0.04], ['ee', 0.08, 1.6], ['_', 0.04], ['ee', 0.16, 1.5, 1.2]],
    },
    elf: {   // Mia: tiny, giggly and very excited about Christmas
      hi:     [['ee', 0.06, 1.3], ['_', 0.03], ['ee', 0.06, 1.45], ['_', 0.05], ['m', 0.04, 1.2], ['eh', 0.1, 1.35], ['ee', 0.16, 1.6]],   // "hee-hee, merry!"
      go:     [['w', 0.04, 1.1], ['ee', 0.1, 1.4], ['_', 0.03], ['ee', 0.18, 1.75]],
      whee:   [['w', 0.05, 1.2], ['ee', 0.35, 1.7, 1.9]],
      giggle: [['ee', 0.05, 1.6, 1.5], ['_', 0.035], ['ee', 0.05, 1.7, 1.6], ['_', 0.035], ['ee', 0.05, 1.8, 1.7], ['_', 0.035], ['ee', 0.1, 1.9, 1.7]],
      oof:    [['oo', 0.12, 1.3, 1.0]],
      uhoh:   [['ah', 0.1, 1.3], ['oh', 0.18, 1.0]],
      yay:    [['eh', 0.06, 1.3], ['ee', 0.22, 1.75]],
      woohoo: [['w', 0.05, 1.2], ['oo', 0.12, 1.4], ['w', 0.04, 1.5], ['oo', 0.28, 1.9], ['_', 0.04], ['ee', 0.06, 1.8], ['_', 0.03], ['ee', 0.1, 2.0]],
    },
    human: {
      hi:     [['ah', 0.07, 1.0], ['ee', 0.18, 1.25]],
      go:     [['eh', 0.08, 1.0], ['ih', 0.06, 1.1], ['oh', 0.22, 1.3]],              // "let's go!"
      whee:   [['w', 0.06, 1.0], ['ee', 0.45, 1.5]],
      oof:    [['oo', 0.16, 1.0, 0.75]],
      uhoh:   [['ah', 0.12, 1.1], ['oh', 0.22, 0.85]],
      yay:    [['eh', 0.07, 1.0], ['ee', 0.25, 1.35]],
      woohoo: [['w', 0.05, 1.0], ['oo', 0.16, 1.15], ['w', 0.04, 1.2], ['oo', 0.35, 1.55]],
    },
    cat: {
      hi:     [['m', 0.06, 1.0], ['ee', 0.1, 1.25], ['ah', 0.12, 1.1], ['oo', 0.12, 0.9]],   // "mew-ow"
      go:     [['m', 0.05, 1.0], ['ee', 0.2, 1.4]],
      whee:   [['m', 0.05, 1.0], ['ee', 0.15, 1.5], ['ah', 0.3, 1.25]],
      oof:    [['m', 0.04, 0.8], ['ah', 0.12, 0.7, 0.6]],                                      // "mrrp"
      uhoh:   [['m', 0.06, 1.0], ['ah', 0.15, 1.1], ['oo', 0.2, 0.8]],
      yay:    [['m', 0.05, 1.0], ['ee', 0.12, 1.3], ['ah', 0.18, 1.45]],
      woohoo: [['m', 0.05, 1.0], ['ee', 0.15, 1.4], ['ah', 0.2, 1.6], ['oo', 0.3, 1.2]],
    },
  };

  const boosts = {};
  function boosted(name, amount) {
    if (amount === 1) return bus[name];
    const key = `${name}|${amount}`;
    if (!boosts[key]) { boosts[key] = ctx.createGain(); boosts[key].gain.value = amount; boosts[key].connect(bus[name]); }
    return boosts[key];
  }

  function say(character, line, { cooldown = 0 } = {}) {
    if (!ctx || !character) return;
    const now = ctx.currentTime;
    if (cooldown && now - (lastSaid[line] || -99) < cooldown) return;
    lastSaid[line] = now;
    const kind = character.voice || (character.look?.kind === 'cat' ? 'cat' : 'human');
    // Some characters (Harold, Filomena) are extra loud: their voice and noises go through a boost.
    const loud = character.voiceGain || 1;
    const voiceOut = boosted('voice', loud), fxOut = boosted('fx', loud);
    const extra = EXTRAS[kind]?.[line];
    if (extra) extra(fxOut, voiceOut);
    const seq = (LINES[kind] || LINES.human)[line];
    if (!seq) return;
    const base = ({ cat: 520, catgirl: 440, tree: 260, elf: 400 }[kind] || 330) * (character.voicePitch || 1);

    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const vib = ctx.createOscillator(); vib.frequency.value = 6;
    const vibAmt = ctx.createGain(); vibAmt.gain.value = base * 0.02;
    vib.connect(vibAmt); vibAmt.connect(o.frequency);
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 6;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 9;
    const g2 = ctx.createGain(); g2.gain.value = 0.6;
    const env = ctx.createGain(); env.gain.value = 0;
    o.connect(f1); o.connect(f2); f1.connect(env); f2.connect(g2); g2.connect(env); env.connect(voiceOut);

    let t = now + 0.02;
    o.frequency.setValueAtTime(base * seq[0][2], t);
    f1.frequency.setValueAtTime(VOWELS[seq[0][0]][0], t);
    f2.frequency.setValueAtTime(VOWELS[seq[0][0]][1], t);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(1.2, t + 0.03);
    for (const [v, d, p, pEnd] of seq) {
      if (v === '_') {                         // short silence
        env.gain.linearRampToValueAtTime(0, t + 0.015);
        env.gain.setValueAtTime(0, t + d);
        env.gain.linearRampToValueAtTime(1.2, t + d + 0.015);
        t += d;
        continue;
      }
      const [a, b] = VOWELS[v];
      f1.frequency.linearRampToValueAtTime(a, t + Math.min(0.05, d));
      f2.frequency.linearRampToValueAtTime(b, t + Math.min(0.05, d));
      o.frequency.linearRampToValueAtTime(base * p, t + Math.min(0.06, d));
      if (pEnd) o.frequency.linearRampToValueAtTime(base * pEnd, t + d);
      t += d;
    }
    env.gain.setValueAtTime(1.2, t - 0.05);
    env.gain.linearRampToValueAtTime(0, t + 0.06);
    o.start(now); vib.start(now);
    o.stop(t + 0.1); vib.stop(t + 0.1);
  }

  // ---------- continuous sounds: engine, wheels, tire squeal, grass ----------
  function distortionCurve(amount) {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; c[i] = ((1 + amount) * x) / (1 + amount * Math.abs(x)); }
    return c;
  }
  function noiseLoop(type, freq, q, out) {
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(out);
    src.start(0, Math.random());
    return { src, filter: f, gain: g };
  }

  function startLoops() {
    if (!ctx || loops) return;
    // Engine: deep sawtooth + fifth, sub-bass, cylinder "chug", grit, growl filter.
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
    const o2 = ctx.createOscillator(); o2.type = 'square';
    const sub = ctx.createOscillator(); sub.type = 'sine';
    const g2 = ctx.createGain(); g2.gain.value = 0.35;
    const gSub = ctx.createGain(); gSub.gain.value = 0.9;
    const mix = ctx.createGain();
    o1.connect(mix); o2.connect(g2); g2.connect(mix);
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
    gain.connect(bus.engine);
    for (const o of [o1, o2, sub, lfo]) o.start();

    loops = {
      engine: { o1, o2, sub, lfo, gain, filter },
      oscs: [o1, o2, sub, lfo],
      roll: noiseLoop('lowpass', 200, 0.7, bus.wheels),      // tires rolling on the road
      squeal: noiseLoop('bandpass', 2200, 7, bus.wheels),     // tires squealing in turns
      grass: noiseLoop('bandpass', 420, 0.8, bus.wheels),     // bumpy grass
    };
  }

  function stopLoops() {
    if (!loops) return;
    for (const n of [...loops.oscs, loops.roll.src, loops.squeal.src, loops.grass.src]) { try { n.stop(); } catch {} }
    loops = null;
  }

  // Called every frame while racing.
  // speedFrac 0..1, throttle 0..1 (GO = 1), steer -1..1.
  function updateKart(speedFrac, onGrass, throttle = 0, steer = 0) {
    if (!loops) return;
    const t = ctx.currentTime, f = Math.max(0, Math.min(1.2, Math.abs(speedFrac)));
    const roar = throttle >= 1 ? 1 : 0;
    const e = loops.engine;
    // Hot rod: deep V8 rumble. Hovercraft: higher fan whine. Kart: in between.
    const V = VEHICLE_SOUND[vehicle] || VEHICLE_SOUND.kart;
    const base = (36 + f * 62 + roar * 6) * V.pitch;
    e.o1.frequency.setTargetAtTime(base, t, 0.12);
    e.o2.frequency.setTargetAtTime(base * 1.5 + 1.5, t, 0.12);
    e.sub.frequency.setTargetAtTime(base / 2, t, 0.12);
    e.lfo.frequency.setTargetAtTime((base / 4) * V.chug, t, 0.12);
    e.filter.frequency.setTargetAtTime((260 + f * 700 + roar * 500) * V.bright, t, 0.15);
    e.gain.gain.setTargetAtTime((0.06 + f * 0.05 + roar * 0.04) * V.loud, t, 0.15);
    if (!V.tires) {
      // No wheels: an airy rush instead of tyre sounds.
      loops.roll.filter.frequency.setTargetAtTime(700 + f * 1400, t, 0.1);
      loops.roll.gain.gain.setTargetAtTime(0.2 * f + 0.05, t, 0.1);
      loops.grass.gain.gain.setTargetAtTime(0, t, 0.05);
      loops.squeal.gain.gain.setTargetAtTime(0, t, 0.05);
      return;
    }

    // Wheels: rolling hum rises with speed (quieter on grass, where the rumble takes over).
    loops.roll.filter.frequency.setTargetAtTime(150 + f * 500, t, 0.1);
    loops.roll.gain.gain.setTargetAtTime(onGrass ? 0.05 * f : 0.22 * f, t, 0.1);
    loops.grass.gain.gain.setTargetAtTime(onGrass ? 0.3 * f : 0, t, 0.05);
    // Squeal only when turning hard at speed on the road.
    const turn = !onGrass && f > 0.45 ? Math.abs(steer) * (f - 0.45) * 1.8 : 0;
    loops.squeal.gain.gain.setTargetAtTime(0.12 * turn, t, turn ? 0.08 : 0.04);
    loops.squeal.filter.frequency.setTargetAtTime(1900 + f * 700, t, 0.1);
  }

  // Sound effects that go with a voice line (by voice, then line).
  const EXTRAS = {
    tree: { oof: (o) => (Math.random() < 0.5 ? sfx.boing(o) : sfx.honk(o)), whee: (o) => sfx.boing(o), woohoo: (o) => sfx.jingle(o), hi: (o) => sfx.jingle(o) },
    catgirl: { whee: (o, v) => sfx.purr(v), purr: (o, v) => sfx.purr(v), hi: (o, v) => sfx.purr(v) },
    sparkle: { hi: (o) => sfx.sparkle(o), whee: (o) => sfx.sparkle(o), yay: (o) => sfx.sparkle(o), woohoo: (o) => sfx.sparkle(o) },   // Lucy: twirly chimes
    jingle: { hi: (o) => sfx.sleigh(o), whee: (o) => sfx.sleigh(o), yay: (o) => sfx.sleigh(o), woohoo: (o) => { sfx.sleigh(o); sfx.jingle(o); } },   // Sandy: sleigh bells
    elf: { hi: (o) => sfx.sleigh(o), giggle: (o) => sfx.sleigh(o), yay: (o) => sfx.jingle(o), woohoo: (o) => { sfx.sleigh(o); sfx.sparkle(o); } },     // Mia
  };

  const VEHICLE_SOUND = {
    kart:   { pitch: 1, chug: 1, bright: 1, loud: 1, tires: true },
    hotrod: { pitch: 0.72, chug: 0.6, bright: 0.85, loud: 1.5, tires: true },
    hover:  { pitch: 1.9, chug: 3, bright: 1.6, loud: 0.7, tires: false },
  };

  // ---------- one-shot effects ----------
  const sfx = {
    tap: () => tone('triangle', 880, 0.08, 0.3),
    bump: () => { tone('sine', [180, 50], 0.25, 0.7); hiss(0.15, 0.5, 900, 1.5); },
    lap: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, 0.18, 0.4, i * 0.09)),
    finish: () => {
      const notes = [523, 523, 523, 659, 784, 0, 659, 784, 1047];
      notes.forEach((f, i) => f && tone('square', f, i === notes.length - 1 ? 0.7 : 0.14, 0.2, i * 0.13));
      notes.forEach((f, i) => f && tone('triangle', f / 2, 0.14, 0.25, i * 0.13));
    },
    whoosh: () => hiss(0.45, 0.35, [600, 3000], 1.2),        // speeding up on GO
    skid: () => hiss(0.35, 0.3, [2600, 1500], 6),            // start of a hard turn
    // Harold's silly noises
    boing: (out = bus.fx) => { tone('sine', [220, 520], 0.12, 0.5, 0, out); tone('sine', [520, 180], 0.35, 0.45, 0.12, out); },
    honk: (out = bus.fx) => [0, 0.16].forEach((d) => { tone('square', [330, 300], 0.13, 0.22, d, out); tone('sawtooth', [440, 400], 0.13, 0.12, d, out); }),
    jingle: (out = bus.fx) => [1568, 1760, 2093, 1760, 2349].forEach((f, i) => { tone('triangle', f, 0.25, 0.12, i * 0.07, out); tone('sine', f * 2.01, 0.15, 0.05, i * 0.07, out); }),
    // Filomena's loud happy purr: a low rumble pulsing ~22 times a second
    purr: (out = bus.voice) => {
      if (!ctx) return;
      const t = ctx.currentTime, len = 1.4;
      const src = ctx.createBufferSource(); src.buffer = noise;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 3;
      const am = ctx.createGain(); am.gain.value = 0;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 22;
      const depth = ctx.createGain(); depth.gain.value = 0.9;
      lfo.connect(depth); depth.connect(am.gain);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(1.4, t + 0.15);
      env.gain.setValueAtTime(1.4, t + len - 0.3); env.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(f); f.connect(am); am.connect(env); env.connect(out);
      src.start(t, Math.random()); lfo.start(t); src.stop(t + len + 0.05); lfo.stop(t + len + 0.05);
    },
    // Lucy's twirl: a quick rising run of bright chimes
    sparkle: (out = bus.fx) => [1319, 1568, 1976, 2637, 3136, 3951].forEach((f, i) => { tone('triangle', f, 0.3, 0.1, i * 0.05, out); tone('sine', f * 2, 0.15, 0.03, i * 0.05, out); }),
    // sleigh bells: a shake of jingly little hits
    sleigh: (out = bus.fx) => {
      for (let i = 0; i < 8; i++) {
        const d = i * 0.065 + (i % 2) * 0.012;
        hiss(0.09, i % 4 === 0 ? 0.7 : 0.45, 6800 + (i % 3) * 900, 4, d, out);
        tone('triangle', 2600 + ((i * 5) % 7) * 180, 0.07, 0.05, d, out);
      }
    },
    bubbles: () => { for (let i = 0; i < 4; i++) tone('sine', [500 + i * 180, 1400 + i * 300], 0.09, 0.18, i * 0.07); },
  };

  // ---------- background music: original loops, one per world ----------
  let STEP = 60 / 128 / 2;                  // eighth notes (set per song)
  const N = (s) => 440 * Math.pow(2, (s - 69) / 12);
  // MIDI numbers, 0 = rest. Part A and part B, 32 steps (4 bars) each.
  const melody = [
    72, 0, 76, 79, 81, 0, 79, 76, 74, 0, 76, 74, 72, 0, 67, 0,
    72, 0, 76, 79, 84, 0, 83, 81, 79, 0, 76, 79, 81, 79, 76, 74,
    77, 0, 77, 76, 77, 79, 81, 0, 79, 0, 76, 0, 72, 74, 76, 0,
    77, 0, 81, 79, 77, 76, 74, 76, 79, 0, 0, 83, 84, 0, 0, 0,
  ];
  // One chord per bar (root MIDI note); major unless marked minor.
  const chords = [[48], [53], [55], [48], [48], [53], [55], [48], [53], [48], [57, 'm'], [55], [53], [48], [55], [55]];
  let step = 0, nextTime = 0;

  // "Coral Reef": slow, dreamy and bubbly. F major pentatonic, echoing melody.
  const reefMelody = [
    69, 0, 0, 72, 74, 0, 72, 0, 69, 0, 67, 0, 65, 0, 0, 0,
    67, 0, 69, 0, 72, 0, 0, 74, 77, 0, 74, 0, 72, 0, 0, 0,
    74, 0, 0, 77, 79, 0, 77, 0, 74, 0, 72, 0, 69, 0, 72, 0,
    74, 0, 72, 69, 67, 0, 0, 65, 67, 0, 0, 0, 0, 0, 0, 0,
  ];
  const reefChords = [[53], [50, 'm'], [46], [48], [53], [50, 'm'], [46], [48]];
  function reefStep(i, d) {
    const bar = Math.floor(i / 8) % 8, inBar = i % 8;
    const [root, kind] = reefChords[bar];
    const third = kind === 'm' ? 3 : 4;
    const m = bus.music;
    if (reefMelody[i]) {
      tone('sine', N(reefMelody[i]), STEP * 2.2, 0.12, d, m);
      tone('triangle', N(reefMelody[i] + 12), STEP * 0.8, 0.025, d, m);
      tone('sine', N(reefMelody[i]), STEP * 1.5, 0.04, d + STEP * 3, m);          // echo
    }
    if (inBar === 0) {                                                             // soft pad chord
      for (const n of [0, third, 7]) tone('sine', N(root + 12 + n), STEP * 7.5, 0.035, d, m);
    }
    if (inBar === 0 || inBar === 5) tone('sine', N(root - 12 + (inBar === 5 ? 7 : 0)), STEP * 2.5, 0.28, d, m);   // bass
    if (inBar === 0) tone('sine', [110, 40], 0.2, 0.35, d, m);                     // soft kick
    if (inBar === 3 || (inBar === 7 && bar % 2)) {                                 // bubble plinks
      const b = 900 + ((i * 37) % 5) * 160;
      tone('sine', [b, b * 1.9], 0.07, 0.06, d, m);
      tone('sine', [b * 1.3, b * 2.4], 0.06, 0.04, d + 0.06, m);
    }
    hiss(0.04, inBar % 2 ? 0.025 : 0.04, 6000, 1, d, m, 'highpass');             // shaker
  }

  // "Christmas Wonderland": a jolly original tune on bells and celesta, with sleigh bells.
  const snowMelody = [
    76, 0, 76, 79, 77, 76, 74, 0, 72, 74, 76, 79, 77, 0, 0, 0,
    74, 0, 74, 77, 76, 74, 72, 0, 71, 72, 74, 76, 72, 0, 0, 0,
    81, 0, 79, 77, 76, 0, 77, 79, 81, 0, 79, 77, 76, 0, 0, 0,
    77, 0, 76, 74, 72, 0, 74, 76, 77, 76, 74, 71, 72, 0, 0, 0,
  ];
  const snowChords = [[48], [43], [50, 'm'], [43], [53], [48], [55], [48]];
  function snowStep(i, d) {
    const bar = Math.floor(i / 8) % 8, inBar = i % 8;
    const [root, kind] = snowChords[bar];
    const third = kind === 'm' ? 3 : 4;
    const m = bus.music;
    if (snowMelody[i]) {
      tone('sine', N(snowMelody[i] + 12), STEP * 1.6, 0.06, d, m);          // celesta / bells
      tone('triangle', N(snowMelody[i]), STEP * 0.9, 0.08, d, m);
      tone('sine', N(snowMelody[i] + 24), STEP * 0.5, 0.015, d, m);         // shimmer
    }
    if (inBar % 2 === 0) {                                                  // oom-pah bass and chords
      const bass = inBar % 4 === 0 ? root : root + 7;
      tone('triangle', N(bass - 12 + (bass > 50 ? -12 : 0)), STEP * 1.4, 0.24, d, m);
    } else {
      for (const n of [0, third, 7]) tone('sine', N(root + 12 + n), STEP * 0.7, 0.03, d, m);
    }
    hiss(0.07, inBar % 2 ? 0.05 : 0.09, 7200, 3, d, m);                     // sleigh bells on every beat
    if (inBar % 4 === 0) tone('sine', [140, 50], 0.14, 0.35, d, m);         // soft kick
  }

  const SONGS = {
    sunny: { bpm: 128, length: 64, step: (i, d) => sunnyStep(i, d) },
    reef: { bpm: 96, length: 64, step: reefStep },
    snow: { bpm: 136, length: 64, step: snowStep },
  };

  function sunnyStep(i, d) {
    const bar = Math.floor(i / 8) % 16, inBar = i % 8;
    const [root, kind] = chords[bar];
    const third = kind === 'm' ? 3 : 4;
    const m = bus.music;
    if (melody[i]) {
      tone('square', N(melody[i]), STEP * 0.85, 0.07, d, m);
      tone('triangle', N(melody[i] + 12), STEP * 0.6, 0.03, d, m);      // sparkle an octave up
    }
    // bass: root / fifth bounce
    tone('triangle', N(inBar % 4 === 2 ? root + 7 : root), STEP * 0.9, 0.22, d, m);
    // arpeggio pad
    const arp = [0, third, 7, 12][inBar % 4];
    tone('sine', N(root + 12 + arp), STEP * 1.2, 0.05, d, m);
    // drums
    if (inBar % 4 === 0) tone('sine', [150, 45], 0.14, 0.5, d, m);       // kick
    if (inBar % 4 === 2) hiss(0.12, 0.22, 1800, 0.8, d, m);             // snare
    hiss(0.03, inBar % 2 ? 0.05 : 0.08, 8000, 1, d, m, 'highpass');     // hi-hat
  }

  function startMusic() {
    if (!ctx || musicTimer) return;
    const S = SONGS[song] || SONGS.sunny;
    STEP = 60 / S.bpm / 2;
    step = 0; nextTime = ctx.currentTime + 0.1;
    musicTimer = setInterval(() => {
      while (nextTime < ctx.currentTime + 0.2) {
        S.step(step % S.length, nextTime - ctx.currentTime);
        step++; nextTime += STEP;
      }
    }, 50);
  }
  function stopMusic() { clearInterval(musicTimer); musicTimer = null; }

  return {
    unlock() { init(); if (ctx && ctx.state !== 'running') ctx.resume(); },
    raceStart() { this.unlock(); startLoops(); startMusic(); },
    raceStop() { stopLoops(); stopMusic(); },
    quiet() {
      if (!loops) return;
      const t = ctx.currentTime;
      for (const g of [loops.engine.gain, loops.roll.gain, loops.squeal.gain, loops.grass.gain]) g.gain.setTargetAtTime(0, t, 0.3);
      stopMusic();
    },
    // Which music + engine sound to use for the next race.
    setRace({ theme, vehicle: v }) { song = SONGS[theme] ? theme : 'sunny'; vehicle = v || 'kart'; },
    updateKart,
    applySettings,
    say,
    ...Object.fromEntries(Object.entries(sfx).map(([k, f]) => [k, () => ctx && f()])),
  };
}
