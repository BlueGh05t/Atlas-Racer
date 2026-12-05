# Atlas Racer — Plan

A family kart racer (original characters) for iPad/iPhone, played online between two houses.
Built in small, playable steps. Each session should end with a playable, committed checkpoint.

## Decisions
- **Web game** (Safari, "Add to Home Screen"), plain HTML/JS, no build step.
- **3D behind-the-kart view** (three.js, vendored in `public/vendor/`, no CDN). Game logic
  (`public/js/game/`) never draws; drawing lives only in `public/js/render/`. The old top-down
  view still works via `?view=2d` (and is the automatic fallback if 3D fails).
  Tracks are data (centerline + width).
- **Hosting:** GitHub (code) + Render.com free **Web Service** (`npm start`) serving the game
  and, from step 2, the multiplayer connection. Free tier sleeps when idle (~30–60s wake-up).
- **Kid-friendly:** difficulty is chosen *per player* (Easy/Normal/Hard), auto-gas option,
  soft walls, steering assist on Easy, wide tracks. Catch-up boost comes with multiplayer.
- **Characters** are original (placeholder names, to be renamed / replaced by drawings):
  Sora, Hana, Juno (idol demon-hunter trio), Scarlet (thief in red coat),
  Ember (red-haired rebel princess), Mochi & Pepper (cats). See `public/js/game/characters.js`.

## Milestones
- [x] **Step 1 — Drive:** one kart, one track (Sunny Loop), touch buttons, laps, timer, menu.
- [x] **Step 1b — 3D + polish:** 3D chase camera, 3D character models (`render/figures.js`)
      with menu portraits, mini-map (`render/minimap.js`), touch controls rewritten with iOS
      touch events, GO always visible (auto-gas cruises at 70%, GO = full speed), STOP brakes
      to a halt before slowly reversing.
- [x] **Step 1c — Camera + sound:** raised over-the-head chase camera; all sound generated in
      code (`public/js/audio/sound.js`, Web Audio, no files): engine hum by speed, grass rumble,
      wall bump, lap chime, finish fanfare, original music loop. 🔊 / 🎵 toggles in the HUD.
- [x] **Step 1d — Sound mix:** music leads (2-part original loop with chords + drums);
      character voice reactions (synth "Wheee!", "Oof!", "Yay!", meows for cats, per-character
      pitch); tire roll + squeal on turns; engine pushed to the background. All levels are in
      the `MIX` table at the top of `sound.js`.
- [x] **Step 2 — Online:** "Play online 🌐" → *Create a race* gives a 4-letter code (no I/O);
      the other device types it in (or opens a shared `/?room=CODE` link). Lobby shows both racers
      with their own character + difficulty; the host taps Start → both get 3-2-1-GO together.
      Each device runs its own kart's physics and sends position 20×/s over a WebSocket (`/ws`,
      `ws` package in `server.js`, which only matches players and relays). The other kart is
      smoothed ~110 ms behind (`public/js/net/online.js`). Gentle bumps: each device pushes only
      its own kart away (`bumpKart` in `physics.js`). Toasts for "X left the race" / lost
      connection; ☰ or "Race again" returns to the lobby. Finish screen shows the other's time.
      Tested with two emulated devices (iPad + iPhone) in Chromium; still to confirm on real
      Safari on Render. Not yet: reconnect after the iPad sleeps (you rejoin with a new code).
- [x] **Step 2b — Vehicles + Coral Reef:** pick a vehicle and a track in the menu (saved).
      *Vehicles* (`game/vehicles.js`, multipliers on top of difficulty; big differences by design):
      **Kart** all-rounder; **Hot Rod** ~20% faster top speed but slow to pick up speed, turns
      wider the faster it goes, hates grass; **Hovercraft** keeps its speed on grass/sand and
      slides through turns (travel direction lags where it points). Robot tests: with clean
      driving Hot Rod > Kart > Hovercraft; with sloppy button-steering the Hovercraft is easiest.
      3D models in `figures.js` (spinning fan, chrome engine + flames). Own engine sounds.
      *Coral Reef* (`track.js`, twistier, S-bend by a shipwreck): underwater world in
      `render3d.js` — coral, swaying kelp, fish schools, rising bubbles, light rays, treasure
      chest, bubble helmets on racers; its own dreamy music loop + bubble sounds (`sound.js`).
      Track colours are data (`colors`), used by 3D, 2D and the menu thumbnails.
      Online: each player's vehicle is shown; the host picks the track in the lobby.
      Online countdown now runs on the real clock (a slow device used to say GO late).
