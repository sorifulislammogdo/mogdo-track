import { formatLapTime } from './lapController.js';

/** Marathon ranking, time challenge, stars and trophies system.
 *
 * Tracks cumulative race performance, live position vs rivals, best lap times,
 * par-time challenges, and awards stars/trophies based on achievements.
 */

const STORAGE_KEY = 'mogdotrack.marathon.v1';
const TROPHY_KEY = 'mogdotrack.trophies.v1';

const PAR_TIMES = {
  // Target times (in seconds) for each zone completion
  zone1: 120,   // City: 2 min
  zone2: 180,   // Mountain: 3 min
  zone3: 150,   // Beach / Coast: 2.5 min
  zone4: 180,   // Desert: 3 min
  fullLap: 300, // Full marathon lap: 5 min target
};

const TROPHIES = [
  { id: 'first_lap', name: 'First Lap', description: 'Complete your first lap', icon: '🏁' },
  { id: 'fastest_lap', name: 'Speed Demon', description: 'Set a new best lap time', icon: '⚡' },
  { id: 'par_time', name: 'On Par', description: 'Complete a lap within par time', icon: '🎯' },
  { id: 'par_zone1', name: 'City Sprint', description: 'Complete Zone 1 within par time', icon: '🏙️' },
  { id: 'par_zone2', name: 'Mountain Climber', description: 'Complete Zone 2 within par time', icon: '⛰️' },
  { id: 'par_zone3', name: 'Coastal Cruiser', description: 'Complete Zone 3 within par time', icon: '🌊' },
  { id: 'par_zone4', name: 'Desert Storm', description: 'Complete Zone 4 within par time', icon: '🏜️' },
  { id: 'race_win', name: 'Race Winner', description: 'Finish a race in 1st place', icon: '🥇' },
  { id: 'podium', name: 'Podium Finisher', description: 'Finish a race in top 3', icon: '👑' },
  { id: 'marathon_3', name: 'Triple Crown', description: 'Complete 3 full laps', icon: '👑' },
  { id: 'marathon_5', name: 'Marathon Master', description: 'Complete 5 full laps', icon: '👑' },
  { id: 'star_3', name: '3-Star Driver', description: 'Earn a 3-star lap rating', icon: '⭐' },
  { id: 'star_5', name: '5-Star Legend', description: 'Earn a 5-star lap rating', icon: '🌟' },
];

export const STAR_THRESHOLDS = [
  { stars: 1, minPosition: 5, minTimeRatio: 1.5 },
  { stars: 2, minPosition: 3, minTimeRatio: 1.2 },
  { stars: 3, minPosition: 1, minTimeRatio: 1.0 },
  { stars: 4, minPosition: 1, minTimeRatio: 0.85 },
  { stars: 5, minPosition: 1, minTimeRatio: 0.7 },
];

