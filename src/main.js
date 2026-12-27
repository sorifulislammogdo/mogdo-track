import { endFrame, pressedKeys, wasPressed } from './input.js';
import { RIVAL_CARS, seatCountFor } from './config/carCatalog.js';
import { TILE } from './config/cityCatalog.js';
import { createAIRivalsController } from './core/aiRivalsController.js';
import { createAutopilotController } from './core/autopilotController.js';
import { createCameraController } from './core/cameraController.js';
import { createCollisionSystem } from './core/collisionSystem.js';
import { createGameLoop } from './core/gameLoop.js';
import { createGhostReplayController } from './core/ghostReplayController.js';
import { createLapController, formatLapTime } from './core/lapController.js';
import { createMinimapController } from './core/minimapController.js';
import { attachResizeHandler, createRenderer, setPixelRatioCap, getPixelRatioCap, LOW_END_DPR_CAP, loopGuard } from './core/renderer.js';
import { createScoreboard, createCoinField as createCoinCore, createPickupField, COIN_POINTS, LAP_POINTS, WIN_POINTS, CHECKPOINT_POINTS, NEAR_MISS_POINTS, EVADE_POINTS, MAX_COIN_COMBO } from './core/coins.js';
import { createCoinFieldVisual } from './scene/coinField.js';
import { createPickupFieldVisual } from './scene/pickupField.js';
import { createCheckpointTracker } from './core/checkpoints.js';
import { createWantedSystem } from './core/wantedSystem.js';
import { createPoliceController } from './core/policeController.js';
import { createWeaveSystem } from './core/weaveSystem.js';
import { createSoundController } from './core/soundController.js';
import { createTuningPanel } from './core/tuningPanel.js';
import { createWaypointDebugController } from './core/waypointDebugController.js';
import { createRouteController } from './core/routeController.js';
import { createStandings } from './core/standings.js';
import { clearModelCache } from './core/assetLoader.js';
import { createSettings, isLowEndDevice, isTouchDevice } from './core/settings.js';
import { createRecords } from './core/records.js';
import { createScene, LIGHTING_PRESETS } from './scene/createScene.js';
import { addRouteMarkers } from './scene/routeMarkers.js';
import { t, setLanguage, applyI18n } from './config/i18n.js';
import { createHud, createPerfOverlay, createToast, createStandingsHud } from './ui/hud.js';
import { createStartOverlay } from './ui/startOverlay.js';
import { createTouchControls } from './ui/touchControls.js';
import { createSettingsPanel } from './ui/settingsPanel.js';
import { createSummaryModal } from './ui/summaryModal.js';

const dom = {
  canvas: document.getElementById('canvas'),
  hud: document.getElementById('hud'),
  help: document.getElementById('help'),
  minimap: document.getElementById('minimap'),
  toast: document.getElementById('toast'),
  start: document.getElementById('start'),
  touch: document.getElementById('touch-controls'),
};

if (!dom.canvas) throw new Error('Canvas element with id "canvas" was not found.');

