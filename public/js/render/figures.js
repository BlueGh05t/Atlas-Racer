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

// Steering wheel + column, shared by every vehicle (the driver's hands rest on it).
function steeringWheel(g, dark, y = 27) {
  const sw = mesh(new THREE.TorusGeometry(6, 1.4, 8, 20), dark, 9, y, 0);
  sw.rotation.y = Math.PI / 2; sw.rotation.x = -0.5;
  sw.rotation.order = 'YXZ';
  g.add(sw);
  g.add(limb([4, y - 11, 0], [9, y - 1, 0], 1.5, dark));
}

function wheelAt(g, x, z, r, width, hubColor, list) {
  const w = new THREE.Group();
  w.position.set(x, r, z);
  const tire = mesh(new THREE.CylinderGeometry(r, r, width, 18), '#1d1d24');
  tire.rotation.x = Math.PI / 2;
  const hub = mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, width + 0.6, 8), hubColor);
  hub.rotation.x = Math.PI / 2;
  w.add(tire, hub);
  g.add(w);
  list.push(w);
}

// ---------------------------------------------------------------- hot rod
// Long nose, big chrome engine, fat back tyres, flames down the sides.
function buildHotrodBody(c) {
  const g = new THREE.Group();
  const dark = '#22222c', chrome = '#d5d9e3';
  g.add(mesh(new THREE.BoxGeometry(62, 9, 30), c.color, 2, 12, 0));             // floor pan
  g.add(mesh(new THREE.BoxGeometry(36, 11, 26), c.color, 31, 20, 0));           // long hood
  g.add(mesh(new THREE.BoxGeometry(18, 14, 34), c.color, -24, 17, 0));          // rear tub
  g.add(mesh(new THREE.BoxGeometry(14, 18, 22), dark, -14, 24, 0));             // seat back
  // chrome engine block sticking up through the hood, with a blower scoop
  g.add(mesh(new THREE.BoxGeometry(14, 8, 16), chrome, 30, 29, 0));
  g.add(mesh(new THREE.BoxGeometry(8, 7, 12), dark, 30, 36, 0));
  g.add(mesh(new THREE.BoxGeometry(9, 3, 13), chrome, 30, 40, 0));
  // grille + headlights
  g.add(mesh(new THREE.BoxGeometry(3, 12, 20), chrome, 50, 19, 0));
  for (const s of [1, -1]) g.add(sphere(3.4, '#fff6b0', 50, 25, 10 * s, 0.6, 1, 1, 0.8));
  // side exhaust pipes running back from the engine
  for (const s of [1, -1]) {
    g.add(limb([38, 14, 17 * s], [-4, 12, 18.5 * s], 2.2, chrome));
    g.add(limb([-4, 12, 18.5 * s], [-12, 12, 18.5 * s], 2.8, '#888'));
  }
  // flames painted along the hood sides
  const flame = (x, y, z, len, color) => {
    const f = mesh(new THREE.ConeGeometry(3.2, len, 3), color, x, y, z);
    f.rotation.z = Math.PI / 2;        // point backwards (-x)
    f.scale.z = 0.25;
    g.add(f);
  };
  for (const s of [1, -1]) {
    const z = 13.2 * s;
    flame(36, 20, z, 26, '#ff7a1a'); flame(38, 23, z, 20, '#ff7a1a'); flame(37, 17, z, 18, '#ff7a1a');
    flame(39, 20, z * 1.01, 15, '#ffe14f'); flame(40, 22.5, z * 1.01, 11, '#ffe14f');
  }
  // back end (what you see most while racing): tail-lights, big chrome exhaust tips, flames
  for (const s of [1, -1]) {
    g.add(mesh(new THREE.BoxGeometry(2, 5, 7), '#ff3a3a', -33.5, 20, 12 * s, 0.7));
    const tip = mesh(new THREE.CylinderGeometry(3.4, 2.6, 10, 10), chrome, -36, 11, 8 * s);
    tip.rotation.z = Math.PI / 2 + 0.25;
    g.add(tip);
    for (const [y, len, color] of [[16, 20, '#ff7a1a'], [20, 16, '#ff7a1a'], [17.5, 11, '#ffe14f']]) {
      const f = mesh(new THREE.ConeGeometry(2.8, len, 3), color, -24, y, 17.3 * s);
      f.rotation.z = Math.PI / 2; f.scale.z = 0.25;
      g.add(f);
    }
  }
  g.add(mesh(new THREE.BoxGeometry(3, 4, 26), chrome, -33.5, 13, 0));     // rear bumper
  steeringWheel(g, dark, 28);
  const wheels = [];
  for (const s of [1, -1]) {
    wheelAt(g, 38, 17 * s, 6.5, 6, chrome, wheels);     // skinny front wheels
    wheelAt(g, -22, 23 * s, 12, 13, chrome, wheels);    // fat back tyres
  }
  g.userData.wheels = wheels;
  return g;
}

