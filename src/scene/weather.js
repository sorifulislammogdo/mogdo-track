import * as THREE from 'three';

/**
 * Drifting dust / light snow, plus an optional rain system.
 *
 * The dust particles drift upward and are scaled by `dt`, so the speed no longer
 * depends on the frame rate. Rain is a separate set of line streaks that fall fast
 * and follow the player, so it is always visible wherever the car is on the loop.
 * Both systems are disabled or hidden unless active, so they cost almost nothing
 * when not in use.
 */
export function addWeatherEffects(scene, config = {}) {
  const particleCount = config.particleCount ?? 140;
  const area = config.area ?? 80;
  const baseZ = config.baseZ ?? 10;
  const maxHeight = config.maxHeight ?? 6;
  const darkColor = config.darkColor ?? 0xaec3de;
  const darkOpacity = config.darkOpacity ?? 0.2;
  const lightColor = config.lightColor ?? 0xffffff;
  const lightOpacity = config.lightOpacity ?? 0.05;

  const positions = new Float32Array(particleCount * 3);
  const phases = new Float32Array(particleCount);
  for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * area;
    positions[i * 3 + 1] = Math.random() * maxHeight;
    positions[i * 3 + 2] = baseZ + (Math.random() - 0.5) * area;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage)
  );

  const material = new THREE.PointsMaterial({
    color: darkColor,
    size: 0.055,
    transparent: true,
    opacity: darkOpacity,
    depthWrite: false,
  });

  const particles = new THREE.Points(geometry, material);
  particles.name = 'weather';
  particles.frustumCulled = false;
  scene.add(particles);

  // ── Rain streaks: short slanted lines falling around the player
  const rainCount = config.rainCount ?? 650;
  /** Low-end devices use fewer streaks; the shader still draws the same buffer. */
  const activeRainCount = rainCount;
  const rainArea = config.rainArea ?? 64;
  const rainHeight = config.rainHeight ?? 22;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainX = new Float32Array(rainCount);
  const rainY = new Float32Array(rainCount);
  const rainZ = new Float32Array(rainCount);
  const rainSpeed = new Float32Array(rainCount);
  const rainLength = new Float32Array(rainCount);
  const rainCenter = new THREE.Vector3();

  for (let i = 0; i < rainCount; i++) {
    rainX[i] = (Math.random() - 0.5) * rainArea;
    rainY[i] = Math.random() * rainHeight;
    rainZ[i] = (Math.random() - 0.5) * rainArea;
    rainSpeed[i] = 26 + Math.random() * 14;
    rainLength[i] = 0.75 + Math.random() * 0.65;
  }

  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(rainPositions, 3).setUsage(THREE.DynamicDrawUsage)
  );
  const rainMaterial = new THREE.LineBasicMaterial({
    color: 0xb9d8ff,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const rain = new THREE.LineSegments(rainGeometry, rainMaterial);
  rain.name = 'rain';
  rain.frustumCulled = false;
  rain.visible = false;
  rainGeometry.setDrawRange(0, activeRainCount * 2);
  scene.add(rain);

  let time = 0;
  let darkMode = true;
  let raining = false;
  let rainLevel = 0;

  function setDarkMode(next) {
    darkMode = !!next;
    material.color.setHex(darkMode ? darkColor : lightColor);
    material.opacity = darkMode ? darkOpacity : lightOpacity;
  }

  function setRain(next) {
    const was = raining;
    raining = !!next;
    if (raining && !was) {
      rainLevel = 0;
      writeRain(0);
    }
    rain.visible = raining;
    rainMaterial.opacity = raining ? 0.5 : 0;
  }

  const RAIN_SLANT = 0.16;

  function writeRain(dt) {
    for (let i = 0; i < activeRainCount; i++) {
      if (dt > 0) {
        rainY[i] -= rainSpeed[i] * dt;
        rainX[i] -= rainSpeed[i] * RAIN_SLANT * dt;
        if (rainY[i] < 0) {
          rainY[i] += rainHeight;
          rainX[i] = (Math.random() - 0.5) * rainArea;
          rainZ[i] = (Math.random() - 0.5) * rainArea;
        }
        // Keep every streak inside the box around the player.
        let dx = rainX[i];
        let dz = rainZ[i];
        if (dx > rainArea * 0.5) dx -= rainArea;
        else if (dx < -rainArea * 0.5) dx += rainArea;
        if (dz > rainArea * 0.5) dz -= rainArea;
        else if (dz < -rainArea * 0.5) dz += rainArea;
        rainX[i] = dx;
        rainZ[i] = dz;
      }
      const x = rainCenter.x + rainX[i];
      const y = rainY[i] + rainCenter.y;
      const z = rainCenter.z + rainZ[i];
      const len = rainLength[i];
      const o = i * 6;
      rainPositions[o] = x;
      rainPositions[o + 1] = y;
      rainPositions[o + 2] = z;
      rainPositions[o + 3] = x + len * RAIN_SLANT;
      rainPositions[o + 4] = y + len;
      rainPositions[o + 5] = z;
    }
    rainGeometry.attributes.position.needsUpdate = true;
  }

  function update(dt, focus) {
    time += dt;

    // Dust / light snow drift (cheap; hidden while it is raining).
    if (!raining) {
      const rise = darkMode ? 0.12 : 0.07;
      const sway = darkMode ? 0.05 : 0.03;
      for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        positions[i3 + 1] += rise * dt;
        positions[i3] += Math.sin(time * 0.6 + phases[i]) * sway * dt;
        if (positions[i3 + 1] > maxHeight) positions[i3 + 1] = 0;
      }
      geometry.attributes.position.needsUpdate = true;
    }

    if (!raining) return;
    // Fade the streaks in over ~0.8 s so a random shower starts gently.
    rainLevel = Math.min(1, rainLevel + dt * 1.25);
    rainMaterial.opacity = 0.5 * rainLevel;
    if (focus) rainCenter.set(focus.x, (focus.y || 0), focus.z);
    writeRain(dt);
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
    rainGeometry.dispose();
    rainMaterial.dispose();
    particles.removeFromParent();
    rain.removeFromParent();
  }

  return {
    update,
    setDarkMode,
    isDarkMode: () => darkMode,
    setRain,
    isRaining: () => raining,
    dispose,
  };
}
