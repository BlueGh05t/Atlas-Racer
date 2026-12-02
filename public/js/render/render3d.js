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
  const SKY = new THREE.Color('#8fd3ff');
  scene.background = SKY;
  scene.fog = new THREE.Fog(SKY, 1400, 3400);
  scene.add(new THREE.HemisphereLight('#ffffff', '#5a8a4a', 1.9));
  const sun = new THREE.DirectionalLight('#fff4dd', 1.8);
  sun.position.set(400, 900, 300);
  scene.add(sun);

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

  function buildWorld(track) {
    const world = new THREE.Group();
    const hw = track.halfWidth, sh = track.shoulder;

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), mat('#86d06e'));
    ground.rotation.x = -Math.PI / 2;
    world.add(ground);

    world.add(ribbon(track, -hw - sh, hw + sh, 0.6, () => '#6cc45a'));                  // grass shoulder
    world.add(ribbon(track, -hw, hw, 1.2, () => '#5b5f73'));                             // road
    world.add(ribbon(track, -hw - 14, -hw, 1.4, (i) => (i % 2 ? '#ffffff' : '#ff4a5a'))); // curbs
    world.add(ribbon(track, hw, hw + 14, 1.4, (i) => (i % 2 ? '#ffffff' : '#ff4a5a')));
    world.add(ribbon(track, -3, 3, 1.5, (i) => (i % 3 ? '#5b5f73' : '#cfd2dc')));       // center dashes
    // Soft bumper walls (padded look: two-tone stripes)
    for (const side of [-1, 1]) {
      world.add(ribbon(track, side * (hw + sh + 6), 0, 0, (i) => (i % 2 ? '#4fa3ff' : '#ffffff'), { wall: 22 }));
      world.add(ribbon(track, side * (hw + sh + 6) - 6 * side, side * (hw + sh + 6), 22, () => '#2f6fcf'));
    }

    // Checkered start line + arch
    const p = track.center[0];
    const ang = Math.atan2(p.ty, p.tx);
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 16;
    const cx = cv.getContext('2d');
    for (let r = 0; r < 2; r++) for (let k = 0; k < 16; k++) { cx.fillStyle = (k + r) % 2 ? '#111' : '#fff'; cx.fillRect(k * 8, r * 8, 8, 8); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(track.width, track.width / 8), new THREE.MeshLambertMaterial({ map: tex }));
    line.rotation.x = -Math.PI / 2; line.rotation.z = -ang - Math.PI / 2;
    line.position.set(p.x, 1.8, p.y);
    world.add(line);

    const arch = new THREE.Group();
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 130, 10), mat('#ff4fa3'));
      post.position.set(0, 65, s * (hw + 30));
      arch.add(post);
    }
    const bannerCv = document.createElement('canvas'); bannerCv.width = 512; bannerCv.height = 64;
    const bx = bannerCv.getContext('2d');
    bx.fillStyle = '#1b1446'; bx.fillRect(0, 0, 512, 64);
    bx.fillStyle = '#ffe14f'; bx.font = 'bold 44px system-ui, sans-serif'; bx.textAlign = 'center'; bx.textBaseline = 'middle';
    bx.fillText('★ ATLAS RACER ★', 256, 34);
    const btex = new THREE.CanvasTexture(bannerCv); btex.colorSpace = THREE.SRGBColorSpace;
    // Box faces: +x,-x,+y,-y,+z,-z. Text goes on the big ±z faces, then the
    // banner is turned to span across the road, facing oncoming karts.
    const banner = new THREE.Mesh(new THREE.BoxGeometry(track.width + 80, 34, 6),
      [mat('#1b1446'), mat('#1b1446'), mat('#1b1446'), mat('#1b1446'),
       new THREE.MeshLambertMaterial({ map: btex }), new THREE.MeshLambertMaterial({ map: btex })]);
    banner.position.set(0, 120, 0);
    banner.rotation.y = Math.PI / 2;
    arch.add(banner);
    arch.position.set(p.x, 0, p.y);
    arch.rotation.y = -ang;
    world.add(arch);

    // Trees, rocks and distant hills
    let seed = 11;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const c = track.center;
    const tooClose = (x, z, r) => {
      for (let j = 0; j < c.length; j += 2) if ((c[j].x - x) ** 2 + (c[j].y - z) ** 2 < r * r) return true;
      return false;
    };
    const trees = [];
    for (let tries = 0; tries < 600 && trees.length < 140; tries++) {
      const i = Math.floor(rand() * c.length), side = rand() < 0.5 ? -1 : 1;
      const d = hw + sh + 70 + rand() * 700;
      const x = c[i].x - c[i].ty * side * d, z = c[i].y + c[i].tx * side * d;
      if (!tooClose(x, z, hw + sh + 50)) trees.push([x, z, 0.7 + rand() * 0.8, rand()]);
    }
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
    world.add(trunks, leaves);

    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2, r = 3200 + rand() * 600;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(500 + rand() * 400, 16, 10), mat(k % 2 ? '#6fbf62' : '#5fae58'));
      hill.position.set(500 + Math.cos(a) * r, -250, 650 + Math.sin(a) * r);
      hill.scale.y = 0.6;
      world.add(hill);
    }
    // Puffy clouds
    for (let k = 0; k < 10; k++) {
      const cloud = new THREE.Group();
      for (let j = 0; j < 4; j++) cloud.add(new THREE.Mesh(new THREE.SphereGeometry(60 + rand() * 40, 10, 8), mat('#ffffff', 0.5)));
      cloud.children.forEach((s, j) => s.position.set(j * 70 - 100, rand() * 30, rand() * 40));
      const a = rand() * Math.PI * 2, r = 1500 + rand() * 1200;
      cloud.position.set(500 + Math.cos(a) * r, 700 + rand() * 300, 650 + Math.sin(a) * r);
      world.add(cloud);
    }
    return world;
  }

  // ---------- karts ----------
  const shadowGeo = new THREE.CircleGeometry(30, 20);
  const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
  function racerFor(k) {
    let r = racers.get(k.id);
    if (!r || r.character !== k.character) {
      if (r) scene.remove(r.obj, r.shadow);
      const obj = buildRacer(characterById(k.character));
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.rotation.x = -Math.PI / 2; shadow.scale.set(1.3, 0.85, 1);
      scene.add(obj, shadow);
      r = { obj, shadow, character: k.character, spin: 0 };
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

  // state: { track, karts, focusId }
  function draw(state) {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    resize();
    if (builtFor !== state.track) {
      if (builtFor) scene.remove(scene.getObjectByName('world'));
      const w = buildWorld(state.track); w.name = 'world';
      scene.add(w);
      builtFor = state.track;
      camReady = false;
    }

    const seen = new Set();
    for (const k of state.karts) {
      seen.add(k.id);
      const r = racerFor(k);
      r.obj.position.set(k.x, k.onGrass ? Math.sin(now / 40) * 0.8 : 0, k.y);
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
      if (!camReady) { camPos.copy(wantPos); camLook.copy(wantLook); camReady = true; }
      const t = 1 - Math.exp(-dt * 9);
      camPos.lerp(wantPos, t);
      camLook.lerp(wantLook, 1 - Math.exp(-dt * 12));
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      // Widen the view a little at speed: feels faster.
      const fov = 62 + Math.max(0, Math.min(1, me.speed / 500)) * 10;
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * t; camera.updateProjectionMatrix(); }
    }
    renderer.render(scene, camera);
  }

  return { draw, resize, is3D: true };
}
