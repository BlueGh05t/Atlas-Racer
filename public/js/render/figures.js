// 3D kart + driver models built from simple shapes (no image files needed).
// Every model faces +x (forward), y is up, +z is the driver's right.
// Later, a hand-drawn character could replace the driver with a picture "card".

import * as THREE from 'three';

const mats = new Map();
export function mat(color, emissive = 0) {
  const key = color + '|' + emissive;
  if (!mats.has(key)) {
    const m = new THREE.MeshLambertMaterial({ color });
    if (emissive) { m.emissive = new THREE.Color(color); m.emissiveIntensity = emissive; }
    mats.set(key, m);
  }
  return mats.get(key);
}

function mesh(geo, color, x = 0, y = 0, z = 0, emissive = 0) {
  const m = new THREE.Mesh(geo, mat(color, emissive));
  m.position.set(x, y, z);
  return m;
}

// A cylinder stretched between two points (arms, legs, ribs).
function limb(from, to, r, color) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const len = a.distanceTo(b);
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 8), color);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

const sphere = (r, color, x, y, z, sx = 1, sy = 1, sz = 1, emissive = 0) => {
  const m = mesh(new THREE.SphereGeometry(r, 18, 14), color, x, y, z, emissive);
  m.scale.set(sx, sy, sz);
  return m;
};

// ---------------------------------------------------------------- kart
function buildKartBody(c) {
  const g = new THREE.Group();
  const dark = '#22222c';
  g.add(mesh(new THREE.BoxGeometry(54, 8, 30), c.color, 0, 10, 0));          // chassis
  g.add(mesh(new THREE.BoxGeometry(38, 9, 7), c.color, -2, 11, 18));          // side pods
  g.add(mesh(new THREE.BoxGeometry(38, 9, 7), c.color, -2, 11, -18));
  g.add(mesh(new THREE.BoxGeometry(14, 7, 26), c.trim, 30, 9, 0));           // nose
  g.add(mesh(new THREE.BoxGeometry(5, 4, 40), c.trim, 37, 7, 0));            // front bumper
  g.add(mesh(new THREE.BoxGeometry(6, 3, 38), c.trim, -30, 26, 0));          // spoiler
  g.add(mesh(new THREE.BoxGeometry(3, 12, 3), dark, -29, 19, 12));
  g.add(mesh(new THREE.BoxGeometry(3, 12, 3), dark, -29, 19, -12));
  g.add(mesh(new THREE.BoxGeometry(14, 18, 22), dark, -16, 22, 0));          // seat back
  g.add(mesh(new THREE.CylinderGeometry(2.5, 2.5, 8, 8), '#888', -31, 12, 6).rotateZ(Math.PI / 2)); // exhaust
  const wheel = new THREE.TorusGeometry(6, 1.4, 8, 20);
  const sw = mesh(wheel, dark, 9, 27, 0);                                     // steering wheel
  sw.rotation.y = Math.PI / 2; sw.rotation.x = -0.5;
  sw.rotation.order = 'YXZ';
  g.add(sw);
  g.add(limb([4, 16, 0], [9, 26, 0], 1.5, dark));

  const wheels = [];
  for (const [x, z, r] of [[18, 19, 7], [18, -19, 7], [-18, 20, 8.5], [-18, -20, 8.5]]) {
    const w = new THREE.Group();
    w.position.set(x, r, z);
    const tire = mesh(new THREE.CylinderGeometry(r, r, 7, 16), '#1d1d24');
    tire.rotation.x = Math.PI / 2;
    const hub = mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 7.4, 6), c.trim);
    hub.rotation.x = Math.PI / 2;
    w.add(tire, hub);
    g.add(w);
    wheels.push(w);
  }
  g.userData.wheels = wheels;
  return g;
}

