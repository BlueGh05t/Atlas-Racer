// Wires menu, game loop, controls and renderer together.

import { TRACK_LIST, trackDef, buildTrack, gridSlot } from './game/track.js';
import { VEHICLES } from './game/vehicles.js';
import { createKart, stepKart, bumpKart, DIFFICULTY } from './game/physics.js';
import { CHARACTERS, characterById } from './game/characters.js';
import { createMinimap } from './render/minimap.js';
import { createSound } from './audio/sound.js';
import { createControls } from './input/controls.js';
import { createOnline, createRemoteKart } from './net/online.js';

const $ = (s) => document.querySelector(s);

// ---------- saved settings (best effort; works without storage) ----------
const settings = { character: 'sora', difficulty: 'easy', vehicle: 'kart', track: 'sunnyLoop', autoGas: true, sound: true, music: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem('atlas-settings') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('atlas-settings', JSON.stringify(settings)); } catch {} };

// ---------- menu ----------
// Online lobby state (filled in by server messages; empty when playing alone).
const lobby = { code: null, you: 0, players: [], track: null };
const charGrid = $('#characters');
let portraits = {}, vehiclePics = {}, drawVehicles = null;

// A little top-down picture of a track in its own colours (for the pickers).
const trackPics = {};
function trackPic(def) {
  if (trackPics[def.id]) return trackPics[def.id];
  const t = buildTrack(def), C = def.colors;
  const cv = document.createElement('canvas'); cv.width = 176; cv.height = 132;
  const g = cv.getContext('2d');
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of t.center) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const pad = t.halfWidth + 60, s = Math.min(176 / (maxX - minX + pad * 2), 132 / (maxY - minY + pad * 2));
  const X = (x) => 88 + (x - (minX + maxX) / 2) * s, Y = (y) => 66 + (y - (minY + maxY) / 2) * s;
  g.fillStyle = C.ground; g.beginPath(); g.roundRect?.(0, 0, 176, 132, 18); g.fill();
  g.beginPath(); t.center.forEach((p, i) => (i ? g.lineTo(X(p.x), Y(p.y)) : g.moveTo(X(p.x), Y(p.y)))); g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = C.curbA; g.lineWidth = t.width * s + 6; g.stroke();
  g.strokeStyle = C.road; g.lineWidth = t.width * s; g.stroke();
  g.font = '30px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(def.icon, X((minX + maxX) / 2), Y((minY + maxY) / 2));
  return (trackPics[def.id] = cv.toDataURL());
}

// Builds a row of picture cards. items: [{id, name, pic, blurb}]
function cardRow(el, items, selected, onPick, { disabled = false } = {}) {
  el.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button');
    b.className = 'card' + (it.id === selected ? ' selected' : '');
    b.disabled = disabled;
    b.innerHTML = `<span class="pic">${it.pic ? `<img src="${it.pic}" alt="">` : it.icon}</span>` +
      `<span class="name">${it.name}</span>${it.blurb ? `<span class="blurb">${it.blurb}</span>` : ''}`;
    b.onclick = () => onPick(it.id);
    el.appendChild(b);
  }
}
const trackItems = () => TRACK_LIST.map((d) => ({ id: d.id, name: d.name, icon: d.icon, pic: trackPic(d) }));
function renderMenu() {
  charGrid.innerHTML = '';
  for (const c of CHARACTERS) {
    const b = document.createElement('button');
    b.className = 'char' + (c.id === settings.character ? ' selected' : '');
    b.style.setProperty('--kart', c.color);
    const face = portraits[c.id] ? `<img src="${portraits[c.id]}" alt="">` : c.icon;
    b.innerHTML = `<span class="icon">${face}</span><span class="name">${c.name}</span><span class="blurb">${c.blurb}</span>` +
      (c.drawing ? `<img class="drawing" src="${c.drawing}" alt="Original drawing of ${c.name}">` : '');
    b.onclick = () => {
      settings.character = c.id; save();
      if (drawVehicles) vehiclePics = drawVehicles(VEHICLES, c);   // show them driving each vehicle
      renderMenu(); sound.unlock(); sound.say(c, 'hi');
    };
    charGrid.appendChild(b);
  }
  const me = characterById(settings.character);
  $('#char-blurb').innerHTML = `<b>${me.name}</b> · ${me.blurb}`;
  cardRow($('#vehicles'), VEHICLES.map((v) => ({ ...v, pic: vehiclePics[v.id] })), settings.vehicle, (id) => {
    settings.vehicle = id; save(); renderMenu(); sound.unlock(); sound.tap();
  });
  cardRow($('#tracks'), trackItems(), settings.track, (id) => {
    settings.track = id; save(); renderMenu(); sound.unlock(); sound.tap();
  });
  if (lobby.players.length) renderLobby();
  for (const b of document.querySelectorAll('#difficulty button')) {
    b.classList.toggle('selected', b.dataset.value === settings.difficulty);
    b.onclick = () => { settings.difficulty = b.dataset.value; save(); renderMenu(); };
  }
  $('#autogas').checked = settings.autoGas;
}
$('#autogas').onchange = (e) => { settings.autoGas = e.target.checked; save(); };
renderMenu();

