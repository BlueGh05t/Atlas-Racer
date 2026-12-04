// Web server for the game + the live multiplayer connection (WebSocket at /ws).
// Rooms hold up to two players. The server only matches players and relays
// messages; each device runs its own kart's physics.

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const PORT = process.env.PORT || 3000;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/healthz') { res.end('ok'); return; }
  let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith('/')) path += 'index.html';
  const file = join(ROOT, path);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

// ---------------- multiplayer ----------------
// Messages are small JSON objects with a type `t`:
//   client -> server: create {player, track} | join {code, player} | track {id} (host)
//                     | start | s {...kart state} | leave
//   server -> client: lobby {code, you, players, track} | start {slot, track} | s {...}
//                     | left {name} | error {msg}
const MAX_PLAYERS = 2;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';   // no I or O: easy to read out loud
const rooms = new Map();                       // code -> { code, players: [ws...], track }
// Track ids are checked by the game itself; here we just keep them short and simple.
const cleanTrack = (id) => (/^[a-zA-Z]{1,24}$/.test(id || '') ? id : 'sunnyLoop');

function newCode() {
  for (;;) {
    let code = '';
    for (let i = 0; i < 4; i++) code += LETTERS[Math.floor(Math.random() * LETTERS.length)];
    if (!rooms.has(code)) return code;
  }
}

// Only keep the fields we expect, with sane values.
function cleanPlayer(p = {}) {
  return {
    character: String(p.character || 'sora').slice(0, 20),
    difficulty: ['easy', 'normal', 'hard'].includes(p.difficulty) ? p.difficulty : 'easy',
    vehicle: ['kart', 'hotrod', 'hover'].includes(p.vehicle) ? p.vehicle : 'kart',
    name: String(p.name || '').slice(0, 20),
  };
}

const send = (ws, msg) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg)); };

function sendLobby(room) {
  const players = room.players.map((ws) => ws.player);
  room.players.forEach((ws, i) => send(ws, { t: 'lobby', code: room.code, you: i, players, track: room.track }));
}

function leaveRoom(ws) {
  const room = ws.room;
  if (!room) return;
  ws.room = null;
  room.players = room.players.filter((p) => p !== ws);
  if (room.players.length === 0) { rooms.delete(room.code); return; }
  for (const p of room.players) send(p, { t: 'left', name: ws.player?.name || '' });
  sendLobby(room);   // whoever is left becomes player 0 (the host)
}

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

wss.on('connection', (ws) => {
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const room = ws.room;

    if (msg.t === 'create') {
      leaveRoom(ws);
      const r = { code: newCode(), players: [ws], track: cleanTrack(msg.track) };
      rooms.set(r.code, r);
      ws.room = r;
      ws.player = cleanPlayer(msg.player);
      sendLobby(r);
    } else if (msg.t === 'join') {
      const code = String(msg.code || '').toUpperCase().replace(/[^A-Z]/g, '');
      const r = rooms.get(code);
      if (!r) return send(ws, { t: 'error', msg: `No race with code ${code || '?'}. Check the letters!` });
      if (r === room) return sendLobby(r);
      if (r.players.length >= MAX_PLAYERS) return send(ws, { t: 'error', msg: 'That race is already full.' });
      leaveRoom(ws);
      r.players.push(ws);
      ws.room = r;
      ws.player = cleanPlayer(msg.player);
      sendLobby(r);
    } else if (msg.t === 'start') {
      // Only the host (player 0) starts, and only with someone to race.
      if (!room || room.players[0] !== ws || room.players.length < 2) return;
      room.players.forEach((p, i) => send(p, { t: 'start', slot: i, track: room.track }));
    } else if (msg.t === 'track') {
      if (!room || room.players[0] !== ws) return;
      room.track = cleanTrack(msg.id);
      sendLobby(room);
    } else if (msg.t === 's') {
      if (!room) return;
      for (const p of room.players) if (p !== ws) send(p, msg);
    } else if (msg.t === 'leave') {
      leaveRoom(ws);
    }
  });
  ws.on('close', () => leaveRoom(ws));
});

// Drop connections that stopped answering (e.g. an iPad that went to sleep).
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 20000);
wss.on('close', () => clearInterval(heartbeat));

server.listen(PORT, () => console.log(`Atlas Racer running at http://localhost:${PORT}`));

export { server, wss };