// ---------------------------------------------------------------- humans
function buildHuman(L) {
  const g = new THREE.Group();
  const HX = -6, HY = 52;                        // head center
  // body + arms reaching to the steering wheel
  g.add(mesh(new THREE.CylinderGeometry(7, 9, 18, 12), L.outfit, -8, 30, 0));
  g.add(mesh(new THREE.TorusGeometry(6.5, 1.6, 6, 14), L.accent, -8, 38, 0).rotateX(Math.PI / 2)); // collar
  for (const s of [1, -1]) {
    g.add(limb([-7, 36, 8 * s], [8, 28, 5 * s], 2.6, L.outfit));
    g.add(sphere(2.8, L.skin, 8.5, 28, 5 * s));
  }
  // head
  g.add(sphere(12, L.skin, HX, HY, 0));
  for (const s of [1, -1]) {
    g.add(sphere(2.4, '#1a1022', HX + 10.6, HY + 0.5, 4.6 * s, 0.45, 1.25, 1));   // eyes
    g.add(sphere(0.8, '#ffffff', HX + 11.6, HY + 1.6, 4.0 * s));                  // sparkle
    g.add(sphere(2.0, '#ff9db5', HX + 10.4, HY - 3.6, 7.2 * s, 0.3, 0.6, 1));     // blush
    g.add(sphere(2.2, L.skin, HX, HY - 1, 11.8 * s, 0.6, 1, 0.5));               // ears
  }
  const smile = mesh(new THREE.TorusGeometry(2, 0.5, 6, 10, Math.PI), '#b3475f', HX + 11.6, HY - 4.2, 0);
  smile.rotation.set(0, Math.PI / 2, Math.PI);
  g.add(smile);

  // hair: a cap over the top (leaving the face) + the back of the head
  const hair = L.hair;
  const cap = mesh(new THREE.SphereGeometry(12.9, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.36), hair, HX, HY, 0);
  cap.rotation.z = -0.25;           // tip forward a bit for a fringe
  g.add(cap);
  const backLen = L.hairStyle === 'bob' ? 0.68 : 0.62;
  g.add(mesh(new THREE.SphereGeometry(12.9, 20, 14, -Math.PI / 2, Math.PI, 0, Math.PI * backLen), hair, HX - 0.5, HY, 0));

  if (L.hairStyle === 'ponytail') {
    g.add(sphere(4, L.accent, HX - 11, HY + 7, 0));                       // hair tie
    const tail = mesh(new THREE.ConeGeometry(5.5, 28, 10), hair, HX - 17, HY - 5, 0);
    tail.rotation.z = Math.PI - 0.45;
    g.add(tail);
  } else if (L.hairStyle === 'bob') {
    for (const s of [1, -1]) g.add(sphere(6, hair, HX - 2, HY - 4, 10 * s, 1.3, 1.4, 0.7));
  } else if (L.hairStyle === 'buns') {
    for (const s of [1, -1]) {
      g.add(sphere(5.2, hair, HX - 3, HY + 10, 8 * s));
      g.add(mesh(new THREE.TorusGeometry(3.6, 1, 6, 12), L.accent, HX - 3, HY + 7.5, 8 * s).rotateX(Math.PI / 2));
    }
  } else if (L.hairStyle === 'curly') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 11) * Math.PI;                                      // around the back
      g.add(sphere(5.2, hair, HX - Math.sin(a) * 11, HY - 3 + Math.sin(i * 1.7) * 3, Math.cos(a) * 11.5));
    }
    for (let i = 0; i < 5; i++) g.add(sphere(5, hair, HX - 4 - i * 2, HY + 10 - i, (i - 2) * 4));
  }

  // props
  if (L.prop === 'sword') {
    const sw = new THREE.Group();
    sw.add(mesh(new THREE.BoxGeometry(3.2, 34, 1.2), L.accent, 0, 17, 0, 0.9));   // glowing blade
    sw.add(mesh(new THREE.BoxGeometry(10, 2, 2.5), '#7a5a2a', 0, 0, 0));
    sw.add(mesh(new THREE.CylinderGeometry(1.4, 1.4, 7, 8), '#3a2a1a', 0, -4, 0));
    sw.position.set(-16, 34, 11); sw.rotation.set(0.35, 0, 0.5);
    g.add(sw);
  } else if (L.prop === 'fan') {
    const fan = new THREE.Group();
    const leaf = mesh(new THREE.CircleGeometry(13, 18, 0, Math.PI), L.accent, 0, 0, 0, 0.35);
    leaf.material = leaf.material.clone(); leaf.material.side = THREE.DoubleSide;
    fan.add(leaf);
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI;
      fan.add(limb([0, 0, 0.3], [Math.cos(a) * 13, Math.sin(a) * 13, 0.3], 0.45, L.outfit));
    }
    fan.position.set(-12, 40, 16); fan.rotation.set(0, 0.4, 0.3);
    g.add(fan);
  } else if (L.prop === 'bow') {
    const bow = new THREE.Group();
    bow.add(mesh(new THREE.TorusGeometry(15, 1.2, 6, 20, Math.PI), L.accent, 0, 0, 0, 0.5));
    bow.add(limb([15, 0, 0], [-15, 0, 0], 0.35, '#ffffff'));
    bow.add(sphere(2, L.accent, 0, 15, 0, 1, 1, 1, 0.8));                    // star gem
    bow.position.set(-17, 40, 0); bow.rotation.set(0, Math.PI / 2, Math.PI / 2 + 0.3);
    g.add(bow);
  } else if (L.prop === 'hat') {
    const hat = new THREE.Group();
    hat.add(mesh(new THREE.CylinderGeometry(19, 19, 1.3, 24), L.outfit));
    hat.add(mesh(new THREE.CylinderGeometry(9, 11, 10, 20), L.outfit, 0, 5.5, 0));
    hat.add(mesh(new THREE.CylinderGeometry(11.2, 11.2, 2.6, 20), L.accent, 0, 1.8, 0));
    hat.position.set(HX, HY + 9, 0); hat.rotation.z = -0.15;
    g.add(hat);
    // popped coat collar
    for (const s of [1, -1]) {
      const flap = mesh(new THREE.BoxGeometry(2, 8, 8), L.outfit, -9, 40, 6 * s);
      flap.rotation.x = 0.5 * s;
      g.add(flap);
    }
  } else if (L.prop === 'crown') {
    const crown = new THREE.Group();
    crown.add(mesh(new THREE.CylinderGeometry(7, 7, 4, 14, 1, true), L.accent));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      crown.add(mesh(new THREE.ConeGeometry(1.8, 5, 6), L.accent, Math.cos(a) * 7, 4, Math.sin(a) * 7));
    }
    crown.add(sphere(1.8, '#ff3a8c', 7.2, 0, 0, 1, 1, 1, 0.4));
    crown.position.set(HX - 1, HY + 12.5, 0); crown.rotation.z = -0.2;
    g.add(crown);
  }
  g.userData.head = HY;
  return g;
}