// ---------- renderer: 3D by default, 2D with ?view=2d or if 3D fails ----------
const want2D = new URLSearchParams(location.search).get('view') === '2d';
let renderer;
async function loadRenderer() {
  if (!want2D) {
    try {
      const [{ createRenderer }, { renderPortraits, renderVehiclePortraits }] = await Promise.all([
        import('./render/render3d.js'), import('./render/figures.js'),
      ]);
      renderer = createRenderer($('#game'));
      portraits = renderPortraits(CHARACTERS);
      drawVehicles = renderVehiclePortraits;
      vehiclePics = drawVehicles(VEHICLES, characterById(settings.character));
      renderMenu();
      return;
    } catch (err) {
      console.warn('3D view unavailable, using 2D', err);
    }
  }
  const { createRenderer } = await import('./render/render2d.js');
  renderer = createRenderer($('#game'));
}
const rendererReady = loadRenderer();

// ---------- game ----------
const builtTracks = {};
const getTrack = (id) => builtTracks[trackDef(id).id] || (builtTracks[trackDef(id).id] = buildTrack(trackDef(id)));
const minimap = createMinimap($('#minimap'));
const sound = createSound(settings);

function paintSoundButtons() {
  $('#mute').textContent = settings.sound ? '🔊' : '🔇';
  $('#music').classList.toggle('off', !settings.music);
}
$('#mute').onclick = () => { settings.sound = !settings.sound; save(); sound.applySettings(); paintSoundButtons(); };
$('#music').onclick = () => { settings.music = !settings.music; save(); sound.applySettings(); paintSoundButtons(); };
paintSoundButtons();
const controls = createControls($('#controls'));
let race = null;
const INTRO_TOTAL = 6;          // seconds from the start of the flyover to GO
const INTRO_FLY = INTRO_TOTAL - 0.6;   // camera lands behind you just before GO

// Solo: a tap during the flyover skips straight to 3-2-1.
window.addEventListener('pointerdown', (e) => {
  if (!race?.solo || race.intro >= 1 || e.target.closest('#pause')) return;
  race.intro = 1;
  race.goAt = Math.min(race.goAt, performance.now() + 3000);
  endIntro();
}, true);
function endIntro() {
  document.body.classList.remove('intro');
  $('#skip').hidden = true;
}

