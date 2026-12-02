import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, buildTrack, gridSlot, locate } from '../public/js/game/track.js';
import { createKart, stepKart } from '../public/js/game/physics.js';

const track = buildTrack(TRACKS.sunnyLoop);
const DT = 1 / 60;

// Simple autopilot: steer toward a point ahead on the centerline.
function autopilot(k) {
  const w = locate(track, k.x, k.y);
  const want = Math.atan2(w.py + w.ty * 250 - k.y, w.px + w.tx * 250 - k.x);
  const diff = Math.atan2(Math.sin(want - k.angle), Math.cos(want - k.angle));
  return { steer: Math.max(-1, Math.min(1, diff * 3)), gas: 1, brake: 0 };
}

for (const difficulty of ['easy', 'normal', 'hard']) {
  test(`autopilot finishes 3 laps on ${difficulty}`, () => {
    const k = createKart({ id: 't', character: 'sora', difficulty, ...gridSlot(track, 0) });
    let t = 0;
    while (k.lap < 3 && t < 300) { stepKart(k, autopilot(k), track, DT); t += DT; }
    assert.equal(k.lap, 3);
    console.log(`  ${difficulty}: 3 laps in ${t.toFixed(1)}s`);
  });
}

test('holding gas with no steering never leaves the walls', () => {
  const k = createKart({ id: 't', character: 'sora', difficulty: 'hard', ...gridSlot(track, 0) });
  for (let i = 0; i < 60 * 60; i++) {
    stepKart(k, { steer: 0, gas: 1, brake: 0 }, track, DT);
    const w = locate(track, k.x, k.y);
    assert.ok(Math.abs(w.offset) <= track.halfWidth + track.shoulder + 1, `escaped at frame ${i}`);
  }
});

test('easy mode: just holding gas still makes progress around the track', () => {
  const k = createKart({ id: 't', character: 'sora', difficulty: 'easy', ...gridSlot(track, 0) });
  for (let i = 0; i < 60 * 90; i++) stepKart(k, { steer: 0, gas: 1, brake: 0 }, track, DT);
  console.log(`  easy no-steer: lap ${k.lap}, progress ${Math.round(k.progress)}/${Math.round(track.length)}`);
  assert.ok(k.lap >= 1, 'steering assist should carry an idle player around');
});

test('driving backwards over the line does not count a lap', () => {
  const g = gridSlot(track, 0);
  const k = createKart({ id: 't', character: 'sora', difficulty: 'easy', ...g, angle: g.angle + Math.PI });
  for (let i = 0; i < 60 * 20; i++) stepKart(k, { steer: 0, gas: 1, brake: 0 }, track, DT);
  assert.equal(k.lap, 0);
});

test('STOP brings the kart to a halt without instantly reversing', () => {
  const k = createKart({ id: 't', character: 'sora', difficulty: 'easy', ...gridSlot(track, 0) });
  for (let i = 0; i < 120; i++) stepKart(k, { steer: 0, gas: 1, brake: 0 }, track, DT);
  assert.ok(k.speed > 300);
  for (let i = 0; i < 30; i++) stepKart(k, { steer: 0, gas: 0, brake: 1 }, track, DT);   // half a second
  assert.equal(k.speed, 0);
});

test('auto-gas cruises slower than holding GO', () => {
  const run = (gas) => {
    const k = createKart({ id: 't', character: 'sora', difficulty: 'easy', ...gridSlot(track, 0) });
    for (let i = 0; i < 120; i++) stepKart(k, { steer: 0, gas, brake: 0 }, track, DT);
    return k.speed;
  };
  assert.ok(run(0.7) < run(1) * 0.8);
});
