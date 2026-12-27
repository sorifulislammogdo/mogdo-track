import * as THREE from 'three';

/**
 * Procedural engine / road / skid / brake / horn audio — no sample files needed.
 *
 * The AudioContext is created lazily on the first user gesture (Chrome warns and
 * Safari refuses otherwise). Mute and volume live in `mogdotrack.settings.v1` and are
 * pushed in from the settings panel. Node count is fixed: the horn and brake effects
 * reuse a few short-lived nodes per press and nothing is created per frame.
 */
export function createSoundController(car, options = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let muted = !!options.muted;
  let volume = Number.isFinite(options.volume) ? Math.min(1, Math.max(0, options.volume)) : 0.7;

  if (!AudioCtx) {
    return {
      update() {}, unlock: () => Promise.resolve(), impact() {}, brakeCue() {}, horn() {}, doubleHorn() {}, coin() {},
      pickup() {}, nearMiss() {}, setSiren() {},
      isReady: () => false, setMuted(next) { muted = !!next; }, isMuted: () => muted,
      setVolume(v) { volume = v; }, volume: () => volume, dispose() {},
    };
  }

  let ctx = null;
  let nodes = null;
  let collisionCooldown = 0;
  let wasBraking = false;
  let sirenLevel = 0;
  let sirenPhase = 0;
  let sirenHigh = false;

  function masterLevel() {
    return muted ? 0 : 0.22 * volume;
  }

  function createNoiseBuffer(audioCtx, seconds = 2) {
    const length = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function build() {
    ctx = new AudioCtx();
    const noise = createNoiseBuffer(ctx);

    const master = ctx.createGain();
    master.gain.value = masterLevel();
    master.connect(ctx.destination);

    const engineA = ctx.createOscillator();
    engineA.type = 'sawtooth';
    engineA.frequency.value = 70;
    const engineB = ctx.createOscillator();
    engineB.type = 'triangle';
    engineB.frequency.value = 141;

    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 650;
    engineFilter.Q.value = 0.35;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0001;

    engineA.connect(engineFilter);
    engineB.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);

    const makeNoiseVoice = (filterType, frequency, q) => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = frequency;
      if (q !== undefined) filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();
      return { src, filter, gain };
    };

    const road = makeNoiseVoice('lowpass', 900);
    const skid = makeNoiseVoice('bandpass', 1500, 0.75);

    engineA.start();
    engineB.start();

    // Siren voice: one oscillator, silent until a cruiser is chasing the player.
    const sirenOsc = ctx.createOscillator();
    sirenOsc.type = 'sawtooth';
    sirenOsc.frequency.value = 720;
    const sirenFilter = ctx.createBiquadFilter();
    sirenFilter.type = 'lowpass';
    sirenFilter.frequency.value = 1500;
    const sirenGain = ctx.createGain();
    sirenGain.gain.value = 0.0001;
    sirenOsc.connect(sirenFilter);
    sirenFilter.connect(sirenGain);
    sirenGain.connect(master);
    sirenOsc.start();

    nodes = { master, engineA, engineB, engineFilter, engineGain, road, skid, sirenOsc, sirenFilter, sirenGain };
  }

  /** Must be called from a real user gesture. */
  function unlock() {
    if (!ctx) build();
    return ctx.resume().catch(() => {});
  }

  function update(frameDt, controlKeys) {
    if (!ctx || ctx.state !== 'running' || muted || !nodes) return;
    collisionCooldown = Math.max(0, collisionCooldown - frameDt);

    const throttle = controlKeys.has('ArrowUp') || controlKeys.has('KeyW');
    const braking = controlKeys.has('ArrowDown') || controlKeys.has('KeyS') || controlKeys.has('Space');
    if (braking && !wasBraking && Math.abs(car.speed) > 2.5) brakeCue();
    wasBraking = braking;

    const speedNorm = THREE.MathUtils.clamp(Math.abs(car.speed) / car.maxSpeed, 0, 1);
    const rpm = THREE.MathUtils.clamp(speedNorm * 0.85 + (throttle ? 0.28 : 0), 0, 1);
    const skidAmount = car.isSkidding
      ? 1
      : THREE.MathUtils.clamp((Math.abs(car.lateralG) - 0.18) * 3.2, 0, 1);

    const now = ctx.currentTime;
    // Siren: alternate between two tones while the wanted level is active.
    if (nodes.sirenOsc) {
      const target = sirenLevel > 0.01 ? 0.085 * sirenLevel : 0.0001;
      nodes.sirenGain.gain.setTargetAtTime(target, now, 0.08);
      if (sirenLevel > 0.01) {
        sirenPhase += frameDt;
        if (sirenPhase > 0.36) { sirenPhase = 0; sirenHigh = !sirenHigh; }
        nodes.sirenOsc.frequency.setTargetAtTime(sirenHigh ? 960 : 690, now, 0.03);
      }
    }
    const engineHz = 62 + rpm * 165;
    nodes.engineA.frequency.setTargetAtTime(engineHz, now, 0.05);
    nodes.engineB.frequency.setTargetAtTime(engineHz * 2.02, now, 0.05);
    nodes.engineFilter.frequency.setTargetAtTime(420 + rpm * 1700, now, 0.06);
    nodes.engineGain.gain.setTargetAtTime(0.015 + speedNorm * 0.07 + (throttle ? 0.03 : 0), now, 0.08);

    nodes.road.filter.frequency.setTargetAtTime(500 + speedNorm * 1400, now, 0.06);
    nodes.road.gain.gain.setTargetAtTime(0.005 + speedNorm * 0.05 + (braking ? 0.01 : 0), now, 0.1);

    nodes.skid.filter.frequency.setTargetAtTime(1100 + speedNorm * 1400, now, 0.03);
    nodes.skid.gain.gain.setTargetAtTime(skidAmount * 0.1, now, 0.03);
  }

  /** Short noise burst for prop/wall contact. */
  function impact(strength = 1) {
    if (!ctx || ctx.state !== 'running' || muted || !nodes || collisionCooldown > 0) return;
    collisionCooldown = 0.12;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.3, 0.08 + strength * 0.05), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(120 + Math.random() * 60, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.2);
    osc.connect(gain);
    gain.connect(nodes.master);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /** One horn pulse; the two-tone bus horn is built from two detuned oscillators. */
  function hornPulse(delay = 0, duration = 0.42, level = 0.2) {
    if (!ctx || ctx.state !== 'running' || muted || !nodes) return;
    const t0 = ctx.currentTime + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(level, t0 + 0.02);
    gain.gain.setValueAtTime(level, t0 + duration - 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    gain.connect(nodes.master);

    for (const [freq, type] of [[415, 'square'], [523, 'sawtooth']]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, t0);
      osc.connect(filter);
      filter.connect(gain);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    }
  }

  function horn() {
    hornPulse(0, 0.42, 0.22);
  }

  /** Double horn: two short pulses, the way bus drivers greet each other. */
  function doubleHorn() {
    hornPulse(0, 0.16, 0.22);
    hornPulse(0.24, 0.16, 0.22);
  }

  /** Short bright two-note chime for a collected coin. */
  function coin() {
    if (!ctx || ctx.state !== 'running' || muted || !nodes) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    gain.connect(nodes.master);
    for (const [freq, delay] of [[1046.5, 0], [1568, 0.07]]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + delay);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(1, now + delay + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.22);
      osc.connect(g);
      g.connect(gain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.24);
    }
  }

  /** Short bright tone for near misses, checkpoints and Weaving Rush pickups. */
  function blip(freqs, level = 0.14, duration = 0.2) {
    if (!ctx || ctx.state !== 'running' || muted || !nodes) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.08);
    gain.connect(nodes.master);
    freqs.forEach((freq, i) => {
      const delay = i * 0.06;
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(1, now + delay + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
      osc.connect(g);
      g.connect(gain);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    });
  }

  function nearMiss() {
    blip([1760, 2093], 0.1, 0.12);
  }

  function pickup(kind = 'boost') {
    if (kind === 'shield') blip([392, 523.25, 659.25], 0.13, 0.3);
    else blip([659.25, 987.77, 1318.5], 0.13, 0.26);
  }

  /** 0..1 siren loudness (0 = off). Called every rendered frame by main.js. */
  function setSiren(level) {
    sirenLevel = THREE.MathUtils.clamp(Number(level) || 0, 0, 1);
  }

  /** Brake hiss/shudder when the brakes go on at speed. */
  function brakeCue() {
    if (!ctx || ctx.state !== 'running' || muted || !nodes) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    const length = Math.floor(ctx.sampleRate * 0.3);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.35));
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(nodes.master);
    src.start(now);
    src.stop(now + 0.3);
  }

  return {
    update,
    unlock,
    impact,
    brakeCue,
    horn,
    doubleHorn,
    coin,
    pickup,
    nearMiss,
    setSiren,
    isReady: () => !!ctx && ctx.state === 'running' && !muted,
    setMuted(next) {
      muted = !!next;
      if (nodes) nodes.master.gain.setTargetAtTime(masterLevel(), ctx.currentTime, 0.02);
    },
    isMuted: () => muted,
    setVolume(next) {
      volume = Math.min(1, Math.max(0, Number(next) || 0));
      if (nodes) nodes.master.gain.setTargetAtTime(masterLevel(), ctx.currentTime, 0.02);
    },
    volume: () => volume,
    dispose() {
      try { ctx?.close(); } catch { /* ignore */ }
      ctx = null;
      nodes = null;
    },
  };
}
