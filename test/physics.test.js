import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, buildTrack, gridSlot, locate } from '../public/js/game/track.js';
import { createKart, stepKart, statsFor } from '../public/js/game/physics.js';
import { VEHICLES } from '../public/js/game/vehicles.js';
import { TRACK_LIST } from '../public/js/game/track.js';

const track = buildTrack(TRACKS.sunnyLoop);
const DT = 1 / 60;

// Simple autopilot: steer toward a point ahead on the centerline.
function autopilot(k) {
  const w = locate(track, k.x, k.y);
  const want = Math.atan2(w.py + w.ty * 250 - k.y, w.px + w.tx * 250 - k.x);
  const diff = Math.atan2(Math.sin(want - k.angle), Math.cos(want - k.angle));
  return { steer: Math.max(-1, Math.min(1, diff * 3)), gas: 1, brake: 0 };
}

// Autopilot that works on any track.
function autopilotOn(t, k) {
  const w = locate(t, k.x, k.y);
  const want = Math.atan2(w.py + w.ty * 250 - k.y, w.px + w.tx * 250 - k.x);
  const diff = Math.atan2(Math.sin(want - k.angle), Math.cos(want - k.angle));
  return { steer: Math.max(-1, Math.min(1, diff * 3)), gas: 1, brake: 0 };
}

for (const def of TRACK_LIST) {
  const t = buildTrack(def);
  for (const vehicle of VEHICLES.map((v) => v.id)) {
    for (const difficulty of ['easy', 'normal', 'hard']) {
      test(`${def.name} / ${vehicle} / ${difficulty}: autopilot finishes 3 laps`, () => {
        const k = createKart({ id: 't', character: 'sora', difficulty, vehicle, ...gridSlot(t, 0) });
        let time = 0;
        while (k.lap < 3 && time < 300) { stepKart(k, autopilotOn(t, k), t, DT); time += DT; }
        assert.equal(k.lap, 3);
        console.log(`  ${def.name} ${vehicle} ${difficulty}: 3 laps in ${time.toFixed(1)}s`);
      });
    }
    test(`${def.name} / ${vehicle}: full gas, no steering never leaves the walls`, () => {
      const k = createKart({ id: 't', character: 'sora', difficulty: 'hard', vehicle, ...gridSlot(t, 0) });
      for (let i = 0; i < 60 * 60; i++) {
        stepKart(k, { steer: i % 600 < 300 ? 0 : 1, gas: 1, brake: 0 }, t, DT);
        const w = locate(t, k.x, k.y);
        assert.ok(Math.abs(w.offset) <= t.halfWidth + t.shoulder + 1, `escaped at frame ${i}`);
      }
    });
    test(`${def.name} / ${vehicle}: easy + auto-gas with no steering still gets around`, () => {
      const k = createKart({ id: 't', character: 'sora', difficulty: 'easy', vehicle, ...gridSlot(t, 0) });
      for (let i = 0; i < 60 * 120; i++) stepKart(k, { steer: 0, gas: 0.7, brake: 0 }, t, DT);
      assert.ok(k.lap >= 1, `only reached lap ${k.lap}`);
    });
  }
}

// ---- the vehicles really feel different ----
function topSpeed(vehicle, onGrass = false) {
  const k = createKart({ id: 't', character: 'sora', difficulty: 'normal', vehicle, x: 0, y: 0, angle: 0 });
  const d = statsFor('normal', vehicle);
  return d.maxSpeed * (onGrass ? d.grassSpeed : 1);
}
test('hot rod is clearly fastest on the road, but slower to get going', () => {
  assert.ok(topSpeed('hotrod') > topSpeed('kart') * 1.15);
  assert.ok(statsFor('normal', 'hotrod').accel < statsFor('normal', 'kart').accel * 0.8);
});
test('hovercraft keeps its speed on grass', () => {
  assert.ok(topSpeed('hover', true) > topSpeed('kart', true) * 1.3);
  assert.ok(topSpeed('hotrod', true) < topSpeed('kart', true));
});
test('hot rod turns wider at speed; hovercraft slides', () => {
  // Drive in a circle at full speed with full steering; measure how far the circle reaches.
  const radius = (vehicle) => {
    const k = createKart({ id: 't', character: 'sora', difficulty: 'normal', vehicle, x: 0, y: 0, angle: 0 });
    k.speed = statsFor('normal', vehicle).maxSpeed;
    let far = 0;
    const flat = { center: [{ x: 0, y: 0, tx: 1, ty: 0, len: 1e6, s: 0 }], halfWidth: 1e6, shoulder: 1e6, length: 1e7 };
    for (let i = 0; i < 60 * 6; i++) { stepKart(k, { steer: 1, gas: 1, brake: 0 }, flat, DT); far = Math.max(far, Math.hypot(k.x, k.y)); }
    return { far, slip: Math.abs(k.slip || 0) };
  };
  const kart = radius('kart'), rod = radius('hotrod'), hover = radius('hover');
  assert.ok(rod.far > kart.far * 1.5, `hot rod ${rod.far.toFixed(0)} vs kart ${kart.far.toFixed(0)}`);
  assert.ok(hover.slip > 0.1 && kart.slip < 0.001, `hover slip ${hover.slip.toFixed(2)}`);
});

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

// ---- every track: roads never come close to each other (lap counting relies on it) ----
for (const def of TRACK_LIST) {
  test(`${def.name}: separate parts of the road stay far apart`, () => {
    const t = buildTrack(def), c = t.center, L = t.length;
    const need = 2 * (t.halfWidth + t.shoulder) + 60;
    for (let i = 0; i < c.length; i++) for (let j = 0; j < c.length; j++) {
      let ds = Math.abs(c[i].s - c[j].s); ds = Math.min(ds, L - ds);
      if (ds < 1400) continue;
      assert.ok(Math.hypot(c[i].x - c[j].x, c[i].y - c[j].y) > need, `points ${i} and ${j} too close`);
    }
  });
}

test("Atlas' super track: the lake and bush stay off the road", () => {
  const def = TRACK_LIST.find((d) => d.id === 'atlasSuper');
  const t = buildTrack(def), clear = t.halfWidth + t.shoulder + 30;
  const { lake, bushes } = def.scenery;
  // Check points all along the lake's edge, and the bush.
  for (let i = 0; i < lake.length; i++) {
    const [ax, ay] = lake[i], [bx, by] = lake[(i + 1) % lake.length];
    for (let k = 0; k < 10; k++) {
      const x = ax + ((bx - ax) * k) / 10, y = ay + ((by - ay) * k) / 10;
      assert.ok(Math.abs(locate(t, x, y).offset) > clear, `lake edge too close at ${x},${y}`);
    }
  }
  for (const [x, y] of bushes) assert.ok(Math.abs(locate(t, x, y).offset) > clear + 60, 'bush too close');
});

test('Christmas Wonderland: her trees, presents, snowballs and snowy ridge stay off the road', () => {
  const def = TRACK_LIST.find((d) => d.id === 'xmasWonderland');
  const t = buildTrack(def), clear = t.halfWidth + t.shoulder + 60;
  const { bigTrees, presents, snowballs, ridge } = def.scenery;
  for (const [x, y, s] of bigTrees) assert.ok(Math.abs(locate(t, x, y).offset) > clear + 30 * s, `tree too close at ${x},${y}`);
  for (const [x, y] of [...presents, ...snowballs, ...ridge]) assert.ok(Math.abs(locate(t, x, y).offset) > clear, `too close at ${x},${y}`);
});
