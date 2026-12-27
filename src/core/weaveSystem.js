/**
 * Near-miss detection for the Weaving Rush flow (and general free driving).
 *
 * A rival counts as a near miss when the player passes close to it at speed without
 * touching it. Each rival must first be left behind (outside the outer radius) before
 * it can trigger again, so sitting next to one car cannot farm points.
 */
export const NEAR_MISS_POINTS = 15;

export function createWeaveSystem({ car, rivals = [], nearRadius = 5.0, farRadius = 7.5, minSpeed = 6 } = {}) {
  const near = new Set();
  let total = 0;

  function reset() {
    near.clear();
  }

  /** Returns the rivals that became near misses this step. */
  function update() {
    const hits = [];
    const pos = car.group.position;
    const speed = Math.abs(car.speed);
    for (let i = 0; i < rivals.length; i++) {
      const rival = rivals[i];
      if (!rival.group.visible) continue;
      const rp = rival.group.position;
      if (Math.abs((rp.y || 0) - (pos.y || 0)) > 2.4) continue;
      const d = Math.hypot(rp.x - pos.x, rp.z - pos.z);
      if (near.has(i)) {
        if (d > farRadius) near.delete(i);
        continue;
      }
      if (speed < minSpeed) continue;
      if (d > 0.2 && d < nearRadius) {
        near.add(i);
        total += 1;
        hits.push({ index: i, distance: d });
      }
    }
    return hits;
  }

  return {
    update,
    reset,
    total: () => total,
    nearRadius,
  };
}
