// The screenshot scenes behind ?shot=start|play|finish. Each one runs the real race
// forward with the autopilot driving the player's car, so the frame is what a real game
// looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { updateCar, collideCars } from './car.js';
import { AI_PROFILES, aiInput, autopilotInput } from './opponents.js';
import { updateRace } from './race.js';
import { SCREEN_FINISHED, SCREEN_RACE, SCREEN_TITLE } from './render.js';

function simulate(race, seconds, stopWhenPlayerFinishes) {
  race.running = true;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    for (const car of race.cars) {
      if (car.isPlayer) {
        const { input, skill } = autopilotInput(car);
        updateCar(car, input, STEP, skill, race.time);
      } else {
        const profile = AI_PROFILES[race.cars.indexOf(car)];
        const { input, skill } = aiInput(car, profile, race.player.progress);
        updateCar(car, input, STEP, skill, race.time);
      }
    }
    collideCars(race.cars);
    updateRace(race, STEP);
    if (stopWhenPlayerFinishes && race.player.finished) break;
  }
}

/**
 * Set `race` to the named scene (start, play or finish; any other name is start) and
 * return the screen to draw over it.
 */
export function stageShot(name, race) {
  if (name === 'play') {
    simulate(race, 17, false);
    return { screen: SCREEN_RACE };
  }
  if (name === 'finish') {
    simulate(race, 240, true);
    return { screen: SCREEN_FINISHED };
  }
  return { screen: SCREEN_TITLE };
}
