// Top-down 2D renderer. The ONLY file that knows how things look.
// A future 3D "behind the kart" view would be a sibling of this file
// with the same createRenderer(canvas) -> { draw(state) } shape.

import { characterById } from '../game/characters.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1;
  let scenery = null;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }

  // Deterministic decorations (trees, flowers) outside the walls.
  function buildScenery(track) {
    const items = [];
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const c = track.center;
    for (let i = 0; i < c.length; i += 3) {
      for (const side of [-1, 1]) {
        if (rand() < 0.45) continue;
        const dist = track.halfWidth + track.shoulder + 60 + rand() * 260;
        const x = c[i].x - c[i].ty * side * dist, y = c[i].y + c[i].tx * side * dist;
        // Skip if this lands near another part of the track.
        let ok = true;
        for (let j = 0; j < c.length; j += 2) {
          if ((c[j].x - x) ** 2 + (c[j].y - y) ** 2 < (track.halfWidth + track.shoulder + 40) ** 2) { ok = false; break; }
        }
        if (ok) items.push({ x, y, kind: rand() < 0.75 ? 'tree' : 'flower', r: 22 + rand() * 18, hue: rand() });
      }
    }
    return items;
  }

  function pathCenter(track) {
    const c = track.center;
    ctx.beginPath();
    ctx.moveTo(c[0].x, c[0].y);
    for (let i = 1; i < c.length; i++) ctx.lineTo(c[i].x, c[i].y);
    ctx.closePath();
  }

  function drawTrack(track) {
    ctx.lineJoin = 'round';
    // Soft wall (bumper) line.
    pathCenter(track);
    ctx.strokeStyle = track.colors.wallTop;
    ctx.lineWidth = track.width + track.shoulder * 2 + 24;
    ctx.stroke();
    ctx.strokeStyle = track.colors.shoulder;   // grass shoulder
    ctx.lineWidth = track.width + track.shoulder * 2;
    ctx.stroke();
    // Curbs: red/white dashes just outside the road.
    ctx.lineWidth = track.width + 24;
    ctx.strokeStyle = track.colors.curbB;
    ctx.stroke();
    ctx.setLineDash([40, 40]);
    ctx.strokeStyle = track.colors.curbA;
    ctx.stroke();
    ctx.setLineDash([]);
    // Road.
    ctx.strokeStyle = track.colors.road;
    ctx.lineWidth = track.width;
    ctx.stroke();
    // Center dashes.
    ctx.setLineDash([50, 60]);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.setLineDash([]);

    // Checkered start/finish line across the road at index 0.
    const p = track.center[0];
    const nx = -p.ty, ny = p.tx, sq = track.width / 12;
    for (let row = 0; row < 2; row++) {
      for (let k = 0; k < 12; k++) {
        ctx.fillStyle = (k + row) % 2 ? '#111' : '#fff';
        const off = -track.halfWidth + k * sq;
        const bx = p.x + nx * off + p.tx * row * sq, by = p.y + ny * off + p.ty * row * sq;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(Math.atan2(p.ty, p.tx));
        ctx.fillRect(0, 0, sq, sq);
        ctx.restore();
      }
    }
  }

  function drawScenery(cameraAngle) {
    for (const s of scenery) {
      ctx.save();
      ctx.translate(s.x, s.y);
      if (s.kind === 'tree') {
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.beginPath(); ctx.arc(6, 6, s.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `hsl(${110 + s.hue * 40}, 55%, ${30 + s.hue * 12}%)`;
        ctx.beginPath(); ctx.arc(0, 0, s.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.beginPath(); ctx.arc(-s.r * 0.3, -s.r * 0.3, s.r * 0.45, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = `hsl(${s.hue * 360}, 85%, 70%)`;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(Math.cos(a) * 7, Math.sin(a) * 7, 6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#ffe14f';
        ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function roundRect(x, y, rw, rh, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + rw, y, x + rw, y + rh, r);
    ctx.arcTo(x + rw, y + rh, x, y + rh, r);
    ctx.arcTo(x, y + rh, x, y, r);
    ctx.arcTo(x, y, x + rw, y, r);
    ctx.closePath();
  }

  // Kart drawn pointing along +x, then rotated by its angle.
  function drawKart(k, cameraAngle) {
    const ch = characterById(k.character);
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(k.angle);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    roundRect(-26, -18, 60, 40, 12); ctx.fill();
    // wheels
    ctx.fillStyle = '#1d1d24';
    for (const [wx, wy] of [[-20, -22], [-20, 14], [14, -22], [14, 14]]) { roundRect(wx, wy, 16, 8, 3); ctx.fill(); }
    // body
    ctx.fillStyle = k.hitWall > 0 ? '#ffffff' : ch.color;
    roundRect(-28, -16, 58, 32, 12); ctx.fill();
    ctx.fillStyle = ch.trim;
    roundRect(18, -12, 12, 24, 5); ctx.fill();     // nose
    ctx.restore();

    // Character icon, kept upright on screen.
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(cameraAngle);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
    ctx.font = '22px system-ui, "Apple Color Emoji", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ch.icon, 0, 1);
    ctx.restore();
  }

  // state: { track, karts: [...], focusId }
  function draw(state) {
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) resize();
    if (!scenery || scenery.track !== state.track) { scenery = buildScenery(state.track); scenery.track = state.track; }
    const me = state.karts.find((k) => k.id === state.focusId) || state.karts[0];

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = state.track.colors.ground;
    ctx.fillRect(0, 0, w, h);

    // Camera: follow the kart, rotate so it always points up, look ahead a bit.
    const zoom = Math.min(w, h) / 620;
    const camAngle = -me.angle - Math.PI / 2;
    ctx.translate(w / 2, h * 0.64);
    ctx.scale(zoom, zoom);
    ctx.rotate(camAngle);
    ctx.translate(-me.x, -me.y);

    drawTrack(state.track);
    drawScenery(-camAngle);
    for (const k of state.karts) drawKart(k, -camAngle);
  }

  resize();
  return { draw, resize };
}
