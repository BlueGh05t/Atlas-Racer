# Atlas Racer — Plan

A family kart racer (original characters) for iPad/iPhone, played online between two houses.
Built in small, playable steps. Each session should end with a playable, committed checkpoint.

## Decisions
- **Web game** (Safari, "Add to Home Screen"), plain HTML/JS, no build step.
- **2D top-down now, 3D behind-the-kart later.** Game logic (`public/js/game/`) never draws;
  drawing lives only in `public/js/render/`. A 3D view = a new renderer with the same
  `createRenderer(canvas) -> { draw(state) }` shape. Tracks are data (centerline + width).
- **Hosting:** GitHub (code) + Render.com free **Web Service** (`npm start`) serving the game
  and, from step 2, the multiplayer connection. Free tier sleeps when idle (~30–60s wake-up).
- **Kid-friendly:** difficulty is chosen *per player* (Easy/Normal/Hard), auto-gas option,
  soft walls, steering assist on Easy, wide tracks. Catch-up boost comes with multiplayer.
- **Characters** are original (placeholder names, to be renamed / replaced by drawings):
  Sora, Hana, Juno (idol demon-hunter trio), Scarlet (thief in red coat),
  Ember (red-haired rebel princess), Mochi & Pepper (cats). See `public/js/game/characters.js`.

## Milestones
- [x] **Step 1 — Drive:** one kart, one track (Sunny Loop), touch buttons, laps, timer, menu.
- [ ] **Step 2 — Online:** room codes, two players see each other race (WebSocket on server.js),
      deploy to Render.
- [ ] **Step 3 — Real race:** countdown, positions (1st/2nd), finish screen with both results,
      catch-up boost for whoever is behind.
- [ ] Later ideas: items, drift + boost pads, more tracks, sounds/music, AI racers,
      daughter's drawings as characters, 3D view.

## Layout
- `server.js` — tiny Node web server (no dependencies).
- `public/js/game/` — track geometry, physics, characters (pure logic, tested in `test/`).
- `public/js/render/render2d.js` — top-down drawing.
- `public/js/input/controls.js` — on-screen buttons + keyboard.
- `public/js/main.js` — menu, game loop (fixed 60 Hz physics).

## Dev
- `npm start` then open http://localhost:3000 (arrow keys / WASD work on a computer).
- `npm test` — physics tests (robot driver laps the track on every difficulty).