// opts.slot: grid position. opts.rival: the other player (online only). opts.track: track id.
function startRace(opts = {}) {
  const track = getTrack(opts.track || settings.track);
  const g = gridSlot(track, opts.slot || 0);
  race = {
    track,
    karts: [createKart({ id: 'me', character: settings.character, difficulty: settings.difficulty, vehicle: settings.vehicle, ...g })],
    focusId: 'me',
    time: 0,
    done: false,
    // Every race opens with a camera flyover, then 3-2-1-GO. Online, both devices get
    // the start message together, so they say GO together too.
    countdown: INTRO_TOTAL,
    startAt: performance.now(),
    goAt: performance.now() + INTRO_TOTAL * 1000,
    intro: 0,
    solo: !opts.rival,
    steps: 0,
    remote: null,
  };
  if (opts.rival) {
    race.remote = createRemoteKart('them', opts.rival.character, opts.rival.difficulty, opts.rival.vehicle);
    Object.assign(race.remote.kart, gridSlot(track, opts.slot === 0 ? 1 : 0));
    race.remote.name = characterById(opts.rival.character).name;
    race.karts.push(race.remote.kart);
  }
  $('#finish-other').hidden = true;
  $('#online').hidden = true;
  $('#countdown').hidden = true;
  controls.setAutoGas(settings.autoGas);
  controls.reset();
  sound.setRace({ theme: track.theme, vehicle: settings.vehicle });
  sound.raceStart();
  race.nextBubbles = 2;
  sound.say(characterById(settings.character), 'hi');
  document.body.classList.add('intro');
  $('#skip').hidden = !race.solo;
  $('#menu').hidden = true;
  document.body.classList.remove('in-menu');
  $('#finish').hidden = true;
  $('#hud').hidden = false;
  $('#controls').hidden = false;
}

function showMenu() {
  race = null;
  document.body.classList.remove('intro');
  $('#skip').hidden = true;
  sound.raceStop();
  $('#countdown').hidden = true;
  if (lobby.players.length) { showLobby(); return; }   // online: back to the race lobby
  $('#menu').hidden = false;
  document.body.classList.add('in-menu');
  $('#finish').hidden = true;
  $('#hud').hidden = true;
  $('#controls').hidden = true;
}

// unlock() must run directly inside the tap for iOS to allow sound.
$('#start').onclick = () => { sound.unlock(); rendererReady.then(() => startRace()); };
$('#pause').onclick = showMenu;
$('#again').onclick = () => (lobby.players.length ? showMenu() : startRace({ track: race?.track.id }));
$('#tomenu').onclick = showMenu;

const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

