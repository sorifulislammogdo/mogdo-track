/**
 * Road checkpoints for the outward mountain / hill branches.
 *
 * Pure logic: the tracker is given the gate positions (built by
 * `addCheckpointGates` in `scene/track.js`) and reports each gate the player passes.
 * A gate re-arms after `cooldown` seconds, so driving back and forth cannot farm it.
 */
export const CHECKPOINT_POINTS = 25;

export function createCheckpointTracker(points = [], options = {}) {
  const radius = options.radius ?? 8.5;
  const height = options.height ?? 6;
  const cooldownSeconds = options.cooldown ?? 8;
  const states = points.map((point) => ({
    x: point.x,
    y: point.y || 0,
    z: point.z,
    cooldown: 0,
    passed: 0,
  }));
  let totalPassed = 0;

  function update(dt, pos) {
    const hits = [];
    if (!pos || !states.length) return hits;
    for (let i = 0; i < states.length; i++) {
      const state = states[i];
      if (state.cooldown > 0) {
        state.cooldown = Math.max(0, state.cooldown - dt);
        continue;
      }
      const dx = pos.x - state.x;
      const dz = pos.z - state.z;
      if (dx * dx + dz * dz > radius * radius) continue;
      if (Math.abs((pos.y || 0) - state.y) > height) continue;
      state.cooldown = cooldownSeconds;
      state.passed += 1;
      totalPassed += 1;
      hits.push({ index: i, x: state.x, y: state.y, z: state.z });
    }
    return hits;
  }

  function reset() {
    for (const state of states) state.cooldown = 0;
  }

  return {
    update,
    reset,
    total: () => states.length,
    passed: () => totalPassed,
    radius,
  };
}