// ---------------------------------------------------------------- hovercraft
// Rubber air cushion, rounded deck, big spinning fan at the back.
function buildHoverBody(c) {
  const g = new THREE.Group();
  const dark = '#22222c';
  const oval = (rx, h, rz, color, y) => {
    const m = mesh(new THREE.CylinderGeometry(1, 1, h, 28), color, 0, y, 0);
    m.scale.set(rx, 1, rz);
    return m;
  };
  const skirt = oval(38, 9, 25, '#2b2b36', 5);                 // air cushion
  g.add(skirt);
  g.add(oval(39, 2.5, 26, c.trim, 10));                         // trim band
  g.add(oval(35, 6, 22, c.color, 13));                          // deck
  g.add(sphere(14, c.color, 26, 13, 0, 1, 0.45, 1.3));          // rounded nose
  g.add(sphere(5, '#9ff4ff', 34, 18, 0, 1, 0.6, 1.6, 0.5));     // glowing nose light
  g.add(mesh(new THREE.BoxGeometry(14, 18, 22), dark, -14, 24, 0));   // seat back
  steeringWheel(g, dark, 28);
  // fan duct + spinning blades
  const duct = new THREE.Group();
  duct.position.set(-34, 27, 0);
  const ring = mesh(new THREE.TorusGeometry(12, 2.4, 8, 28), c.trim);
  ring.rotation.y = Math.PI / 2;
  duct.add(ring);
  const fan = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const blade = mesh(new THREE.BoxGeometry(1.2, 10.5, 4), '#e8e8ee', 0, 5.3, 0);
    const arm = new THREE.Group(); arm.add(blade); arm.rotation.x = (i / 4) * Math.PI * 2;
    blade.rotation.y = 0.5;
    fan.add(arm);
  }
  fan.add(sphere(3, dark, 0, 0, 0));
  duct.add(fan);
  for (const s of [1, -1]) duct.add(limb([4, -2, 8 * s], [12, -15, 8 * s], 1.6, dark));   // struts to the deck
  g.add(duct);
  for (const s of [1, -1]) g.add(mesh(new THREE.BoxGeometry(7, 13, 1.5), c.color, -42, 27, 6 * s));   // rudders
  g.userData.wheels = [];
  g.userData.fan = fan;
  g.userData.skirt = skirt;
  return g;
}

const BODIES = { kart: buildKartBody, hotrod: buildHotrodBody, hover: buildHoverBody };

