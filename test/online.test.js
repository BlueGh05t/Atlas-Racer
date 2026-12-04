import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { TRACKS, buildTrack, gridSlot } from '../public/js/game/track.js';
import { createKart, stepKart, bumpKart, BUMP_RADIUS } from '../public/js/game/physics.js';
import { createRemoteKart } from '../public/js/net/online.js';

process.env.PORT = '0';
const { server, wss } = await import('../server.js');
if (!server.listening) await once(server, 'listening');
const URL_ = `ws://localhost:${server.address().port}/ws`;
after(() => { for (const c of wss.clients) c.terminate(); wss.close(); server.close(); });

// A test client that collects messages and can wait for a given type.
async function client() {
  const ws = new WebSocket(URL_);
  const inbox = [];
  const waiters = [];
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    const w = waiters.findIndex((x) => x.t === m.t);
    if (w >= 0) waiters.splice(w, 1)[0].resolve(m); else inbox.push(m);
  });
  await once(ws, 'open');
  return {
    ws,
    send: (m) => ws.send(JSON.stringify(m)),
    next: (t) => {
      const i = inbox.findIndex((m) => m.t === t);
      if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
      return new Promise((resolve, reject) => {
        waiters.push({ t, resolve });
        setTimeout(() => reject(new Error(`timeout waiting for ${t}`)), 2000);
      });
    },
  };
}

test('create, join, start and relay between two players', async () => {
  const a = await client(), b = await client();
  a.send({ t: 'create', player: { character: 'hana', difficulty: 'hard', vehicle: 'hover' }, track: 'coralReef' });
  const lobbyA = await a.next('lobby');
  assert.match(lobbyA.code, /^[A-HJ-NP-Z]{4}$/);
  assert.equal(lobbyA.you, 0);

  b.send({ t: 'join', code: lobbyA.code.toLowerCase(), player: { character: 'mochi', difficulty: 'easy' } });
  const lobbyB = await b.next('lobby');
  assert.equal(lobbyB.you, 1);
  assert.deepEqual(lobbyB.players.map((p) => [p.character, p.difficulty, p.vehicle]), [['hana', 'hard', 'hover'], ['mochi', 'easy', 'kart']]);
  assert.equal(lobbyB.track, 'coralReef');
  assert.equal((await a.next('lobby')).players.length, 2);

  // Only the host can change the track; both see the change.
  b.send({ t: 'track', id: 'sunnyLoop' });
  a.send({ t: 'track', id: 'sunnyLoop' });
  assert.equal((await b.next('lobby')).track, 'sunnyLoop');
  assert.equal((await a.next('lobby')).track, 'sunnyLoop');
  a.send({ t: 'track', id: 'coralReef' });
  await a.next('lobby'); await b.next('lobby');

  b.send({ t: 'start' });                       // guest can't start
  a.send({ t: 'start' });
  const startA = await a.next('start');
  assert.equal(startA.slot, 0);
  assert.equal(startA.track, 'coralReef');
  assert.equal((await b.next('start')).slot, 1);

  a.send({ t: 's', x: 10, y: 20, a: 0.5, v: 300, lap: 0 });
  const s = await b.next('s');
  assert.equal(s.x, 10); assert.equal(s.v, 300);

  // A third player can't squeeze in.
  const c = await client();
  c.send({ t: 'join', code: lobbyA.code, player: {} });
  assert.match((await c.next('error')).msg, /full/);

  // Host leaves: guest is told and becomes the host.
  a.ws.close();
  await b.next('left');
  const after = await b.next('lobby');
  assert.equal(after.you, 0);
  assert.equal(after.players.length, 1);
  b.ws.close(); c.ws.close();
});

test('joining a code that does not exist gives a friendly error', async () => {
  const a = await client();
  a.send({ t: 'join', code: 'ZZZZ', player: {} });
  assert.match((await a.next('error')).msg, /No race/);
  a.ws.close();
});

test('karts that touch get gently pushed apart', () => {
  const track = buildTrack(TRACKS.sunnyLoop);
  const g = gridSlot(track, 0);
  const me = createKart({ id: 'me', character: 'sora', difficulty: 'easy', ...g });
  const other = { x: me.x + Math.cos(me.angle) * 30, y: me.y + Math.sin(me.angle) * 30 };   // right in front
  me.speed = 300;
  // Coast straight into a stopped kart for one second.
  for (let i = 0; i < 60; i++) { bumpKart(me, other, 1 / 60); stepKart(me, { steer: 0, gas: 0, brake: 0 }, track, 1 / 60); }
  assert.ok(Math.hypot(me.x - other.x, me.y - other.y) >= BUMP_RADIUS - 3, 'did not drive through');
  assert.ok(me.speed < 60, `slowed down (speed ${me.speed.toFixed(0)})`);
  // Far apart: nothing happens.
  const far = { x: me.x + 500, y: me.y };
  const before = { x: me.x, y: me.y, speed: me.speed };
  assert.equal(bumpKart(me, far, 1 / 60), false);
  assert.deepEqual({ x: me.x, y: me.y, speed: me.speed }, before);
});

test('remote kart glides between network updates', () => {
  const r = createRemoteKart('them', 'sora', 'easy');
  r.push({ x: 0, y: 0, a: 0, v: 300, lap: 0 }, 1000);
  r.push({ x: 15, y: 0, a: 0, v: 300, lap: 0 }, 1050);
  r.update(1050 + 110 + 0);   // shown 110 ms in the past -> 1050: exactly the 2nd update
  assert.ok(Math.abs(r.kart.x - 15) < 0.01);
  r.update(1025 + 110);       // halfway between
  assert.ok(Math.abs(r.kart.x - 7.5) < 0.01);
  r.update(1050 + 110 + 100); // no newer update: keeps moving forward a bit
  assert.ok(r.kart.x > 15 && r.kart.x < 15 + 300 * 0.25 + 0.01);
});
