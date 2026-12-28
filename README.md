<div align="center">

# 🚌 Mogdo Track · মুগ্ধ ট্র্যাক

**A Three.js driving sandbox you can play right in the browser — no build step, just open the page and drive.**

Made and customized by **Soriful Islam Mogdo / Mogdo Studio** on top of the open-source RaceTrack base.

[![Three.js](https://img.shields.io/badge/Three.js-r165-000000?style=flat&logo=three.js&logoColor=white)](https://threejs.org/)
[![No build](https://img.shields.io/badge/build-none-brightgreen?style=flat)](#quick-start)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare%20Pages-live-F38020?style=flat&logo=cloudflare&logoColor=white)](https://mogdo-track.pages.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg?style=flat)](#mit-licensing--attribution)

**▶ Play now: [mogdo-track.pages.dev](https://mogdo-track.pages.dev/)**

<img src="assets/image.png" alt="Mogdo Track 4-zone marathon circuit preview — map, elevation profile and feature cards" width="820" />

<img src="assets/circuit-map.png" alt="Mogdo Track 4-Zone Marathon Circuit map — 5.09 km loop: City → Mountain → Beach → Desert → City, with terrain, sea, beach and desert" width="720" />

</div>

## About Mogdo Track

**Mogdo Track (মুগ্ধ ট্র্যাক)** is a low-poly driving sandbox for desktop and mobile
browsers. The live site runs on Cloudflare Pages at
[**https://mogdo-track.pages.dev/**](https://mogdo-track.pages.dev/); `netlify.toml`
is kept as an alternative host. It runs as plain HTML, CSS and ES modules, and loads Three.js from the project itself
through an import map. PWA features, service workers and APK wrappers are deliberately
not part of this release.

The latest pass rebuilds the track as one larger **4-zone marathon circuit**
(**City → Mountain → Beach / Coast → Desert → City**, about **5.09 km**), adds a real
beach shoreline and sea, dynamic random rain, 20 active vehicles with solid collisions,
a 20-vehicle garage with a procedural motorcycle, a compact liquid-glass HUD, and
responsive scaling for every aspect ratio.

## Features

### The 4-zone marathon circuit (single continuous loop, ≈ 5.09 km)
- **One closed loop, zero overlaps:** a convex rounded-rectangle loop (`halfX 820`, `halfZ 560`, `centerZ 30`, corner radius `260 m`) with a gentle S-bow on each straight (`sweep 20 m`) and four wide sweeping corners — **no internal cross-roads, no shortcuts, no overlapping lanes**. Control points are generated every 26 m along the loop and joined with one closed centripetal Catmull-Rom spline. The verifier measures a 284 m closest non-adjacent approach (the road is 15 m wide) and a 170 m minimum corner radius.
- **Zone flow (clockwise, start/finish on the bottom city straight):**
  - **City 0.00 → 0.26** — start/finish gantry, generated city blocks, avenues, streetlights and parks.
  - **Mountain 0.26 → 0.58** — long climb on the right-hand side and top straight to a **58 m crest** (max grade 11.9 %), instanced trees, rocks and boulders on the outer slopes.
  - **Beach / Coast 0.58 → 0.77** — the road drops from the coastal bluff to a sea-level beach highway: sand shoreline, water plane at −0.65 m, embankment strip, shoreline barrier posts, palm trees, parasols with towels, beach huts and shore rocks.
  - **Desert 0.77 → 0.88** — open desert highway with dunes, rocks and roadside markers on the left straight.
  - **City return 0.88 → 1.00** — bottom-left corner back onto the city finish straight.
- **Terrain generated from the road:** [`src/scene/terrain.js`](src/scene/terrain.js) builds one vertex-coloured height field where every vertex asks the circuit for its nearest road point. Under the road and shoulder the terrain is a carved shelf at `roadY − zoneClearance` (0.4 m city, 1.8 m mountain, 1.2 m beach, 0.8 m desert), flat out to 26 m, then blended over 40 m to natural mountains, beach sand, sea basin and dunes. The verifier confirms the asphalt is always above the terrain beneath it (smallest margin 0.36 m, clearance target 0.4–1.8 m).
- **Hard clearance corridors:** every tree, rock, palm, parasol, hut, marker, barrier post and shoreline rock is placed through `safeSpot()`, which checks the distance to the centre line against `PROP_MIN` (road half 7.5 m + shoulder 9.5 m + 5 m = 22 m). The verifier inspects all 774 instanced props: the closest sits 22.0 m from the centre line. Street-light poles stand outside the guardrail at 10.0 m (`TRACK.clearRadius` is 9.3 m).
- **Sealed guardrails, smooth slides:** continuous guardrail walls on both sides for the whole lap (no openings, no cross-road barriers). Wall contact slides and scrapes the car along the rail (no snag, no dead stop) and containment keeps every vehicle inside the corridor.
- **Finish flow:** crossing the City finish line after a full marathon lap ends the race and opens the **Finish Summary** with lap time, rank, stars, trophies earned and **Restart / Next Challenge** buttons. Closing the summary without restarting lets you drive on for another lap.

### Vehicles: 20 selectable, 12–20 active, solid collisions
- **20 selectable vehicles** in the garage: Sedan, Sedan Sport, Hot Hatch, GT Racer, Concept X, Kart, Kart Turbo, Taxi, SUV, SUV Luxury, Van, Courier Van, Truck, Flatbed Truck, Firetruck, Ambulance, Tractor and two buses (City Bus 36 seats, Mini Bus 22 seats), plus the **Motorcycle**.
- **Procedural motorcycle:** the Kenney car kit has no bike model, so [`src/Vehicle.js`](src/Vehicle.js) builds a real motorcycle from shared geometry and materials (tank, seat, engine, frame, forks, handlebar, exhaust, fender, cowl, two wheels). It has its own lean physics (leans into corners up to 31° about the tyre contact line), a closer/lower chase camera, sharper steering and a smaller guardrail corridor half-width so it fits the lanes.
- **20 rival entries, 12 / 16 / 20 active vehicles:** `ACTIVE_VEHICLE_TARGET = { low: 12, medium: 16, high: 20 }`. Weak devices and the Low density run 12 active vehicles; touch devices auto-select 16; desktop auto selects all 20. Rivals mix fast racers (GT Racer, Concept X, Hot Hatch, Sport Sedan, Kart Racer), medium traffic (Taxi, SUV, Sedan, Ambulance, Lux SUV) and slower traffic (Van, Mini Bus, Box Truck, Flatbed, Fire Engine, City Bus) with different paces, so overtaking opportunities appear throughout the lap.
- **Lane spacing, overtaking and recovery:** four racing lanes at ±2.7 m and ±5.4 m; AI checks the car ahead, picks a free lane, avoids merging into the player, and recovers from a pile-up after 3.2 s stuck (fresh lane, reset hint, rolling start). Rivals further than 240 m from the player (beyond the fog) update at 20 Hz to keep 20 cars cheap on weak phones.
- **Solid vehicle-to-vehicle collisions (no ghosting):** [`src/core/vehicleCollisions.js`](src/core/vehicleCollisions.js) resolves player ↔ rival and rival ↔ rival contact as circle collisions with positional separation and a velocity impulse (restitution 0.25). Speeds are written back along each heading and a lateral component deflects the heading, so a rear-end hit slows the car behind and shoves the car in front, and a side-swipe deflects both vehicles. Adjacent lanes (2.7 m apart) still allow clean overtaking.
- **Vehicle physics:** Ackermann steering, slip-angle drift, grip-limited yaw, load transfer and suspension, with speed-sensitive steering.

### Dynamic random rain weather
- **Auto weather (default):** [`src/core/rainScheduler.js`](src/core/rainScheduler.js) brings a random shower every 22–55 s; each shower lasts 14–32 s and then stops — rain is **never permanently on**. A toast announces the shower start and stop, and the first shower arrives after roughly 10–16 s of play.
- **Visible rain and wet road:** slanted line-streak rain follows the car and fades in over ~0.8 s; the road, kerbs, city ground, finish tiles and water become darker and glossier (`setWetness`) so wet tarmac catches headlights and sky.
- **Toggleable:** Settings → Weather has **Auto (random showers)**, **Clear** and **Rain**; `Y` toggles manual rain on/off. Low-end devices use 240 streaks instead of 600–650 and a smaller rain area.

### HUD, controls and responsive scaling
- **Compact liquid-glass HUD:** small translucent panel (`rgba(10,16,26,0.2)`, `backdrop-filter: blur(14px) saturate(150%)`, 1px white border, text shadow), 162 px wide on desktop, 140 px on phones, and a two-column 96 px + 118–156 px layout on short landscape phones. Speedometer, gauge, coins, points, lap/time/best/status and chips stay readable without covering the road.
- **Responsive on every screen:** [`src/core/renderer.js`](src/core/renderer.js) binds `resize`, `orientationchange`, `visualViewport` (resize + scroll), `pageshow`, `visibilitychange` and `fullscreenchange`. Each event immediately syncs `renderer.setSize(width, height, false)`, DPR (clamped), `camera.aspect = width / height` and `camera.updateProjectionMatrix()`, then re-syncs on the next frame and after 120 ms / 420 ms so a phone rotation settles correctly. There is **no fixed portrait aspect lock** on the canvas or container; the canvas fills the live viewport in 9:16, 16:9, tablet, laptop and ultrawide desktop.
- **Touch and keyboard controls in safe areas:** sticky analog steering pad, gas/brake/reverse/handbrake pedals, horn, camera and Unstuck buttons, all positioned inside `env(safe-area-inset-*)` for both orientations. Keyboard: WASD/arrows, Space handbrake, E horn, C camera, P autopilot, O traffic, G ghost, M/R minimap/line, L/N lights/lighting, Y rain, T/V tuning/debug, F perf overlay, H help, X mute, Q settings, U/Backspace Unstuck.
- **Dynamic viewport units:** `100dvh` with a `100vh` fallback, safe-area padding on boot, start, settings, summary and toast.

### Ranking, stars and trophies
- Live standings board (top 8 + your own row) behind the compact HUD; race position is also tracked at 4 Hz inside the marathon ranking module.
- Trophy collection in `mogdotrack.trophies.v1`: First Lap, Speed Demon, On Par, City Sprint, Mountain Climber, Coastal Cruiser, Desert Storm, Race Winner, Podium Finisher, Triple Crown, Marathon Master, 3-Star Driver, 5-Star Legend.
- Star rating (1–5) combines finishing position and lap time against the 5-minute par time. The Finish Summary shows **time, rank, stars and the trophies earned** with Restart / Next Challenge.

### Performance and stability
- **DPR tiers:** high quality caps DPR at 2; low-end caps at **1.25**; very weak phones (≤ 2 GB RAM or 2 cores) cap at **1.0**. Adaptive DPR steps down by 0.2 when the measured frame rate stays under 30 fps (floors 1.0 desktop / 0.85 low-end / 0.72 very weak).
- **Allocation-free hot paths:** the vehicle physics step reuses scratch vectors and matrices; track queries (`trackPath.nearest`, `sample`) write into caller-owned results; camera, lights, shadow focus, weather, standings and marathon ranking allocate no objects per frame. The old shadow-focus `focus.clone()` and the per-step position objects in the marathon ranking were removed.
- **Instancing and pooling:** guardrails, posts, kerbs, lane dashes, finish tiles, gantry, street lights, all zone props (774 instances) are instanced meshes; street lights use a 4-light PointLight pool; exhaust particles are one pooled `Points` buffer. Off-screen AI throttling (240 m LOD) keeps 20 vehicles cheap; weather hidden when inactive; minimap redraws at 20 Hz; HUD at 12 Hz; standings at 4 Hz.
- **WebGL context-loss recovery:** `webglcontextlost` prevents the default and pauses rendering; `webglcontextrestored` clears the guard, dispatches `mogdo:contextrestored`, and the resize wiring forces a full size/camera/shadow re-sync so the game resumes on the same canvas. Renderer creation retries with lighter options and a fresh canvas on weak GPUs, with a WebGL1 fallback.
- **Other features kept:** lap timing with sector checkpoints, ghost of the best lap, 3 world scenarios (City Circuit, Country Track, Free Roam), 3 play styles (Free drive, Stop-to-stop bus, Chase / Weaving Rush), coins with combo scoring, boost and shield pickups, live tuning panel, day/evening/night/load-shedding lighting with an auto day cycle, procedural Web Audio, Bangla-first UI with English toggle, records saved in the browser.

## Quick start

```shell
# Any static file server, for example
python3 -m http.server 8000
# or
npx serve -l 8000
```

Then open **http://localhost:8000**. Opening the file directly with `file://` will not
work — ES modules and `fetch()` on the GLB files both need HTTP.

Checks (no build step, Node 18+):

```shell
npm run check                 # every referenced model, preview and texture is on disk
node scripts/verify-track.mjs # loop length, no overlap, corners, grades, zones, terrain clearance, prop corridor
node scripts/verify-features.mjs # lineup, active vehicle counts, solid collisions, random rain, resize wiring
```

## Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` / arrow keys | Throttle, steer, brake / reverse |
| `Space` | Handbrake (kicks the rear out) |
| `E` | Horn (press twice quickly for the double horn) |
| `C` | Camera: chase → hood → orbit |
| `P` | Autopilot |
| `O` | AI traffic on/off |
| `G` | Best-lap ghost |
| `M` / `R` | Minimap / racing line |
| `L` / `N` | Headlights / lighting preset (day → evening → night → load-shedding) |
| `Y` | Rain on / off (manual override; Auto gives random showers) |
| `T` / `V` | Tuning panel / waypoint debug |
| `F` | FPS + runtime console error overlay |
| `H` | Help panel |
| `X` | Mute / unmute audio |
| `Q` | Settings panel (Esc closes it) |
| `U` / `Backspace` | Unstuck: put the vehicle back on the lane |

On touch devices the on-screen steering pad and pedals appear after Start. The
steering pad on the left is relative: drag from where your thumb lands, and the
steering eases back to centre when you lift your thumb. The right side has
driver-style pedals for gas, brake, reverse and handbrake, plus horn, camera and
Unstuck buttons. The layout follows the notch and home-indicator safe areas in both
portrait and landscape.

## Settings and saved data

Open **Settings** (`Q`) for language (বাংলা / English), mute, volume, vibration,
lighting preset, weather (**Auto / Clear / Rain**), AI traffic density
(Auto / Low / Medium / High), graphics quality (Auto / Low-end / High) and touch
control mode.

**Low-end mode** (chosen automatically on phones, 2–4 GB RAM devices and two-core
machines, or set by hand) trades detail for stable frame pacing:

- DPR capped at **1.25** (high quality uses 2); very weak devices (2 GB / 2 cores) cap at **1.0**
- adaptive DPR steps it down (0.2 at a time) when the average frame rate stays under 30 fps
- shadows off, basic shadow map when enabled
- 12 active vehicles instead of 16–20; rivals beyond 240 m update at 20 Hz
- lighter terrain mesh (26 m cells instead of 13 m) and 52 trees instead of 120
- 240 rain streaks (600–650 normally), fewer beach and desert props
- smaller WebGL buffers and no exhaust particles on AI cars

Storage keys are split on purpose:

- `racetrack.car.v1`, `racetrack.scenario.v1`, `racetrack.tuning-preset.v2`,
  `racetrack.lap-times.v2`, `racetrack.ghost.v2` — the original saves, left untouched.
- `mogdotrack.settings.v1`, `mogdotrack.records.v1`, `mogdotrack.score.v1`,
  `mogdotrack.marathon.v1`, `mogdotrack.trophies.v1` — Mogdo Track settings, best fare /
  distance / route time / top speed, coin / lap / race-win score, marathon progress and
  trophies. The reset buttons in Settings clear only keys that start with `mogdotrack.`.

No PWA manifest, service worker or APK wrapper is included in this release.

## Circuit reference

All of the track lives in [`src/scene/track.js`](src/scene/track.js); the terrain,
beach and props are generated from it.

| Zone | Arc fraction | Highlights |
| --- | --- | --- |
| City (start/finish) | 0.00 – 0.26 | Gantry, finish tiles, buildings, avenues, streetlights |
| Mountain | 0.26 – 0.58 | Climb to 58 m crest, trees, rocks, boulders, carved ridge shelf |
| Beach / Coast | 0.58 – 0.77 | Sand shoreline, sea basin and water plane, embankment, barriers, palms, parasols, huts |
| Desert | 0.77 – 0.88 | Dunes, rocks, roadside markers |
| City return | 0.88 – 1.00 | Bottom-left corner and finish straight |

Loop facts verified by `node scripts/verify-track.mjs`:

- spline length **5087 m** (loop perimeter 5074 m), 195 control points
- closest non-adjacent approach **283.9 m** → no overlap, crossing or shortcut
- minimum corner radius **170 m**, net heading change −360.0°
- maximum grade **11.9 %** at u = 0.545
- smallest road-to-ground margin **0.36 m**; terrain mesh vertices inside the shelf stay below the road
- mountain rises above the ridge road 70 m outside at u = 0.40; dry beach sand and a sea bed below −0.65 m both exist beside the Beach zone
- 774 instanced props checked, closest to the centre line **22.0 m** (hard corridor); street-light poles at 10.0 m (outside rails)

### Rebuilding the map preview

`assets/circuit-map.png` and `assets/image.png` are generated from the live track and
terrain data, so they always match the circuit:

```shell
node scripts/export-map-data.mjs /tmp/mogdo-map-data.json
python3 scripts/generate-map-preview.py /tmp/mogdo-map-data.json assets   # needs Pillow
```

## Free Roam

No circuit, no timing: the city fills a grid with branching side streets, you start at an intersection and drive wherever you like. The HUD turns into a trip computer —
distance, elapsed time and top speed instead of laps. `createCityCollider` in
[`src/scene/city.js`](src/scene/city.js) buckets building footprints onto the grid and
pushes the car out along the shallower overlap axis; the sun and its shadow frustum
follow the car; the rivals become cruise traffic; and `Backspace` drops you back onto
the nearest street.

## The city

The city is generated at startup from 1×1 tiles of the Kenney city-builder kit, not
placed by hand. For every cell of the 8-metre grid, [`src/scene/city.js`](src/scene/city.js)
asks the track centre line how far away it is. On the marathon circuit, city tiles are
placed only in the City ranges (`cityRanges: [[0.88, 1.0], [0.0, 0.245]]`) and within
`cityMaxDistance` (128 m) of the centre line, fading out from `cityFalloffStart` (72 m),
so the Mountain, Beach and Desert zones stay open. Nothing is placed within
`trackClear` (23 m); pavement runs to `sidewalk` (30 m).

The street network uses two grids: a main street every 4 cells and a staggered
secondary street every 9 cells (offset by 4), which creates branching side streets and
avenues. Every street cell reads its four neighbours as a bitmask and picks straight,
corner, T-junction or crossroads with the matching rotation, so the grid closes off
cleanly where it meets the circuit. Placement is driven by a hash, so the city looks
identical on every reload. The entire city costs **14 extra draw calls** — one
InstancedMesh per model type.

## Deploying

### Cloudflare Pages (primary)

The live site is **[https://mogdo-track.pages.dev/](https://mogdo-track.pages.dev/)**.
Mogdo Track is a pure static site with no build step.

1. In Cloudflare Pages: create a project and connect `sorifulislammogdo/mogdo-track`.
2. Framework preset: **None**. Build command: leave empty. Output directory: `.`.
3. Save and deploy. Every push to `main` publishes to https://mogdo-track.pages.dev/.

`netlify.toml` sets the publish directory to the repository root, adds basic security
headers and long cache headers for model and image assets. There is no build command,
no service worker and no offline cache.

### Netlify (alternative)

**Option A — Git deploy:**

1. In Netlify: **Add new site → Import an existing project** → pick this repository.
2. Build command: leave empty. Publish directory: `.` (already set in `netlify.toml`).
3. Deploy. Every push to the production branch republishes the site.

**Option B — Drag and drop:**

1. Run `npm run check` first so no referenced model is missing.
2. Drag the project folder onto the Netlify **Deploys** page.

After deploy, open the site and confirm in the browser console that there are no 404
errors for `.glb`, `.png` or module files.

The repository also contains the GitHub Pages workflow
([`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)) from the
upstream base. It stages only runtime files (GLB models, previews, `src/`, HTML/CSS)
and skips the Car Kit's FBX/OBJ source formats.

## Project layout

```
src/
├── main.js                     Bootstrap, game loop, rain scheduling, finish flow
├── input.js                    Keyboard with edge detection and focus reset
├── Vehicle.js                  Physics, model wheels, lamps, exhaust, procedural motorcycle
├── config/
│   ├── vehicleConfig.js        Base values + merge logic (incl. motorcycle tuning)
│   ├── carCatalog.js           20 playable cars, 20 rival entries, active counts, props
│   └── cityCatalog.js          City models and grid parameters
├── core/
│   ├── assetLoader.js          GLB cache, shared material/texture per kit
│   ├── instancing.js           InstancedMesh helpers
│   ├── trackPath.js            Allocation-free track geometry queries
│   ├── pathDriver.js           Pure-pursuit driver (autopilot + AI)
│   ├── collisionSystem.v2.js   Props, guardrail corridor containment, smooth wall slide
│   ├── vehicleCollisions.js    Solid vehicle-to-vehicle impulse collisions (no ghosting)
│   ├── aiRivalsController.v2.js Rival driver, lanes, levels, LOD, recovery, laps
│   ├── rainScheduler.js        Random, non-permanent rain showers (auto / on / off)
│   ├── cameraController.js     Chase / hood / orbit, motorcycle framing
│   ├── renderer.js             DPR caps, resize / orientation / visualViewport sync, context loss
│   ├── marathonRanking.js      Position, stars, par times, trophies
│   ├── coins.js, checkpoints.js, weaveSystem.js, lapController.js, …
├── scene/
│   ├── createScene.js          Assembles the world per game mode
│   ├── city.js                 City grid, avenues, districts, props, collision
│   ├── track.js                Single loop: road, kerbs, gantry, sealed rails, zone data
│   ├── terrain.js              Carved terrain + sea / beach / dune height field
│   ├── zoneProps.js            Mountain, beach and desert instanced props + hard corridor
│   ├── weather.js              Dust + fade-in rain streaks, wet-road hook
│   ├── materials.js            Shared materials + wet-road sheen
│   └── lights.js, environment.js, coinField.js, pickupField.js, routeMarkers.js
└── ui/
    ├── hud.js                  HUD, standings (top 8 + player), toasts, perf overlay
    ├── startOverlay.js         Vehicle picker (previewId + procedural skip), loading screen
    ├── settingsPanel.js        Settings incl. Weather Auto / Clear / Rain
    └── summaryModal.js         Trip + marathon Finish Summary (time, rank, stars, trophies)
scripts/
├── check-assets.mjs            Referenced model / preview / texture check
├── verify-track.mjs            Geometry, clearance, zones, prop corridor checks
├── verify-features.mjs         Lineup, active counts, collisions, random rain, resize wiring
├── export-map-data.mjs         Exports track + terrain data for the preview
└── generate-map-preview.py     Draws assets/circuit-map.png and assets/image.png (Pillow)
```

## Customising

**Add a car** — add an entry to [`src/config/carCatalog.js`](src/config/carCatalog.js).
The `id` is the file name in the kit (without `.glb`); the card image is picked up from
`Previews/<id>.png` automatically (`previewId` overrides it for procedural vehicles):

```js
{ id: 'garbage-truck', name: 'Garbage Truck', klass: 'Utility', bodyLength: 5.4,
  dynamics: { maxSpeed: 12, accelRate: 6.5, gripLimit: 8 } }
```

**Active vehicles** — edit `ACTIVE_VEHICLE_TARGET` in `carCatalog.js` (or `TRAFFIC_COUNTS`
in `aiRivalsController.v2.js`) and the `RIVAL_CARS` list (20 entries).

**Handling** — tweak live with `T` and save a preset, or change the starting values in
[`src/config/vehicleConfig.js`](src/config/vehicleConfig.js). The motorcycle's lean
limit and camera framing live in its `motorcycle: { maxLeanAngle, leanSpeedFactor,
cameraHeight, cameraDistance, lookHeight }` block.

**Track** — loop size, sweep, elevation profile and zone ranges live in `LOOP`,
`ELEVATION_KEYS` and `ZONE_FRACTIONS` in [`src/scene/track.js`](src/scene/track.js).
After a change, run `node scripts/verify-track.mjs` and regenerate the map preview.

**Weather** — random shower timing is configured at the `createRainScheduler({...})`
call in `main.js` / the defaults in [`src/core/rainScheduler.js`](src/core/rainScheduler.js).

**Scoring** — coin, lap, win, checkpoint, near-miss and evade point values live at the
top of [`src/core/coins.js`](src/core/coins.js). Stars, par times and trophies live in
[`src/core/marathonRanking.js`](src/core/marathonRanking.js).

**City** — block size, street spacing, avenue width, green ratio and extent live in
`CITY_LAYOUT` (City Circuit) and `FREEROAM_LAYOUT` (Free Roam) in
[`src/config/cityCatalog.js`](src/config/cityCatalog.js).

**Branding** — the page title and meta tags live in [`index.html`](index.html). The
start screen and HUD brand labels are also in `index.html`, styled by [`style.css`](style.css).

## Coordinate system

Forward is `+Z`, up is `+Y`, which puts the car's **left** side on `+X`
(`right = forward × up`). A positive steering angle means a left turn, and increasing
`heading` rotates to the left. The Kenney models follow the same convention
(`wheel-front-left` sits at `+X`), which is why their wheels can be adopted directly.

## Built with

- [Three.js r165](https://threejs.org/) via the local `three.module.min.js` and import map (`three`, `three/addons/`)
- Vanilla ES modules, no bundler, no build step

### Assets

| Pack | Used for | Source | Licence |
| --- | --- | --- | --- |
| Kenney **Car Kit** | Vehicles, cones, debris | [kenney.nl](https://kenney.nl/assets/car-kit) | CC0 |
| Kenney **Starter Kit: City Builder** | Buildings, roads, pavements, parks | [github.com/KenneyNL](https://github.com/KenneyNL/Starter-Kit-City-Builder) | CC0 (repo code MIT) |
| Procedural motorcycle | Player bike model (built in code) | Mogdo Track | MIT |

Details in `assets/kenney_car-kit/License.txt` and `assets/kenney_city-kit/CREDITS.txt`.

Both kits texture their models with a file called `colormap.png` — but they are **two
different palettes**. [`src/core/assetLoader.js`](src/core/assetLoader.js) therefore
shares material and texture *per kit* (keyed by directory) rather than globally.

## MIT Licensing & Attribution

Mogdo Track (মুগ্ধ ট্র্যাক) is released under the **MIT License only**. No Apache-2.0
license is added, and no other license is mixed in. See [`LICENSE`](LICENSE),
[`NOTICE`](NOTICE) and [`CREDITS.md`](CREDITS.md) for the full text and credits — they
are kept intact from the upstream base and the Mogdo Studio customization layer.

| Layer | Owner | License |
| --- | --- | --- |
| **Upstream base:** RaceTrack (Three.js car game) — source code and architecture | RaceTrack contributors | MIT (original `LICENSE` preserved intact) |
| **Upstream 3D assets:** Kenney Car Kit and Kenney Starter Kit: City Builder models, textures and previews | Kenney (kenney.nl) | CC0 1.0 Universal |
| **Downstream customization:** Mogdo Track / মুগ্ধ ট্র্যাক — rebranding, hosting baseline, 4-zone circuit, weather, vehicle lineup and gameplay upgrades | Soriful Islam Mogdo / Mogdo Studio | MIT |

- The original upstream MIT copyright notice in [`LICENSE`](LICENSE) is kept unchanged.
- Attribution for the upstream base, CC0 assets and the Mogdo Track customization layer
  (Soriful Islam Mogdo / Mogdo Studio · মুগ্ধ স্টুডিও) is recorded in [`NOTICE`](NOTICE)
  and [`CREDITS.md`](CREDITS.md), and shown in the start-screen footer.
- Three.js is MIT licensed (the local runtime copy is used through the import map).

---

<div align="center"><b>শুভ যাত্রা · Have a safe trip 🚌</b></div>