// ---------------------------------------------------------------- humans
function buildHuman(L) {
  const g = new THREE.Group();
  const HX = -6, HY = 52;                        // head center
  // body + arms reaching to the steering wheel
  g.add(mesh(new THREE.CylinderGeometry(7, 9, 18, 12), L.outfit, -8, 30, 0));
  if (L.dress) g.add(mesh(new THREE.CylinderGeometry(9, 15, 12, 16), L.outfit, -3, 19, 0));   // long dress over the lap
  if (L.necklace) {
    // bead necklace (pearls), like the drawing
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.add(sphere(1.3, L.necklace, -8 + Math.cos(a) * 6.8, 38.5 - Math.max(0, Math.cos(a)) * 2.5, Math.sin(a) * 6.8)); }
  } else g.add(mesh(new THREE.TorusGeometry(6.5, 1.6, 6, 14), L.accent, -8, 38, 0).rotateX(Math.PI / 2)); // collar
  if (L.sparkles) {
    // sparkly dots on the front of the dress
    let seed = 5;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 30; i++) {
      const onSkirt = L.dress && i % 2;
      const y = onSkirt ? 14 + rnd() * 10 : 22 + rnd() * 14;
      const r = (onSkirt ? 15 - ((y - 13) / 12) * 6 : 9 - ((y - 21) / 18) * 2) + 0.2;
      const a = (rnd() - 0.5) * 3.4;
      g.add(sphere(0.9, L.sparkles[i % L.sparkles.length], (onSkirt ? -3 : -8) + Math.cos(a) * r, y, Math.sin(a) * r, 1, 1, 1, 0.7));
    }
  }
  if (L.hemBobbles) {
    // a row of little pom-pom bobbles round the bottom of the skirt
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; g.add(sphere(1.7, L.hemBobbles, -3 + Math.cos(a) * 15.2, 13, Math.sin(a) * 15.2)); }
  }
  if (L.belt) {
    g.add(mesh(new THREE.TorusGeometry(8.6, 1.4, 6, 16), L.belt, -8, 22.5, 0).rotateX(Math.PI / 2));
    g.add(mesh(new THREE.BoxGeometry(1.4, 3.6, 4.4), '#ffd23f', 0.8, 22.5, 0, 0.3));
  }
  if (L.star) {
    // the star on the chest from the drawing
    const st = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 1.9 : 4.6;
      i ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const star = mesh(new THREE.ExtrudeGeometry(st, { depth: 1, bevelEnabled: false }), L.star, -0.6, 31, 0, 0.45);
    star.rotation.y = Math.PI / 2;
    g.add(star);
  }
  if (L.buckle) g.add(mesh(new THREE.BoxGeometry(1.5, 3, 3), L.buckle, -1.5, 38, 0, 0.3));
  for (const s of [1, -1]) {
    const raised = L.wave && s === -1;                 // one arm up, holding something (like the drawing)
    const hand = raised ? [4, 47, -17] : [8.5, 28, 5 * s];
    const elbow = raised ? [-4, 40, -14] : null;
    if (raised) { g.add(limb([-7, 36, 8 * s], elbow, 2.6, L.outfit)); g.add(limb(elbow, hand, 2.6, L.outfit)); }
    else g.add(limb([-7, 36, 8 * s], hand, 2.6, L.outfit));
    if (L.gloves) {
      // gloves with a little triangle opening on the back
      g.add(limb([hand[0] - 3, hand[1] + (raised ? -3 : 1.4), hand[2] * (raised ? 1.05 : 1.08)], hand, 3.1, L.gloves));
      g.add(sphere(3.2, L.gloves, ...hand));
      const tri = mesh(new THREE.ConeGeometry(1.6, 0.6, 3), L.skin, hand[0] - 1.5, hand[1] + (raised ? -2 : 2.9), hand[2]);
      tri.rotation.x = raised ? Math.PI / 2 : 0;
      g.add(tri);
    } else g.add(sphere(2.8, L.skin, ...hand));
    if (L.bracelets) {
      // beaded bracelet round the wrist
      const wrist = [hand[0] - 2.6, hand[1] + 1.2, hand[2] * 1.05];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.add(sphere(0.95, L.bracelets[i % L.bracelets.length], wrist[0] + Math.cos(a) * 0.8, wrist[1] + Math.sin(a) * 2.9, wrist[2] + Math.cos(a + 1) * 2.9));
      }
    }
  }
  // head
  g.add(sphere(12, L.skin, HX, HY, 0));
  for (const s of [1, -1]) {
    if (L.happyEyes) {
      // closed, smiling eyes (little arches) with eyelashes, like the drawing
      const lid = mesh(new THREE.TorusGeometry(2.6, 0.6, 6, 12, Math.PI), '#1a1022', HX + 11.3, HY + 0.6, 4.8 * s);
      lid.rotation.set(0, Math.PI / 2, 0);
      lid.rotation.order = 'YXZ';
      g.add(lid);
      if (L.lashes !== false) for (const k of [-1, 0, 1]) g.add(limb([HX + 11.5, HY + 2.4, 4.8 * s + k * 1.8], [HX + 11.9, HY + 4.4, 4.8 * s + k * 2.6], 0.35, '#1a1022'));
    } else {
      g.add(sphere(2.4, '#1a1022', HX + 10.6, HY + 0.5, 4.6 * s, 0.45, 1.25, 1));   // eyes
      g.add(sphere(0.8, '#ffffff', HX + 11.6, HY + 1.6, 4.0 * s));                  // sparkle
    }
    g.add(sphere(2.0, '#ff9db5', HX + 10.4, HY - 3.6, 7.2 * s, 0.3, 0.6, 1));     // blush
    if (L.elfEars) {
      // pointy elf ears, sticking out and up
      const ear = mesh(new THREE.ConeGeometry(2.6, 11, 6), L.skin, HX - 0.5, HY + 2, 13.5 * s);
      ear.rotation.x = 1.05 * s;
      g.add(ear);
    } else if (!L.catEars) g.add(sphere(2.2, L.skin, HX, HY - 1, 11.8 * s, 0.6, 1, 0.5)); // ears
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

  if (L.hairStyle === 'long') {
    // long straight hair down past the shoulders, with a fringe
    const back = mesh(new THREE.CylinderGeometry(11, 9, 24, 16, 1, false, Math.PI, Math.PI), hair, HX - 2, HY - 11, 0);
    back.material = back.material.clone(); back.material.side = THREE.DoubleSide;
    g.add(back);                                                               // hair down the back
    for (const s of [1, -1]) g.add(sphere(4, hair, HX + 2, HY - 13, 10.5 * s, 0.8, 3, 0.8));   // locks by the face
    g.add(sphere(5, hair, HX + 8.5, HY + 8.5, 0, 0.5, 0.45, 2));             // fringe
  }
  if (L.catEars) {
    for (const s of [1, -1]) {
      const ear = mesh(new THREE.ConeGeometry(4.6, 11, 4), hair, HX - 1, HY + 13, 7.5 * s);
      ear.rotation.x = -0.3 * s;
      g.add(ear);
      const inner = mesh(new THREE.ConeGeometry(2.6, 7, 4), '#ff9db5', HX + 0.9, HY + 12.5, 7.5 * s);
      inner.rotation.x = -0.3 * s;
      g.add(inner);
    }
  }
  if (L.tail) {
    // long tabby tail sweeping out behind the kart, striped
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      g.add(sphere(3.4 - t * 1.2, i % 3 === 2 ? L.tailStripe : L.tail,
        -24 - t * 34, 22 + Math.sin(t * 2.6) * 22, 6 + Math.sin(t * 3.4) * 9));
    }
  }

  if (L.hairStyle === 'sidePony') {
    // high ponytail on one side with a flower scrunchie, swooping out behind (Lucy)
    const fx = HX - 7, fy = HY + 9, fz = 8.5;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.add(sphere(2.3, L.flower, fx + Math.cos(a) * 2.6, fy + Math.sin(a) * 2.6, fz + 1.2));
    }
    g.add(sphere(1.8, '#ffe14f', fx, fy, fz + 2.6));
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      g.add(sphere(4.6 - t * 2.6, L.hair, fx - 3 - t * 24, fy - 2 - Math.sin(t * 2.2) * 20 + t * 4, fz + 2 + t * 9, 1, 1, 0.85));
    }
  } else if (L.hairStyle === 'curlyFringe') {
    // little curls peeking out under a hat (Sandy)
    for (let i = 0; i < 13; i++) {
      const a = -1.5 + (i / 12) * 3;                                    // round the front, ear to ear
      g.add(sphere(2.6, L.hair, HX + Math.cos(a) * 11.6, HY + 6.5 + Math.cos(a * 3) * 0.6, Math.sin(a) * 12.2));
    }
    for (let i = 0; i < 9; i++) {
      const a = Math.PI / 2 + (i / 8) * Math.PI;                         // and round the back
      g.add(sphere(3.4, L.hair, HX + Math.cos(a) * 11.4, HY + 2, Math.sin(a) * 11.4));
    }
  } else if (L.hairStyle === 'braids') {
    // two long criss-cross braids down the front, with bows at the ends (Mia)
    for (const s of [1, -1]) {
      for (let i = 0; i < 11; i++) {
        const t = i / 10;
        g.add(sphere(2.9 - t * 0.6, L.hair, HX + 1 + t * 7, HY - 6 - t * 22, s * (11 + t * 1.5) + (i % 2 ? 0.9 : -0.9) * s, 1, 1.15, 1));
      }
      const bx = HX + 8.3, by = HY - 29.5, bz = s * 12.5;
      for (const d of [1, -1]) {
        const loop = mesh(new THREE.ConeGeometry(2.4, 5, 4), L.bow, bx, by, bz + d * 2.6);
        loop.rotation.x = (Math.PI / 2) * d;
        g.add(loop);
      }
      g.add(sphere(1.4, L.bow, bx, by, bz));
    }
  }
  if (L.hat) {
    // floppy elf hat: a band round the head, a tall cone bending over backwards, a pom-pom
    const H = L.hat;
    if (H.band === 'bobbles') {
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.add(sphere(2.4, H.pom, HX + Math.cos(a) * 12.4, HY + 7.5, Math.sin(a) * 12.4)); }
    } else {
      g.add(mesh(new THREE.TorusGeometry(12, 2.6, 8, 20), H.pom, HX, HY + 7.5, 0).rotateX(Math.PI / 2));
    }
    g.add(mesh(new THREE.CylinderGeometry(10.5, 12.6, 6, 18), H.color, HX, HY + 11, 0));
    const path = [[HX, HY + 13], [HX - 1, HY + 21], [HX - 5, HY + 28], [HX - 12, HY + 31], [HX - 19, HY + 28], [HX - 23, HY + 21]];
    const radii = [10.3, 8.2, 6, 4.2, 2.9, 1.9];
    for (let i = 0; i < path.length - 1; i++) {
      const [x1, y1] = path[i], [x2, y2] = path[i + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      const seg = mesh(new THREE.CylinderGeometry(radii[i + 1], radii[i], len + 1, 14), H.color);
      seg.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x2 - x1, y2 - y1, 0).normalize());
      g.add(seg);
      g.add(sphere(radii[i + 1], H.color, x2, y2, 0));
    }
    g.add(sphere(4.2, H.pom, HX - 24, HY + 17.5, 0));
  }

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
  } else if (L.prop === 'icecream') {
    // chocolate ice cream cone, held up high
    const ic = new THREE.Group();
    const cone = mesh(new THREE.ConeGeometry(4, 13, 10), '#e0a95e');
    cone.rotation.z = Math.PI;
    ic.add(cone);
    for (const [y, r] of [[8.5, 5.2], [13, 4.2]]) ic.add(sphere(r, '#6b3a1f', 0, y, 0));   // two chocolate scoops
    ic.add(sphere(1.3, '#3b1d0e', 2.5, 15.5, 1.5));                                       // choc chip
    ic.add(sphere(1.1, '#3b1d0e', -1.8, 10, 3.5));
    ic.position.set(5, 55, -18); ic.rotation.x = -0.15;
    g.add(ic);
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
  g.userData.head = L.hat ? [HX - 4, HY + 8, 28] : [HX, HY, 20];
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
  g.userData.head = [HX, HY + 3, 21];
  return g;
}

