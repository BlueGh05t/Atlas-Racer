// Wires menu, game loop, controls and renderer together.

import { TRACKS, buildTrack, gridSlot } from './game/track.js';
import { createKart, stepKart, bumpKart, DIFFICULTY } from './game/physics.js';
import { CHARACTERS, characterById } from './game/characters.js';
import { createMinimap } from './render/minimap.js';
import { createSound } from './audio/sound.js';
import { createControls } from './input/controls.js';
import { createOnline, createRemoteKart } from './net/online.js';

const $ = (s) => document.querySelector(s);

// ---------- saved settings (best effort; works without storage) ----------
const settings = { character: 'sora', difficulty: 'easy', autoGas: true, sound: true, music: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem('atlas-settings') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('atlas-settings', JSON.stringify(settings)); } catch {} };

// ---------- menu ----------
// Online lobby state (filled in by server messages; empty when playing alone).
const lobby = { code: null, you: 0, players: [] };
const charGrid = $('#characters');
let portraits = {};
function renderMenu() {
  charGrid.innerHTML = '';
  for (const c of CHARACTERS) {
    const b = document.createElement('button');
    b.className = 'char' + (c.id === settings.character ? ' selected' : '');
    b.style.setProperty('--kart', c.color);
    const face = portraits[c.id] ? `<img src="${portraits[c.id]}" alt="">` : c.icon;
    b.innerHTML = `<span class="icon">${face}</span><span class="name">${c.name}</span><span class="blurb">${c.blurb}</span>`;
    b.onclick = () => { settings.character = c.id; save(); renderMenu(); sound.unlock(); sound.say(c, 'hi'); };
    charGrid.appendChild(b);
  }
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
      const [{ createRenderer }, { renderPortraits }] = await Promise.all([
        import('./render/render3d.js'), import('./render/figures.js'),
      ]);
      renderer = createRenderer($('#game'));
      portraits = renderPortraits(CHARACTERS);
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
const track = buildTrack(TRACKS.sunnyLoop);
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

// opts.slot: grid position. opts.rival: the other player (online only).
function startRace(opts = {}) {
  const g = gridSlot(track, opts.slot || 0);
  race = {
    track,
    karts: [createKart({ id: 'me', character: settings.character, difficulty: settings.difficulty, ...g })],
    focusId: 'me',
    time: 0,
    done: false,
    countdown: opts.rival ? 3 : 0,   // online races start together after 3-2-1
    steps: 0,
    remote: null,
  };
  if (opts.rival) {
    race.remote = createRemoteKart('them', opts.rival.character, opts.rival.difficulty);
    Object.assign(race.remote.kart, gridSlot(track, opts.slot === 0 ? 1 : 0));
    race.remote.name = characterById(opts.rival.character).name;
    race.karts.push(race.remote.kart);
  }
  $('#finish-other').hidden = true;
  $('#online').hidden = true;
  $('#countdown').hidden = true;
  controls.setAutoGas(settings.autoGas);
  controls.reset();
  sound.raceStart();
  if (!race.countdown) sound.say(characterById(settings.character), 'go');
  $('#menu').hidden = true;
  document.body.classList.remove('in-menu');
  $('#finish').hidden = true;
  $('#hud').hidden = false;
  $('#controls').hidden = false;
}

function showMenu() {
  race = null;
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
$('#start').onclick = () => { sound.unlock(); rendererReady.then(startRace); };
$('#pause').onclick = showMenu;
$('#again').onclick = () => (lobby.players.length ? showMenu() : startRace());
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
        net.state({ x: +me.x.toFixed(1), y: +me.y.toFixed(1), a: +me.angle.toFixed(3), v: Math.round(me.speed),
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
    sound.updateKart(me.speed / DIFFICULTY.normal.maxSpeed, me.onGrass, race.throttle, race.steer);
    $('#lap').textContent = `Lap ${Math.min(me.lap + 1, track.laps)}/${track.laps}`;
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

// ---------- countdown (online races) ----------
function tickCountdown() {
  const before = Math.ceil(race.countdown);
  race.countdown -= STEP;
  const after = Math.ceil(race.countdown);
  const el = $('#countdown');
  if (race.countdown <= 0) {
    el.textContent = 'GO!';
    sound.lap();
    sound.say(characterById(settings.character), 'go');
    setTimeout(() => { if (!race || race.countdown <= 0) el.hidden = true; }, 700);
  } else {
    if (after !== before || el.hidden) { el.textContent = after; sound.tap(); }
    el.hidden = false;
  }
}

// ---------- online ----------
const net = createOnline({
  lobby(msg) {
    lobby.code = msg.code; lobby.you = msg.you; lobby.players = msg.players;
    $('#online-msg').hidden = true;
    if (!race) showLobby();
    else renderLobby();
  },
  start(msg) {
    const rival = lobby.players[1 - msg.slot];
    if (!rival) return;
    sound.unlock();
    rendererReady.then(() => startRace({ slot: msg.slot, rival }));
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

const me = () => ({ character: settings.character, difficulty: settings.difficulty, name: characterById(settings.character).name });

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
      div.innerHTML = `<span class="icon">${face}</span><span>${c.name}${i === lobby.you ? ' (you)' : ''}</span>` +
        `<small>${DIFFICULTY[p.difficulty]?.label || ''}${i === 0 ? ' · host' : ''}</small>`;
    }
    box.appendChild(div);
  }
  const host = lobby.you === 0, full = lobby.players.length >= 2;
  $('#lobby-start').hidden = !(host && full);
  $('#lobby-wait').textContent = !full ? 'Tell your friend the code, then wait for them to join…'
    : host ? '' : `Waiting for ${characterById(lobby.players[0].character).name} to start…`;
}

function leaveOnline() {
  net.leave();
  lobby.code = null; lobby.players = [];
}

$('#go-online').onclick = () => { sound.unlock(); $('#online-msg').hidden = true; showOnlineChoose(); };
$('#create').onclick = () => { sound.unlock(); $('#online-msg').hidden = true; net.create(me()); };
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
window.__atlas = { get race() { return race; }, lobby, DIFFICULTY };
