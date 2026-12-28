import { endFrame, pressedKeys, wasPressed } from './input.js';
import { RIVAL_CARS, ACTIVE_VEHICLE_TARGET, seatCountFor } from './config/carCatalog.js';
import { TILE } from './config/cityCatalog.js';
import { createAIRivalsController } from './core/aiRivalsController.v2.js';
import { createAutopilotController } from './core/autopilotController.js';
import { createCameraController } from './core/cameraController.js';
import { createCollisionSystem } from './core/collisionSystem.v2.js';
import { createGameLoop } from './core/gameLoop.js';
import { createGhostReplayController } from './core/ghostReplayController.js';
import { createLapController, formatLapTime } from './core/lapController.js';
import { createMarathonRanking, formatMarathonTime, formatStars } from './core/marathonRanking.js';
import { createMinimapController } from './core/minimapController.js';
import { attachResizeHandler, createRenderer, setPixelRatioCap, getPixelRatioCap, LOW_END_DPR_CAP, WEAK_DPR_CAP, loopGuard } from './core/renderer.js';
import { createRainScheduler } from './core/rainScheduler.js';
import { createVehicleCollisions } from './core/vehicleCollisions.js';
import { createScoreboard, createCoinField as createCoinCore, createPickupField, COIN_POINTS, LAP_POINTS, WIN_POINTS, CHECKPOINT_POINTS, NEAR_MISS_POINTS, EVADE_POINTS, MAX_COIN_COMBO } from './core/coins.js';
import { createCoinFieldVisual } from './scene/coinField.js';
import { createPickupFieldVisual } from './scene/pickupField.js';
import { createCheckpointTracker } from './core/checkpoints.js';
import { createWeaveSystem } from './core/weaveSystem.js';
import { createSoundController } from './core/soundController.js';
import { createTuningPanel } from './core/tuningPanel.js';
import { createWaypointDebugController } from './core/waypointDebugController.js';
import { createRouteController } from './core/routeController.js';
import { createStandings } from './core/standings.js';
import { clearModelCache } from './core/assetLoader.js';
import { createSettings, isLowEndDevice, isVeryWeakDevice, isTouchDevice } from './core/settings.js';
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

  function dprCapNow(low) {
    if (!low) return 2;
    return isVeryWeakDevice() ? WEAK_DPR_CAP : LOW_END_DPR_CAP;
  }

  const startLowEnd = qualityIsLow();
  const renderer = createRenderer(dom.canvas, { dprCap: dprCapNow(startLowEnd), lowEnd: startLowEnd });
  const overlay = createStartOverlay(dom.start, { settings, records });
  window.MogdoBoot?.ready();

  let runtimeReady = false;
  settings.subscribe((key) => {
    if (key === 'language' || key === '*') {
      setLanguage(settings.get('language'));
      applyI18n(document);
      overlay.refreshLanguage();
    }
    if (runtimeReady) applyRuntimeSetting(key);
  });

  const { carId, scenario, playMode } = await overlay.waitForStart(RIVAL_CARS.map((r) => r.id));

  window.MogdoBoot?.status('দুনিয়া তৈরি হচ্ছে… / Building the world…');
  await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  // 12 active on weak devices, up to all 20 spawned on capable ones (density trims live).
  const rivalCount = startLowEnd
    ? Math.min(RIVAL_CARS.length, ACTIVE_VEHICLE_TARGET.low)
    : RIVAL_CARS.length;
  const world = await createScene({ carId, rivalCount, scenario, lowEnd: startLowEnd });
  const { scene, camera, car, rivals } = world;
  renderer.toneMappingExposure = world.exposure();

  const disposeResize = attachResizeHandler(renderer, () => camera);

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

  const lap = (!freeRoam && !isRoute)
    ? createLapController(car, world.finishLine, world.centerPath, { trackWidth: world.roadWidth })
    : null;
  const ghost = lap ? createGhostReplayController(scene, car, camera) : null;
  const marathon = lap
    ? createMarathonRanking({ path: world.centerPath, aiRivals, car })
    : null;
  const minimap = createMinimapController(dom.minimap, world.racingWaypoints, car, rivals, {
    cityCells: freeRoam ? world.cityCells : null,
    tile: TILE,
    extraWaypoints: [],
  });

  const score = createScoreboard();
  let scoreView = score.all();
  const coinRoutes = [];
  if (world.racingPath && world.racingWaypoints?.length) {
    coinRoutes.push({
      path: world.racingPath,
      arcs: startLowEnd ? 6 : 14,
      perArc: startLowEnd ? 4 : 5,
      spacing: startLowEnd ? 3.6 : 4.0,
      lane: 1.9,
    });
  }
  const coins = coinRoutes.length ? createCoinCore({ routes: coinRoutes }) : null;
  const coinVisuals = coins ? createCoinFieldVisual(scene, coins) : null;

  const pickupRoutes = isWeave && world.racingPath
    ? [{ path: world.racingPath, count: startLowEnd ? 3 : 10 }]
    : [];
  const pickups = pickupRoutes.length ? createPickupField({ routes: pickupRoutes }) : null;
  const pickupVisuals = pickups ? createPickupFieldVisual(scene, pickups) : null;

  const waypointDebug = createWaypointDebugController(world.waypointDebugGroup);
  const tuning = createTuningPanel(car);
  const sound = createSoundController(car, { muted: settings.get('muted'), volume: settings.get('volume') });

  // Solid vehicle-to-vehicle collisions: cars and bikes bump and deflect, no ghosting.
  const vehicleCollisions = createVehicleCollisions({
    car,
    rivals: aiRivals.rivals,
    isRivalActive: (index) => index < aiRivals.activeCount(),
    onHit: ({ impact }) => {
      sound.impact(Math.min(1, impact * 0.05));
      vibrate(16);
    },
  });

  const collisions = createCollisionSystem(car, {
    propGroups: world.obstacles.propGroups,
    path: world.centerPath,
    roadWidth: world.roadWidth,
    cityCollider: world.cityCollider,
  });

  const checkpointTracker = world.checkpointPoints?.length
    ? createCheckpointTracker(world.checkpointPoints)
    : null;

  const weave = createWeaveSystem({ car, rivals: aiRivals.rivals });

  const hud = createHud(dom.hud);
  hud.setMode(isRoute ? 'route' : (freeRoam ? 'free' : 'lap'));
  if (!lap) hud.hideChips(['ghost']);

  const routePath = isRoute ? world.centerPath : null;
  const route = isRoute
    ? createRouteController({
      path: routePath,
      roadWidth: freeRoam ? 6.5 : world.roadWidth,
      car,
      capacity: seatCountFor(carId),
      markerOffset: freeRoam ? 2.6 : Math.max(3, world.roadWidth * 0.5 - 1.8),
      onEvent: handleRouteEvent,
    })
    : null;
  const markers = route ? addRouteMarkers(scene, route.stops) : null;
  if (route) {
    minimap.setStops(route.stops);
    markers.setActive(route.activeStopIndex());
  }

  const startPose = { x: car.group.position.x, z: car.group.position.z, heading: car.heading };

  let lightsOn = true;
  let preset = world.defaultLightingPreset;
  let helpVisible = true;
  let odometer = 0;
  let topSpeedKmh = 0;
  let driveSeconds = 0;
  let lowEnd = qualityIsLow();
  let raining = false;
  let rainForced = false;
  // Dynamic random rain: auto = short showers every 22–55 s (never permanent).
  const rainScheduler = createRainScheduler();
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
  let adaptTime = 0;
  let adaptFrames = 0;
  let runTime = 0;
  /** True after the city finish line ends the marathon race (physics paused until Restart/close). */
  let raceEnded = false;

  const touch = createTouchControls(dom.touch, {
    onHorn: triggerHorn,
    onCamera: () => cameraController.cycleMode(),
    onUnstuck: () => resetToTrack(),
  });

  const summary = createSummaryModal({
    onReplay: () => replayTrip(),
    onMenu: () => window.location.reload(),
  });

  function applyLighting(next, announce = false) {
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

  function setRainState(next) {
    if (raining === next) return false;
    raining = next;
    world.setRain?.(raining);
    return true;
  }

  function applyWeather(announce = false) {
    const setting = settings.get('weather');
    const mode = setting === 'rain' ? 'on' : (setting === 'clear' ? 'off' : 'auto');
    rainScheduler.configure(mode);
    if (mode === 'on') {
      setRainState(true);
    } else if (mode === 'off') {
      setRainState(false);
    } else if (rainForced) {
      // Leaving a forced shower for dynamic weather: stop it, the scheduler restarts.
      setRainState(false);
    }
    rainForced = mode === 'on';
    if (announce) toast.show(t(raining ? 'toast.rainOn' : 'toast.rainOff'), '', 2200);
  }

  function applyShadows(enabled) {
    world.setShadowsEnabled(enabled);
    if (renderer.shadowMap.enabled === enabled) return;
    renderer.shadowMap.enabled = enabled;
    renderer.shadowMap.needsUpdate = true;
    scene.traverse((node) => {
      if (!node.material) return;
      const list = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of list) material.needsUpdate = true;
    });
  }

  function effectiveTraffic() {
    const value = settings.get('traffic');
    if (lowEnd) return 'low';
    if (isWeave) return 'high';
    // Auto: 16 active vehicles on touch, all 20 on desktop.
    if (value === 'auto') return isTouchDevice() ? 'medium' : 'high';
    return value;
  }

  function applyTraffic() {
    aiRivals.setDensity(effectiveTraffic());
  }

  function applyQuality(announce = false) {
    lowEnd = qualityIsLow();
    setPixelRatioCap(renderer, dprCapNow(lowEnd));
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

  function absorbShield() {
    if (!shieldActive) return false;
    shieldActive = false;
    toast.show(t('toast.shieldBreak'), '', 1400);
    return true;
  }

  // Route collision damages the trip; wall/scrapes never raise heat.
  function onRouteCollision(strength) {
    if (route) route.applyCollision(strength);
    vibrate(30);
  }

  collisions.on('prop', ({ impact }) => {
    if (absorbShield()) return;
    sound.impact(impact * 0.4);
    onRouteCollision(Math.min(1.4, impact * 0.2 + 0.4));
  });
  collisions.on('wall', ({ speed }) => {
    if (absorbShield()) return;
    sound.impact(speed * 0.25);
    onRouteCollision(Math.min(1.4, speed * 0.08 + 0.3));
  });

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
      fare, distance, routeTime: route && ended ? time : 0, topSpeed: topSpeedKmh,
    });
    const record = Object.keys(improved).length > 0;
    announceRecords(improved);

    touch.hide();
    summary.show({
      isRoute: !!route, fare, time, distance, passengers,
      stopsServed, stopCount, damage,
      bestFare: records.get('bestFare'),
      record,
    }, { onClose: () => touch.show() });
  }

  function replayTrip() {
    raceEnded = false;
    const spawnY = world.startPose ? world.startPose.y : 0;
    car.resetTo(startPose.x, startPose.z, startPose.heading);
    car.group.position.y = spawnY;
    if (boostBaseMax) { car.maxSpeed = boostBaseMax; boostBaseMax = 0; }
    boostTime = 0;
    shieldActive = false;
    combo = 0;
    weave.reset();
    standings.reset();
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
    marathon?.reset();
    touch.show();
    toast.show(isRoute ? t('toast.routeStart') : t('toast.goodLuck'), '', 3200);
  }

  function handlePanelAction(action) {
    if (action === 'endTrip') showTripSummary();
    else if (action === 'recordsCleared') {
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

  applyLighting(settings.get('lighting'));
  applyWeather(false);
  applyQuality(false);
  applyTouchControls();

  const loop = createGameLoop({
    fixedDelta: 1 / 60,
    maxSubSteps: 5,

    onUpdate(dt) {
      // Race finished at the city finish line: freeze physics until Restart or close.
      if (raceEnded) {
        lastControlKeys = pressedKeys;
        return;
      }
      const now = performance.now();
      if (combo > 0 && now - lastCoinAt > 2600) combo = 0;

      const controlKeys = autopilot.update(dt, pressedKeys);
      car.update(dt, controlKeys);
      aiRivals.update(dt);
      vehicleCollisions.update(dt);
      collisions.update(dt);
      if (lap) lap.update(dt);
      if (marathon) marathon.update(dt);
      if (route) route.update(dt);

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

      if (!isRoute) {
        // Near misses (weave mode) — sound/points only.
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

      cameraController.update(frameDt);
      car.updateVisuals(frameDt);
      aiRivals.updateVisuals(frameDt);
      coinVisuals?.update(frameDt);
      pickupVisuals?.update(frameDt);
      collisions.updateProps(frameDt);
      // Dynamic rain: auto mode starts/stops random showers (never permanently on).
      rainScheduler.update(frameDt, (active, reason) => {
        const changed = setRainState(active);
        if (changed && reason === 'auto') {
          toast.show(t(active ? 'toast.rainAutoStart' : 'toast.rainAutoStop'), '', 2400);
        }
      });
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
          if (event.type === 'lap-finished' && marathon) {
            // Crossing the city finish line after the full marathon loop ENDS the race.
            marathon.onLapFinish(event.valid, event.time);
            const stats = marathon.getStats();
            raceEnded = true;
            car.speed = 0;
            touch.hide();
            summary.show({
              isMarathon: true,
              isRoute: false,
              valid: event.valid,
              time: event.time,
              distance: world.centerPath?.totalLength || 0,
              rank: stats.playerPosition || 1,
              stars: stats.lastLapStars || 0,
              trophies: stats.trophies || [],
            }, {
              onClose: () => {
                // Closed without restarting: let the player drive on for another lap.
                raceEnded = false;
                touch.show();
              },
            });
          }
        }
      }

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
        boost: boostTime > 0,
        shield: shieldActive,
      });

      runTime += frameDt;
      adaptTime += frameDt;
      adaptFrames += 1;
      if (adaptTime >= 3) {
        const fps = adaptFrames / adaptTime;
        adaptTime = 0;
        adaptFrames = 0;
        if (runTime > 4 && !document.hidden && fps < 30) {
          const current = getPixelRatioCap(renderer);
          const floor = lowEnd ? (isVeryWeakDevice() ? 0.72 : 0.85) : 1.0;
          if (current > floor + 0.01) {
            setPixelRatioCap(renderer, Math.max(floor, current - 0.2));
          }
        }
      }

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

  function resetToTrack(silent = false) {
    if (route) {
      const nearest = routePath.nearest(car.group.position.x, car.group.position.z, -1);
      const heading = Math.atan2(nearest.tangentX, nearest.tangentZ);
      car.resetTo(nearest.x, nearest.z, heading);
      if (!silent) toast.show(t('toast.backOnRoad'), '', 1600);
      return;
    }

    if (freeRoam) {
      let best = null;
      let bestDist = Infinity;
      for (const cell of world.cityCells.values()) {
        if (cell.type !== 'street') continue;
        const d = (cell.x - car.group.position.x) ** 2 + (cell.z - car.group.position.z) ** 2;
        if (d < bestDist) { bestDist = d; best = cell; }
      }
      if (best) car.resetTo(best.x, best.z, car.heading);
      if (!silent) toast.show(t('toast.backOnRoad'), '', 1600);
      return;
    }

    const nearest = world.centerPath.nearest(
      car.group.position.x, car.group.position.z, -1
    );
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
  if (isWeave) {
    weaveStartTimer = setTimeout(() => {
      if (!summary.isOpen()) weave.trigger(1);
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

  window.__race = { world, loop, renderer, car, lap, perf, collisions, vehicleCollisions, freeRoam, route, standings, aiRivals, coins, score, pickups, weave, checkpoints: checkpointTracker, playMode };
  window.__mogdo = {
    settings, records, score, route, summary, settingsPanel, cameraController, applyLighting, applyQuality, touch, resetToTrack, rainScheduler, vehicleCollisions,
    raceExtra: { comboTracker: () => combo, isShield: () => shieldActive, boostTime: () => boostTime },
  };
}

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