// ---------------------------------------------------------------- Christmas tree (Harold)
// From a hand drawing: spiky zig-zag branches out to the sides, a clear front with
// big round eyes and a smile, two strings of lights, an ornament, a star, a trunk.
function buildTree(L) {
  const g = new THREE.Group();
  const HX = -8;                         // tree center (over the seat)
  const base = 22, top = 96;             // tree from the seat up to the star
  const H = top - base;
  const radiusAt = (y) => 26 * (top - y) / H;
  // core cone
  g.add(mesh(new THREE.ConeGeometry(26, H, 20), L.green, HX, base + H / 2, 0));
  // spiky branches: tiers of pointy cones sticking out and down, round the sides and back
  // (the front stays clear for the face, like the drawing)
  const tiers = [[30, 1.15], [44, 1.0], [58, 0.85], [72, 0.68]];
  tiers.forEach(([y, size], ti) => {
    const r = radiusAt(y);
    const count = 9;
    for (let i = 0; i < count; i++) {
      const a = Math.PI * 0.32 + (i / (count - 1)) * Math.PI * 1.36;   // skip the front (+x)
      const len = (20 + (i % 2) * 6) * size;
      const spike = mesh(new THREE.ConeGeometry(5.5 * size, len, 4), ti % 2 ? L.green : L.green2);
      // point outward and a little down
      const dir = new THREE.Vector3(Math.cos(a), -0.45, Math.sin(a)).normalize();
      spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      spike.position.set(HX + Math.cos(a) * (r + len * 0.35), y - 4, Math.sin(a) * (r + len * 0.35));
      g.add(spike);
    }
  });
  // face on the front
  const faceY = 64, fr = radiusAt(faceY);
  for (const s of [1, -1]) {
    g.add(sphere(3.6, '#ffffff', HX + fr * 0.93 + 1, faceY + 2, 4.6 * s, 0.5, 1.1, 1));
    g.add(sphere(2.5, '#1a1022', HX + fr * 0.93 + 2.6, faceY + 1.6, 4.6 * s, 0.45, 1.1, 1));   // big dark pupils
    g.add(sphere(0.8, '#ffffff', HX + fr * 0.93 + 3.6, faceY + 3, 4.0 * s));
  }
  const smile = mesh(new THREE.TorusGeometry(3.4, 0.7, 6, 12, Math.PI), '#7a2333', HX + radiusAt(57) + 1.2, 57, 0);
  smile.rotation.set(0, Math.PI / 2, Math.PI);
  smile.rotation.order = 'YXZ';
  g.add(smile);
  // two strings of Christmas lights across the front, gently drooping
  const BULBS = ['#ff2a3d', '#ffd23f', '#2ecc71', '#3d8bff', '#ff8a1a', '#ffffff'];
  let b = 0;
  for (const [y, from, to] of [[77, -1.25, 1.25], [47, -1.45, 1.45]]) {
    const n = 9;
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      const droop = Math.sin((i / n) * Math.PI) * 4;
      const yy = y - droop, rr = radiusAt(yy) + 1.5;
      const p = [HX + Math.cos(a) * rr, yy, Math.sin(a) * rr];
      if (prev) g.add(limb(prev, p, 0.45, '#1f5f2a'));
      g.add(sphere(2.3, BULBS[b++ % BULBS.length], p[0], p[1] - 1.5, p[2], 1, 1.2, 1, 0.9));
      prev = p;
    }
  }
  // ornaments: Christmas red and gold balls with little caps
  for (const [a, y, color] of [[2.2, 52, L.ornament], [-2.1, 40, L.ornament2], [1.0, 34, L.ornament2], [-1.0, 66, L.ornament]]) {
    const rr = radiusAt(y) + 6;
    g.add(sphere(4.2, color, HX + Math.cos(a) * rr, y, Math.sin(a) * rr, 1, 1, 1, 0.15));
    g.add(mesh(new THREE.CylinderGeometry(1.4, 1.4, 2.2, 8), '#d5d9e3', HX + Math.cos(a) * rr, y + 4.4, Math.sin(a) * rr));
  }
  // star on top
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 5 : 12;
    i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const starGeo = new THREE.ExtrudeGeometry(star, { depth: 3, bevelEnabled: false });
  starGeo.translate(0, 0, -1.5);
  const starMesh = new THREE.Mesh(starGeo, mat('#ffd23f', 0.7));
  starMesh.rotation.y = Math.PI / 2;
  starMesh.position.set(HX, top + 9, 0);
  g.add(starMesh);
  // trunk (sits in the seat)
  g.add(mesh(new THREE.BoxGeometry(12, 16, 12), L.trunk, HX, 18, 0));
  // wrapped present, held beside him
  const gift = new THREE.Group();
  gift.add(mesh(new THREE.BoxGeometry(16, 13, 16), L.gift));
  gift.add(mesh(new THREE.BoxGeometry(16.4, 13.4, 3.4), L.ribbon));
  gift.add(mesh(new THREE.BoxGeometry(3.4, 13.4, 16.4), L.ribbon));
  for (const s of [1, -1]) { const loop = mesh(new THREE.TorusGeometry(3.2, 1.1, 6, 12), L.ribbon, 0, 8.5, 2.5 * s); loop.rotation.y = Math.PI / 2; loop.rotation.x = 0.5 * s; gift.add(loop); }
  gift.position.set(6, 30, -17); gift.rotation.y = 0.35; gift.rotation.z = -0.1;
  g.add(gift);
  // a branch "arm" reaching over to hold it
  g.add(limb([HX - 2, 38, -16], [2, 33, -14], 2.4, L.green));
  g.userData.head = [HX, 64, 34];
  return g;
}

