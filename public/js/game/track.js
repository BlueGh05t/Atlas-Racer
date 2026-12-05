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

// Atlas' super track: traced from a hand-drawn map (pixel positions on the
// drawing, y down), scaled into the game. Corners rounded just a little.
const DRAWING = { scale: 2.2, x: 230, y: 882 };
const fromDrawing = ([x, y]) => [Math.round((x - DRAWING.x) * DRAWING.scale), Math.round((y - DRAWING.y) * DRAWING.scale)];
TRACKS.atlasSuper = {
  id: 'atlasSuper',
  name: "Atlas' super track", icon: '🏞️',
  theme: 'sunny',
  width: 240,
  shoulder: 90,
  laps: 3,
  cornerRadius: 260,
  // Start at the "Atlas Racer" box (bottom left), along the bottom, up, the wiggly
  // road to the top right, across the top past the lake, and down the left side.
  points: [
    [230, 882], [430, 872], [432, 655], [700, 600], [830, 470], [880, 350],
    [1105, 200], [980, 66], [105, 85], [98, 880],
  ].map(fromDrawing),
  // Things from the drawing (world positions).
  scenery: {
    lake: [
      [240, 580], [228, 420], [236, 300], [275, 225], [400, 208], [560, 210], [650, 240],
      [680, 320], [650, 420], [555, 488], [410, 528],
    ].map(fromDrawing),
    bushes: [[870, 740, 1]].map(([x, y, s]) => [...fromDrawing([x, y]), s]),
    trees: [[175, 150], [985, 410], [575, 770]].map(fromDrawing),
  },
  colors: { ...TRACKS.sunnyLoop.colors },
};

// Christmas Wonderland: traced from another of her maps the same way. Snow
// everywhere, Christmas lights, her two Christmas trees with presents, the
// snowy ridge across the middle and her snowballs (the little circles).
const XMAS = { scale: 2.2, x: 375, y: 825 };
const fromXmas = ([x, y]) => [Math.round((x - XMAS.x) * XMAS.scale), Math.round((y - XMAS.y) * XMAS.scale)];
TRACKS.xmasWonderland = {
  id: 'xmasWonderland',
  name: 'Christmas Wonderland', icon: '🎄',
  theme: 'snow',
  width: 240,
  shoulder: 90,
  laps: 3,
  cornerRadius: 240,
  // Start at her "Finish" gate (bottom), right along the bottom, up the right
  // side to the pointy top corner, back along the wavy top, and down the left.
  points: [
    [375, 825], [600, 786], [800, 782], [960, 810], [1040, 815], [1052, 500],
    [1085, 135], [900, 112], [700, 124], [505, 122], [405, 148], [340, 182],
    [250, 160], [150, 178], [68, 230], [58, 500], [52, 860], [200, 852],
  ].map(fromXmas),
  scenery: {
    // [x, y, size] the two decorated trees, each with presents round it
    bigTrees: [[235, 320, 2.1], [705, 315, 2.6]].map(([x, y, s]) => [...fromXmas([x, y]), s]),
    presents: [[282, 352], [300, 330], [648, 380], [680, 395], [742, 335], [745, 385], [612, 372]].map(fromXmas),
    snowballs: [[470, 275], [880, 270], [440, 405], [900, 450], [265, 622], [608, 648], [818, 625], [190, 690]].map(fromXmas),
    ridge: [[190, 530], [230, 512], [300, 515], [400, 508], [500, 503], [600, 520], [700, 520], [800, 528], [890, 550]].map(fromXmas),
  },
  colors: {
    sky: '#a9cdf0', ground: '#f3f8ff', shoulder: '#e2ecf7', road: '#5b5f73', dash: '#ffffff',
    curbA: '#e3262f', curbB: '#ffffff', wallA: '#d62828', wallB: '#2e9e4f', wallTop: '#ffffff',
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

// Round off sharp corners: each corner becomes an arc of radius `r` (smaller
// where the straight bits are short). Lets a track keep a hand-drawn shape
// while staying drivable.
export function roundCorners(points, r) {
  const n = points.length, out = [];
  const angleAt = (i) => {
    const A = points[(i - 1 + n) % n], B = points[i], C = points[(i + 1) % n];
    const ux = A[0] - B[0], uy = A[1] - B[1], vx = C[0] - B[0], vy = C[1] - B[1];
    return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy)))));
  };
  const straight = points.map((_, i) => angleAt(i) > Math.PI * 0.94);
  for (let i = 0; i < n; i++) {
    const A = points[(i - 1 + n) % n], B = points[i], C = points[(i + 1) % n];
    const ux = A[0] - B[0], uy = A[1] - B[1], vx = C[0] - B[0], vy = C[1] - B[1];
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    const theta = angleAt(i);
    if (straight[i]) { out.push(B); continue; }                 // nearly straight: keep the point
    let t = r / Math.tan(theta / 2);
    // Share each straight with the next corner, unless that neighbour is just a straight point.
    t = Math.min(t, (straight[(i - 1 + n) % n] ? 0.9 : 0.48) * lu, (straight[(i + 1) % n] ? 0.9 : 0.48) * lv);
    const rr = t * Math.tan(theta / 2);
    const p1 = [B[0] + (ux / lu) * t, B[1] + (uy / lu) * t], p2 = [B[0] + (vx / lv) * t, B[1] + (vy / lv) * t];
    const bx = ux / lu + vx / lv, by = uy / lu + vy / lv, bl = Math.hypot(bx, by);
    const d = rr / Math.sin(theta / 2);
    const cx = B[0] + (bx / bl) * d, cy = B[1] + (by / bl) * d;
    let a1 = Math.atan2(p1[1] - cy, p1[0] - cx), a2 = Math.atan2(p2[1] - cy, p2[0] - cx);
    let da = Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1));
    const steps = Math.max(2, Math.ceil(Math.abs(da) / 0.2));
    for (let k = 0; k <= steps; k++) {
      const a = a1 + (da * k) / steps;
      out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
  }
  // Drop points that landed on top of each other (where two arcs meet).
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 8; });
}

// Evenly spaced points (about `gap` apart) along a closed polyline.
function resample(points, gap) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(len / gap));
    for (let j = 0; j < k; j++) out.push({ x: a[0] + ((b[0] - a[0]) * j) / k, y: a[1] + ((b[1] - a[1]) * j) / k });
  }
  return out;
}

export function buildTrack(def) {
  // Rounded tracks are already smooth: just space the points evenly.
  const center = def.cornerRadius
    ? resample(roundCorners(def.points, def.cornerRadius), 40)
    : smooth(def.points);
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
