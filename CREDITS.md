# Credits & Attribution — Mogdo Track (মুগ্ধ ট্র্যাক)

Mogdo Track is released under the **MIT License only**. The original upstream MIT
license text in [`LICENSE`](LICENSE) is kept intact. No Apache-2.0 or other license is
added, and no dual licensing is applied.

## Copyright & ownership

**Mogdo Track (মুগ্ধ ট্র্যাক)** — browser driving and bus-route sandbox.

Copyright (c) 2026 **Soriful Islam Mogdo / Mogdo Studio (মুগ্ধ স্টুডিও)** — MIT License.

Mogdo Track is the work of **Soriful Islam Mogdo / Mogdo Studio (মুগ্ধ স্টুডিও)**.
All custom code, world design, gameplay, UI, ranking/trophy system, optimization, and
hosting baseline are the original work of Soriful Islam Mogdo / Mogdo Studio.

## What I built, modified, expanded, and added

- **Marathon circuit redesign** — one continuous closed Catmull-Rom splice through four
  connected zones (City, Mountain/Hill, River/Coastal, Desert), with heights in the
  control points, barriers/guardrails/terrain walls along both sides, zero internal
  cross-roads, zero off-track shortcuts, and checkpoints/lap timer locked to the single
  spline.
- **4-zone world** — City (urban avenues, start/finish, lane markings, streetlights,
  buildings, traffic weaving), Mountain/Hill (switchbacks, ridges, instanced trees, pines,
  rocks, cliffs, guardrails outside the lanes), River/Coastal (highway alongside water with
  shoreline barriers, embankments, bridge/dock detailing), Desert (open highway, dunes,
  canyon/rock formations, arid roadside markers, heat/dust atmosphere).
- **Vehicles & motorcycles** — car and motorcycle selection with handling, lean, camera
  framing, and track-width bounds.
- **Marathon ranking, time challenge, stars & trophies** — exact lap completion time,
  target/par time challenges, live position/ranking against rival/AI racers, star ratings
  (based on finish time and/or final ranking position), earned badges, and a Trophy
  showcase/HUD. Best lap time, rank history, stars, and trophies persisted safely.
- **Ranking/trophy HUD** — live position, ranking, best lap, par/target time challenge,
  star ratings, and Trophy showcase.
- **Optimization** — low-end mobile browser and screen-recording performance scaling
  (capped DPR, disabled heavy shadows/post-processing on lower tiers, tightened fog and
  draw distance, capped active traffic/rival count, InstancedMesh for repeated props and
  foliage, elimination of per-frame object allocations in render/physics loops).
- **Safe memory/context-loss handling** — instanced environment rendering, adaptive DPR,
  WebGL fallback, adaptive resolution, context-loss recovery.
- **Day/night cycle, rain, low-end mode, adaptive DPR, WebGL fallback.**
- **Cloudflare Pages hosting baseline, README, NOTICE, CREDITS, build checks.**
- **Rebranding** (Mogdo Track / মুগ্ধ ট্র্যাক), Bangla-first UI, start screen, HUD, toasts.

## Upstream base

| Layer | Owner | License |
| --- | --- | --- |
| RaceTrack — Three.js car game (source code and architecture) | RaceTrack contributors | MIT (original `LICENSE` preserved) |
| Kenney Car Kit 3.0 — vehicles, cones, boxes, debris, previews | Kenney (https://kenney.nl) | CC0 1.0 Universal |
| Kenney Starter Kit: City Builder — buildings, roads, pavements, parks, colormap | Kenney (https://kenney.nl) | CC0 1.0 Universal (kit code MIT) |
| Three.js r165 (runtime CDN dependency, not bundled) | Three.js authors | MIT |

Asset license files: [`assets/kenney_car-kit/License.txt`](assets/kenney_car-kit/License.txt)
and [`assets/kenney_city-kit/CREDITS.txt`](assets/kenney_city-kit/CREDITS.txt).

The full upstream and downstream notice is in [`NOTICE`](NOTICE).
