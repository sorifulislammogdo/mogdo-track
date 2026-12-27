/**
 * Canvas minimap.
 *
 * The static layer (street grid or track outline) is rasterised once into an offscreen
 * canvas, and the whole thing refreshes at 20 Hz instead of on every rendered frame.
 * Route stops are drawn as small squares; the active stop pulses so the player can
 * find the next pickup point at a glance.
 */
const UPDATE_HZ = 20;
const SIZE = 220;

export function createMinimapController(host, waypoints, playerCar, rivals = [], options = {}) {
  const cityCells = options.cityCells ?? null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE * dpr;
  canvas.height = SIZE * dpr;
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  // Branch roads (the hill section and the mountain loop) are drawn too and count
  // toward the map extent.
  const extraWaypoints = options.extraWaypoints ?? [];
  const policeCars = options.police ?? [];

  // In free roam the interesting thing to map is the street grid, not the traffic loop.
  const extentSource = cityCells
    ? [...cityCells.values(), ...extraWaypoints]
    : [...waypoints, ...extraWaypoints];

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const wp of extentSource) {
    if (wp.x < minX) minX = wp.x;
    if (wp.x > maxX) maxX = wp.x;
    if (wp.z < minZ) minZ = wp.z;
    if (wp.z > maxZ) maxZ = wp.z;
  }
  const pad = 14;
  const rangeX = Math.max(10, maxX - minX);
  const rangeZ = Math.max(10, maxZ - minZ);
  const scale = Math.min((SIZE - pad * 2) / rangeX, (SIZE - pad * 2) / rangeZ);
  const offsetX = (SIZE - rangeX * scale) * 0.5;
  const offsetY = (SIZE - rangeZ * scale) * 0.5;

  const toX = (x) => offsetX + (x - minX) * scale;
  const toY = (z) => SIZE - (offsetY + (z - minZ) * scale);

  // Pre-render the static layer once: a street grid, or the track outline.
  const trackLayer = document.createElement('canvas');
  trackLayer.width = SIZE * dpr;
  trackLayer.height = SIZE * dpr;
  const trackCtx = trackLayer.getContext('2d');
  trackCtx.scale(dpr, dpr);

  if (cityCells) {
    const cellPx = Math.max(1.5, (options.tile ?? 8) * scale);
    for (const cell of cityCells.values()) {
      if (cell.type === 'street') trackCtx.fillStyle = 'rgba(150, 200, 255, 0.5)';
      else if (cell.type === 'park') trackCtx.fillStyle = 'rgba(110, 190, 120, 0.3)';
      else if (cell.type === 'fountain') trackCtx.fillStyle = 'rgba(160, 220, 255, 0.7)';
      else continue; // other cells stay dark, so the streets read as the map
      trackCtx.fillRect(
        toX(cell.x) - cellPx * 0.5,
        toY(cell.z) - cellPx * 0.5,
        cellPx,
        cellPx
      );
    }
  } else {
    trackCtx.beginPath();
    trackCtx.moveTo(toX(waypoints[0].x), toY(waypoints[0].z));
    for (let i = 1; i < waypoints.length; i++) trackCtx.lineTo(toX(waypoints[i].x), toY(waypoints[i].z));
    trackCtx.closePath();
    trackCtx.strokeStyle = 'rgba(132, 186, 255, 0.35)';
    trackCtx.lineWidth = 9;
    trackCtx.lineJoin = 'round';
    trackCtx.stroke();
  }

  for (const branch of extraWaypoints) {
    if (!branch?.length) continue;
    trackCtx.beginPath();
    trackCtx.moveTo(toX(branch[0].x), toY(branch[0].z));
    for (let i = 1; i < branch.length; i++) trackCtx.lineTo(toX(branch[i].x), toY(branch[i].z));
    trackCtx.strokeStyle = 'rgba(132, 186, 255, 0.28)';
    trackCtx.lineWidth = 5;
    trackCtx.lineJoin = 'round';
    trackCtx.stroke();
  }

  const lineLayer = document.createElement('canvas');
  lineLayer.width = SIZE * dpr;
  lineLayer.height = SIZE * dpr;
  const lineCtx = lineLayer.getContext('2d');
  lineCtx.scale(dpr, dpr);
  lineCtx.beginPath();
  lineCtx.moveTo(toX(waypoints[0].x), toY(waypoints[0].z));
  for (let i = 1; i < waypoints.length; i++) lineCtx.lineTo(toX(waypoints[i].x), toY(waypoints[i].z));
  lineCtx.closePath();
  lineCtx.strokeStyle = 'rgba(109, 212, 255, 0.9)';
  lineCtx.lineWidth = 1.5;
  lineCtx.setLineDash([4, 3]);
  lineCtx.stroke();

  let visible = true;
  let showRacingLine = true;
  let timer = 0;
  let stops = null;
  let activeStop = -1;
  let pulse = 0;
  host.hidden = false;

  function drawCar(car, fill, stroke, radius) {
    const pos = car?.group?.position;
    if (!pos) return;
    const x = toX(pos.x);
    const y = toY(pos.z);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    if (!Number.isFinite(car.heading)) return;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(
      toX(pos.x + Math.sin(car.heading) * 2.4),
      toY(pos.z + Math.cos(car.heading) * 2.4)
    );
    ctx.stroke();
  }

  function drawStops() {
    if (!stops) return;
    for (let i = 0; i < stops.length; i++) {
      const stop = stops[i];
      const x = toX(stop.x);
      const y = toY(stop.z);
      const active = i === activeStop;
      const size = active ? 5 + Math.sin(pulse * 6) * 1.2 : 3.4;
      ctx.fillStyle = active ? '#ffb449' : (stop.served ? 'rgba(126, 231, 135, 0.75)' : 'rgba(109, 212, 255, 0.85)');
      ctx.fillRect(x - size, y - size, size * 2, size * 2);
      if (active) {
        ctx.strokeStyle = 'rgba(255, 220, 150, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 8 + Math.sin(pulse * 6) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function update(frameDt) {
    if (!visible) return;
    pulse += frameDt;
    timer += frameDt;
    if (timer < 1 / UPDATE_HZ) return;
    timer = 0;

    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(trackLayer, 0, 0, SIZE, SIZE);
    if (showRacingLine) ctx.drawImage(lineLayer, 0, 0, SIZE, SIZE);
    drawStops();

    for (const rival of rivals) {
      if (!rival.group.visible) continue;
      drawCar(rival, 'rgba(255, 176, 73, 0.95)', 'rgba(255, 220, 164, 0.9)', 3.4);
    }
    for (const cruiser of policeCars) {
      if (!cruiser.group.visible) continue;
      drawCar(cruiser, 'rgba(96, 150, 255, 0.98)', 'rgba(190, 220, 255, 0.95)', 3.8);
    }
    drawCar(playerCar, 'rgba(255, 96, 96, 1)', 'rgba(255, 190, 190, 0.95)', 4.6);
  }

  return {
    update,
    toggle() {
      visible = !visible;
      host.hidden = !visible;
      return visible;
    },
    toggleRacingLine() {
      showRacingLine = !showRacingLine;
      return showRacingLine;
    },
    isVisible: () => visible,
    isRacingLineVisible: () => showRacingLine,
    /** Route stops to draw on top of the map (null hides them). */
    setStops(next) { stops = next; },
    setActiveStop(index) { activeStop = index; },
  };
}