// A clear round "fishbowl" helmet for the underwater track.
const glass = new THREE.MeshPhongMaterial({
  color: '#cfefff', transparent: true, opacity: 0.28, shininess: 120, specular: '#ffffff', depthWrite: false,
});
function buildHelmet([x, y, r]) {
  const g = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), glass);
  bowl.position.set(x, y, 0);
  bowl.renderOrder = 2;
  g.add(bowl);
  g.add(mesh(new THREE.TorusGeometry(r * 0.62, 2.2, 8, 20), '#d5d9e3', x, y - r * 0.78, 0).rotateX(Math.PI / 2));   // collar
  g.add(sphere(2.2, '#ffffff', x + r * 0.45, y + r * 0.6, -r * 0.4, 1, 1, 1, 0.9));   // shine
  return g;
}

// ---------------------------------------------------------------- public
// vehicle: 'kart' | 'hotrod' | 'hover'. helmet: add an underwater bubble helmet.
export function buildRacer(character, { vehicle = 'kart', helmet = false } = {}) {
  const root = new THREE.Group();
  const body = (BODIES[vehicle] || buildKartBody)(character);
  const kind = character.look.kind;
  const driver = kind === 'cat' ? buildCat(character.look) : kind === 'tree' ? buildTree(character.look) : buildHuman(character.look);
  if (helmet) driver.add(buildHelmet(driver.userData.head));
  root.add(body, driver);
  root.userData = { wheels: body.userData.wheels, fan: body.userData.fan, driver, hover: vehicle === 'hover' };
  return root;
}

