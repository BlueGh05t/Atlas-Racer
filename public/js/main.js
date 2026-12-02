// Wires menu, game loop, controls and renderer together.

import { TRACKS, buildTrack, gridSlot } from './game/track.js';
import { createKart, stepKart, DIFFICULTY } from './game/physics.js';
import { CHARACTERS, characterById } from './game/characters.js';
import { createMinimap } from './render/minimap.js';
import { createSound } from './audio/sound.js';
import { createControls } from './input/controls.js';

const $ = (s) => document.querySelector(s);

// ---------- saved settings (best effort; works without storage) ----------
const settings = { character: 'sora', difficulty: 'easy', autoGas: true, sound: true, music: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem('atlas-settings') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('atlas-settings', JSON.stringify(settings)); } catch {} };

// ---------- menu ----------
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

function startRace() {
  const g = gridSlot(track, 0);
  race = {
    track,
    karts: [createKart({ id: 'me', character: settings.character, difficulty: settings.difficulty, ...g })],
    focusId: 'me',
    time: 0,
    done: false,
  };
  controls.setAutoGas(settings.autoGas);
  controls.reset();
  sound.raceStart();
  sound.say(characterById(settings.character), 'go');
  $('#menu').hidden = true;
  document.body.classList.remove('in-menu');
  $('#finish').hidden = true;
  $('#hud').hidden = false;
  $('#controls').hidden = false;
}

function showMenu() {
  race = null;
  sound.raceStop();
  $('#menu').hidden = false;
  document.body.classList.add('in-menu');
  $('#finish').hidden = true;
  $('#hud').hidden = true;
  $('#controls').hidden = true;
}

// unlock() must run directly inside the tap for iOS to allow sound.
$('#start').onclick = () => { sound.unlock(); rendererReady.then(startRace); };
$('#pause').onclick = showMenu;
$('#again').onclick = startRace;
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
      const input = race.done ? { steer: 0, gas: 0, brake: 1 } : controls.read();
      const lapBefore = me.lap, wallBefore = me.hitWall > 0, grassBefore = me.onGrass;
      stepKart(me, input, track, STEP);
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
      if (!race.done) race.time += STEP;
      if (!race.done && me.lap >= track.laps) {
        race.done = true;
        $('#finish-time').textContent = fmt(race.time);
        $('#finish').hidden = false;
        sound.quiet();
        sound.finish();
        sound.say(characterById(me.character), 'woohoo');
      }
    }
    const me = race.karts[0];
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

// For debugging in the browser console.
window.__atlas = { get race() { return race; }, DIFFICULTY };