- [x] **Step 2c — Our artist's characters + track:** from the daughter's drawings.
      **Harold** (funny Christmas tree who loves presents): `look.kind: 'tree'` in `figures.js`
      — spiky zig-zag branch tiers, clear front with big eyes + smile, two strings of
      multicoloured lights, red/gold ornaments, gold star, trunk, wrapped present. Voice `tree`:
      "ho ho ho", giggles (also every ~10 s while driving), boing/honk on bumps, jingle +
      belly laugh at the finish. **Filomena** (sweet cat-girl who loves ice cream): human model
      with cat ears, long hair, closed happy eyes with lashes, collar, dress, gloves with a
      triangle opening, tabby tail, chocolate ice cream held up high. Voice `catgirl`: mews and a
      loud purr (also while driving). Her original drawings are in `public/art/` and pinned to
      their menu cards as a tiny sticker (top right). Characters can set their own portrait camera.
      **Atlas' super track** traced from her map (`track.js`, drawing pixels × 2.2), corners
      rounded by `roundCorners()` (track `cornerRadius`), her lake (with the little "m" waves),
      bush and trees as `scenery`. Tests check the lake/bush stay off the road.
- [x] **Step 2d — Race intro + polish:** every race opens with a camera flyover
      (`introCamera()` in `render3d.js`): it starts past the start arch looking back at the
      racers, swoops in low round your side, and lands exactly on the chase view. 6 s from
      start to GO (`INTRO_TOTAL` in `main.js`), 3-2-1 over the last 3 s; driving buttons fade
      in for the countdown. Solo: tap anywhere to skip to 3-2-1. Online: no skip, both devices
      start the clock when the start message arrives, so GO stays together. Harold and
      Filomena are louder (`voiceGain` on a character boosts its voice and its noises).
- [x] **Step 2e — More from our artist: Lucy, Sandy, Mia + Christmas Wonderland.**
      New `look` options in `buildHuman` (figures.js): `hairStyle` sidePony / curlyFringe /
      braids, `hat: {color, band: 'fur'|'bobbles', pom}` (floppy elf hat), `elfEars`, `necklace`,
      `bracelets`, `sparkles`, `hemBobbles`, `belt`, `star`, `lashes: false`. **Lucy** (fun,
      loves pretty colorful dresses): purple sparkly dress, pearls, flower ponytail; voice
      `sparkle` (twirly chimes). **Sandy** (whimsical Christmas boy who loves elves): red elf
      hat, curls, green tunic with a gold star; voice `jingle` (sleigh bells). **Mia** (a real
      elf obsessed with Christmas): green bobble-trim hat, elf ears, blonde braids with red
      bows; voice `elf` (tiny giggles + bells, giggles while driving). Voices fall back to the
      `human` lines when a kind has none. Menu: all 12 racers in one row; the selected racer's
      blurb shows once underneath. **Christmas Wonderland** (`xmasWonderland`, theme `snow`)
      traced from her map: start at her "Finish" gate, `scenery` = her two decorated trees with
      presents, her snowballs (some are snowmen), the snowy ridge across the middle. 3D:
      `buildSnow()` in render3d.js — snow, candy-cane curbs, red/green walls, twinkly lights
      (one InstancedMesh, recoloured in turns), snowy pines, falling snow (Points). Own music
      `snow` (bells, oom-pah bass, sleigh bells). Test keeps her scenery off the road.
- [ ] **Step 3 — Real race:** positions (1st/2nd), positions (1st/2nd), finish screen with both results,
      catch-up boost for whoever is behind.
- [ ] Later ideas: items, drift + boost pads, more tracks, AI racers,
      more of the daughter's characters (same recipe: a `look` in `characters.js` + a builder in
      `figures.js` + a voice in `sound.js`). Adding a track = a `TRACKS` entry (points + colors +
      theme); a new theme also needs a `build<Theme>` scenery function in `render3d.js`.

## Layout
- `server.js` — tiny Node web server + multiplayer rooms (only dependency: `ws`).
- `public/js/game/` — tracks (data + geometry), physics, characters, vehicles (pure logic, tested in `test/`).
- `public/js/render/render3d.js` — 3D world + chase camera. `figures.js` — kart/character models.
- `public/js/render/minimap.js` — mini-map. `render2d.js` — old top-down view (`?view=2d`).
- `public/js/input/controls.js` — on-screen buttons + keyboard.
- `public/js/net/online.js` — WebSocket client + smoothing of the other player's kart.
- `public/js/main.js` — menu, game loop (fixed 60 Hz physics).

## Dev
- `npm start` then open http://localhost:3000 (arrow keys / WASD work on a computer).
- `npm test` — physics tests (robot driver laps the track on every difficulty) + online tests
  (rooms/relay through the real server, bumps, smoothing).
- Online on one computer: open http://localhost:3000 in two windows, create in one, join in the other.
