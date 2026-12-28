/**
 * Random, non-permanent rain scheduler.
 *
 * Modes:
 *   'auto'  dynamic weather: starts clear, then a random shower arrives every
 *           22–55 s and lasts 14–32 s. Rain is never permanently on.
 *   'on'    forced rain (settings: Rain).
 *   'off'   forced clear (settings: Clear).
 *
 * The scheduler only tracks time and emits state changes; the caller turns the
 * state into the visible rain streaks and the wet-road sheen. The timer is driven
 * by render frame time, so it pauses with the tab and never fires while hidden.
 */
export function createRainScheduler({
  minDelay = 22,
  maxDelay = 55,
  minDuration = 14,
  maxDuration = 32,
  firstDelay = 16,
  random = Math.random,
} = {}) {
  let mode = 'auto';
  let active = false;
  let timer = 0;
  let waiting = true;
  let started = false;

  const rand = (lo, hi) => lo + (hi - lo) * random();

  function nextDelay() {
    timer = started ? rand(minDelay, maxDelay) : rand(firstDelay * 0.6, firstDelay);
    waiting = true;
  }

  function emitIfChanged(next, onChange, reason) {
    if (next === active) return;
    active = next;
    onChange?.(active, reason);
  }

  /** mode: 'auto' | 'on' | 'off'. Resets the cycle when the mode changes. */
  function configure(nextMode) {
    const safe = nextMode === 'on' || nextMode === 'off' ? nextMode : 'auto';
    if (safe === mode) return mode;
    mode = safe;
    started = false;
    if (mode === 'auto') {
      waiting = true;
      timer = rand(firstDelay * 0.6, firstDelay);
      if (active) {
        active = false;
      }
    }
    return mode;
  }

  /**
   * Advance the scheduler. Returns true when the rain state changed this tick.
   * `onChange(active, reason)` receives 'auto' or the configured mode.
   */
  function update(dt, onChange) {
    const step = Math.min(Math.max(dt, 0), 0.25);
    if (mode === 'on') {
      emitIfChanged(true, onChange, 'on');
      return active;
    }
    if (mode === 'off') {
      emitIfChanged(false, onChange, 'off');
      return active;
    }

    // auto
    if (!started) {
      started = true;
      timer = rand(firstDelay * 0.6, firstDelay);
      waiting = true;
    }
    timer -= step;
    if (timer > 0) return active;
    if (waiting) {
      waiting = false;
      timer = rand(minDuration, maxDuration);
      emitIfChanged(true, onChange, 'auto');
    } else {
      waiting = true;
      timer = rand(minDelay, maxDelay);
      emitIfChanged(false, onChange, 'auto');
    }
    return active;
  }

  /** Force a manual shower toggle outside the schedule (key `Y`). */
  function force(next, onChange) {
    const value = next !== false;
    timer = rand(minDuration, maxDuration);
    waiting = false;
    emitIfChanged(value, onChange, 'manual');
    return active;
  }

  return {
    configure,
    update,
    force,
    isActive: () => active,
    mode: () => mode,
    /** Seconds until the next automatic change in auto mode (0 when forced). */
    nextChangeIn: () => (mode === 'auto' ? Math.max(0, timer) : 0),
  };
}
