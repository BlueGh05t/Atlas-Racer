// Wires menu, game loop, controls and renderer together.

import { TRACKS, buildTrack, gridSlot } from './game/track.js';
import { createKart, stepKart, DIFFICULTY } from './game/physics.js';
import { CHARACTERS } from './game/characters.js';
import { createRenderer } from './render/render2d.js';
import { createControls } from './input/controls.js';

const $ = (s) => document.querySelector(s);

// ---------- saved settings (best effort; works without storage) ----------
const settings = { character: 'sora', difficulty: 'easy', autoGas: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem('atlas-settings') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('atlas-settings', JSON.stringify(settings)); } catch {} };

// ---------- menu ----------
const charGrid = $('#characters');
function renderMenu() {
  charGrid.innerHTML = '';
  for (const c of CHARACTERS) {
    const b = document.createElement('button');
    b.className = 'char' + (c.id === settings.character ? ' selected' : '');
    b.style.setProperty('--kart', c.color);
    b.innerHTML = `<span class="icon">${c.icon}</span><span class="name">${c.name}</span><span class="blurb">${c.blurb}</span>`;
    b.onclick = () => { settings.character = c.id; save(); renderMenu(); };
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

// ---------- game ----------
const track = buildTrack(TRACKS.sunnyLoop);
const renderer = createRenderer($('#game'));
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
  document.body.classList.toggle('autogas', settings.autoGas);
  $('#menu').hidden = true;
  document.body.classList.remove('in-menu');
  $('#finish').hidden = true;
  $('#hud').hidden = false;
  $('#controls').hidden = false;
}

function showMenu() {
  race = null;
  $('#menu').hidden = false;
  document.body.classList.add('in-menu');
  $('#finish').hidden = true;
  $('#hud').hidden = true;
  $('#controls').hidden = true;
}

$('#start').onclick = startRace;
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
      stepKart(me, input, track, STEP);
      if (!race.done) race.time += STEP;
      if (!race.done && me.lap >= track.laps) {
        race.done = true;
        $('#finish-time').textContent = fmt(race.time);
        $('#finish').hidden = false;
      }
    }
    const me = race.karts[0];
    $('#lap').textContent = `Lap ${Math.min(me.lap + 1, track.laps)}/${track.laps}`;
    $('#time').textContent = fmt(race.time);
    renderer.draw(race);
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
