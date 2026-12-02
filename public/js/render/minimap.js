// Mini-map: the whole track from above, with a dot for every kart.
// Works with either the 2D or 3D view.

import { characterById } from '../game/characters.js';

export function createMinimap(canvas) {
  const ctx = canvas.getContext('2d');
  let fit = null;

  function layout(track) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of track.center) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    const pad = track.halfWidth + 40;
    minX -= pad; minY -= pad; maxX += pad; maxY += pad;
    const s = Math.min(w / (maxX - minX), h / (maxY - minY));
    fit = {
      track, w, h, dpr, s,
      ox: (w - (maxX - minX) * s) / 2 - minX * s,
      oy: (h - (maxY - minY) * s) / 2 - minY * s,
    };
  }

  function draw(state) {
    if (!fit || fit.track !== state.track || fit.w !== canvas.clientWidth || fit.h !== canvas.clientHeight) layout(state.track);
    const { s, ox, oy, dpr, w, h } = fit;
    const X = (x) => ox + x * s, Y = (y) => oy + y * s;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const c = state.track.center;
    ctx.beginPath();
    ctx.moveTo(X(c[0].x), Y(c[0].y));
    for (const p of c) ctx.lineTo(X(p.x), Y(p.y));
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(5, state.track.width * s + 4);
    ctx.stroke();
    ctx.strokeStyle = '#5b5f73';
    ctx.lineWidth = Math.max(3, state.track.width * s);
    ctx.stroke();

    // start / finish tick
    const p = c[0];
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(X(p.x - p.ty * state.track.halfWidth), Y(p.y + p.tx * state.track.halfWidth));
    ctx.lineTo(X(p.x + p.ty * state.track.halfWidth), Y(p.y - p.tx * state.track.halfWidth));
    ctx.stroke();

    // karts: others first, you on top (bigger, with an arrow)
    const sorted = [...state.karts].sort((a) => (a.id === state.focusId ? 1 : -1));
    for (const k of sorted) {
      const me = k.id === state.focusId;
      const ch = characterById(k.character);
      ctx.save();
      ctx.translate(X(k.x), Y(k.y));
      if (me) {
        ctx.rotate(k.angle);
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-6, 8); ctx.lineTo(-2, 0); ctx.lineTo(-6, -8); ctx.closePath(); ctx.fill();
        ctx.rotate(-k.angle);
      }
      ctx.fillStyle = ch.color;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, me ? 7 : 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  return { draw };
}
