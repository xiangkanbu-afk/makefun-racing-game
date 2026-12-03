// AI drivers: each one steers for a point on the racing line ahead of its car, brakes for
// the curvature it can see coming, and carries a personal skill, lane offset and aggression.
// A gentle rubber band keeps the field close for a whole race without making it feel fixed.
import { SAMPLES, TRACK_LENGTH, curvatureAt, nearestSample, wrapIndex } from './track.js';
import { forwardSpeed } from './car.js';

/** Per-driver character, index 0 is the player and is never used for an AI car. */
export const AI_PROFILES = [
  null,
  { skill: 0.94, lane: -26, aggression: 0.8 },
  { skill: 0.97, lane: 18, aggression: 1 },
  { skill: 0.9, lane: 34, aggression: 0.6 },
  { skill: 0.92, lane: -38, aggression: 0.7 },
  { skill: 0.88, lane: 6, aggression: 0.5 },
];

/**
 * Work out one AI car's input for this step. `playerProgress` drives the rubber band:
 * a rival far behind the player gets a small top-speed gift, one far ahead loses a little.
 */
export function aiInput(car, profile, playerProgress) {
  const speed = forwardSpeed(car);
  const nearest = nearestSample(car.x, car.y);
  const lookahead = 5 + Math.round(Math.abs(speed) / 34);
  const targetIndex = wrapIndex(nearest.index + lookahead);
  const target = SAMPLES[targetIndex];
  const tx = target.x + target.nx * profile.lane;
  const ty = target.y + target.ny * profile.lane;

  const dx = tx - car.x;
  const dy = ty - car.y;
  const targetAngle = Math.atan2(dy, dx);
  let diff = targetAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake for corners: the sharper the bend in the next stretch, the lower the target speed,
  // but never below hairpin pace — a target under the car's own speed would park it forever.
  const bend = Math.max(curvatureAt(nearest.index + 4), curvatureAt(nearest.index + 12) * 0.85);
  const cornerSpeed = Math.max(215, 660 - bend * 1050);
  let throttle = 1;
  if (speed > cornerSpeed + 150) throttle = -1;
  else if (speed > cornerSpeed + 30) throttle = 0;
  const handbrake = bend > 0.42 && speed > 430;

  const gap = playerProgress - car.progress;
  let skill = profile.skill;
  if (gap > 260) skill += Math.min(0.055, (gap - 260) / 9000);
  if (gap < -260) skill -= Math.min(0.045, (-gap - 260) / 11000);
  void TRACK_LENGTH;
  return { input: { throttle, steer, handbrake }, skill };
}

/** A simple autopilot for the screenshot scenes: the player car driven by the best AI profile. */
export function autopilotInput(car) {
  return aiInput(car, { skill: 0.99, lane: 0, aggression: 1 }, car.progress);
}
