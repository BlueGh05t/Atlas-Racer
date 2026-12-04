// Track data + geometry. Pure logic: no drawing, no DOM.
// A track is a closed centerline (smoothed from a few control points) plus a width.
// The same data can be drawn top-down (2D) now and as a 3D road later.

export const TRACKS = {
  sunnyLoop: {
    id: 'sunnyLoop',
    name: 'Sunny Loop', icon: '☀️',
    theme: 'sunny',
    width: 240,          // road width in world units (wide = forgiving)
    shoulder: 90,        // grass between road edge and the soft wall
    laps: 3,
    // Control points, driven in this order. Gentle curves only.
    points: [
      [0, 0], [700, -60], [1300, 80], [1650, 500], [1600, 1050],
      [1200, 1350], [650, 1250], [250, 1450], [-350, 1400],
      [-700, 950], [-650, 400], [-400, 80],
    ],
    colors: {
      sky: '#8fd3ff', ground: '#86d06e', shoulder: '#6cc45a', road: '#5b5f73', dash: '#cfd2dc',
      curbA: '#ff4a5a', curbB: '#ffffff', wallA: '#4fa3ff', wallB: '#ffffff', wallTop: '#2f6fcf',
    },
  },
  coralReef: {
    id: 'coralReef',
    name: 'Coral Reef', icon: '🐠',
    theme: 'reef',       // underwater world: fish, bubbles, kelp, bubble helmets
    width: 230,
    shoulder: 90,        // sea-grass between the road and the coral walls
    laps: 3,
    // Twistier than Sunny Loop: an S-bend past the shipwreck on the far side.
    points: [
      [0, 0], [650, -80], [1250, 20], [1700, 380], [1750, 880],
      [1450, 1200], [1180, 1500], [1200, 1950], [850, 2330], [200, 2350],
      [-330, 2020], [-380, 1450], [-750, 1050], [-650, 400],
    ],
    colors: {
      sky: '#1d7fa8', ground: '#e6cf98', shoulder: '#8fbf74', road: '#4f6f8c', dash: '#e9f6ff',
      curbA: '#ff7a6b', curbB: '#fff1d6', wallA: '#c264ff', wallB: '#ff9ad5', wallTop: '#7f35c4',
    },
  },
};

export const TRACK_LIST = Object.values(TRACKS);
export const trackDef = (id) => TRACKS[id] || TRACKS.sunnyLoop;

// Closed Catmull-Rom spline -> dense list of centerline points.
function smooth(points, samplesPerSegment = 16) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i];
    const p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  return out;
}

export function buildTrack(def) {
  const center = smooth(def.points);
  const n = center.length;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = center[i], b = center[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    a.len = len;
    a.tx = dx / len; a.ty = dy / len;     // tangent (direction of travel)
    a.s = total;                          // distance along track
    total += len;
  }
  return { ...def, center, length: total, halfWidth: def.width / 2 };
}

// Nearest point on the centerline to (x, y).
// Returns segment index, progress along track (0..length), signed sideways offset
// (+ = right of travel direction) and the local tangent.
export function locate(track, x, y) {
  const c = track.center, n = c.length;
  let best = null, bestD2 = Infinity;
  for (let i = 0; i < n; i++) {
    const a = c[i];
    let t = ((x - a.x) * a.tx + (y - a.y) * a.ty) / a.len;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = a.x + a.tx * a.len * t, py = a.y + a.ty * a.len * t;
    const d2 = (x - px) ** 2 + (y - py) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = { i, t, px, py }; }
  }
  const a = c[best.i];
  // Right-hand normal of the tangent (screen coords: y points down).
  const offset = (x - best.px) * -a.ty + (y - best.py) * a.tx;
  return {
    index: best.i,
    progress: a.s + a.len * best.t,
    offset,
    tx: a.tx, ty: a.ty,
    px: best.px, py: best.py,
  };
}

// Starting grid: slots behind the start line, two abreast.
export function gridSlot(track, slot) {
  const c = track.center, n = c.length;
  const row = Math.floor(slot / 2), side = slot % 2 === 0 ? -1 : 1;
  const back = 4 + row * 3;                 // segments behind the line
  const p = c[(n - back) % n];
  return {
    x: p.x + -p.ty * side * track.halfWidth * 0.4,
    y: p.y + p.tx * side * track.halfWidth * 0.4,
    angle: Math.atan2(p.ty, p.tx),
  };
}
