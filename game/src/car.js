// Arcade car physics shared by the player and every AI driver: a velocity vector split
// into forward and sideways parts, so grip, grass and handbrake drifts all fall out of how
// fast the sideways part is killed each step. Also car-to-car bumps and track limits.
import { CAR } from './config.js';
import { BOOST_PADS, SAMPLES, TRACK_LENGTH, TRACK_WIDTH, lateralOffset, nearestSample } from './track.js';

export function createCar(driver, pose, isPlayer) {
  return {
    driver,
    isPlayer,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    vx: 0,
    vy: 0,
    steerVisual: 0,
    boost: 0,
    offTrack: false,
    drifting: false,
    progress: 0,
    lastCum: null,
    lap: 1,
    finished: false,
    finishTime: null,
    lapStart: 0,
    lastLap: null,
    bestLap: null,
    lapTimes: [],
  };
}

/** Forward speed along the nose, in track units per second (negative when reversing). */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

/**
 * Advance one car by dt under `input` ({throttle: -1..1, steer: -1..1, handbrake: bool}).
 * `skill` scales the top speed (1 for the player, less for AI drivers).
 * Returns events: bit 1 = picked up a boost pad, bit 2 = scraped the outer barrier.
 */
export function updateCar(car, input, dt, skill, raceTime) {
  let events = 0;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const nearest = nearestSample(car.x, car.y);
  const lateral = lateralOffset(car.x, car.y, nearest.index);
  car.offTrack = Math.abs(lateral) > TRACK_WIDTH / 2 - 6;

  // Steering bites harder at low speed and fades at very high speed; reversing flips it.
  const speed = forwardSpeed(car);
  const speedFactor = Math.min(1, Math.abs(speed) / 130) * (1 - 0.25 * Math.min(1, Math.abs(speed) / CAR.boostTopSpeed));
  const steerRate = CAR.steerRate * (input.handbrake ? 1.45 : 1);
  if (input.steer !== 0) {
    car.angle += input.steer * steerRate * speedFactor * Math.sign(speed || 1) * dt;
  }
  car.steerVisual += ((input.steer || 0) - car.steerVisual) * Math.min(1, dt * 10);

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  let vForward = car.vx * nfx + car.vy * nfy;
  let vSide = car.vx * -nfy + car.vy * nfx;

  // Engine, brakes and boost.
  const boosting = car.boost > 0;
  const topSpeed = (boosting ? CAR.boostTopSpeed : CAR.topSpeed) * skill;
  if (input.throttle > 0) {
    vForward += (boosting ? CAR.boostAccel : CAR.accel) * input.throttle * dt;
  } else if (input.throttle < 0) {
    // Braking hard while moving forward, gentle reverse once nearly stopped.
    vForward -= (vForward > 12 ? CAR.brake : CAR.reverseAccel) * dt;
  }
  if (car.boost > 0) car.boost = Math.max(0, car.boost - dt);

  // Grip: the sideways velocity dies at a rate set by the surface and the handbrake.
  car.drifting = Boolean(input.handbrake) && Math.abs(speed) > 190;
  const grip = car.drifting ? CAR.gripDrift : car.offTrack ? CAR.gripGrass : CAR.gripTarmac;
  vSide *= Math.exp(-grip * dt);

  // Drag, rolling resistance and the grass bogging a car down.
  vForward -= vForward * CAR.drag * dt;
  vForward -= Math.sign(vForward) * Math.min(Math.abs(vForward), CAR.rollingDrag * dt);
  if (car.offTrack) vForward -= vForward * CAR.grassDrag * dt;
  vForward = Math.max(CAR.maxReverse, Math.min(topSpeed + 60, vForward));
  if (!boosting && vForward > topSpeed) vForward = Math.max(topSpeed, vForward - 320 * dt);

  car.vx = nfx * vForward + -nfy * vSide;
  car.vy = nfy * vForward + nfx * vSide;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // The outer tyre barrier: past it the car is pushed back and scrubbed of outward speed.
  const after = nearestSample(car.x, car.y);
  const lat2 = lateralOffset(car.x, car.y, after.index);
  const limit = TRACK_WIDTH / 2 + 64;
  if (Math.abs(lat2) > limit) {
    const s = after;
    const push = Math.sign(lat2) * limit;
    car.x = s.x + s.nx * push + (car.x - (s.x + s.nx * lat2));
    car.y = s.y + s.ny * push + (car.y - (s.y + s.ny * lat2));
    const outward = car.vx * s.nx + car.vy * s.ny;
    if (Math.sign(outward) === Math.sign(lat2)) {
      car.vx -= s.nx * outward * 1.4;
      car.vy -= s.ny * outward * 1.4;
    }
    events |= 2;
  }

  // Boost pads: crossing one with the car roughly over it lights the boost.
  for (const pad of BOOST_PADS) {
    if (Math.abs(car.x - pad.x) < 46 && Math.abs(car.y - pad.y) < 46 && !pad.hit.has(car)) {
      pad.hit.add(car);
      car.boost = CAR.boostSeconds;
      events |= 1;
      setTimeout(() => pad.hit.delete(car), 1200);
    }
  }

  // Continuous race progress: unwrap the centreline position so laps and places are exact.
  const s = continuousPosition(car, after.index);
  if (car.lastCum === null) car.lastCum = s;
  let delta = s - car.lastCum;
  if (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
  if (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
  car.progress += delta;
  car.lastCum = s;
  void raceTime;
  return events;
}

/** A car's position along the lap in metres: the nearest sample's cumulative length plus the part-way fraction. */
function continuousPosition(car, index) {
  const s = SAMPLES[index];
  const frac = Math.max(0, Math.min(1, ((car.x - s.x) * s.tx + (car.y - s.y) * s.ty) / (s.seg || 1)));
  return s.cum + frac * s.seg;
}

/** Circle bumps between cars: separate overlaps and trade a little speed. */
export function collideCars(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = 40;
      if (dist === 0 || dist >= min) continue;
      const push = (min - dist) / 2;
      const ux = dx / dist;
      const uy = dy / dist;
      a.x -= ux * push;
      a.y -= uy * push;
      b.x += ux * push;
      b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const impulse = -rel * 0.42;
        a.vx -= ux * impulse;
        a.vy -= uy * impulse;
        b.vx += ux * impulse;
        b.vy += uy * impulse;
      }
    }
  }
}