export function createMarathonRanking(options = {}) {
  const {
    path = null,
    aiRivals = null,
    car = null,
    onLapComplete = null,
    parTimes = PAR_TIMES,
  } = options;

  // Load persisted data
  let data = loadData();
  let trophies = loadTrophies();

  // Live state
  let currentLapTime = 0;
  let currentLapStars = 0;
  let lastLapTime = 0;
  let lastLapStars = 0;
  let lapCount = 0;
  let totalRaceTime = 0;
  let bestLapTime = data.bestLapTime ?? Infinity;
  let zoneTimes = data.zoneTimes ?? {};
  let zoneProgress = data.zoneProgress ?? {};

  // Live position tracking (if path/aiRivals provided). Hints + result objects are
  // allocated once; the position is refreshed at 4 Hz instead of every physics step.
  let playerPosition = 0;
  let positionTimer = 0;
  let playerHint = -1;
  const playerResult = { s: 0, segment: -1 };
  const rivalTrackers = aiRivals?.rivals
    ? aiRivals.rivals.map(() => ({ hint: -1, result: { s: 0, segment: -1 } }))
    : [];

  // Callbacks
  const onLapCompleteCb = onLapComplete ?? (() => {});

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return typeof parsed === 'object' && parsed ? parsed : {};
    } catch { return {}; }
  }

  function loadTrophies() {
    try {
      const raw = localStorage.getItem(TROPHY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }

  function saveData() {
    const toSave = {
      bestLapTime: bestLapTime === Infinity ? null : bestLapTime,
      zoneTimes: zoneTimes,
      zoneProgress: zoneProgress,
      totalRaceTime: totalRaceTime,
      lapCount,
      lastUpdated: Date.now(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch { /* quota */ }
  }

  function saveTrophies() {
    try {
      localStorage.setItem(TROPHY_KEY, JSON.stringify(trophies));
    } catch { /* quota */ }
  }

  function awardTrophy(trophyId) {
    if (trophies.includes(trophyId)) return false;
    trophies.push(trophyId);
    saveTrophies();
    return true;
  }

  function getTrophies() {
    return trophies.map(id => TROPHIES.find(t => t.id === id)).filter(Boolean);
  }

  function hasTrophy(trophyId) {
    return trophies.includes(trophyId);
  }

  function computeStars(position, lapTime, parTime) {
    if (lapTime <= 0 || position <= 0) return 0;

    const timeRatio = lapTime / parTime;

    for (const threshold of STAR_THRESHOLDS) {
      if (position <= threshold.minPosition && timeRatio <= threshold.minTimeRatio) {
        return threshold.stars;
      }
    }
    return 0;
  }

  function update(frameDt) {
    currentLapTime += frameDt;
    totalRaceTime += frameDt;

    // Position vs rivals at 4 Hz, allocation-free (persistent hints/results).
    positionTimer += frameDt;
    if (positionTimer < 0.25) return;
    positionTimer = 0;
    if (path && aiRivals && car) {
      const pos = car.group.position;
      const half = path.totalLength * 0.5;
      const playerNear = path.nearest(pos.x, pos.z, playerHint, playerResult);
      playerHint = playerNear.segment;
      const playerDist = playerNear.s;

      let ahead = 1;
      const rivals = aiRivals.rivals;
      for (let i = 0; i < rivals.length; i++) {
        const rival = rivals[i];
        if (!rival.group.visible) continue;
        const tracker = rivalTrackers[i];
        if (!tracker) continue;
        const rp = rival.group.position;
        const rivalNear = path.nearest(rp.x, rp.z, tracker.hint, tracker.result);
        tracker.hint = rivalNear.segment;
        let delta = rivalNear.s - playerDist;
        if (delta > half) delta -= path.totalLength;
        if (delta < -half) delta += path.totalLength;
        if (delta > 0) ahead++;
      }
      playerPosition = ahead;
    }
  }

  function onLapFinish(valid, time) {
    lapCount++;
    lastLapTime = time;
    currentLapTime = 0;

    if (valid && time < bestLapTime) {
      bestLapTime = time;
      saveData();
      // Award fastest lap trophy on first improvement
      if (awardTrophy('fastest_lap')) {
        // New best lap record
      }
    }

    // Compute stars for this lap
    const parTime = parTimes.fullLap ?? 300;
    lastLapStars = computeStars(playerPosition, time, parTime);

    // Award star trophies
    if (lastLapStars >= 3) {
      awardTrophy('star_3');
    }
    if (lastLapStars >= 5) {
      awardTrophy('star_5');
    }

    // Check par time
    if (valid && time <= parTime) {
      awardTrophy('par_time');
    }

    // Check zone par times
    for (const [zone, zonePar] of Object.entries(parTimes)) {
      if (zone.startsWith('zone') && zonePar) {
        const zoneTime = zoneTimes[zone] ?? 0;
        if (zoneTime > 0 && zoneTime <= zonePar) {
          awardTrophy(`par_${zone}`);
        }
      }
    }

    // Check race position trophies
    if (playerPosition === 1) {
      awardTrophy('race_win');
    } else if (playerPosition <= 3) {
      awardTrophy('podium');
    }

    // Check marathon completion trophies
    if (lapCount >= 3) {
      awardTrophy('marathon_3');
    }
    if (lapCount >= 5) {
      awardTrophy('marathon_5');
    }

    // Award first lap trophy
    if (lapCount === 1) {
      awardTrophy('first_lap');
    }

    saveData();

    // Callback
    onLapCompleteCb({
      lapCount,
      time,
      stars: lastLapStars,
      bestLapTime: bestLapTime === Infinity ? null : bestLapTime,
      position: playerPosition,
      valid,
    });
  }

  function addZoneTime(zone, time) {
    if (!zoneTimes[zone]) {
      zoneTimes[zone] = 0;
    }
    zoneTimes[zone] += time;
    saveData();
  }

  function getStats() {
    return {
      lapCount,
      currentLapTime,
      lastLapTime: lastLapTime > 0 ? lastLapTime : null,
      lastLapStars,
      currentLapStars,
      bestLapTime: bestLapTime === Infinity ? null : bestLapTime,
      totalRaceTime,
      playerPosition,
      zoneTimes: { ...zoneTimes },
      trophies: getTrophies(),
      hasTrophy,
    };
  }

  function reset() {
    currentLapTime = 0;
    currentLapStars = 0;
    lastLapTime = 0;
    lastLapStars = 0;
    lapCount = 0;
    totalRaceTime = 0;
    zoneTimes = {};
    zoneProgress = {};
    playerPosition = 0;
    saveData();
  }

  return {
    update,
    onLapFinish,
    addZoneTime,
    getStats,
    reset,
    awardTrophy,
    hasTrophy,
    getTrophies,
    computeStars,
    STAR_THRESHOLDS,
    TROPHIES,
    PAR_TIMES,
  };
}

export function formatMarathonTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatStars(stars) {
  return '⭐'.repeat(Math.max(0, stars));
}
