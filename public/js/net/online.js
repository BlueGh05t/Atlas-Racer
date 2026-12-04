// Online play: talks to server.js over a WebSocket (/ws).
// Also smooths the other player's kart between network updates.

export function createOnline(handlers) {
  let ws = null;
  let pending = null;     // message to send once the socket opens

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}/ws`);
    ws.onopen = () => { if (pending) { ws.send(JSON.stringify(pending)); pending = null; } };
    ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      const h = handlers[msg.t];
      if (h) h(msg);
    };
    ws.onclose = () => {
      const was = ws;
      ws = null;
      if (was && !was.quiet) handlers.closed?.();
    };
  }

  function send(msg) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    else { pending = msg; if (!ws) connect(); }
  }

  return {
    create(player, track) { send({ t: 'create', player, track }); },
    track(id) { send({ t: 'track', id }); },
    join(code, player) { send({ t: 'join', code, player }); },
    start() { send({ t: 'start' }); },
    // Kart state: only send when connected; never queue (old positions are useless).
    state(s) { if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 's', ...s })); },
    leave() {
      pending = null;
      if (!ws) return;
      ws.quiet = true;
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'leave' }));
      ws.close();
      ws = null;
    },
    get connected() { return !!ws && ws.readyState === WebSocket.OPEN; },
  };
}

// ---- smoothing the other kart ----
// We show the other kart slightly in the past (DELAY) and blend between the
// two updates around that moment, so it glides instead of jumping.
const DELAY = 110;   // ms
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createRemoteKart(id, character, difficulty, vehicle = 'kart') {
  const snaps = [];
  const kart = {
    id, character, difficulty, vehicle, remote: true,
    x: 0, y: 0, angle: 0, speed: 0, lap: 0, steerVis: 0, onGrass: false,
    finished: false, finishTime: null, ready: false,
  };
  return {
    kart,
    push(s, now = performance.now()) {
      snaps.push({ ...s, at: now });
      while (snaps.length > 20) snaps.shift();
      kart.lap = s.lap; kart.finished = !!s.done;
      if (s.done && kart.finishTime == null) kart.finishTime = s.time;
      if (!kart.ready) { Object.assign(kart, { x: s.x, y: s.y, angle: s.a, ready: true }); }
    },
    update(now = performance.now()) {
      if (!snaps.length) return;
      const t = now - DELAY;
      let a = snaps[0], b = null;
      for (let i = 0; i < snaps.length; i++) {
        if (snaps[i].at <= t) a = snaps[i];
        else { b = snaps[i]; break; }
      }
      if (b && a !== b && a.at <= t) {
        const f = (t - a.at) / (b.at - a.at);
        kart.x = a.x + (b.x - a.x) * f;
        kart.y = a.y + (b.y - a.y) * f;
        kart.angle = wrap(a.a + wrap(b.a - a.a) * f);
        kart.speed = a.v + (b.v - a.v) * f;
      } else {
        // No newer update yet: keep moving the way it was going, briefly.
        const last = b || a;
        const ahead = Math.max(0, Math.min(0.25, (t - last.at) / 1000));
        const dir = last.m ?? last.a;   // travel direction (differs from heading while a hovercraft slides)
        kart.x = last.x + Math.cos(dir) * last.v * ahead;
        kart.y = last.y + Math.sin(dir) * last.v * ahead;
        kart.angle = last.a;
        kart.speed = last.v;
      }
      const latest = snaps[snaps.length - 1];
      kart.steerVis = latest.st || 0;
      kart.onGrass = !!latest.g;
      kart.slip = latest.sl || 0;
    },
  };
}