// ---------------------------------------------------------------- cats
function buildCat(L) {
  const g = new THREE.Group();
  const HX = -4, HY = 48;
  const fur = L.fur;
  g.add(sphere(11, fur, -10, 30, 0, 1, 1.15, 1));                          // body
  if (L.fluffy) for (const [x, y, z] of [[-2, 34, 0], [-6, 38, 6], [-6, 38, -6], [-14, 28, 9], [-14, 28, -9]]) g.add(sphere(6, fur, x, y, z));
  for (const s of [1, -1]) {
    g.add(limb([-6, 32, 7 * s], [8, 28, 5 * s], 3, fur));                 // front legs to the wheel
    g.add(sphere(3.4, L.fluffy ? '#ffffff' : fur, 8.5, 28, 5 * s));        // paws
  }
  g.add(mesh(new THREE.TorusGeometry(8, 1.5, 6, 16), L.collar, -6, 40, 0).rotateX(Math.PI / 2).rotateY(0.25));
  g.add(sphere(2, '#ffd23f', 1.5, 38.5, 0, 1, 1, 1, 0.3));                // bell

  // head
  g.add(sphere(L.fluffy ? 13 : 12, fur, HX, HY, 0, 1, 0.92, 1.05));
  if (L.patch !== fur) g.add(sphere(6, L.patch, HX - 2, HY + 8, 4, 1.2, 0.6, 1));
  for (const s of [1, -1]) {
    const ear = mesh(new THREE.ConeGeometry(5, 10, 4), fur, HX - 1, HY + 11, 7 * s);
    ear.rotation.x = -0.35 * s;
    g.add(ear);
    const inner = mesh(new THREE.ConeGeometry(2.8, 6, 4), '#ff9db5', HX + 0.8, HY + 10.5, 7 * s);
    inner.rotation.x = -0.35 * s;
    g.add(inner);
    g.add(sphere(2.9, L.eyes, HX + 9.6, HY + 2.5, 4.8 * s, 0.5, 1.15, 1, 0.25));   // eye
    g.add(sphere(1.2, '#000000', HX + 11.1, HY + 2.5, 4.8 * s, 0.4, 1.6, 0.6));     // slit pupil
    g.add(sphere(0.7, '#ffffff', HX + 11.4, HY + 3.8, 4.2 * s));
    g.add(sphere(3.6, L.fluffy ? '#ffffff' : '#3a3a44', HX + 9.6, HY - 4, 2.6 * s)); // muzzle
    for (const dy of [-1, 1]) g.add(limb([HX + 11, HY - 3.5, 3.5 * s], [HX + 10, HY - 3.5 + dy * 2.4, 14 * s], 0.25, L.fluffy ? '#8a7060' : '#dddddd'));
  }
  g.add(sphere(1.6, '#ff6f91', HX + 12.6, HY - 1.8, 0));                   // nose
  // tail curling up behind the seat
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    g.add(sphere(L.fluffy ? 4 - t : 3 - t * 0.8, i > 6 && L.patch !== fur ? L.patch : fur,
      -22 - Math.sin(t * 2) * 6, 20 + t * 30, Math.sin(t * 3) * 4));
  }
  g.userData.head = HY;
  return g;
}

// ---------------------------------------------------------------- public
export function buildRacer(character) {
  const root = new THREE.Group();
  const kart = buildKartBody(character);
  const driver = character.look.kind === 'cat' ? buildCat(character.look) : buildHuman(character.look);
  root.add(kart, driver);
  root.userData = { wheels: kart.userData.wheels, driver };
  return root;
}

// Render a little portrait of each racer for the menu. Returns { id: dataURL }.
export function renderPortraits(characters, size = 192) {
  const out = {};
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch { return out; }
  renderer.setSize(size, size);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a7aa8', 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 1.6);
  sun.position.set(60, 100, 50);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, 1, 1, 1000);
  cam.position.set(88, 66, 46);
  cam.lookAt(-4, 44, 0);
  for (const c of characters) {
    const r = buildRacer(c);
    scene.add(r);
    renderer.render(scene, cam);
    out[c.id] = renderer.domElement.toDataURL('image/png');
    scene.remove(r);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