async function main() {
  window.MogdoBoot?.status('ইঞ্জিন চালু হচ্ছে… / Starting the engine…');

  // ── Settings, language and records (mogdotrack.* only; racetrack.* stays untouched)
  const settings = createSettings();
  const records = createRecords();
  setLanguage(settings.get('language'));
  applyI18n(document);

  function qualityIsLow() {
    const q = settings.get('quality');
    if (q === 'low') return true;
    if (q === 'high') return false;
    return isLowEndDevice();
  }

  const startLowEnd = qualityIsLow();
  const renderer = createRenderer(dom.canvas, { dprCap: startLowEnd ? LOW_END_DPR_CAP : 2, lowEnd: startLowEnd });
  const overlay = createStartOverlay(dom.start, { settings, records });
  window.MogdoBoot?.ready();

  // Settings changes can arrive while the start screen is open (language toggle).
  let runtimeReady = false;
  settings.subscribe((key) => {
    if (key === 'language' || key === '*') {
      setLanguage(settings.get('language'));
      applyI18n(document);
      overlay.refreshLanguage();
    }
    if (runtimeReady) applyRuntimeSetting(key);
  });

  // The start screen is the user gesture that lets us build the AudioContext, and the
  // moment we know which model to fetch — so world building waits for it.
  const { carId, scenario, playMode } = await overlay.waitForStart(RIVAL_CARS.map((r) => r.id));

  window.MogdoBoot?.status('দুনিয়া তৈরি হচ্ছে… / Building the world…');
  // Let the start overlay repaint before the (CPU-heavy) world build starts, so
  // weak phones do not look frozen during the first seconds.
  await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  const world = await createScene({ carId, rivalCount: RIVAL_CARS.length, scenario, lowEnd: startLowEnd });
  const { scene, camera, car, rivals } = world;
  renderer.toneMappingExposure = world.exposure();

  const disposeResize = attachResizeHandler(renderer, () => camera);

  // ── Systems
  const freeRoam = !!world.freeRoam;
  const isRoute = playMode === 'route';
  const isWeave = playMode === 'weave';

  const toast = createToast(dom.toast);
  const cameraController = createCameraController(camera, renderer.domElement, car);
  const autopilot = createAutopilotController(car, world.racingPath);
  const aiRivals = createAIRivalsController(rivals, world.racingPath, car, {
    rails: world.roadWidth >= 10,
    tier: isRoute ? 'cruise' : (isWeave ? 'weave' : (freeRoam ? 'cruise' : 'race')),
  });
  const standings = createStandings({ path: world.racingPath, aiRivals, car });
  const standingsHud = createStandingsHud(document.getElementById('standings'));
  // No start/finish gate in free roam or on the bus route, so nothing to time there.
  const lap = (!freeRoam && !isRoute)
    ? createLapController(car, world.finishLine, world.centerPath, {
      trackWidth: world.roadWidth,
      extraPaths: world.extraPaths,
    })
    : null;
  const ghost = lap ? createGhostReplayController(scene, car, camera) : null;
  const minimap = createMinimapController(dom.minimap, world.racingWaypoints, car, rivals, {
    cityCells: freeRoam ? world.cityCells : null,
    tile: TILE,
    extraWaypoints: [world.hillWaypoints, world.outerWaypoints].filter(Boolean),
    police: world.policeCars ?? [],
  });

  // ── Coins and persistent score (mogdotrack.score.v1)
  const score = createScoreboard();
  let scoreView = score.all();
  // Coin arcs: clusters along the racing line, the hill branch and the mountain loop.
  const coinRoutes = [];
  if (world.racingPath && world.racingWaypoints?.length) {
    coinRoutes.push({
      path: world.racingPath,
      arcs: startLowEnd ? 5 : 8,
      perArc: startLowEnd ? 3 : 5,
      spacing: startLowEnd ? 3.4 : 4.2,
      lane: 1.9,
    });
    for (const extra of world.extraPaths ?? []) {
      coinRoutes.push({
        path: extra.path,
        arcs: startLowEnd ? 2 : 4,
        perArc: startLowEnd ? 2 : 4,
        spacing: 4.0,
        lane: 1.3,
      });
    }
  }
  const coins = coinRoutes.length ? createCoinCore({ routes: coinRoutes }) : null;
  const coinVisuals = coins ? createCoinFieldVisual(scene, coins) : null;
  // Weaving Rush pickups: boost and shield along the same routes.
  const pickupRoutes = isWeave && world.racingPath
    ? [
      { path: world.racingPath, count: startLowEnd ? 2 : 4 },
      ...(world.extraPaths ?? []).map((extra) => ({ path: extra.path, count: startLowEnd ? 1 : 2 })),
    ]
    : [];
  const pickups = pickupRoutes.length ? createPickupField({ routes: pickupRoutes }) : null;
  const pickupVisuals = pickups ? createPickupFieldVisual(scene, pickups) : null;
  const waypointDebug = createWaypointDebugController(world.waypointDebugGroup);
  const tuning = createTuningPanel(car);
  const sound = createSoundController(car, { muted: settings.get('muted'), volume: settings.get('volume') });
  const collisions = createCollisionSystem(car, {
    propGroups: world.obstacles.propGroups,
    path: world.centerPath,
    roadWidth: world.roadWidth,
    cityCollider: world.cityCollider,
    extraPaths: world.extraPaths,
  });

  // ── Checkpoints, police, wanted rules and near-miss tracking
  const checkpointTracker = world.checkpointPoints?.length
    ? createCheckpointTracker(world.checkpointPoints)
    : null;
  const police = createPoliceController({
    scene,
    cars: world.policeCars ?? [],
    playerCar: car,
    path: world.racingPath,
    extraPaths: world.extraPaths ?? [],
    usesRails: world.roadWidth >= 10,
    cityCollider: world.cityCollider,
  });
  const weave = createWeaveSystem({ car, rivals: aiRivals.rivals });
  const wanted = createWantedSystem({ enabled: !isRoute });

  const hud = createHud(dom.hud);
  hud.setMode(isRoute ? 'route' : (freeRoam ? 'free' : 'lap'));
  if (!lap) hud.hideChips(['ghost']);

  // ── Bus route (stop-to-stop)
  const routePath = isRoute ? (world.centerPath ?? world.racingPath) : null;
  const route = isRoute
    ? createRouteController({
      path: routePath,
      roadWidth: freeRoam ? 6.5 : world.roadWidth,
      car,
      capacity: seatCountFor(carId),
      markerOffset: freeRoam ? 2.6 : world.roadWidth * 0.5 + 1.6,
      onEvent: handleRouteEvent,
    })
    : null;
  const markers = route ? addRouteMarkers(scene, route.stops) : null;
  if (route) {
    minimap.setStops(route.stops);
    markers.setActive(route.activeStopIndex());
  }

  const startPose = { x: car.group.position.x, z: car.group.position.z, heading: car.heading };

  // ── State
  let lightsOn = true;
  let preset = world.defaultLightingPreset;
  let helpVisible = true;
  let odometer = 0;
  let topSpeedKmh = 0;
  let driveSeconds = 0;
  let lowEnd = qualityIsLow();
  let raining = false;
  let standingsVisible = false;
  let lastControlKeys = pressedKeys;
  let settingsPanel = null;
  let lastCoinToast = 0;
  let lastNearToast = 0;
  let lastCheckpointToast = 0;
  let combo = 0;
  let lastCoinAt = 0;
  let boostTime = 0;
  let boostBaseMax = 0;
  let shieldActive = false;
  let weaveStartTimer = 0;
  // Adaptive DPR: average FPS over a short window, then step the pixel ratio down.
  let adaptTime = 0;
  let adaptFrames = 0;
  let runTime = 0;

  // ── Touch controls
  const touch = createTouchControls(dom.touch, {
    onHorn: triggerHorn,
    onCamera: () => cameraController.cycleMode(),
    onUnstuck: () => resetToTrack(),
  });

  // ── Summary modal
  const summary = createSummaryModal({
    onReplay: () => replayTrip(),
    onMenu: () => window.location.reload(),
  });

  // ── Lighting / quality / traffic / audio side effects
  function applyLighting(next, announce = false) {
    // "auto" runs the smooth day <-> night cycle; any fixed preset holds that look.
    const target = next === 'auto'
      ? 'auto'
      : (LIGHTING_PRESETS.includes(next) ? next : 'auto');
    preset = world.setLightingPreset(target);
    renderer.toneMappingExposure = world.exposure();
    lightsOn = preset !== 'day';
    car.setLightSystemEnabled(lightsOn);
    if (announce) {
      const name = target === 'auto' ? t('lighting.auto') : t(`lighting.${preset}`);
      toast.show(t('toast.lighting', { name }), '', 1800);
    }
  }

  function applyWeather(announce = false) {
    raining = settings.get('weather') === 'rain';
    world.setRain?.(raining);
    if (announce) toast.show(t(raining ? 'toast.rainOn' : 'toast.rainOff'), '', 2200);
  }

  function applyShadows(enabled) {
    world.setShadowsEnabled(enabled);
    if (renderer.shadowMap.enabled === enabled) return;
    renderer.shadowMap.enabled = enabled;
    renderer.shadowMap.needsUpdate = true;
    // Toggling shadows changes the shader program, so materials must recompile.
    scene.traverse((node) => {
      if (!node.material) return;
      const list = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of list) material.needsUpdate = true;
    });
  }

  function effectiveTraffic() {
    const value = settings.get('traffic');
    if (lowEnd) return 'low';
    // Chase / Weaving Rush wants dense multi-lane streams.
    if (isWeave) return 'high';
    if (value === 'auto') return (isTouchDevice() || isLowEndDevice()) ? 'low' : 'medium';
    return value;
  }

  function applyTraffic() {
    aiRivals.setDensity(effectiveTraffic());
  }

  function applyQuality(announce = false) {
    lowEnd = qualityIsLow();
    setPixelRatioCap(renderer, lowEnd ? LOW_END_DPR_CAP : 2);
    applyShadows(!lowEnd);
    applyTraffic();
    if (announce) toast.show(t(lowEnd ? 'toast.lowEndOn' : 'toast.lowEndOff'), '', 3000);
  }

  function applyTouchControls() {
    const mode = settings.get('touchControls');
    const on = mode === 'on' || (mode === 'auto' && isTouchDevice());
    touch.setEnabled(on);
  }

  function vibrate(pattern) {
    if (!settings.get('vibration')) return;
    if (typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(pattern); } catch { /* unsupported */ }
    }
  }

  // ── Horn (one press = horn, two quick presses = double horn)
  let lastHornAt = 0;
  function triggerHorn() {
    const now = performance.now();
    if (now - lastHornAt < 380) sound.doubleHorn();
    else sound.horn();
    lastHornAt = now;
    vibrate(20);
  }

  function toggleMute() {
    const next = !settings.get('muted');
    settings.set('muted', next);
    toast.show(t(next ? 'toast.muted' : 'toast.unmuted'), '', 1500);
  }

  function applyRuntimeSetting(key) {
    if (key === '*') {
      setLanguage(settings.get('language'));
      applyI18n(document);
      overlay.refreshLanguage();
      hud.refreshLanguage();
      sound.setMuted(settings.get('muted'));
      sound.setVolume(settings.get('volume'));
      applyLighting(settings.get('lighting'));
      applyWeather(false);
      applyTouchControls();
      applyQuality(false);
      applyTraffic();
      settingsPanel?.refresh();
      summary.refreshLanguage();
      return;
    }
    if (key === 'language') {
      hud.refreshLanguage();
      settingsPanel?.refreshLanguage();
      summary.refreshLanguage();
      toast.show(t('toast.langSwitched'), '', 1800);
    }
    if (key === 'muted') sound.setMuted(settings.get('muted'));
    if (key === 'volume') sound.setVolume(settings.get('volume'));
    if (key === 'lighting') applyLighting(settings.get('lighting'), true);
    if (key === 'weather') applyWeather(true);
    if (key === 'quality') applyQuality(true);
    if (key === 'traffic') applyTraffic();
    if (key === 'touchControls') applyTouchControls();
  }

  // ── Collision feedback (shield absorbs one hit; collisions feed the wanted heat)
  function absorbShield() {
    if (!shieldActive) return false;
    shieldActive = false;
    toast.show(t('toast.shieldBreak'), '', 1400);
    return true;
  }

  function onCollision(strength) {
    if (route) route.applyCollision(strength);
    wanted.reportCollision(strength);
    vibrate(30);
  }
  collisions.on('prop', ({ impact }) => {
    if (absorbShield()) return;
    sound.impact(impact * 0.4);
    onCollision(Math.min(1.4, impact * 0.2 + 0.4));
  });
  collisions.on('wall', ({ speed }) => {
    if (absorbShield()) return;
    sound.impact(speed * 0.25);
    onCollision(Math.min(1.4, speed * 0.08 + 0.3));
  });

  // ── Route events
  function handleRouteEvent(event) {
    switch (event.type) {
      case 'board':
        toast.show(t('toast.routeBoard', { count: event.count, fare: event.fare }), 'best', 2400);
        vibrate(25);
        break;
      case 'alight':
        toast.show(t('toast.routeAlight', { count: event.count }), '', 1800);
        break;
      case 'full':
        toast.show(t('toast.routeFull'), 'invalid', 2000);
        break;
      case 'empty':
        toast.show(t('toast.routeStopEmpty', { name: t(event.stop.nameKey) }), '', 1800);
        break;
      case 'penalty':
        toast.show(t('toast.routePenalty', { amount: event.amount, damage: event.damage }), 'invalid', 2000);
        vibrate([30, 40, 30]);
        break;
      case 'approach':
        toast.show(t('toast.routeNext', { name: t(event.stop.nameKey), dist: Math.round(event.distance) }), '', 2200);
        break;
      case 'next-stop':
        break;
      case 'trip-end':
        toast.show(t('toast.routeComplete'), 'best', 2200);
        showTripSummary();
        break;
      default:
        break;
    }
  }

  function announceRecords(improved) {
    const parts = [];
    if (improved.bestFare) parts.push(t('toast.newRecordFare', { fare: improved.bestFare }));
    if (improved.bestDistance) parts.push(t('toast.newRecordDistance', { km: (improved.bestDistance / 1000).toFixed(2) }));
    if (improved.bestRouteTime) parts.push(t('toast.newRecordTime', { time: formatClock(improved.bestRouteTime) }));
    if (improved.topSpeed) parts.push(t('toast.newRecordSpeed', { speed: Math.round(improved.topSpeed) }));
    if (parts.length) {
      setTimeout(() => toast.show(parts.join(' · '), 'best', 3400), 900);
    }
  }

  /** Shows the end-of-trip summary and submits records (mogdotrack.records.v1). */
  function showTripSummary() {
    if (summary.isOpen()) return;
    const ended = route ? route.isEnded() : true;
    const fare = route ? route.fare() : 0;
    const distance = route ? route.odometer() : odometer;
    const time = route ? route.tripTime() : driveSeconds;
    const passengers = route ? route.passengersCarried() : 0;
    const stopsServed = route ? route.servedCount() : 0;
    const stopCount = route ? route.stopCount() : 0;
    const damage = route ? route.damage() : 0;

    const improved = records.submit({
      fare,
      distance,
      routeTime: route && ended ? time : 0,
      topSpeed: topSpeedKmh,
    });
    const record = Object.keys(improved).length > 0;
    announceRecords(improved);

    touch.hide();
    summary.show({
      isRoute: !!route,
      fare,
      time,
      distance,
      passengers,
      stopsServed,
      stopCount,
      damage,
      bestFare: records.get('bestFare'),
      record,
    }, {
      onClose: () => touch.show(),
    });
  }

  function replayTrip() {
    car.resetTo(startPose.x, startPose.z, startPose.heading);
    if (boostBaseMax) { car.maxSpeed = boostBaseMax; boostBaseMax = 0; }
    boostTime = 0;
    shieldActive = false;
    combo = 0;
    wanted.clear();
    police.reset();
    weave.reset();
    checkpointTracker?.reset();
    odometer = 0;
    driveSeconds = 0;
    topSpeedKmh = 0;
    if (route) {
      route.reset();
      markers?.setActive(route.activeStopIndex());
      minimap.setActiveStop(route.activeStopIndex());
    }
    lap?.restartLap();
    touch.show();
    toast.show(isRoute ? t('toast.routeStart') : t('toast.goodLuck'), '', 3200);
  }

  function handlePanelAction(action) {
    if (action === 'endTrip') {
      showTripSummary();
    } else if (action === 'recordsCleared') {
      toast.show(t('toast.recordsCleared'), '', 2800);
      overlay.refreshRecords();
      settingsPanel?.refresh();
    } else if (action === 'settingsReset') {
      toast.show(t('toast.settingsReset'), '', 2800);
    } else if (action === 'menu') {
      window.location.reload();
    }
  }

  settingsPanel = createSettingsPanel({ settings, records, score, onAction: handlePanelAction });
  score.subscribe((next) => {
    scoreView = next;
    if (settingsPanel?.isOpen?.()) settingsPanel.refresh();
  });

  // ── Initial application of settings
  applyLighting(settings.get('lighting'));
  applyWeather(false);
  applyQuality(false);
  applyTouchControls();

  // ── Loop
  const loop = createGameLoop({
    fixedDelta: 1 / 60,
    maxSubSteps: 5,

    onUpdate(dt) {
      const now = performance.now();
      // Combo breaks after 2.6 s without a coin.
      if (combo > 0 && now - lastCoinAt > 2600) combo = 0;

      const controlKeys = autopilot.update(dt, pressedKeys);
      car.update(dt, controlKeys);
      aiRivals.update(dt);
      collisions.update(dt);
      if (lap) lap.update(dt);
      if (route) route.update(dt);

      // Boost pickup: temporary top-speed boost, restored when the timer runs out.
      if (boostTime > 0) {
        boostTime -= dt;
        if (boostTime <= 0 && boostBaseMax) {
          car.maxSpeed = boostBaseMax;
          boostBaseMax = 0;
        }
      }

      if (coins) {
        const picked = coins.update(dt, car.group.position);
        if (picked.length) {
          combo = now - lastCoinAt < 2600 ? Math.min(MAX_COIN_COMBO, combo + 1) : 1;
          lastCoinAt = now;
          const points = picked.length * COIN_POINTS * combo;
          score.add({ points, coins: picked.length });
          sound.coin();
          hud.popScore();
          if (now - lastCoinToast > 1100) {
            lastCoinToast = now;
            toast.show(
              combo > 1 ? t('toast.coinCombo', { combo, points }) : t('toast.coin', { points }),
              'best', 1000
            );
          }
        }
      }

      // Weaving Rush pickups: boost and shield.
      if (pickups) {
        const items = pickups.update(dt, car.group.position);
        for (const item of items) {
          if (item.type === 'boost') {
            if (!boostBaseMax) {
              boostBaseMax = car.maxSpeed;
              car.maxSpeed = boostBaseMax * 1.28;
            }
            boostTime = 6;
            sound.pickup('boost');
            toast.show(t('toast.boost', { seconds: 6 }), 'best', 1500);
          } else {
            shieldActive = true;
            sound.pickup('shield');
            toast.show(t('toast.shield'), 'best', 1500);
          }
          hud.popScore();
        }
      }

      // Checkpoint gates on the hill branch and the mountain loop.
      if (checkpointTracker) {
        const hits = checkpointTracker.update(dt, car.group.position);
        if (hits.length) {
          score.add({ points: hits.length * CHECKPOINT_POINTS });
          sound.pickup('boost');
          hud.popScore();
          if (now - lastCheckpointToast > 1500) {
            lastCheckpointToast = now;
            toast.show(t('toast.checkpoint', { points: hits.length * CHECKPOINT_POINTS }), 'best', 1100);
          }
        }
      }

      // Near misses and hit-and-run against traffic.
      if (!isRoute) {
        const hits = weave.update(dt);
        if (hits.length) {
          const points = hits.length * NEAR_MISS_POINTS;
          score.add({ points });
          sound.nearMiss();
          hud.popScore();
          if (now - lastNearToast > 1300) {
            lastNearToast = now;
            toast.show(t('toast.nearMiss', { points }), 'best', 900);
          }
        }
        const pos = car.group.position;
        for (const rival of aiRivals.rivals) {
          if (!rival.group.visible) continue;
          const rp = rival.group.position;
          if (Math.abs((rp.y || 0) - (pos.y || 0)) > 2.4) continue;
          const hitRadius = (car.collisionRadius + rival.collisionRadius) * 0.62;
          const dx = rp.x - pos.x;
          const dz = rp.z - pos.z;
          if (dx * dx + dz * dz < hitRadius * hitRadius && Math.abs(car.speed) > 3) {
            wanted.reportHit();
          }
        }
      }

      // Wanted rules, then police chase for the current star level.
      if (wanted.isEnabled()) {
        const kmhNow = Math.abs(car.speedKmh);
        wanted.update(dt, {
          kmh: kmhNow,
          nearestPolice: police.nearestDistance(),
        });
        police.update(dt, wanted.stars());
        for (const event of wanted.consumeEvents()) handleWantedEvent(event);
      } else {
        police.update(dt, 0);
      }

      odometer += Math.abs(car.speed) * dt;
      if (!lap && !isRoute) driveSeconds += dt;
      const kmh = Math.abs(car.speedKmh);
      if (kmh > topSpeedKmh) topSpeedKmh = kmh;

      lastControlKeys = controlKeys;
    },

    onRender(frameDt) {
      handleToggles();

      if (standings.update(frameDt)) standingsHud.update(standings.list());
      const showStandings = aiRivals.isEnabled() && aiRivals.activeCount() > 0;
      if (showStandings !== standingsVisible) {
        standingsVisible = showStandings;
        standingsHud.setVisible(showStandings);
      }

      // Siren loudness follows the nearest active cruiser; silent when no chase.
      if (wanted.stars() > 0) {
        const near = police.nearestDistance();
        sound.setSiren(Math.max(0.25, 1 - Math.min(near, 90) / 90));
      } else {
        sound.setSiren(0);
      }

      cameraController.update(frameDt);
      car.updateVisuals(frameDt);
      aiRivals.updateVisuals(frameDt);
      police.updateVisuals(frameDt);
      coinVisuals?.update(frameDt);
      pickupVisuals?.update(frameDt);
      collisions.updateProps(frameDt);
      world.updateWeather(frameDt, car.group.position);
      const cycleKey = world.updateDayCycle(frameDt);
      if (cycleKey) {
        preset = cycleKey;
        renderer.toneMappingExposure = world.exposure();
        const wantLights = cycleKey !== 'day';
        if (wantLights !== lightsOn) {
          lightsOn = wantLights;
          car.setLightSystemEnabled(lightsOn);
        }
      }
      world.streetLightsController.update(frameDt, car.group.position);
      ghost?.update(frameDt);
      minimap.update(frameDt);
      sound.update(frameDt, lastControlKeys);

      if (lap) {
        for (const event of lap.consumeEvents()) {
          ghost?.registerLapEvent(event);
          announceLap(event);
        }
      }

      // Route HUD state + markers
      let routeHud = null;
      if (route) {
        const stop = route.nextStop();
        let arrowRad = 0;
        if (stop) {
          const dx = stop.x - car.group.position.x;
          const dz = stop.z - car.group.position.z;
          arrowRad = Math.atan2(dx, dz) - car.heading;
        }
        routeHud = {
          stopName: stop ? t(stop.nameKey) : '—',
          distance: stop ? route.distanceToNext() : NaN,
          passengers: route.passengers(),
          capacity: route.capacity(),
          fare: route.fare(),
          damage: route.damage(),
          served: route.servedCount(),
          total: route.stopCount(),
          arrowRad,
        };
        markers.setActive(route.activeStopIndex());
        markers.update(frameDt, route.activeStopIndex());
        minimap.setActiveStop(route.activeStopIndex());
      }

      let lapValue;
      let timeValue;
      let bestValue;
      let validText;
      let valid;
      if (route) {
        lapValue = `${route.servedCount()}/${route.stopCount()}`;
        timeValue = formatClock(route.tripTime());
        bestValue = records.get('bestFare') > 0 ? `৳${records.get('bestFare')}` : '—';
        validText = route.isEnded() ? t('hud.routeDone') : (route.isStarted() ? t('hud.routeRun') : t('hud.routeWait'));
        valid = route.damage() < 60 && !route.isEnded();
      } else if (lap) {
        lapValue = lap.lapCount();
        timeValue = lap.currentTimeText();
        bestValue = lap.bestTimeText();
        validText = undefined;
        valid = lap.isCurrentLapValid();
      } else {
        lapValue = `${(odometer / 1000).toFixed(2)} km`;
        timeValue = formatClock(driveSeconds);
        bestValue = `${Math.round(topSpeedKmh)} km/h`;
        validText = t('hud.free');
        valid = true;
      }

      hud.update(frameDt, {
        speedKmh: car.speedKmh,
        maxKmh: car.maxSpeed * 3.6,
        lap: lapValue,
        time: timeValue,
        best: bestValue,
        valid,
        validText,
        cameraMode: cameraController.mode(),
        autopilot: autopilot.isEnabled(),
        rivals: aiRivals.isEnabled(),
        ghost: ghost ? ghost.isVisible() : false,
        ghostReady: ghost ? ghost.hasGhost() : false,
        minimap: minimap.isVisible(),
        racingLine: minimap.isRacingLineVisible(),
        lights: lightsOn,
        preset,
        rain: raining,
        sound: sound.isReady(),
        tuning: tuning.isVisible(),
        lowEnd,
        route: routeHud,
        score: scoreView,
        combo,
        wanted: wanted.isEnabled() ? wanted.stars() : 0,
        wantedCooldown: wanted.cooldown(),
        wantedEscape: wanted.escapeSeconds,
        boost: boostTime > 0,
        shield: shieldActive,
      });

      // Adaptive DPR: if the average frame rate stays under 30 fps after the warm-up,
      // step the pixel ratio down (never under 0.85 on low-end or 1.0 on desktop).
      runTime += frameDt;
      adaptTime += frameDt;
      adaptFrames += 1;
      if (adaptTime >= 3) {
        const fps = adaptFrames / adaptTime;
        adaptTime = 0;
        adaptFrames = 0;
        if (runTime > 4 && !document.hidden && fps < 30) {
          const current = getPixelRatioCap(renderer);
          const floor = lowEnd ? 0.85 : 1.0;
          if (current > floor + 0.01) {
            setPixelRatioCap(renderer, Math.max(floor, current - 0.2));
          }
        }
      }

      // Reset before rendering so renderer.info holds *this* frame's counts and stays
      // readable afterwards (handy for the perf overlay and for window.__mogdo probes).
      if (!loopGuard.contextLost) {
        renderer.info.reset();
        renderer.render(scene, camera);
      }
      perf.update(frameDt);
      endFrame();
    },
  });

  const perf = createPerfOverlay(renderer, loop.stats);

  function handleToggles() {
    tuning.update();
    waypointDebug.update();

    if (wasPressed('KeyL')) {
      lightsOn = !lightsOn;
      car.setLightSystemEnabled(lightsOn);
    }
    if (wasPressed('KeyN')) {
      const index = LIGHTING_PRESETS.indexOf(preset);
      const next = LIGHTING_PRESETS[(index + 1) % LIGHTING_PRESETS.length];
      applyLighting(next, true);
    }
    if (wasPressed('KeyY')) {
      settings.set('weather', settings.get('weather') === 'rain' ? 'clear' : 'rain');
    }
    if (wasPressed('KeyP')) autopilot.toggle();
    if (wasPressed('KeyO')) aiRivals.setEnabled(!aiRivals.isEnabled());
    if (wasPressed('KeyG')) ghost?.toggle();
    if (wasPressed('KeyM')) minimap.toggle();
    if (wasPressed('KeyR')) minimap.toggleRacingLine();
    if (wasPressed('KeyF')) perf.toggle();
    if (wasPressed('KeyE')) triggerHorn();
    if (wasPressed('KeyX')) toggleMute();
    if (wasPressed('KeyQ')) settingsPanel.toggle();
    if (wasPressed('KeyH')) {
      helpVisible = !helpVisible;
      dom.help.hidden = !helpVisible;
    }
    if (wasPressed('Backspace') || wasPressed('KeyU')) resetToTrack();
  }

  /** Wanted events: star alert, police evaded, or busted (reset to the road). */
  function handleWantedEvent(event) {
    if (event.type === 'star') {
      toast.show(t('toast.wanted', { stars: event.stars }), 'invalid', 2600);
      vibrate([35, 50, 35]);
    } else if (event.type === 'evaded') {
      const points = event.points ?? EVADE_POINTS;
      score.add({ points });
      hud.popScore();
      toast.show(t('toast.evade', { points }), 'best', 2800);
    } else if (event.type === 'busted') {
      resetToTrack(true);
      shieldActive = false;
      if (boostBaseMax) { car.maxSpeed = boostBaseMax; boostBaseMax = 0; }
      boostTime = 0;
      toast.show(t('toast.busted'), 'invalid', 2600);
    }
  }

  /** Puts the vehicle back on the centre line (or the nearest street) facing forwards. */
  function resetToTrack(silent = false) {
    const pos = car.group.position;

    if (route) {
      const nearest = routePath.nearest(pos.x, pos.z, -1);
      const heading = Math.atan2(nearest.tangentX, nearest.tangentZ);
      car.resetTo(nearest.x, nearest.z, heading);
      if (!silent) toast.show(t('toast.backOnRoad'), '', 1600);
      return;
    }

    if (freeRoam) {
      // Snap to the closest street cell centre so a reset never lands inside a wall.
      let best = null;
      let bestDist = Infinity;
      for (const cell of world.cityCells.values()) {
        if (cell.type !== 'street') continue;
        const d = (cell.x - pos.x) ** 2 + (cell.z - pos.z) ** 2;
        if (d < bestDist) { bestDist = d; best = cell; }
      }
      if (best) car.resetTo(best.x, best.z, car.heading);
      if (!silent) toast.show(t('toast.backOnRoad'), '', 1600);
      return;
    }

    let nearest = world.centerPath.nearest(pos.x, pos.z, -1);
    // On a branch road, put the car back on the branch instead of the main loop.
    for (const extra of world.extraPaths ?? []) {
      const branch = extra.path.nearest(pos.x, pos.z, -1);
      if (branch.distance < nearest.distance && branch.distance <= extra.corridor + 6) nearest = branch;
    }
    const heading = Math.atan2(nearest.tangentX, nearest.tangentZ);
    car.resetTo(nearest.x, nearest.z, heading);
    car.group.position.y = nearest.y || 0;
    lap?.invalidateLap();
    if (!silent) toast.show(t('toast.backOnTrack'), 'invalid', 2000);
  }

  function announceLap(event) {
    if (!event.valid) {
      toast.show(t(event.checkpointsOk ? 'toast.lapInvalidCut' : 'toast.lapInvalidMissed'), 'invalid');
      return;
    }
    // Race win: a valid lap finished in first place while rivals are racing.
    const racing = aiRivals.isEnabled() && aiRivals.activeCount() > 0;
    const won = racing && standings.playerPosition() === 1;
    const bonus = won ? WIN_POINTS : 0;
    score.add({ points: LAP_POINTS + bonus, laps: 1, wins: won ? 1 : 0 });
    hud.popScore();
    if (event.best) toast.show(t('toast.newBestLap', { time: formatLapTime(event.time) }), 'best', 3200);
    else toast.show(t('toast.lapDone', { lap: lap.lapCount(), time: formatLapTime(event.time) }));
    if (won) {
      setTimeout(() => toast.show(t('toast.raceWin', { points: bonus }), 'best', 2600), 1000);
    }
  }

  // ── Go
  await sound.unlock();
  hud.show();
  dom.help.hidden = false;
  touch.show();
  overlay.close();
  loop.start();
  toast.show(
    isRoute ? t('toast.routeStart')
      : isWeave ? t('toast.weaveStart')
        : (freeRoam ? t('toast.freeRoam') : t('toast.goodLuck')),
    '',
    4200
  );
  if (route) vibrate(15);
  if (isWeave && wanted.isEnabled()) {
    // Chase opens with one star so the cruisers are on the road right away.
    weaveStartTimer = setTimeout(() => {
      if (!summary.isOpen()) wanted.trigger(1);
    }, 2600);
  }

  runtimeReady = true;

  setTimeout(() => {
    if (summary.isOpen()) return;
    const hint = touch.isVisible() ? t('toast.touchHint') : t('toast.controlsHint');
    toast.show(hint, '', 3600);
  }, 5200);

  let cleanedUp = false;
  function cleanup() {
    if (cleanedUp) return;
    cleanedUp = true;
    loop.stop();
    disposeResize();
    clearTimeout(weaveStartTimer);
    try {
      ghost?.dispose();
      markers?.dispose();
      coinVisuals?.dispose();
      pickupVisuals?.dispose();
      police.dispose();
      sound.dispose?.();
      world.dispose();
      clearModelCache();
      renderer.dispose();
    } catch (err) {
      console.warn('[mogdo] cleanup failed', err);
    }
  }
  window.addEventListener('beforeunload', cleanup);
  window.addEventListener('pagehide', cleanup);

  // Small debug handle; keeps the console useful without leaking globals everywhere.
  window.__race = { world, loop, renderer, car, lap, perf, collisions, freeRoam, route, standings, aiRivals, coins, score, pickups, wanted, police, weave, checkpoints: checkpointTracker, playMode };
  window.__mogdo = {
    settings, records, score, route, summary, settingsPanel, cameraController, applyLighting, applyQuality, touch, resetToTrack,
    raceExtra: { wanted, police, comboTracker: () => combo, isShield: () => shieldActive, boostTime: () => boostTime },
  };
}

/** mm:ss for trip timers. */
function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(total / 60);
  const secs = total - mins * 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

main().catch((err) => {
  console.error('Failed to start Mogdo Track:', err);
  const message = err && err.message ? err.message : String(err);
  window.MogdoBoot?.fail(
    'Failed to start Mogdo Track',
    'শুরু করতে সমস্যা হয়েছে। আবার চেষ্টা করুন। / Could not start the game. Please retry.',
    message
  );
  const status = document.getElementById('start-status');
  if (status) status.textContent = `Start failed: ${message}`;
});
