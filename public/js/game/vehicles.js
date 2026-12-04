// The vehicles. Pure data: how each one handles, layered on top of the
// player's difficulty (see physics.js). Looks live in render/figures.js.
//
// Multipliers (1 = same as the kart):
//   speed  top speed            accel  how fast it gets there
//   turn   steering rate        grass  speed kept on grass / sand
//   wall   speed kept after a wall bump
//   speedTurn  how much steering weakens at top speed (0 = not at all)
//   slide  how fast the travel direction catches up with where it points
//          (Infinity = grips instantly; small = slides/drifts through turns)
//   coast  how quickly it slows down with no gas (1 = kart)

export const VEHICLES = [
  {
    id: 'kart', name: 'Kart', icon: '🏎️', blurb: 'Good at everything',
    speed: 1, accel: 1, turn: 1, grass: 1, wall: 1, speedTurn: 0, slide: Infinity, coast: 1,
  },
  {
    id: 'hotrod', name: 'Hot Rod', icon: '🔥', blurb: 'Super fast, big wide turns',
    speed: 1.2, accel: 0.62, turn: 0.78, grass: 0.62, wall: 0.7, speedTurn: 0.45, slide: Infinity, coast: 0.8,
  },
  {
    id: 'hover', name: 'Hovercraft', icon: '💨', blurb: 'Floats over grass, slides in turns',
    speed: 1, accel: 1.05, turn: 1.15, grass: 1.4, wall: 1.15, speedTurn: 0, slide: 1.5, coast: 0.45,
  },
];

export const vehicleById = (id) => VEHICLES.find((v) => v.id === id) || VEHICLES[0];
