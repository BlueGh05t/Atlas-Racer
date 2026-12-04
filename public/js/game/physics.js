// Kart physics + lap tracking. Pure logic: no drawing, no DOM.
// Runs at a fixed timestep so it behaves the same on every device
// (important later for online play).

import { locate } from './track.js';
import { vehicleById } from './vehicles.js';

export const DIFFICULTY = {
  easy: {
    label: 'Easy',
    maxSpeed: 430, accel: 420, turnRate: 2.4,
    grassSpeed: 0.8,     // fraction of top speed allowed on grass
    wallKeep: 0.75,      // fraction of speed kept after touching a wall
    assist: 2.2,         // steering assist strength (turns you back toward the road)
  },
  normal: {
    label: 'Normal',
    maxSpeed: 500, accel: 450, turnRate: 2.6,
    grassSpeed: 0.6, wallKeep: 0.55, assist: 0.8,
  },
  hard: {
    label: 'Hard',
    maxSpeed: 580, accel: 480, turnRate: 2.8,
    grassSpeed: 0.45, wallKeep: 0.35, assist: 0,
  },
};

// Difficulty + vehicle combined into the numbers the physics uses.
export function statsFor(difficulty, vehicle) {
  const d = DIFFICULTY[difficulty] || DIFFICULTY.easy;
  const v = vehicleById(vehicle);
  return {
    maxSpeed: d.maxSpeed * v.speed,
    accel: d.accel * v.accel,
    turnRate: d.turnRate * v.turn,
    grassSpeed: Math.min(1, d.grassSpeed * v.grass),
    wallKeep: Math.min(0.9, d.wallKeep * v.wall),
    assist: d.assist,
    speedTurn: v.speedTurn, slide: v.slide, coast: v.coast,
  };
}