// Fixed-timestep loop: physics at 60 Hz regardless of screen refresh rate.
const STEP = 1 / 60;
let acc = 0, last = performance.now();
function frame(now) {
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;
  if (race) {
    while (acc >= STEP) {
      acc -= STEP;
      const me = race.karts[0];
      if (race.countdown > 0) tickCountdown();
      const input = race.done ? { steer: 0, gas: 0, brake: 1 }
        : race.countdown > 0 ? { steer: 0, gas: 0, brake: 0 } : controls.read();
      const lapBefore = me.lap, wallBefore = me.hitWall > 0, grassBefore = me.onGrass;
      const track = race.track;
      stepKart(me, input, track, STEP);
      if (race.remote?.kart.ready) {
        const touching = bumpKart(me, race.remote.kart, STEP);
        if (touching && !race.touching && Math.abs(me.speed) > 60) { sound.bump(); sound.say(characterById(me.character), 'oof', { cooldown: 4 }); }
        race.touching = touching;
      }
      // ----- sound + voice reactions -----
      const who = characterById(me.character);
      const fast = me.speed / DIFFICULTY.normal.maxSpeed;
      if (me.hitWall > 0 && !wallBefore) { sound.bump(); sound.say(who, 'oof', { cooldown: 2.5 }); }
      else if (me.onGrass && !grassBefore && fast > 0.4) sound.say(who, 'uhoh', { cooldown: 7 });
      if (input.gas >= 1 && (race.throttle || 0) < 1) { sound.whoosh(); sound.say(who, 'whee', { cooldown: 6 }); }
      if (input.steer && !race.steer && fast > 0.6 && !me.onGrass) sound.skid();
      race.throttle = input.gas;
      race.steer = input.steer;
      if (me.lap > lapBefore && me.lap < track.laps) { sound.lap(); sound.say(who, 'yay'); }
      // Harold and Mia giggle and Filomena purrs every now and then while driving along.
      const chatter = { tree: 'giggle', catgirl: 'purr', elf: 'giggle' }[who.voice];
      if (chatter && !race.done && race.countdown <= 0 && fast > 0.3 && (race.nextChatter = (race.nextChatter ?? 4) - STEP) <= 0) {
        sound.say(who, chatter); race.nextChatter = 9 + Math.random() * 7;
      }
      // Underwater: a little burble of bubbles now and then.
      if (track.theme === 'reef' && !race.done && (race.nextBubbles -= STEP) <= 0) { sound.bubbles(); race.nextBubbles = 5 + Math.random() * 6; }
      if (!race.done && race.countdown <= 0) race.time += STEP;
      if (!race.done && me.lap >= track.laps) {
        race.done = true;
        $('#finish-time').textContent = fmt(race.time);
        $('#finish').hidden = false;
        sound.quiet();
        sound.finish();
        sound.say(characterById(me.character), 'woohoo');
      }
      // Tell the other player where we are, 20 times a second.
      if (race.remote && race.steps++ % 3 === 0) {
        net.state({ x: +me.x.toFixed(1), y: +me.y.toFixed(1), a: +me.angle.toFixed(3), m: +me.moveAngle.toFixed(3), sl: +(me.slip || 0).toFixed(2), v: Math.round(me.speed),
          lap: me.lap, st: input.steer, g: me.onGrass ? 1 : 0, done: race.done ? 1 : 0, time: +race.time.toFixed(2) });
      }
    }
    if (!race) { requestAnimationFrame(frame); return; }   // left the race from a network message
    const me = race.karts[0];
    if (race.remote) {
      race.remote.update();
      const r = race.remote.kart;
      if (race.done && r.finishTime != null && $('#finish-other').hidden) {
        $('#finish-other').textContent = `${race.remote.name}: ${fmt(r.finishTime)}`;
        $('#finish-other').hidden = false;
      }
    }
    if (race.intro < 1) {
      race.intro = Math.min(1, (now - race.startAt) / 1000 / INTRO_FLY);
      if (race.countdown <= 3) endIntro();   // controls back in time for 3-2-1
    }
    sound.updateKart(me.speed / DIFFICULTY.normal.maxSpeed, me.onGrass, race.throttle, race.steer);
    $('#lap').textContent = `Lap ${Math.min(me.lap + 1, race.track.laps)}/${race.track.laps}`;
    $('#time').textContent = fmt(race.time);
    renderer.draw(race);
    minimap.draw(race);
  } else {
    acc = 0;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// iOS: stop pinch-zoom and double-tap zoom from hijacking the game.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

// ---------- countdown (after the intro flyover) ----------
function tickCountdown() {
  // Counted on the real clock (not physics steps), so a slow device still says GO on time.
  const before = Math.ceil(race.countdown);
  race.countdown = Math.max(0, (race.goAt - performance.now()) / 1000);
  const after = Math.ceil(race.countdown);
  const el = $('#countdown');
  if (race.countdown <= 0) {
    el.textContent = 'GO!';
    sound.lap();
    sound.say(characterById(settings.character), 'go');
    setTimeout(() => { if (!race || race.countdown <= 0) el.hidden = true; }, 700);
  } else {
    if (after > 3) return;   // still flying round the racers
    if (after !== before || el.hidden) { el.textContent = after; sound.tap(); }
    el.hidden = false;
  }
}

// ---------- online ----------
const net = createOnline({
  lobby(msg) {
    lobby.code = msg.code; lobby.you = msg.you; lobby.players = msg.players; lobby.track = trackDef(msg.track).id;
    $('#online-msg').hidden = true;
    if (!race) showLobby();
    else renderLobby();
  },
  start(msg) {
    const rival = lobby.players[1 - msg.slot];
    if (!rival) return;
    sound.unlock();
    rendererReady.then(() => startRace({ slot: msg.slot, rival, track: msg.track }));
  },
  s(msg) { race?.remote?.push(msg); },
  left() {
    const gone = race?.remote?.name || 'Your friend';
    if (race?.remote) {
      race.karts = race.karts.filter((k) => k !== race.remote.kart);
      race.remote = null;
    }
    toast(`${gone} left the race`);
  },
  error(msg) { onlineMessage(msg.msg); },
  closed() {
    const wasOnline = lobby.players.length > 0;
    lobby.code = null; lobby.players = [];
    if (race?.remote) { race.karts = race.karts.filter((k) => k !== race.remote.kart); race.remote = null; }
    if (race) toast('Lost the connection 😢');
    else if (!$('#online').hidden) { showOnlineChoose(); onlineMessage(wasOnline ? 'Lost the connection. Try again!' : 'Could not reach the game server. Try again in a moment!'); }
  },
});

const me = () => ({ character: settings.character, difficulty: settings.difficulty, vehicle: settings.vehicle, name: characterById(settings.character).name });

function onlineMessage(text) { const m = $('#online-msg'); m.textContent = text; m.hidden = false; }
let toastTimer;
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}

function showOnlineScreen() {
  $('#menu').hidden = true; $('#finish').hidden = true; $('#hud').hidden = true; $('#controls').hidden = true;
  document.body.classList.add('in-menu');
  $('#online').hidden = false;
}
function showOnlineChoose() {
  showOnlineScreen();
  $('#online-choose').hidden = false; $('#lobby').hidden = true;
}
function showLobby() {
  showOnlineScreen();
  $('#online-choose').hidden = true; $('#lobby').hidden = false;
  renderLobby();
}
function renderLobby() {
  $('#room-code').textContent = lobby.code || '----';
  $('#share').hidden = !navigator.share;
  const box = $('#lobby-players');
  box.innerHTML = '';
  for (let i = 0; i < 2; i++) {
    const p = lobby.players[i];
    const div = document.createElement('div');
    if (!p) {
      div.className = 'lobby-player empty';
      div.innerHTML = '<span class="icon">?</span><span>Waiting…</span>';
    } else {
      const c = characterById(p.character);
      div.className = 'lobby-player';
      div.style.setProperty('--kart', c.color);
      const face = portraits[c.id] ? `<img src="${portraits[c.id]}" alt="">` : c.icon;
      const v = VEHICLES.find((x) => x.id === p.vehicle) || VEHICLES[0];
      div.innerHTML = `<span class="icon">${face}</span><span>${c.name}${i === lobby.you ? ' (you)' : ''}</span>` +
        `<small>${v.icon} ${v.name} · ${DIFFICULTY[p.difficulty]?.label || ''}${i === 0 ? ' · host' : ''}</small>`;
    }
    box.appendChild(div);
  }
  const host = lobby.you === 0, full = lobby.players.length >= 2;
  // The host picks the track; the guest sees the choice.
  cardRow($('#lobby-tracks'), trackItems(), lobby.track, (id) => {
    if (!host) return;
    settings.track = id; save(); lobby.track = id; renderLobby(); sound.tap(); net.track(id);
  }, { disabled: !host });
  $('#lobby-start').hidden = !(host && full);
  $('#lobby-wait').textContent = !full ? 'Tell your friend the code, then wait for them to join…'
    : host ? '' : `Waiting for ${characterById(lobby.players[0].character).name} to start…`;
}

function leaveOnline() {
  net.leave();
  lobby.code = null; lobby.players = [];
}

$('#go-online').onclick = () => { sound.unlock(); $('#online-msg').hidden = true; showOnlineChoose(); };
$('#create').onclick = () => { sound.unlock(); $('#online-msg').hidden = true; net.create(me(), settings.track); };
function joinFromInput() {
  sound.unlock();
  const code = $('#code').value.toUpperCase().replace(/[^A-Z]/g, '');
  if (code.length !== 4) { onlineMessage('The code has 4 letters.'); return; }
  $('#online-msg').hidden = true;
  $('#code').blur();
  net.join(code, me());
}
$('#join').onclick = joinFromInput;
$('#code').onkeydown = (e) => { if (e.key === 'Enter') joinFromInput(); };
$('#code').oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); };
$('#lobby-start').onclick = () => { sound.unlock(); net.start(); };
$('#online-back').onclick = () => {
  if (!$('#lobby').hidden) { leaveOnline(); showOnlineChoose(); return; }
  $('#online').hidden = true; $('#menu').hidden = false;
};
$('#share').onclick = () => {
  navigator.share?.({ title: 'Atlas Racer', text: `Race me in Atlas Racer! Code: ${lobby.code}`, url: `${location.origin}/?room=${lobby.code}` }).catch(() => {});
};
// A shared link (…/?room=ABCD) opens straight to the join box.
const linkCode = new URLSearchParams(location.search).get('room');
if (linkCode) { $('#code').value = linkCode.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); showOnlineChoose(); }

// For debugging in the browser console.
window.__atlas = { get race() { return race; }, lobby, sound, DIFFICULTY };
