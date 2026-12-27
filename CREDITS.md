# Credits & Attribution — Mogdo Track (মুগ্ধ ট্র্যাক)

Mogdo Track is released under the **MIT License only**. The original upstream MIT
license text in [`LICENSE`](LICENSE) is kept intact. No Apache-2.0 or other license is
added, and no dual licensing is applied.

## Upstream base

| Layer | Owner | License |
| --- | --- | --- |
| RaceTrack — Three.js car game (source code and architecture) | RaceTrack contributors | MIT (original `LICENSE` preserved) |
| Kenney Car Kit 3.0 — vehicles, cones, boxes, debris, previews | Kenney (https://kenney.nl) | CC0 1.0 Universal |
| Kenney Starter Kit: City Builder — buildings, roads, pavements, parks, colormap | Kenney (https://kenney.nl) | CC0 1.0 Universal (kit code MIT) |
| Three.js r165 (runtime CDN dependency, not bundled) | Three.js authors | MIT |

Asset license files: [`assets/kenney_car-kit/License.txt`](assets/kenney_car-kit/License.txt)
and [`assets/kenney_city-kit/CREDITS.txt`](assets/kenney_city-kit/CREDITS.txt).

## Customization layer — Mogdo Studio (মুগ্ধ স্টুডিও)

**Mogdo Track (মুগ্ধ ট্র্যাক)** — customization, gameplay, world, UI and hosting baseline.

Copyright (c) 2026 **Soriful Islam Mogdo / Mogdo Studio (মুগ্ধ স্টুডিও)** — MIT License.

Work added on top of the upstream base:

- Rebranding (Mogdo Track / মুগ্ধ ট্র্যাক), Bangla-first UI, start screen, HUD, toasts.
- Vehicle physics tuning, speed-sensitive handling and guardrail sliding.
- City circuit, country track, Free Roam, Stop-to-Stop Bus route.
- Large multi-sector city with four-lane avenues, districts, plazas, bus lay-bys and props.
- Open avenue gates, elevated hill branch and outward mountain loop with checkpoints.
- AI traffic with lane changes, rail containment, laps and speed tiers.
- Coins, combos, pickups, checkpoints and persistent score (`mogdotrack.score.v1`).
- Wanted / star alert system with police cruisers, sirens, escape timer and bust reset.
- Chase / Weaving Rush arcade mode with near-miss bonuses, boost and shield.
- Day / night cycle, rain, low-end mode, WebGL fallback and adaptive resolution.
- Cloudflare Pages hosting baseline, README, NOTICE, CREDITS and build checks.

The full upstream and downstream notice is in [`NOTICE`](NOTICE).