export function createKart({ id, character, difficulty, vehicle = 'kart', x, y, angle }) {
  return {
    id, character, difficulty, vehicle,
    x, y, angle, speed: 0,
    moveAngle: angle,      // direction of travel (differs from `angle` while sliding)
    lap: 0, finished: false,
    progress: 0, lastProgress: null, halfwayReached: false,
    onGrass: false, hitWall: 0,
  };
}

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// input: { steer: -1..1, gas: 0..1, brake: 0..1 }
export function stepKart(k, input, track, dt) {
  const d = k.stats || (k.stats = statsFor(k.difficulty, k.vehicle));
  const where = locate(track, k.x, k.y);
  const edge = track.halfWidth;
  const off = Math.abs(where.offset);
  k.onGrass = off > edge;

  // --- speed ---
  // gas is 0..1: auto-gas cruises at part throttle, GO is full throttle.
  const top = d.maxSpeed * (k.onGrass ? d.grassSpeed : 1);
  const target = top * input.gas;
  if (input.brake > 0) {
    // Strong brake; only after being stopped for a moment does it slowly reverse.
    if (k.speed > 5) { k.speed = Math.max(0, k.speed - d.accel * 2.4 * dt); k.stoppedFor = 0; }
    else if ((k.stoppedFor = (k.stoppedFor || 0) + dt) > 0.6) k.speed = Math.max(-top * 0.35, k.speed - d.accel * 0.6 * dt);
    else k.speed = Math.max(0, k.speed);
  } else if (input.gas > 0 && k.speed < target) {
    k.speed = Math.min(target, k.speed + d.accel * (k.speed < 0 ? 2 : 1) * dt);
  } else {
    k.speed -= k.speed * 0.9 * d.coast * dt;                                         // coast
    if (k.speed > top) k.speed = Math.max(top, k.speed - d.accel * 2 * dt);          // ease down on grass
  }
  k.steerVis = input.steer;

  // --- steering (needs some speed to turn, like a real kart) ---
  const grip = Math.min(1, Math.abs(k.speed) / 160) * Math.sign(k.speed);
  const fastTurn = 1 - d.speedTurn * Math.min(1, Math.abs(k.speed) / d.maxSpeed);  // hot rod: wide turns at speed
  k.angle += input.steer * d.turnRate * grip * fastTurn * dt;

  // --- steering assist: when drifting off the road and not steering, ease back toward it ---
  const heading = Math.atan2(where.ty, where.tx);
  const fwd = Math.cos(k.angle - heading) > 0;  // roughly going the right way?
  if (d.assist > 0 && input.steer === 0 && fwd && off > edge * 0.6 && k.speed > 50) {
    // Aim at a point a little ahead on the centerline.
    const aimX = where.px + where.tx * 220, aimY = where.py + where.ty * 220;
    const want = Math.atan2(aimY - k.y, aimX - k.x);
    k.angle += wrapAngle(want - k.angle) * Math.min(1, d.assist * dt);
  }
  k.angle = wrapAngle(k.angle);

  // --- move ---
  // Grippy vehicles go where they point; the hovercraft's travel direction
  // only slowly catches up, so it slides wide through turns.
  if (k.moveAngle === undefined || d.slide === Infinity) k.moveAngle = k.angle;
  else k.moveAngle = wrapAngle(k.moveAngle + wrapAngle(k.angle - k.moveAngle) * Math.min(1, d.slide * dt));
  k.slip = wrapAngle(k.angle - k.moveAngle);
  k.x += Math.cos(k.moveAngle) * k.speed * dt;
  k.y += Math.sin(k.moveAngle) * k.speed * dt;

  // --- soft wall at the outer edge of the grass ---
  const wall = edge + track.shoulder;
  const after = locate(track, k.x, k.y);
  if (Math.abs(after.offset) > wall) {
    const side = Math.sign(after.offset);
    const nx = -after.ty * side, ny = after.tx * side;       // outward normal
    const push = Math.abs(after.offset) - wall + 2;
    k.x -= nx * push; k.y -= ny * push;
    k.speed *= d.wallKeep;
    // Turn the kart to slide along the wall instead of sticking into it.
    const along = Math.atan2(after.ty, after.tx) + (Math.cos(k.angle - Math.atan2(after.ty, after.tx)) > 0 ? 0 : Math.PI);
    k.angle = wrapAngle(k.angle + wrapAngle(along - k.angle) * 0.5);
    k.moveAngle = wrapAngle(k.moveAngle + wrapAngle(along - k.moveAngle) * 0.7);
    k.hitWall = 0.25;
    // On the outside of a corner one push can fall a hair short: check again.
    const again = locate(track, k.x, k.y);
    if (Math.abs(again.offset) > wall) {
      const s2 = Math.sign(again.offset), p2 = Math.abs(again.offset) - wall + 2;
      k.x -= -again.ty * s2 * p2; k.y -= again.tx * s2 * p2;
    }
  }
  if (k.hitWall > 0) k.hitWall -= dt;

  updateLaps(k, track, after.progress);
}

function updateLaps(k, track, progress) {
  const L = track.length;
  if (k.lastProgress !== null) {
    const delta = progress - k.lastProgress;
    if (delta < -L / 2) {                 // crossed the line going forward
      if (k.halfwayReached) { k.lap += 1; k.halfwayReached = false; }
    } else if (delta > L / 2) {           // crossed it backwards: undo
      k.halfwayReached = true;
    }
  }
  if (progress > L * 0.45 && progress < L * 0.55) k.halfwayReached = true;
  k.lastProgress = progress;
  k.progress = progress;
}

// Gentle kart-to-kart bump. Each device only moves its own kart (`k`) away
// from the other one, so it stays fair even with network lag.
export const BUMP_RADIUS = 52;   // two karts closer than this are touching
export function bumpKart(k, other, dt) {
  const dx = k.x - other.x, dy = k.y - other.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= BUMP_RADIUS) return false;
  // Exactly on top of each other: push sideways from our heading.
  const nx = dist > 0.01 ? dx / dist : -Math.sin(k.angle);
  const ny = dist > 0.01 ? dy / dist : Math.cos(k.angle);
  const overlap = BUMP_RADIUS - dist;
  const push = Math.min(overlap, overlap * 0.35 + 1);   // eased push over a few frames, not a teleport
  k.x += nx * push; k.y += ny * push;
  // Driving into the other kart costs a little speed.
  const into = -(Math.cos(k.angle) * nx + Math.sin(k.angle) * ny);
  if (into > 0.2 && k.speed > 0) k.speed *= 1 - 4 * into * dt;
  return true;
}
