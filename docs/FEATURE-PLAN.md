# Mogdo Track (মুক্ত ট্র্যাক) — Multi-Phase Feature Plan

Owner: Soriful Islam Mogdo / Mogdo Studio · License: MIT only
Scope for v0.1–v0.6: browser play and Netlify static hosting.
PWA, Service Worker, manifest and APK / mobile-wrapper builds are deferred to v1.0+.

Each feature lists: objective, files to inspect/edit/create, complexity and regression
risk, desktop/mobile compatibility notes, and a concrete pass/fail test.

**Status:** all v0.1–v0.6 items (#1–#33) are implemented in this branch. Items #34
(PWA / Service Worker) and #35 (APK wrapper) remain deferred to v1.0+ and are not in
this build.

---

## Phase v0.1 — Netlify & Browser Baseline

### 1. Static entry verification
- **Objective:** Confirm `index.html`, `style.css`, `src/main.js` and the import map load from the site root and from a sub-path.
- **Files:** `index.html`, `netlify.toml`, `package.json`, `scripts/check-assets.mjs`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** All desktop and mobile browsers with ES modules and import maps (Chrome 89+, Safari 16.4+, Firefox 108+). Older Safari needs an import-map shim.
- **Pass/fail test:** `npm run check` exits 0; `python3 -m http.server 8000` serves `/`, `src/main.js`, `style.css` with HTTP 200; no console errors on start.

### 2. Relative asset paths and case audit
- **Objective:** Ensure every `.glb`, `.png`, GLB-internal texture URI and module import is relative and matches exact on-disk case (Linux/Netlify are case-sensitive).
- **Files:** `src/config/carCatalog.js`, `src/config/cityCatalog.js`, `src/core/assetLoader.js`, `scripts/check-assets.mjs`, `index.html`.
- **Complexity / risk:** Low / Medium (a missed rename breaks a model silently if `preloadModels` swallows the error).
- **Compatibility:** Same on all browsers; spaces in `Models/GLB format/` must stay URL-encoded (`encodeURI` already handles this).
- **Pass/fail test:** `node scripts/check-assets.mjs` exits 0; Netlify deploy log and browser console show zero 404s for assets and modules.

### 3. Loading / error overlay
- **Objective:** Replace silent model-load failures with a visible status and retry message.
- **Files:** `src/ui/startOverlay.js`, `src/core/assetLoader.js`, `index.html`, `style.css`, `src/main.js`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Works on mobile and desktop; keep the overlay scrollable for short landscape screens.
- **Pass/fail test:** Rename one referenced GLB temporarily → start screen shows an error naming the missing file; restore file → start succeeds.

### 4. Baseline FPS and console audit
- **Objective:** Record FPS, draw calls and memory on mid-range Android and desktop; document bottlenecks (DPR 2, shadow map 1024, point light pool, pixel fill).
- **Files:** `src/ui/hud.js` (perf overlay), `src/core/renderer.js`, `src/scene/lights.js`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Perf overlay works on both; mobile browsers throttle background tabs, so test with the tab focused.
- **Pass/fail test:** Press `F`; record ≥ 30 fps on desktop and ≥ 25 fps on a low/mid Android phone in Free Roam; list of console warnings is empty except known CDN messages.

### 5. Netlify baseline configuration
- **Objective:** Ship `netlify.toml` with publish directory `.`, security headers, cache headers, no build command, no service worker.
- **Files:** `netlify.toml`, `README.md`, `NOTICE`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Host-level; no browser API involved.
- **Pass/fail test:** Netlify deploy succeeds with empty build command; `/` returns 200; response has `X-Content-Type-Options: nosniff`; `*.glb` loads with HTTP 200 and correct content type.

---

## Phase v0.2 — Mobile & Desktop Controls

### 6. On-screen steering (touch drag / virtual joystick)
- **Objective:** Let touch players steer by dragging a steering pad on the left half of the screen.
- **Files:** create `src/ui/touchControls.js`, `src/input.js`, `index.html`, `style.css`, `src/main.js`.
- **Complexity / risk:** Medium / Medium.
- **Compatibility:** Pointer Events cover iOS Safari and Android Chrome; set `touch-action: none` on the pads; prevent page scroll on drag.
- **Pass/fail test:** On a phone, drag the steer pad left/right → front wheels and heading respond; releasing returns steering to centre; page does not scroll.

### 7. Throttle, brake and reverse buttons
- **Objective:** Add press-and-hold throttle, brake and reverse pedals for touch.
- **Files:** `src/ui/touchControls.js`, `src/input.js`, `src/Vehicle.js` (control key shape), `src/main.js`.
- **Complexity / risk:** Medium / Medium.
- **Compatibility:** Multi-touch required — steering and throttle must work at the same time; test Android Chrome and iOS Safari.
- **Pass/fail test:** Hold throttle and steer together → car accelerates and turns; press brake at speed → car slows; press reverse from standstill → car reverses.

### 8. Handbrake button
- **Objective:** Touch equivalent of `Space`.
- **Files:** `src/ui/touchControls.js`, `src/input.js`, `style.css`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Works on both; make the touch target at least 48 px.
- **Pass/fail test:** Hold handbrake while turning at speed → rear slips; release → grip returns.

### 9. Horn button (visual + audio hook)
- **Objective:** Add a horn trigger now; wire audio in v0.4.
- **Files:** `src/ui/touchControls.js`, `index.html`, `src/input.js`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Keyboard `E` on desktop, on-screen button on touch.
- **Pass/fail test:** Button is visible on touch; pressing it fires the horn event (temporary log/toast) once per press.

### 10. Keyboard WASD / arrows parity
- **Objective:** Keep full keyboard control and make key remapping clean for new actions (horn, camera, mute).
- **Files:** `src/input.js`, `index.html` help section.
- **Complexity / risk:** Low / Low.
- **Compatibility:** `event.code` is layout-independent; ensure keys do not fire while a button has focus.
- **Pass/fail test:** All keys listed in the help panel work; recorded keys reset on window blur (no stuck throttle).

### 11. Responsive portrait / landscape HUD and safe-area insets
- **Objective:** Reflow HUD, minimap, help panel and touch controls for portrait and landscape phones; respect notch and home indicator.
- **Files:** `style.css`, `index.html`, `src/ui/hud.js`, `src/core/minimapController.js`.
- **Complexity / risk:** Medium / Medium.
- **Compatibility:** Use `env(safe-area-inset-*)`, `viewport-fit=cover` in the viewport meta, `dvh`/`svh` units with fallback for older browsers.
- **Pass/fail test:** In DevTools device mode at 360×740 and 740×360, no HUD element overlaps the controls or is clipped by the notch; minimap stays on screen.

---

## Phase v0.3 — Bus & Vehicle Layer

### 12. Coach / bus presets alongside cars
- **Objective:** Add bus/coach entries (long wheelbase, tall body, slower steering) to the vehicle catalog.
- **Files:** `src/config/carCatalog.js`, `src/config/vehicleConfig.js`, new GLB or existing Kenney kit model in `assets/`.
- **Complexity / risk:** Medium / Medium.
- **Compatibility:** Same on all browsers; large GLBs need a loading state on slow mobile networks.
- **Pass/fail test:** Bus appears in the vehicle picker with preview; selecting it spawns a bus-sized vehicle with measured wheelbase and no wheel clipping.

### 13. Vehicle physics config mapping
- **Objective:** Map per-vehicle tuning (max speed, torque/accel, brake rate, steering radius, mass feel) cleanly from catalog to physics.
- **Files:** `src/config/vehicleConfig.js`, `src/config/carCatalog.js`, `src/Vehicle.js`.
- **Complexity / risk:** Medium / High (touches core driving feel).
- **Compatibility:** Same on all browsers; physics uses fixed 1/60 step, so low-FPS phones stay stable up to 5 sub-steps.
- **Pass/fail test:** Set a bus preset and a race preset; measured top speed, braking distance and turning circle differ in the expected direction; no tunnelling through guardrails.

### 14. Route and stop markers
- **Objective:** Show bus stops and route waypoints along the circuit or in Free Roam.
- **Files:** `src/scene/createScene.js`, `src/scene/track.js`, new `src/core/routeController.js`, `src/core/minimapController.js`.
- **Complexity / risk:** Medium / Medium.
- **Compatibility:** Instanced markers keep draw calls low on mobile.
- **Pass/fail test:** Route markers render along a chosen loop; minimap shows stops; next stop is highlighted when the bus approaches.

### 15. Passenger boarding and alighting
- **Objective:** When the bus stops inside a stop zone at low speed, board passengers; alight at the target stop.
- **Files:** `src/core/routeController.js`, `src/ui/hud.js`, `src/Vehicle.js`.
- **Complexity / risk:** High / Medium.
- **Compatibility:** Same on all browsers; trigger must not depend on a keyboard key (touch users board by stopping).
- **Pass/fail test:** Stop at a stop with speed under threshold → passenger count increases and a toast confirms; stop at the drop stop → count decreases.

### 16. Fare (৳) counter
- **Objective:** Accumulate fare in Bangladeshi Taka for each completed boarding/alighting.
- **Files:** `src/core/routeController.js`, `src/ui/hud.js`, `index.html`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Ensure the ৳ glyph renders with the system font fallback on Android and iOS.
- **Pass/fail test:** Complete one stop → fare increases by the configured ৳ amount and is visible in the HUD.

### 17. Trip timer
- **Objective:** Track trip elapsed time and display it in the HUD during bus mode.
- **Files:** `src/core/routeController.js`, `src/ui/hud.js`, `src/main.js`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Reuse existing free-roam clock logic.
- **Pass/fail test:** Timer starts on first movement, pauses before start, shows `mm:ss`, and stops at trip end.

### 18. Damage and penalty checks
- **Objective:** Penalize collisions and unsafe stops; track damage level and show warnings.
- **Files:** `src/core/collisionSystem.js`, `src/core/routeController.js`, `src/Vehicle.js`, `src/ui/hud.js`.
- **Complexity / risk:** Medium / Medium.
- **Compatibility:** Same on all browsers; throttle penalty toasts.
- **Pass/fail test:** Hit a building or prop → penalty applied and damage rises; safe stop at a stop → no penalty.

---

## Phase v0.4 — Audio & Bangla UX

### 19. Web Audio horn and double-horn
- **Objective:** Procedural horn and double-horn sounds unlocked on first user gesture.
- **Files:** `src/core/soundController.js`, `src/input.js`, `src/ui/touchControls.js`.
- **Complexity / risk:** Medium / Low.
- **Compatibility:** AudioContext needs a gesture on iOS Safari; resume on first touch/click.
- **Pass/fail test:** Press horn key or button → horn plays once; double press → double-horn pattern; no audio errors in console.

### 20. Engine and brake audio feedback
- **Objective:** Make engine pitch track speed/throttle and add a brake sound.
- **Files:** `src/core/soundController.js`, `src/Vehicle.js`, `src/main.js`.
- **Complexity / risk:** Medium / Medium.
- **Compatibility:** Use `createGain` ramps, not per-frame oscillator creation; keep audio node count low on mobile.
- **Pass/fail test:** Accelerate → pitch rises; brake from speed → brake sound plays; idle is silent/low; CPU stays stable.

### 21. Mute and volume toggle
- **Objective:** Mute/unmute and adjust master volume, persisted in localStorage.
- **Files:** `src/core/soundController.js`, `src/ui/hud.js`, `src/input.js`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Remember state across reloads on mobile browsers (localStorage works in normal tabs; private mode falls back to default).
- **Pass/fail test:** Toggle mute → all audio stops and the HUD chip reflects it; reload → state persists.

### 22. Bangla HUD labels
- **Objective:** Add Bangla labels (speed, time, fare, stop) with an English/Bangla toggle.
- **Files:** `index.html`, `src/ui/hud.js`, `style.css`, new `src/config/i18n.js`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Use system fonts that include Bengali (Noto Sans Bengali fallback); test on Android and iOS for glyph coverage.
- **Pass/fail test:** Switch language → all HUD labels change to Bangla without layout overflow; toggle back restores English.

### 23. Helper callout toasts
- **Objective:** Show short guidance toasts in the chosen language (controls, first stop, horn hint).
- **Files:** `src/ui/hud.js`, `src/config/i18n.js`, `src/main.js`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Keep toasts within safe areas on notch phones.
- **Pass/fail test:** First drive shows the control hint once; boarding a passenger shows a stop hint; toasts disappear after their duration.

### 24. Trip summary modal
- **Objective:** Show fare, time, distance, passengers and damage at the end of a trip, with replay.
- **Files:** create `src/ui/summaryModal.js`, `src/core/routeController.js`, `src/ui/hud.js`, `style.css`.
- **Complexity / risk:** Medium / Low.
- **Compatibility:** Modal must fit 360 px wide and scroll on short landscape screens.
- **Pass/fail test:** End a trip → modal shows correct fare/time/distance; Replay button resets the trip and closes the modal.

---

## Phase v0.5 — World, Lighting & Traffic

### 25. Day / evening / night / load-shedding lighting presets
- **Objective:** Add four lighting presets; load-shedding dims street lights and adds a brownout mood.
- **Files:** `src/scene/createScene.js`, `src/scene/lights.js`, `src/scene/materials.js`, `src/main.js`, `src/ui/hud.js`.
- **Complexity / risk:** Medium / Medium.
- **Compatibility:** Keep presets as intensity/color changes only, no new shaders, for mobile GPU safety.
- **Pass/fail test:** Cycle presets with `N`/touch button → sky, fog, exposure and street lights change; load-shedding turns street lamps off while headlights stay on.

### 26. AI traffic density controls
- **Objective:** Let the player choose low / medium / high traffic, and cap rivals on low-RAM phones.
- **Files:** `src/core/aiRivalsController.js`, `src/scene/createScene.js`, `src/config/carCatalog.js`, `src/ui/startOverlay.js`, `src/main.js`.
- **Complexity / risk:** Medium / Medium.
- **Compatibility:** High density can drop mobile FPS; default to low on touch devices.
- **Pass/fail test:** Change density → rival count and on-road traffic matches the setting; no overlapping spawns; FPS stays above the v0.1 baseline.

### 27. Minimap and waypoint indicators
- **Objective:** Extend the minimap with stop markers, heading arrow and next-waypoint indicator.
- **Files:** `src/core/minimapController.js`, `style.css`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Use canvas 2D only (already used); scale for high-DPR without a full-resolution buffer.
- **Pass/fail test:** Minimap shows stops and a heading arrow; the next waypoint indicator points toward the active stop and updates while driving.

### 28. Camera switcher (chase / hood / orbit)
- **Objective:** Add a touch-accessible camera cycle button and verify existing modes on mobile.
- **Files:** `src/core/cameraController.js`, `src/input.js`, `index.html`, `src/ui/touchControls.js`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Drag-look in orbit mode must not conflict with steering drag; scope pointer capture.
- **Pass/fail test:** Button and `C` cycle chase → hood → orbit; hood camera is not clipped by the bus body; orbit drag does not steer the bus.

### 29. Responsive world density
- **Objective:** Reduce city extent or instanced density on low-end devices while keeping the map playable.
- **Files:** `src/config/cityCatalog.js`, `src/scene/city.js`, `src/core/renderer.js`.
- **Complexity / risk:** Medium / Medium.
- **Compatibility:** Detect low RAM via `navigator.deviceMemory` where available, with a user override.
- **Pass/fail test:** Low-density setting reduces triangle and draw-call counts in the perf overlay and keeps the track and stops reachable.

---

## Phase v0.6 — Persistence, Telemetry & Stability

### 30. localStorage best fare / distance / records
- **Objective:** Persist best fare, best distance, fastest trip and top speed.
- **Files:** `src/core/routeController.js`, `src/core/lapController.js`, `src/main.js`, `src/ui/hud.js`, new `src/core/records.js`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Wrap in `try/catch` (private mode / quota); keep existing storage keys compatible or version them.
- **Pass/fail test:** Set a new record → toast shows it; reload → record is loaded and shown; corrupt storage → defaults without an error.

### 31. Reset and settings panel
- **Objective:** Add a settings panel for reset records, control mode, language, audio, traffic density and quality.
- **Files:** create `src/ui/settingsPanel.js`, `index.html`, `style.css`, `src/main.js`, `src/config/i18n.js`.
- **Complexity / risk:** Medium / Low.
- **Compatibility:** Panel must be usable by touch (min 44 px targets) and keyboard (focus trap, Esc closes).
- **Pass/fail test:** Reset clears records after confirmation; each setting persists after reload; panel is fully operable by touch and keyboard.

### 32. Renderer DPR cap ≤ 1.5 on low-RAM phones
- **Objective:** Cap pixel ratio at 1.5 on mobile/low-memory devices to cut fill cost.
- **Files:** `src/core/renderer.js`, `src/ui/settingsPanel.js`.
- **Complexity / risk:** Low / Low.
- **Compatibility:** Canvas backing store shrinks; CSS size stays the same, so layout is unchanged.
- **Pass/fail test:** On a DPR-3 phone, `renderer.getPixelRatio()` is ≤ 1.5; FPS in the perf overlay improves or matches baseline; image remains sharp enough at phone size.

### 33. Geometry / material / texture disposal audit
- **Objective:** Ensure scene, ghost, rivals, instanced meshes and weather dispose cleanly on unload and on replay.
- **Files:** `src/scene/createScene.js`, `src/scene/track.js`, `src/scene/city.js`, `src/core/ghostReplayController.js`, `src/scene/weather.js`, `src/main.js`.
- **Complexity / risk:** Medium / Medium.
- **Compatibility:** All browser; exposed memory counters are the same.
- **Pass/fail test:** Run the dispose path (replay/unload) → `renderer.info.memory.geometries` and `.textures` return to baseline; no WebGL warnings.

---

## Phase v1.0+ (Deferred — not part of initial Netlify releases)

Both items below are explicitly out of scope now: no `manifest.json`, no Service Worker,
no offline cache and no APK / wrapper build in v0.1–v0.6.

### 34. Optional PWA / Service Worker offline support
- **Objective:** Add an opt-in manifest and service worker for offline play and install prompt.
- **Files:** create `manifest.webmanifest`, `sw.js`, register from `src/main.js`, update `netlify.toml`.
- **Complexity / risk:** Medium / High (stale-cache bugs).
- **Compatibility:** Service workers need HTTPS (Netlify provides it); iOS Safari install flow differs.
- **Pass/fail test:** First load online, then go offline and reload → game starts from cache; deploy a new version → cache updates and old assets are removed.

### 35. APK / mobile wrapper packaging
- **Objective:** Package the web build for Android app stores if needed later.
- **Files:** new wrapper project outside the static runtime; do not mix into `src/`.
- **Complexity / risk:** High / High.
- **Compatibility:** Android WebView version support and hardware back button handling must be tested separately.
- **Pass/fail test:** Installed build launches, loads assets locally, plays with touch controls, and passes store policy checks.
