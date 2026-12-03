// Race state: the grid, the clock, lap counting and timing, live positions and the final
// classification. The physics lives in car.js; this module only decides what the numbers mean.
import { DRIVERS, RACE } from './config.js';
import { TRACK_LENGTH, gridPose } from './track.js';
import { createCar } from './car.js';

export function createRace() {
  const cars = DRIVERS.map((driver, i) => {
    // Grid slots run front to back; the player starts last (slot 5) and has to fight forward.
    const slot = i === 0 ? RACE.opponents : i - 1;
    return createCar(driver, gridPose(slot), i === 0);
  });
  return {
    cars,
    player: cars[0],
    time: 0,
    running: false,
    finishedCount: 0,
    message: '',
    messageUntil: 0,
  };
}

/** Reset every car to the grid and clear the clock, ready for the countdown. */
export function resetRace(race) {
  const fresh = createRace();
  race.cars = fresh.cars;
  race.player = fresh.player;
  race.time = 0;
  race.running = false;
  race.finishedCount = 0;
  race.message = '';
  race.messageUntil = 0;
}

/**
 * Fold one step's movement into laps and times. Call after the cars move, with the race
 * clock already advanced. Returns player events: bit 1 = crossed the line (new lap),
 * bit 2 = final lap started, bit 4 = the player finished.
 */
export function updateRace(race, dt) {
  if (race.running) race.time += dt;
  let playerEvents = 0;
  for (const car of race.cars) {
    const lapFloat = car.progress / TRACK_LENGTH;
    const lap = Math.floor(lapFloat) + 1;
    if (lap > car.lap && !car.finished) {
      const lapTime = race.time - car.lapStart;
      if (car.lap >= 1 && race.time > 5) {
        car.lastLap = lapTime;
        car.lapTimes.push(lapTime);
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      }
      car.lap = lap;
      car.lapStart = race.time;
      if (car.isPlayer) {
        playerEvents |= 1;
        if (lap === RACE.laps) playerEvents |= 2;
      }
    }
    if (!car.finished && car.progress >= TRACK_LENGTH * RACE.laps) {
      car.finished = true;
      car.finishTime = race.time;
      race.finishedCount += 1;
      if (car.isPlayer) playerEvents |= 4;
    }
  }
  return playerEvents;
}

/** Live classification: finishers by time first, then everyone else by race progress. */
export function classification(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

/** The player's current position, 1-based. */
export function playerPosition(race) {
  return classification(race).indexOf(race.player) + 1;
}

/** Format seconds as m:ss.mmm for the HUD and the results table. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