// Little pictures for the menu, rendered once with a small offscreen renderer.
let studio = null;
function getStudio(size) {
  if (studio) return studio;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a7aa8', 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 1.6);
  sun.position.set(60, 100, 50);
  scene.add(sun);
  studio = { renderer, scene, cam: new THREE.PerspectiveCamera(30, 1, 1, 1000) };
  return studio;
}
function snapshot(obj, camPos, look, size) {
  const { renderer, scene, cam } = getStudio(size);
  cam.position.set(...camPos);
  cam.lookAt(...look);
  scene.add(obj);
  renderer.render(scene, cam);
  scene.remove(obj);
  return renderer.domElement.toDataURL('image/png');
}

// Portrait of each racer (head and shoulders, in a kart). Returns { id: dataURL }.
export function renderPortraits(characters, size = 192) {
  const out = {};
  try {
    for (const c of characters) {
      const cam = c.look.portrait || { pos: [88, 66, 46], look: [-4, 44, 0] };
      out[c.id] = snapshot(buildRacer(c), cam.pos, cam.look, size);
    }
  } catch { /* no WebGL: the menu falls back to emoji */ }
  return out;
}

// Each vehicle with the chosen character driving it. Returns { vehicleId: dataURL }.
export function renderVehiclePortraits(vehicles, character, size = 192) {
  const out = {};
  try {
    for (const v of vehicles) out[v.id] = snapshot(buildRacer(character, { vehicle: v.id }), [150, 95, 175], [0, 22, 0], size);
  } catch { /* emoji fallback */ }
  return out;
}
