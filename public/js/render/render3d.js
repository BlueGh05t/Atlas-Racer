// 3D "behind the kart" renderer. Same shape as render2d.js:
//   createRenderer(canvas) -> { draw(state) }
// Game coordinates (x, y) map to 3D (x, z); y is up.

import * as THREE from 'three';
import { characterById } from '../game/characters.js';
import { buildRacer, mat } from './figures.js';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8fd3ff');
  scene.fog = new THREE.Fog(scene.background, 1400, 3400);
  const hemi = new THREE.HemisphereLight('#ffffff', '#5a8a4a', 1.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4dd', 1.8);
  sun.position.set(400, 900, 300);
  scene.add(sun);
  let world = null;             // the current track's scenery (has userData.update for animation)

  const camera = new THREE.PerspectiveCamera(65, 1, 2, 6000);
  let builtFor = null;
  const racers = new Map();     // kart id -> { obj, shadow }
  let last = performance.now();
  let camReady = false;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();

  // ---------- track geometry ----------
  // A ribbon following the centerline between two sideways offsets.
  // colorFn(i) lets stripes alternate per segment.
  function ribbon(track, from, to, y, colorFn, { wall = 0 } = {}) {
    const c = track.center, n = c.length;
    const pos = [], col = [];
    const tmp = new THREE.Color();
    const at = (i, off, h) => {
      const p = c[i % n];
      return [p.x - p.ty * off, h, p.y + p.tx * off];
    };
    for (let i = 0; i < n; i++) {
      tmp.set(colorFn(i));
      let a, b, cc, d;
      if (wall) {           // vertical strip at offset `from`, height y..y+wall
        a = at(i, from, y); b = at(i + 1, from, y); cc = at(i + 1, from, y + wall); d = at(i, from, y + wall);
      } else {
        a = at(i, from, y); b = at(i + 1, from, y); cc = at(i + 1, to, y); d = at(i, to, y);
      }
      pos.push(...a, ...b, ...cc, ...a, ...cc, ...d);
      for (let k = 0; k < 6; k++) col.push(tmp.r, tmp.g, tmp.b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    return new THREE.Mesh(geo, m);
  }

  // Seeded random numbers: the scenery is the same every time.
  function seeded(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

  // Spots beside the track (not on it) for scenery. Returns [x, z, rand] list.
  function spotsBeside(track, count, rand, minGap, spread) {
    const c = track.center, hw = track.halfWidth, sh = track.shoulder, out = [];
    const tooClose = (x, z, r) => {
      for (let j = 0; j < c.length; j += 2) if ((c[j].x - x) ** 2 + (c[j].y - z) ** 2 < r * r) return true;
      return false;
    };
    for (let tries = 0; tries < count * 5 && out.length < count; tries++) {
      const i = Math.floor(rand() * c.length), side = rand() < 0.5 ? -1 : 1;
      const d = hw + sh + minGap + rand() * spread;
      const x = c[i].x - c[i].ty * side * d, z = c[i].y + c[i].tx * side * d;
      if (!tooClose(x, z, hw + sh + minGap * 0.7)) out.push([x, z, rand()]);
    }
    return out;
  }

  // Track bounds center (for distant scenery).
  function middle(track) {
    let x = 0, z = 0;
    for (const p of track.center) { x += p.x; z += p.y; }
    return [x / track.center.length, z / track.center.length];
  }

  function bannerTexture(text, bg, fg) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64;
    const bx = cv.getContext('2d');
    bx.fillStyle = bg; bx.fillRect(0, 0, 512, 64);
    bx.fillStyle = fg; bx.font = 'bold 44px system-ui, sans-serif'; bx.textAlign = 'center'; bx.textBaseline = 'middle';
    bx.fillText(text, 256, 34);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // Start arch: two posts and a banner across the road.
  function startArch(track, { post, banner, text, fg }) {
    const p = track.center[0], hw = track.halfWidth;
    const arch = new THREE.Group();
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 130, 10), mat(post));
      m.position.set(0, 65, s * (hw + 30));
      arch.add(m);
    }
    const btex = bannerTexture(text, banner, fg);
    // Box faces: +x,-x,+y,-y,+z,-z. Text goes on the big ±z faces, then the
    // banner is turned to span across the road, facing oncoming karts.
    const b = new THREE.Mesh(new THREE.BoxGeometry(track.width + 80, 34, 6),
      [mat(banner), mat(banner), mat(banner), mat(banner),
       new THREE.MeshLambertMaterial({ map: btex }), new THREE.MeshLambertMaterial({ map: btex })]);
    b.position.set(0, 120, 0);
    b.rotation.y = Math.PI / 2;
    arch.add(b);
    arch.position.set(p.x, 0, p.y);
    arch.rotation.y = -Math.atan2(p.ty, p.tx);
    return arch;
  }

  function buildWorld(track) {
    const w = new THREE.Group();
    const hw = track.halfWidth, sh = track.shoulder, C = track.colors;

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), mat(C.ground));
    ground.rotation.x = -Math.PI / 2;
    w.add(ground);

    w.add(ribbon(track, -hw - sh, hw + sh, 0.6, () => C.shoulder));                    // grass shoulder
    w.add(ribbon(track, -hw, hw, 1.2, () => C.road));                                   // road
    w.add(ribbon(track, -hw - 14, -hw, 1.4, (i) => (i % 2 ? C.curbB : C.curbA)));      // curbs
    w.add(ribbon(track, hw, hw + 14, 1.4, (i) => (i % 2 ? C.curbB : C.curbA)));
    w.add(ribbon(track, -3, 3, 1.5, (i) => (i % 3 ? C.road : C.dash)));               // center dashes
    // Soft bumper walls (padded look: two-tone stripes)
    for (const side of [-1, 1]) {
      w.add(ribbon(track, side * (hw + sh + 6), 0, 0, (i) => (i % 2 ? C.wallA : C.wallB), { wall: 22 }));
      w.add(ribbon(track, side * (hw + sh + 6) - 6 * side, side * (hw + sh + 6), 22, () => C.wallTop));
    }

    // Checkered start line
    const p = track.center[0];
    const ang = Math.atan2(p.ty, p.tx);
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 16;
    const cx = cv.getContext('2d');
    for (let r = 0; r < 2; r++) for (let k = 0; k < 16; k++) { cx.fillStyle = (k + r) % 2 ? '#111' : '#fff'; cx.fillRect(k * 8, r * 8, 8, 8); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(track.width, track.width / 8), new THREE.MeshLambertMaterial({ map: tex }));
    line.rotation.x = -Math.PI / 2; line.rotation.z = -ang - Math.PI / 2;
    line.position.set(p.x, 1.8, p.y);
    w.add(line);

    // Sky / water colour and light for this world.
    scene.background = new THREE.Color(C.sky);
    if (track.theme === 'reef') {
      scene.fog = new THREE.Fog(scene.background, 500, 2600);
      hemi.color.set('#bff3ff'); hemi.groundColor.set('#3a6f7a'); hemi.intensity = 2.0;
      sun.color.set('#d8fbff'); sun.intensity = 1.5;
      buildReef(track, w);
    } else if (track.theme === 'snow') {
      scene.fog = new THREE.Fog(scene.background, 1300, 3300);
      hemi.color.set('#ffffff'); hemi.groundColor.set('#9fb4d6'); hemi.intensity = 1.7;
      sun.color.set('#fff6ea'); sun.intensity = 1.5;
      buildSnow(track, w);
    } else {
      scene.fog = new THREE.Fog(scene.background, 1400, 3400);
      hemi.color.set('#ffffff'); hemi.groundColor.set('#5a8a4a'); hemi.intensity = 1.9;
      sun.color.set('#fff4dd'); sun.intensity = 1.8;
      buildSunny(track, w);
    }
    return w;
  }

  // ---------- Sunny Loop: trees, hills, clouds ----------
  function buildSunny(track, w) {
    w.userData.update = (t, dt) => { for (const c of w.children) c.userData.update?.(t, dt); };
    w.add(startArch(track, { post: '#ff4fa3', banner: '#1b1446', text: '★ ATLAS RACER ★', fg: '#ffe14f' }));
    const rand = seeded(11);
    const extra = track.scenery || {};
    const lake = extra.lake;
    // Is (x, z) in (or right next to) the lake?
    const inLake = (x, z, pad = 0) => {
      if (!lake) return false;
      let inside = false;
      for (let i = 0, j = lake.length - 1; i < lake.length; j = i++) {
        const [xi, yi] = lake[i], [xj, yj] = lake[j];
        if ((yi > z) !== (yj > z) && x < ((xj - xi) * (z - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside || !pad) return inside;
      return lake.some(([lx, ly]) => Math.hypot(lx - x, ly - z) < pad);
    };
    const nearBush = (x, z) => (extra.bushes || []).some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 260);
    const trees = spotsBeside(track, 140, rand, 70, 700)
      .filter(([x, z]) => !inLake(x, z, 120) && !nearBush(x, z))
      .map(([x, z]) => [x, z, 0.7 + rand() * 0.8, rand()]);
    for (const [x, z] of extra.trees || []) trees.push([x, z, 1.8, 0.5]);   // the trees from the drawing: big ones
    if (lake) w.add(buildLake(lake, rand));
    for (const [x, z, s] of extra.bushes || []) w.add(buildBush(x, z, s, rand));
    const trunkGeo = new THREE.CylinderGeometry(5, 7, 30, 6);
    const leafGeo = new THREE.ConeGeometry(28, 70, 8);
    const trunks = new THREE.InstancedMesh(trunkGeo, mat('#7a4f2a'), trees.length);
    const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), trees.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    trees.forEach(([x, z, s, h], k) => {
      sc.set(s, s, s);
      m4.compose(new THREE.Vector3(x, 15 * s, z), q, sc); trunks.setMatrixAt(k, m4);
      m4.compose(new THREE.Vector3(x, (30 + 35) * s, z), q, sc); leaves.setMatrixAt(k, m4);
      leaves.setColorAt(k, new THREE.Color().setHSL(0.27 + h * 0.08, 0.55, 0.3 + h * 0.12));
    });
    w.add(trunks, leaves);

    const [mx, mz] = middle(track);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2, r = 3200 + rand() * 600;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(500 + rand() * 400, 16, 10), mat(k % 2 ? '#6fbf62' : '#5fae58'));
      hill.position.set(mx + Math.cos(a) * r, -250, mz + Math.sin(a) * r);
      hill.scale.y = 0.6;
      w.add(hill);
    }
    for (let k = 0; k < 10; k++) {
      const cloud = new THREE.Group();
      for (let j = 0; j < 4; j++) cloud.add(new THREE.Mesh(new THREE.SphereGeometry(60 + rand() * 40, 10, 8), mat('#ffffff', 0.5)));
      cloud.children.forEach((s, j) => s.position.set(j * 70 - 100, rand() * 30, rand() * 40));
      const a = rand() * Math.PI * 2, r = 1500 + rand() * 1200;
      cloud.position.set(mx + Math.cos(a) * r, 700 + rand() * 300, mz + Math.sin(a) * r);
      w.add(cloud);
    }
  }

  // ---------- Christmas Wonderland: snow, lights, trees and presents ----------
  function buildSnow(track, w) {
    const rand = seeded(23);
    const extra = track.scenery || {};
    const hw = track.halfWidth, sh = track.shoulder, c = track.center;
    const bulbs = [];                      // [x, y, z, colorIndex] for every twinkly light
    const BULB = ['#ff3b3b', '#36d96b', '#ffd23f', '#3fa0ff', '#ff6fd0', '#ffffff'];
    w.add(startArch(track, { post: '#e3262f', banner: '#ffffff', text: '★ FINISH ★', fg: '#d62828' }));
    // lights along the bottom of the finish banner
    const p0 = c[0];
    for (let k = -8; k <= 8; k++) {
      const d = (k / 8) * (hw + 30);
      bulbs.push([p0.x - p0.ty * d, 101, p0.y + p0.tx * d, (k + 8) % BULB.length]);
    }
    // a string of lights along the top of both walls
    for (const side of [-1, 1]) {
      const off = side * (hw + sh + 4);
      for (let i = 0; i < c.length; i += 2) bulbs.push([c[i].x - c[i].ty * off, 25, c[i].y + c[i].tx * off, (i / 2) % BULB.length]);
    }

    // Is (x, z) well clear of the road?
    const clearOf = (x, z, r) => { for (let j = 0; j < c.length; j += 2) if ((c[j].x - x) ** 2 + (c[j].y - z) ** 2 < r * r) return false; return true; };
    const near = (list, x, z, r) => (list || []).some(([a, b]) => Math.hypot(a - x, b - z) < r);
    const busy = (x, z) => near(extra.bigTrees, x, z, 260) || near(extra.presents, x, z, 120) || near(extra.snowballs, x, z, 140) || near(extra.ridge, x, z, 150);

    // Snowy pine trees: dark green tiers with white snow on top, some with lights.
    const trees = spotsBeside(track, 150, rand, 70, 700).filter(([x, z]) => !busy(x, z)).map(([x, z]) => [x, z, 0.7 + rand() * 0.8]);
    for (let k = 0; k < 40; k++) {                                  // a few inside the loop too
      const [mx, mz] = middle(track);
      const x = mx + (rand() - 0.5) * 1900, z = mz + (rand() - 0.5) * 1300;
      if (clearOf(x, z, hw + sh + 90) && !busy(x, z)) trees.push([x, z, 0.6 + rand() * 0.6]);
    }
    const tiers = [[0, 34, 62, 52, '#1f6b3a'], [1, 25, 48, 86, '#24804a'], [2, 15, 34, 114, '#2b8f52']];
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(5, 7, 30, 6), mat('#6b4423'), trees.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3();
    trees.forEach(([x, z, s], k) => { m4.compose(v.set(x, 15 * s, z), q, sc.set(s, s, s)); trunk.setMatrixAt(k, m4); });
    w.add(trunk);
    for (const [, r, h, y, color] of tiers) {
      const leaf = new THREE.InstancedMesh(new THREE.ConeGeometry(r, h, 8), mat(color), trees.length);
      const snow = new THREE.InstancedMesh(new THREE.ConeGeometry(r * 0.55, h * 0.4, 8), mat('#ffffff'), trees.length);
      trees.forEach(([x, z, s], k) => {
        m4.compose(v.set(x, y * s, z), q, sc.set(s, s, s)); leaf.setMatrixAt(k, m4);
        m4.compose(v.set(x, (y + h * 0.31) * s, z), q, sc.set(s, s, s)); snow.setMatrixAt(k, m4);
      });
      w.add(leaf, snow);
    }
    trees.forEach(([x, z, s], k) => {
      if (k % 2) return;                                             // every other tree has lights
      for (let j = 0; j < 9; j++) {
        const a = j * 2.4 + k, hgt = 40 + (j / 9) * 70, r = (34 - (j / 9) * 22) * 0.95;
        bulbs.push([x + Math.cos(a) * r * s, hgt * s, z + Math.sin(a) * r * s, (j + k) % BULB.length]);
      }
    });

    // Her two big decorated trees, with presents piled round them.
    for (const [x, z, s] of extra.bigTrees || []) w.add(bigXmasTree(x, z, s, bulbs, rand));
    const giftColors = [['#e3262f', '#ffd23f'], ['#2e9e4f', '#ffffff'], ['#3fa0ff', '#ff6fd0'], ['#ffd23f', '#e3262f'], ['#9b4dff', '#ffffff'], ['#ffffff', '#e3262f']];
    (extra.presents || []).forEach(([x, z], k) => w.add(present(x, z, 26 + rand() * 18, ...giftColors[k % giftColors.length], rand() * 3)));
    for (const [x, z] of extra.bigTrees || []) {                    // and a few more tucked under the branches
      for (let k = 0; k < 4; k++) {
        const a = k * 1.7 + 0.5, r = 95 + rand() * 30;
        w.add(present(x + Math.cos(a) * r, z + Math.sin(a) * r, 22 + rand() * 14, ...giftColors[(k + 2) % giftColors.length], rand() * 3));
      }
    }

    // Her snowballs: some big snowballs, some became snowmen.
    (extra.snowballs || []).forEach(([x, z], k) => w.add(k % 3 === 1 ? snowman(x, z) : snowball(x, z, 26 + rand() * 12)));
    for (const [x, z] of spotsBeside(track, 30, rand, 40, 500).filter(([x, z]) => !busy(x, z))) w.add(snowball(x, z, 14 + rand() * 18));

    // Her wavy line across the middle: a long snowy ridge.
    const ridge = extra.ridge || [];
    for (let i = 0; i < ridge.length - 1; i++) {
      const [ax, az] = ridge[i], [bx, bz] = ridge[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 55);
      for (let k = 0; k < n; k++) {
        const t = k / n, m = new THREE.Mesh(new THREE.SphereGeometry(70, 12, 8), mat(k % 2 ? '#ffffff' : '#f2f7fd'));
        m.position.set(ax + (bx - ax) * t, -6, az + (bz - az) * t);
        m.scale.set(1, 0.42 + Math.sin(i * 1.3 + k) * 0.08, 0.8);
        w.add(m);
      }
    }

    // Snowy hills and mountains far away.
    const [mx, mz] = middle(track);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2, r = 3200 + rand() * 600;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(500 + rand() * 400, 16, 10), mat(k % 2 ? '#f4f8ff' : '#e3ecf8'));
      hill.position.set(mx + Math.cos(a) * r, -250, mz + Math.sin(a) * r);
      hill.scale.y = 0.6;
      w.add(hill);
    }

    // All the lights in one go; they twinkle by swapping bright/dim in turns.
    const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(4.4, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), bulbs.length);
    const col = new THREE.Color();
    bulbs.forEach(([x, y, z], k) => { m4.compose(v.set(x, y, z), q, sc.set(1, 1.3, 1)); bulbMesh.setMatrixAt(k, m4); });
    let phase = -1;
    const paint = (ph) => {
      bulbs.forEach(([, , , ci], k) => { col.set(BULB[ci]); if ((k + ph) % 3 === 0) col.multiplyScalar(0.35); bulbMesh.setColorAt(k, col); });
      bulbMesh.instanceColor.needsUpdate = true;
    };
    w.add(bulbMesh);

    // Falling snow all over the track.
    const flakes = 2200, pos = new Float32Array(flakes * 3), speed = new Float32Array(flakes);
    for (let k = 0; k < flakes; k++) {
      pos[k * 3] = mx + (rand() - 0.5) * 3600; pos[k * 3 + 1] = rand() * 700; pos[k * 3 + 2] = mz + (rand() - 0.5) * 2800;
      speed[k] = 30 + rand() * 40;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dot = document.createElement('canvas'); dot.width = dot.height = 32;
    const dx = dot.getContext('2d'); const grd = dx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.6, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    dx.fillStyle = grd; dx.fillRect(0, 0, 32, 32);
    const snowTex = new THREE.CanvasTexture(dot);
    const snowPts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 11, map: snowTex, transparent: true, depthWrite: false, color: '#ffffff' }));
    snowPts.frustumCulled = false;
    w.add(snowPts);

    w.userData.update = (t, dt) => {
      const ph = Math.floor(t / 0.55) % 3;
      if (ph !== phase) { phase = ph; paint(ph); }
      for (const ch of w.children) ch.userData.update?.(t, dt);
      for (let k = 0; k < flakes; k++) {
        let y = pos[k * 3 + 1] - speed[k] * dt;
        if (y < 0) y += 700;
        pos[k * 3 + 1] = y;
        pos[k * 3] += Math.sin(t * 0.8 + k) * 12 * dt;
      }
      geo.attributes.position.needsUpdate = true;
    };
  }

  function bigXmasTree(x, z, s, bulbs, rand) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(7, 9, 30, 8), mat('#6b4423')).translateY(15));
    const tiers = [[38, 60, 50, '#1f7a3e'], [30, 52, 84, '#238a46'], [21, 44, 114, '#2a9a50']];
    for (const [r, h, y, color] of tiers) {
      g.add(new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), mat(color)).translateY(y));
      g.add(new THREE.Mesh(new THREE.ConeGeometry(r * 0.5, h * 0.36, 10), mat('#ffffff')).translateY(y + h * 0.33));
    }
    // red and gold ornaments
    for (let j = 0; j < 14; j++) {
      const a = j * 2.1, hgt = 34 + (j / 14) * 90, r = 36 - (j / 14) * 25;
      const o = new THREE.Mesh(new THREE.SphereGeometry(3.6, 10, 8), mat(j % 2 ? '#e3262f' : '#ffd23f', 0.15));
      o.position.set(Math.cos(a) * r, hgt, Math.sin(a) * r);
      g.add(o);
    }
    // gold star on top
    const st = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 5 : 12;
      i ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(st, { depth: 3, bevelEnabled: false }), mat('#ffd23f', 0.8));
    star.position.set(0, 150, -1.5);
    g.add(star);
    g.userData.update = (t) => { star.rotation.y = t * 0.8; };
    g.position.set(x, 0, z);
    g.scale.setScalar(s);
    // its lights (in world space, so they join the shared twinkly lights)
    for (let j = 0; j < 22; j++) {
      const a = j * 1.15 + rand(), hgt = 30 + (j / 22) * 100, r = (38 - (j / 22) * 27) * 1.02;
      bulbs.push([x + Math.cos(a) * r * s, hgt * s, z + Math.sin(a) * r * s, j % 6]);
    }
    return g;
  }

  function present(x, z, size, box, ribbon, turn) {
    const g = new THREE.Group();
    const h = size * 0.8;
    g.add(new THREE.Mesh(new THREE.BoxGeometry(size, h, size), mat(box)).translateY(h / 2));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(size + 0.6, h + 0.6, size * 0.18), mat(ribbon)).translateY(h / 2));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(size * 0.18, h + 0.6, size + 0.6), mat(ribbon)).translateY(h / 2));
    for (const d of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(size * 0.16, size * 0.05, 6, 12), mat(ribbon));
      loop.position.set(d * size * 0.14, h + size * 0.12, 0);
      loop.rotation.z = d * 0.6;
      g.add(loop);
    }
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    return g;
  }

  function snowball(x, z, r) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat('#ffffff'));
    m.position.set(x, r * 0.6, z);
    return m;
  }

  function snowman(x, z) {
    const g = new THREE.Group();
    for (const [r, y] of [[30, 26], [22, 70], [15, 102]]) g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat('#ffffff')).translateY(y));
    for (const s of [-1, 1]) g.add(new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 6), mat('#1a1a1a')).translateY(106).translateX(13).translateZ(s * 5));
    for (const y of [64, 76, 88]) g.add(new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), mat('#1a1a1a')).translateY(y).translateX(21));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(2.6, 14, 8), mat('#ff8a1f'));
    nose.position.set(20, 101, 0); nose.rotation.z = -Math.PI / 2;
    g.add(nose);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(15, 3.4, 8, 18), mat('#e3262f')).rotateX(Math.PI / 2).translateZ(-88));   // scarf
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 16, 14), mat('#22222c')).translateY(122));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 2, 16), mat('#22222c')).translateY(114));
    g.position.set(x, 0, z);
    g.rotation.y = (x * 7 + z * 3) % 6;
    return g;
  }

  // A lake from a list of [x, y] edge points: sandy rim, blue water, little waves.
  function buildLake(points, rand) {
    const g = new THREE.Group();
    let cx = 0, cz = 0;
    for (const [x, z] of points) { cx += x; cz += z; }
    cx /= points.length; cz /= points.length;
    const shape = (grow) => {
      const sh = new THREE.Shape();
      points.forEach(([x, z], i) => {
        const px = cx + (x - cx) * grow, pz = cz + (z - cz) * grow;
        i ? sh.lineTo(px, -pz) : sh.moveTo(px, -pz);     // shape is in x/y; turned flat below
      });
      return sh;
    };
    const flat = (grow, color, y) => {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(shape(grow), 24), mat(color));
      m.rotation.x = -Math.PI / 2; m.position.y = y;
      return m;
    };
    g.add(flat(1.07, '#ead9a2', 0.3));       // sandy beach
    g.add(flat(1.0, '#3fa4ee', 0.5));        // water
    g.add(flat(0.75, '#2f8fdc', 0.55));      // deeper middle
    // The little "m" waves from the drawing, bobbing gently.
    const waves = [];
    for (let k = 0; k < 14; k++) {
      let x, z, tries = 0;
      do { x = cx + (rand() - 0.5) * 900; z = cz + (rand() - 0.5) * 900; tries++; }
      while (!pointInPoly(points, x, z, 0.85, cx, cz) && tries < 30);
      const wave = new THREE.Group();
      for (const dx of [-9, 9]) {
        const arc = new THREE.Mesh(new THREE.TorusGeometry(9, 2.2, 6, 12, Math.PI), mat('#ffffff', 0.3));
        arc.position.x = dx;
        wave.add(arc);
      }
      wave.position.set(x, 4, z);
      wave.rotation.y = rand() * Math.PI;
      waves.push({ wave, ph: rand() * 6 });
      g.add(wave);
    }
    g.userData.update = (t) => { for (const { wave, ph } of waves) wave.position.y = 3 + Math.sin(t * 1.6 + ph) * 2; };
    return g;
  }
  function pointInPoly(points, x, z, grow = 1, cx = 0, cz = 0) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const xi = cx + (points[i][0] - cx) * grow, yi = cz + (points[i][1] - cz) * grow;
      const xj = cx + (points[j][0] - cx) * grow, yj = cz + (points[j][1] - cz) * grow;
      if ((yi > z) !== (yj > z) && x < ((xj - xi) * (z - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  // A big round bush: a cluster of green balls with a few red berries.
  function buildBush(x, z, s, rand) {
    const g = new THREE.Group();
    for (let k = 0; k < 9; k++) {
      const r = (45 + rand() * 30) * s;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), mat(k % 3 ? '#3f9e3a' : '#4cb544'));
      ball.position.set((rand() - 0.5) * 200 * s, r * 0.6, (rand() - 0.5) * 120 * s);
      g.add(ball);
    }
    for (let k = 0; k < 10; k++) {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(6, 8, 6), mat('#e3262f', 0.2));
      berry.position.set((rand() - 0.5) * 180 * s, 40 + rand() * 40, (rand() - 0.5) * 110 * s);
      g.add(berry);
    }
    g.position.set(x, 0, z);
    return g;
  }

  // ---------- Coral Reef: coral, kelp, rocks, shipwreck, fish, bubbles, light rays ----------
  function buildReef(track, w) {
    const rand = seeded(29);
    const anims = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v3 = new THREE.Vector3();
    const [mx, mz] = middle(track);
    w.add(startArch(track, { post: '#ff7a6b', banner: '#0f3d5c', text: '🐚 CORAL REEF 🐚', fg: '#7ff5ff' }));

    // Coral clumps: bunches of bright blobs and branches.
    const CORAL = ['#ff6f91', '#ff9a3c', '#c264ff', '#ffd23f', '#4fe3c1', '#ff4f6d'];
    const coralSpots = spotsBeside(track, 90, rand, 40, 650);
    const blob = new THREE.SphereGeometry(1, 8, 6);
    const branch = new THREE.CylinderGeometry(0.5, 1, 1, 6);
    const blobs = new THREE.InstancedMesh(blob, new THREE.MeshLambertMaterial({ color: '#ffffff' }), coralSpots.length * 4);
    const branches = new THREE.InstancedMesh(branch, new THREE.MeshLambertMaterial({ color: '#ffffff' }), coralSpots.length * 5);
    let nb = 0, nr = 0;
    const col = new THREE.Color();
    for (const [x, z, h] of coralSpots) {
      col.set(CORAL[Math.floor(h * CORAL.length)]);
      for (let j = 0; j < 4; j++) {
        const r = 14 + rand() * 22;
        sc.set(r, r * (0.6 + rand() * 0.5), r);
        m4.compose(v3.set(x + (rand() - 0.5) * 60, r * 0.4, z + (rand() - 0.5) * 60), q, sc);
        blobs.setMatrixAt(nb, m4); blobs.setColorAt(nb++, col);
      }
      const bc = new THREE.Color(CORAL[Math.floor(rand() * CORAL.length)]);
      for (let j = 0; j < 5; j++) {
        const len = 40 + rand() * 60, tilt = (rand() - 0.5) * 0.9, turn = rand() * Math.PI * 2;
        q.setFromEuler(new THREE.Euler(tilt, turn, tilt * 0.6));
        sc.set(6, len, 6);
        m4.compose(v3.set(x + (rand() - 0.5) * 40, len / 2, z + (rand() - 0.5) * 40), q, sc);
        branches.setMatrixAt(nr, m4); branches.setColorAt(nr++, bc);
      }
      q.identity();
    }
    w.add(blobs, branches);

    // Kelp: tall wavy strands that sway. All segments are drawn as two instanced
    // meshes (stems + leaves) whose matrices are recomputed each frame.
    const kelpSpots = spotsBeside(track, 60, rand, 60, 900);
    const kelpSegs = kelpSpots.map(([, , h]) => 5 + Math.floor(h * 4));
    const totalSegs = kelpSegs.reduce((a, b) => a + b, 0);
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(2, 2.6, 34, 5), mat('#2f9e5a'), totalSegs);
    const kleaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), mat('#45c46e'), totalSegs);
    stems.frustumCulled = kleaves.frustumCulled = false;
    w.add(stems, kleaves);
    const M = new THREE.Matrix4(), step = new THREE.Matrix4(), part = new THREE.Matrix4(), e = new THREE.Euler();
    const stemOff = new THREE.Matrix4().makeTranslation(0, 17, 0);
    const leafOff = [1, -1].map((s) => new THREE.Matrix4().makeTranslation(9 * s, 20, 0)
      .multiply(new THREE.Matrix4().makeRotationZ(0.5 * s)).multiply(new THREE.Matrix4().makeScale(13, 4, 2)));
    anims.push((t) => {
      let n = 0;
      kelpSpots.forEach(([x, z, h], i) => {
        const phase = h * 10;
        M.makeTranslation(x, 0, z);
        for (let j = 0; j < kelpSegs[i]; j++) {
          if (j) M.multiply(step.makeTranslation(0, 34, 0));
          e.set(Math.cos(t * 0.9 + phase) * 0.06, 0, Math.sin(t * 1.3 + phase + j * 0.6) * 0.12);
          M.multiply(step.makeRotationFromEuler(e));
          stems.setMatrixAt(n, part.multiplyMatrices(M, stemOff));
          kleaves.setMatrixAt(n, part.multiplyMatrices(M, leafOff[j % 2]));
          n++;
        }
      });
      stems.instanceMatrix.needsUpdate = kleaves.instanceMatrix.needsUpdate = true;
    });

    // Rocks + starfish on the sand
    const rocks = spotsBeside(track, 50, rand, 50, 900);
    const rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mat('#6f7f8c'), rocks.length);
    rocks.forEach(([x, z, h], k) => {
      const r = 20 + h * 45;
      q.setFromEuler(new THREE.Euler(h * 3, h * 7, 0));
      m4.compose(v3.set(x, r * 0.3, z), q, sc.set(r * 1.3, r * 0.8, r));
      rockMesh.setMatrixAt(k, m4);
    });
    q.identity();
    w.add(rockMesh);
    const starSpots = spotsBeside(track, 40, rand, 10, 400);
    const starShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, r = i % 2 ? 5 : 13;
      i ? starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : starShape.moveTo(r, 0);
    }
    const starGeo = new THREE.ShapeGeometry(starShape);
    starGeo.rotateX(-Math.PI / 2);
    const stars = new THREE.InstancedMesh(starGeo, new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide }), starSpots.length);
    starSpots.forEach(([x, z, h], k) => {
      q.setFromEuler(new THREE.Euler(0, h * 6, 0));
      m4.compose(v3.set(x, 1, z), q, sc.set(1, 1, 1));
      stars.setMatrixAt(k, m4);
      stars.setColorAt(k, new THREE.Color(h < 0.5 ? '#ff8a3d' : '#ff5c8a'));
    });
    q.identity();
    w.add(stars);

    // Shipwreck (tilted, half sunk) beside the far S-bend, and a treasure chest near the start.
    const far = track.center[Math.floor(track.center.length * 0.5)];
    const ship = new THREE.Group();
    const wood = mat('#7a5232'), dark = mat('#4e3420');
    const hull = new THREE.Mesh(new THREE.BoxGeometry(320, 90, 110), wood); hull.position.y = 30; ship.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(56, 110, 4), wood); bow.rotation.z = -Math.PI / 2; bow.rotation.x = Math.PI / 4; bow.scale.set(1, 1, 0.75); bow.position.set(215, 30, 0); ship.add(bow);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(300, 8, 100), dark); deck.position.y = 78; ship.add(deck);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(7, 9, 260, 8), dark); mast.position.set(20, 200, 0); mast.rotation.z = 0.25; ship.add(mast);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(130, 90), new THREE.MeshLambertMaterial({ color: '#d9cfb0', side: THREE.DoubleSide }));
    sail.position.set(45, 220, 0); sail.rotation.set(0, Math.PI / 2, 0.25); ship.add(sail);
    for (let k = 0; k < 4; k++) { const hole = new THREE.Mesh(new THREE.CircleGeometry(11, 12), mat('#1a1a1a')); hole.position.set(-110 + k * 70, 40, 55.5); ship.add(hole); }
    const side = 1, d = track.halfWidth + track.shoulder + 260;
    ship.position.set(far.x - far.ty * side * d, -10, far.y + far.tx * side * d);
    ship.rotation.set(0.12, -Math.atan2(far.ty, far.tx) + 0.5, 0.18);
    w.add(ship);

    const s0 = track.center[track.center.length - 12], cd = -(track.halfWidth + track.shoulder + 70);
    const chest = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(50, 30, 34), mat('#8a5a2b')); box.position.y = 15; chest.add(box);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 50, 12, 1, false, 0, Math.PI), mat('#a06a33'));
    lid.rotation.z = Math.PI / 2; lid.rotation.y = Math.PI / 2; lid.position.set(0, 30, -8); lid.rotation.order = 'ZYX'; lid.rotateX(-0.7); chest.add(lid);
    const coinGeo = new THREE.CylinderGeometry(5, 5, 2, 10);
    for (let k = 0; k < 7; k++) {
      const coin = new THREE.Mesh(coinGeo, mat('#ffd23f', 0.5));
      coin.position.set((rand() - 0.5) * 36, 31 + rand() * 4, (rand() - 0.5) * 20);
      chest.add(coin);
    }
    const band = new THREE.Mesh(new THREE.BoxGeometry(52, 5, 36), mat('#ffd23f', 0.2));
    band.position.y = 8;
    chest.add(band);
    chest.position.set(s0.x - s0.ty * cd, 0, s0.y + s0.tx * cd);
    chest.rotation.y = 0.6;
    w.add(chest);

    // Distant sea mounts (instead of hills)
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2, r = 3000 + rand() * 600;
      const mount = new THREE.Mesh(new THREE.ConeGeometry(400 + rand() * 300, 900 + rand() * 700, 7), mat(k % 2 ? '#2f6f86' : '#286178'));
      mount.position.set(mx + Math.cos(a) * r, 300, mz + Math.sin(a) * r);
      w.add(mount);
    }

    // Soft light rays from the surface
    const rayMat = new THREE.MeshBasicMaterial({ color: '#d8fbff', transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const rays = [];
    const rayGeo = new THREE.CylinderGeometry(25, 85, 1300, 8, 1, true);
    for (let k = 0; k < 8; k++) {
      const ray = new THREE.Mesh(rayGeo, rayMat);
      const a = rand() * Math.PI * 2, r = rand() * 1400;
      ray.position.set(mx + Math.cos(a) * r, 650, mz + Math.sin(a) * r);
      ray.rotation.set(0.25, 0, 0.2);
      rays.push({ ray, phase: rand() * 6 });
      w.add(ray);
    }

    // Schools of fish swimming in loops (bodies, tails and eyes: three instanced meshes)
    const FISH = ['#ffb13b', '#ff6f91', '#4fd1ff', '#ffe14f', '#b98cff'];
    const schools = [], fishes = [];
    for (let k = 0; k < 9; k++) {
      const n = 5 + Math.floor(rand() * 5);
      for (let j = 0; j < n; j++) fishes.push({ school: k, color: FISH[k % FISH.length], off: new THREE.Vector3((rand() - 0.5) * 80, (rand() - 0.5) * 40, (rand() - 0.5) * 80) });
      const spot = track.center[Math.floor(rand() * track.center.length)];
      schools.push({ cx: spot.x, cz: spot.y, r: 250 + rand() * 450, y: 80 + rand() * 160, speed: (0.12 + rand() * 0.12) * (rand() < 0.5 ? -1 : 1), phase: rand() * 6, m: new THREE.Matrix4() });
    }
    const NF = fishes.length;
    const fishBody = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshLambertMaterial({ color: '#ffffff' }), NF);
    const fishTail = new THREE.InstancedMesh(new THREE.ConeGeometry(0.7, 1, 4).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#ffffff' }), NF);
    const fishEye = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), mat('#111111'), NF * 2);
    fishes.forEach((f, i) => { const c = new THREE.Color(f.color); fishBody.setColorAt(i, c); fishTail.setColorAt(i, c); });
    for (const m of [fishBody, fishTail, fishEye]) { m.frustumCulled = false; w.add(m); }
    const bodyS = new THREE.Matrix4().makeScale(9, 5, 3);
    const eyeM = [1, -1].map((s) => new THREE.Matrix4().makeTranslation(5, 1.5, 2.6 * s).multiply(new THREE.Matrix4().makeScale(1.2, 1.2, 1.2)));
    const fm = new THREE.Matrix4(), tm = new THREE.Matrix4(), yAxis = new THREE.Vector3(0, 1, 0);

    // Bubbles rising everywhere (one instanced mesh, recycled)
    const NB = 160;
    const bubbleMat = new THREE.MeshPhongMaterial({ color: '#e8fbff', transparent: true, opacity: 0.55, shininess: 100, depthWrite: false });
    const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), bubbleMat, NB);
    const bub = [];
    for (let k = 0; k < NB; k++) {
      const spot = track.center[Math.floor(rand() * track.center.length)];
      bub.push({ x: spot.x + (rand() - 0.5) * 1200, z: spot.y + (rand() - 0.5) * 1200, y: rand() * 600, r: 2 + rand() * 5, v: 30 + rand() * 50, ph: rand() * 6 });
    }
    bubbles.frustumCulled = false;
    w.add(bubbles);

    anims.push((t, dt) => {
      for (const sc0 of schools) {
        const a = t * sc0.speed + sc0.phase;
        q.setFromAxisAngle(yAxis, -a - (sc0.speed > 0 ? Math.PI / 2 : -Math.PI / 2));
        sc0.m.compose(v3.set(sc0.cx + Math.cos(a) * sc0.r, sc0.y + Math.sin(t * 0.7 + sc0.phase) * 20, sc0.cz + Math.sin(a) * sc0.r), q, sc.set(1, 1, 1));
      }
      q.identity();
      fishes.forEach((f, i) => {
        fm.copy(schools[f.school].m).multiply(tm.makeTranslation(f.off.x, f.off.y, f.off.z));
        fishBody.setMatrixAt(i, tm.multiplyMatrices(fm, bodyS));
        fishEye.setMatrixAt(i * 2, tm.multiplyMatrices(fm, eyeM[0]));
        fishEye.setMatrixAt(i * 2 + 1, tm.multiplyMatrices(fm, eyeM[1]));
        tm.makeRotationY(Math.sin(t * 9 + i) * 0.5).setPosition(-10, 0, 0);
        fishTail.setMatrixAt(i, fm.multiply(tm).multiply(part.makeScale(6, 7, 1)));
      });
      for (const m of [fishBody, fishTail, fishEye]) m.instanceMatrix.needsUpdate = true;
      for (let k = 0; k < NB; k++) {
        const b = bub[k];
        b.y += b.v * dt;
        if (b.y > 700) b.y = 0;
        m4.compose(v3.set(b.x + Math.sin(t * 2 + b.ph) * 6, b.y, b.z), q, sc.setScalar(b.r));
        bubbles.setMatrixAt(k, m4);
      }
      bubbles.instanceMatrix.needsUpdate = true;
      rays.forEach(({ ray, phase }) => { ray.scale.x = ray.scale.z = 1 + Math.sin(t * 0.5 + phase) * 0.15; });
    });

    w.userData.update = (t, dt) => { for (const f of anims) f(t, dt); };
  }

  // ---------- karts ----------
  const shadowGeo = new THREE.CircleGeometry(30, 20);
  const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
  function racerFor(k) {
    const helmet = builtFor?.theme === 'reef';
    const key = `${k.character}|${k.vehicle}|${helmet}`;
    let r = racers.get(k.id);
    if (!r || r.key !== key) {
      if (r) scene.remove(r.obj, r.shadow);
      const obj = buildRacer(characterById(k.character), { vehicle: k.vehicle, helmet });
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.rotation.x = -Math.PI / 2; shadow.scale.set(1.3, 0.85, 1);
      scene.add(obj, shadow);
      obj.rotation.order = 'YXZ';   // turn first, then lean
      r = { obj, shadow, key, spin: 0 };
      racers.set(k.id, r);
    }
    return r;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  // Intro flyover (state.intro goes 0 -> 1): starts out past the start line looking
  // back at the racers, swoops in low around them, and lands exactly on the chase view.
  const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  const mix = (a, b, f) => a + (b - a) * f;
  function introCamera(state, me, fx, fz, chasePos, chaseLook) {
    const p = state.intro;
    let cx = 0, cz = 0;
    for (const k of state.karts) { cx += k.x; cz += k.y; }
    cx /= state.karts.length; cz /= state.karts.length;
    // Swing round on the side where your own racer is, so you get a close look at them.
    const sx = -fz, sz = fx;
    const side = (me.x - cx) * sx + (me.y - cz) * sz < 0 ? -1 : 1;
    const theta = Math.PI * smooth(0, 1, p);                 // 0 = in front, PI = behind
    const half = p < 0.5;
    const r = half ? mix(340, 125, smooth(0, 0.5, p)) : mix(125, 120, smooth(0.5, 1, p));
    const h = half ? mix(62, 42, smooth(0, 0.5, p)) : mix(42, 105, smooth(0.5, 1, p));
    const ox = Math.cos(theta) * fx + Math.sin(theta) * sx * side;
    const oz = Math.cos(theta) * fz + Math.sin(theta) * sz * side;
    camPos.set(cx + ox * r, h, cz + oz * r);
    // Near the end, blend onto the exact chase spot so the hand-over is seamless.
    camPos.lerp(chasePos, smooth(0.8, 1, p));
    camLook.set(cx, 24, cz).lerp(chaseLook, smooth(0.6, 1, p));
  }

  // state: { track, karts, focusId, intro? }
  function draw(state) {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    resize();
    if (builtFor !== state.track) {
      if (world) scene.remove(world);
      builtFor = state.track;
      world = buildWorld(state.track);
      scene.add(world);
      camReady = false;
    }

    const seen = new Set();
    for (const k of state.karts) {
      seen.add(k.id);
      const r = racerFor(k);
      const hover = r.obj.userData.hover;
      const bob = hover ? 3 + Math.sin(now / 260 + (k.id === 'me' ? 0 : 2)) * 1.6 : k.onGrass ? Math.sin(now / 40) * 0.8 : 0;
      r.obj.position.set(k.x, bob, k.y);
      if (hover) {
        r.obj.userData.fan.rotation.x += (12 + Math.abs(k.speed) / 18) * dt;
        r.obj.rotation.x = (k.slip || 0) * 0.35;   // lean into a slide
      }
      r.obj.rotation.y = -k.angle;
      r.spin += (k.speed * dt) / 8;
      for (const w of r.obj.userData.wheels) w.rotation.z = -r.spin;
      r.obj.userData.driver.rotation.x = Math.max(-0.12, Math.min(0.12, (k.steerVis || 0) * 0.12));
      r.shadow.position.set(k.x, 0.9, k.y);
      r.shadow.rotation.z = -k.angle;
      r.obj.visible = r.shadow.visible = true;
    }
    for (const [id, r] of racers) if (!seen.has(id)) { scene.remove(r.obj, r.shadow); racers.delete(id); }

    // Chase camera: behind and above the focused kart, smoothly following.
    const me = state.karts.find((k) => k.id === state.focusId) || state.karts[0];
    if (me) {
      const fx = Math.cos(me.angle), fz = Math.sin(me.angle);
      // Raised "over the driver's head" view, looking down the road ahead.
      const back = 120, up = 105;
      const wantPos = new THREE.Vector3(me.x - fx * back, up, me.y - fz * back);
      const wantLook = new THREE.Vector3(me.x + fx * 210, 0, me.y + fz * 210);
      const t = 1 - Math.exp(-dt * 9);
      if (state.intro != null && state.intro < 1) {
        introCamera(state, me, fx, fz, wantPos, wantLook);   // the flyover before the race
      } else {
        if (!camReady) { camPos.copy(wantPos); camLook.copy(wantLook); }
        camPos.lerp(wantPos, t);
        camLook.lerp(wantLook, 1 - Math.exp(-dt * 12));
      }
      camReady = true;
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      // Widen the view a little at speed: feels faster.
      const fov = (state.intro < 1 ? 55 : 62) + Math.max(0, Math.min(1, me.speed / 500)) * 10;
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * t; camera.updateProjectionMatrix(); }
    }
    world?.userData.update?.(now / 1000, dt);
    renderer.render(scene, camera);
  }

  return { draw, resize, is3D: true };
}
