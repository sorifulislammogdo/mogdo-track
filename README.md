<div align="center">

# 🚌 Mogdo Track · মুগ্ধ ট্র্যাক

**A Three.js driving sandbox you can play right in the browser — no build step, just open the page and drive.**

Made and customized by **Soriful Islam Mogdo / Mogdo Studio** on top of the open-source RaceTrack base.

[![Three.js](https://img.shields.io/badge/Three.js-r165-000000?style=flat&logo=three.js&logoColor=white)](https://threejs.org/)
[![No build](https://img.shields.io/badge/build-none-brightgreen?style=flat)](#quick-start)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare%20Pages-live-F38020?style=flat&logo=cloudflare&logoColor=white)](https://mogdo-track.pages.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg?style=flat)](#mit-licensing--attribution)

**▶ Play now: [mogdo-track.pages.dev](https://mogdo-track.pages.dev/)**

<img src="assets/image.png" alt="Mogdo Track city circuit — 639 m city-corridor loop" width="760" />

<img src="assets/circuit-map.png" alt="Mogdo Track City Circuit map — 639 m loop with six bus-stop lay-bys" width="620" />

</div>

## About Mogdo Track

**Mogdo Track (মুগ্ধ ট্র্যাক)** is a low-poly driving sandbox for desktop and mobile
browsers. The live site runs on Cloudflare Pages at
[**https://mogdo-track.pages.dev/**](https://mogdo-track.pages.dev/); `netlify.toml`
is kept as an alternative host. It runs as plain HTML, CSS and ES modules, and loads Three.js from a CDN
through an import map. PWA features, service workers and APK wrappers are deliberately
not part of this release and are planned for v1.0+.

## Features

- **Three worlds:** *City Circuit* (a street race through a procedurally built town), *Country Track* (open circuit with woods and rolling hills) and ***Free Roam*** — the whole city with no track at all, building collision and a trip computer
- **Three play styles:** *Free drive* (roam or race laps), ***Stop-to-stop bus*** (a six-stop route with passengers, fare in ৳, damage and a trip summary) and ***Chase / Weaving Rush*** (dense four-lane traffic, near-miss bonuses, boost and shield pickups, and an opening 1-star police chase)
- **16 playable vehicles** from the Kenney Car Kit, including two bus / coach presets with their own physics, plus a separate seat count for the route
- **Vehicle physics** with Ackermann steering, slip-angle drift, a grip limit, load transfer and suspension
- **AI traffic** with own models, lane following, lane changes around slower cars, guardrail containment and a lap counter per rival. Density is low / medium / high (5 / 7 / 8 active rivals). Two speed tiers: **cruise traffic** in Free Roam and the bus route, and **competitive race rivals** on the circuits, still slower than the player's cars so overtaking has clear headroom
- **Lap timing** including sector checkpoints, track-limit detection, a stored best-time table and a **ghost** of your fastest lap
- **Coins and points:** coin arcs along the racing line, the hill branch and the mountain loop (72 coins, 23 on low-end devices) with sound, pickup flash, a **×1–×5 combo** counter and respawn. Points: **+5** per coin (times combo), **+100** per valid lap, **+200** bonus for a lap finished in first place, **+25** per checkpoint gate, **+15** per near miss, **+150** for evading the police. Score is saved in `mogdotrack.score.v1` and shown in a compact HUD counter and the Settings records list
- **Obstacles** (cones, crates, debris) that fly off and cost you momentum when you clip them
- **Wide city-corridor circuit** (639 m lap, about 200 × 170 m): 15 m road, gentle sweeping bends, continuous guardrails with six bus-stop openings and lay-bys, smooth wall sliding (no bounce) and a quick Unstuck (`U` / HUD / touch button)
- **Open city sectors:** four-lane avenues (16 m, two street rows wide) divide the interior and surrounding grid into named sectors — commercial blocks, residential blocks, plazas and parks — with bus lay-bys, lamp-post straights, kiosks and cone props. Four **avenue gates** open both sides of the main loop guardrail so the city can be explored; buildings stop the car instead of an invisible wall
- **Outward branch roads:** a **230 m elevated hill branch** (east) and a new **outer mountain loop** (south, about 16 m climb) leave the main loop into wide scenic curves, each with continuous guardrails, pillars, hill mounds, **checkpoint gates** and coin arcs. The main loop and all six bus stops stay intact
- **Wanted / police chase:** speeding (over 85 km/h), collisions and hit-and-run raise a 1–3 star alert. One or two police cruisers (one on low-end) spawn with flashing red / blue roof beacons and a siren, chase the player around the circuit or into the city, and are shown as blue dots on the minimap. Escape by staying calm and far from them: the HUD shows the star level and the escape countdown; points are awarded for evading. A cruiser holding a stopped player busts the player and resets the car to the road
- **Weaving Rush pickups:** boost (cyan octahedron, +28 % top speed for 6 s) and shield (green ring, absorbs one wall, prop or route hit) placed along the circuit and the branch roads in Chase / Weaving Rush
- **Stable handling:** speed-sensitive steering capped by available grip (no instant spin-out at speed), firmer braking, and strict continuous rail containment for both the player and AI (the car slides along the rail and is never pushed outside the track)
- **Guardrails and building collision**, minimap with route stops and a waypoint arrow, live tuning panel
- **Four lighting presets:** day, evening, night and load-shedding (street lamps off, headlights only)
- **Procedural Web Audio:** engine, road, skid, brake cue, horn and double horn, with mute and volume control
- **Bangla-first UI** (English toggle), helper toasts, settings panel, end-of-trip summary and records saved in the browser
- **Touch controls:** sticky analog steering pad (dead zone, clamp, progressive rate, smooth return to centre), driver-style gas / brake pedals, reverse, handbrake, horn, camera and Unstuck buttons, with safe-area layout for portrait and landscape phones
- **Stability:** loading screen with progress, visible error overlay with Retry, model-load error list with retry, FPS + console-error overlay, WebGL context fallback on weak phones, guard for a lost GPU context, and resource disposal on page leave
- **No dependencies, no bundler** — Three.js comes from a CDN via an import map

## Quick start

```shell
# Any static file server, for example
python3 -m http.server 8000
# or
npx serve -l 8000
```

Then open **http://localhost:8000**. Opening the file directly with `file://` will not
work — ES modules and `fetch()` on the GLB files both need HTTP.

Check that every referenced model and texture is on disk (recommended before deploy):

```shell
npm run check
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
| `Y` | Rain on / off (wet road) |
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
lighting preset, weather, AI traffic density, graphics quality (Auto / Low-end / High)
and touch control mode.

**Low-end mode** (chosen automatically on phones, 2–4 GB RAM devices and two-core
machines, or set by hand) trades detail for stable frame pacing:

- DPR capped at **1.25** (high quality uses 2); adaptive DPR steps it down (0.2 at a time,
  to 0.85 on low-end / 1.0 on desktop) when the average frame rate stays under 30 fps
- shadows off, basic shadow map on desktop low-end
- traffic limited to **5 rivals**, **one** police cruiser
- city grid built at **72 %** extent, **23 coins** instead of 72, no shader-error checks
- weather capped at 90 dust particles and 240 rain streaks (200 / 650 normally)
- smaller WebGL buffers and no exhaust particles on AI cars

Storage keys are split on purpose:

- `racetrack.car.v1`, `racetrack.scenario.v1`, `racetrack.tuning-preset.v2`,
  `racetrack.lap-times.v2`, `racetrack.ghost.v2` — the original saves, left untouched.
- `mogdotrack.settings.v1`, `mogdotrack.records.v1`, `mogdotrack.score.v1` — Mogdo
  Track settings, best fare / distance / route time / top speed, and the coin / lap /
  race-win score. The reset buttons in Settings clear only keys that start with
  `mogdotrack.`.

No PWA manifest, service worker or APK wrapper is included in this release.

## Free Roam

No circuit, no timing: the city fills a 256 × 256 metre grid with branching side
streets, you start at an intersection and drive wherever you like. The HUD turns into a trip computer —
distance, elapsed time and top speed instead of laps.

Three things make this mode different from the circuits:

- **Buildings stop you.** Without a track there is no guardrail corridor keeping the
  car honest. `createCityCollider` in [`src/scene/city.js`](src/scene/city.js) buckets
  the building footprints onto the same grid the city is built from, only ever tests
  the nine cells around the car, and pushes it out along the *shallower* of the two
  overlap axes — that is, through the wall you actually hit.
- **The shadow box travels.** The shadow map covers about 90 m; the city is 224 m
  across. Rather than inflate the map (and throw away its resolution), the sun and its
  shadow frustum follow the car.
- **The opponents become cruise traffic.** They drive a closed loop through the street
  grid at a calm speed tier, using the same `trackPath` driver and lane logic as the
  circuit rivals.

The minimap shows the street layout instead of a racing line, and `Backspace` drops you
back onto the nearest street if you wedge yourself somewhere.

## The city

The city is generated at startup from 1×1 tiles of the Kenney city-builder kit, not
placed by hand. For every cell of the 8-metre grid,
[`src/scene/city.js`](src/scene/city.js) asks the track centre line how far away it is
and decides from that:

| Distance from the centre line | Result |
| --- | --- |
| < 10.5 m | empty (racing surface + guardrail) |
| < 15 m | pavement |
| inside the oval | park, with a fountain at its centre |
| otherwise | city block: street, building or green space |

The street network uses two grids: a main street every 4 cells and a staggered
secondary street every 9 cells (offset by 4), which creates branching side streets and
avenues around the loop. Every street cell reads its four neighbours as a bitmask and
picks straight, corner, T-junction or crossroads with the matching rotation, so the
grid closes off cleanly where it meets the circuit. Placement is driven by a hash, so
the city looks identical on every reload.

The **hill branch** is a separate open `trackPath` (230 m) built in
[`src/scene/track.js`](src/scene/track.js). It meets the main centre line at two
junctions (about 40 % and 53 % of the loop), where the main guardrail has matching
openings. The collision system keeps the car inside whichever path it is most inside
of, and sets the car's height from that path, so the climb and descent work without a
third physics dimension. A lap taken over the hill still counts.

The same generator builds Free Roam; it just skips the track query.

Two numbers that are not obvious: the clearances use the tile's **half-diagonal**
(5.66 m for an 8 m tile), not its half-width, or building corners poke onto the racing
line. And the kit's tiles are base plates — a road sits 0.05 units high and a pavement
0.06, which is 40 and 48 cm at an 8 m tile. The whole city is therefore lowered by the
road height (`CITY_Y`) so road surfaces land at `y = 0` and are drivable; the pavements
then stand 8 cm proud, which reads as a kerb.

The entire city costs **14 extra draw calls** — one InstancedMesh per model type.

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

The repository also still contains the GitHub Pages workflow
([`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)) from the
upstream base. It stages only runtime files (GLB models, previews, `src/`, HTML/CSS)
and skips the Car Kit's FBX/OBJ source formats.

## Project layout

```
src/
├── main.js                     Bootstrap + game loop
├── input.js                    Keyboard with edge detection and focus reset
├── Vehicle.js                  Physics, model wheels, lamps, exhaust
├── config/
│   ├── vehicleConfig.js        Base values + merge logic
│   ├── carCatalog.js           Cars, opponents and track props
│   └── cityCatalog.js          City models and grid parameters
├── core/
│   ├── assetLoader.js          GLB cache, shared material/texture per kit
│   ├── instancing.js           InstancedMesh helpers
│   ├── trackPath.js            Allocation-free track geometry queries
│   ├── pathDriver.js           Pure-pursuit driver (autopilot + AI)
│   ├── collisionSystem.js      Props, guardrail containment, avenue gates, buildings
│   ├── aiRivalsController.js   Rival driver, lanes, levels, lap counting, race/cruise/weave tiers
│   ├── coins.js                Coin arcs, pickups and persistent score storage
│   ├── checkpoints.js          Checkpoint gate tracker for the branch roads
│   ├── wantedSystem.js         Speeding / collision / hit-and-run rules, stars, escape and bust timers
│   ├── policeController.js     Police cruisers: pursuit, rail containment, beacons
│   ├── weaveSystem.js          Near-miss detection for Weaving Rush
│   ├── lapController.js        Lap times, checkpoints, ghost sampling
│   └── …                       Camera, loop, renderer, audio, tuning, minimap
├── scene/
│   ├── createScene.js          Assembles the world per game mode
│   ├── city.js                 City grid, avenues, districts, lay-bys, props, auto-tiling, collision
│   ├── track.js                Road surface, kerbs, guardrails, avenue gates, hill + mountain branches, checkpoint gates
│   ├── coinField.js            Instanced coin rendering
│   ├── pickupField.js          Instanced boost / shield pickup rendering
│   ├── materials.js            Shared materials
│   └── …                       Terrain, lighting, props, weather
└── ui/
    ├── hud.js                  HUD, toasts, performance overlay
    └── startOverlay.js         Vehicle picker + loading screen
```

## Customising

**Add a car** — add an entry to [`src/config/carCatalog.js`](src/config/carCatalog.js).
The `id` is the file name in the kit (without `.glb`); the preview image is picked up
from `Previews/<id>.png` automatically:

```js
{ id: 'garbage-truck', name: 'Garbage Truck', klass: 'Utility', bodyLength: 5.4,
  dynamics: { maxSpeed: 12, accelRate: 6.5, gripLimit: 8 } }
```

**Handling** — tweak it live with `T` and save a preset, or change the starting values
in [`src/config/vehicleConfig.js`](src/config/vehicleConfig.js).

**Track** — the circuit is a large city-corridor loop (about 200 × 170 m, 15 m wide,
four wide sweeping bends) plus the elevated hill branch (`HILL`, `createHillRoadSpec`)
and the outer mountain loop (`OUTER`, `createOuterRoadSpec`). Its control points and
widths live in `CONTROL_POINTS`, `TRACK`, `HILL` and `OUTER` in
[`src/scene/track.js`](src/scene/track.js). Guardrails are continuous wall ribbons with
a clean opening at each bus stop, at both branch junctions and at the four avenue
gates (`AVENUE_GATES`).

**Scoring** — coin, lap, win, checkpoint, near-miss and evade point values live at the
top of [`src/core/coins.js`](src/core/coins.js). Rival speed tiers and lanes live in
`SPEED_TIERS` in [`src/core/aiRivalsController.js`](src/core/aiRivalsController.js).
Wanted rules and timers live in `WANTED_RULES` in
[`src/core/wantedSystem.js`](src/core/wantedSystem.js).

**City** — block size, street spacing, avenue width, green ratio and extent live in
`CITY_LAYOUT` (City Circuit) and `FREEROAM_LAYOUT` (Free Roam) in
[`src/config/cityCatalog.js`](src/config/cityCatalog.js). District rules (`commercial`,
`residential`, `plaza`, `park`) live in `DISTRICT_RULES` in [`src/scene/city.js`](src/scene/city.js).

**Branding** — the page title and meta tags live in [`index.html`](index.html). The
start screen and HUD brand labels are also in `index.html`, styled by [`style.css`](style.css).

## Coordinate system

Forward is `+Z`, up is `+Y`, which puts the car's **left** side on `+X`
(`right = forward × up`). A positive steering angle means a left turn, and increasing
`heading` rotates to the left. The Kenney models follow the same convention
(`wheel-front-left` sits at `+X`), which is why their wheels can be adopted directly.

## Built with

- [Three.js r165](https://threejs.org/) via a CDN import map (`three`, `three/addons/`)
- Vanilla ES modules, no bundler, no `node_modules`

### Assets

| Pack | Used for | Source | Licence |
| --- | --- | --- | --- |
| Kenney **Car Kit** | Vehicles, cones, debris | [kenney.nl](https://kenney.nl/assets/car-kit) | CC0 |
| Kenney **Starter Kit: City Builder** | Buildings, roads, pavements, parks | [github.com/KenneyNL](https://github.com/KenneyNL/Starter-Kit-City-Builder) | CC0 (repo code MIT) |

Details in `assets/kenney_car-kit/License.txt` and `assets/kenney_city-kit/CREDITS.txt`.

Both kits texture their models with a file called `colormap.png` — but they are **two
different palettes**. [`src/core/assetLoader.js`](src/core/assetLoader.js) therefore
shares material and texture *per kit* (keyed by directory) rather than globally.

## MIT Licensing & Attribution

Mogdo Track (মুগ্ধ ট্র্যাক) is released under the **MIT License only**. No Apache-2.0
license is added, and no other license is mixed in. See [`LICENSE`](LICENSE) and
[`NOTICE`](NOTICE) for the full text.

Both layers below are distributed under the same MIT License:

| Layer | Owner | License |
| --- | --- | --- |
| **Upstream base:** RaceTrack (Three.js car game) — source code and architecture | RaceTrack contributors | MIT (original `LICENSE` preserved intact) |
| **Upstream 3D assets:** Kenney Car Kit and Kenney Starter Kit: City Builder models, textures and previews | Kenney (kenney.nl) | CC0 1.0 Universal |
| **Downstream customization:** Mogdo Track / মুগ্ধ ট্র্যাক — rebranding, hosting baseline and planned gameplay upgrades | Soriful Islam Mogdo / Mogdo Studio | MIT |

- The original upstream MIT copyright notice in [`LICENSE`](LICENSE) is kept unchanged.
- Attribution for the upstream base, CC0 assets and the Mogdo Track customization layer
  (Soriful Islam Mogdo / Mogdo Studio · মুগ্ধ স্টুডিও) is recorded in [`NOTICE`](NOTICE)
  and [`CREDITS.md`](CREDITS.md), and shown in the start-screen footer.
- Three.js is loaded from a CDN and is not redistributed in this repository; it is also
  MIT licensed.

---

<div align="center"><b>শুভ যাত্রা · Have a safe trip 🚌</b></div>
