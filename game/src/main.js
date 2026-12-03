// Boot and the one loop for Cinder Cove Grand Prix: input is read every frame, the race
// advances in fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between title, countdown, racing, paused and finished screens.
//
// Controls: Arrow keys or WASD drive, Space handbrake-drifts, P pauses, M mutes, R restarts.
// ?shot=start|play|finish stages a real simulated scene and sets window.__shotReady.
import { RACE, STEP } from './config.js';
import { createRace, resetRace, updateRace, classification, playerPosition } from './race.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_MUTE } from './input.js';
import { updateCar, collideCars, forwardSpeed } from './car.js';
import { AI_PROFILES, aiInput } from './opponents.js';
import { createRenderer, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_FINISHED } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const BEST_LAP_KEY = 'cinder-cove.best-lap';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();
const race = createRace();

let screen = SCREEN_TITLE;
let countdown = 0;
let lastCountWhole = -1;
let particles = [];
let skids = [];
let progressVelocity = 0;
let lastProgress = 0;
let wrongWayFor = 0;

function announce(message) {
  status.textContent = message;
}

/** The player's best lap ever on this browser, kept between visits. */
function readStoredBest() {
  try {
    const value = Number.parseFloat(window.localStorage.getItem(BEST_LAP_KEY) ?? '');
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function saveStoredBest(lapSeconds) {
  if (lapSeconds === null) return;
  const current = readStoredBest();
  if (current !== null && current <= lapSeconds) return;
  try {
    window.localStorage.setItem(BEST_LAP_KEY, String(lapSeconds));
  } catch {
    // Storage can be off (private windows): the record then lasts this visit only.
  }
}

function setMessage(text, seconds) {
  race.message = text;
  race.messageUntil = race.time + seconds;
}

function startCountdown() {
  resetRace(race);
  particles = [];
  skids = [];
  countdown = RACE.countdownSeconds;
  lastCountWhole = -1;
  screen = SCREEN_COUNTDOWN;
  audio.unlock();
  announce('Get ready. Three, two, one.');
}

const CONFETTI_COLORS = ['#ff7a1a', '#e33f5e', '#2e9be6', '#37c978', '#f2d13d', '#9a6cf0'];

/** A burst of confetti over the player's car the moment it takes the flag. */
function burstConfetti() {
  const player = race.player;
  for (let i = 0; i < 90; i += 1) {
    particles.push({
      x: player.x + (Math.random() - 0.5) * 60,
      y: player.y + (Math.random() - 0.5) * 60,
      vx: (Math.random() - 0.5) * 190,
      vy: (Math.random() - 0.5) * 190 - 60,
      life: 1.5 + Math.random() * 0.9,
      maxLife: 2.2,
      size: 3.5 + Math.random() * 4.5,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    });
  }
}

function finishRace() {
  screen = SCREEN_FINISHED;
  saveStoredBest(race.player.bestLap);
  burstConfetti();
  audio.fanfare();
  const pos = playerPosition(race);
  announce(pos === 1 ? 'You win the Cinder Cove Grand Prix!' : `Finished. Position ${pos} of 6.`);
}

function spawnEffects(dt) {
  for (const car of race.cars) {
    const speed = Math.abs(forwardSpeed(car));
    const sliding = car.drifting || (car.offTrack && speed > 160);
    if (sliding && Math.random() < 0.6) {
      particles.push({
        x: car.x - Math.cos(car.angle) * 20 + (Math.random() - 0.5) * 14,
        y: car.y - Math.sin(car.angle) * 20 + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 0.5) * 30,
        life: 0.7,
        maxLife: 0.7,
        size: 5 + Math.random() * 8,
        color: car.offTrack ? '#c9a86a' : '#d9d9d9',
      });
    }
    if (car.drifting && speed > 200) {
      skids.push({ x1: car.px ?? car.x, y1: car.py ?? car.y, x2: car.x, y2: car.y });
      if (skids.length > 700) skids.splice(0, skids.length - 700);
    }
    car.px = car.x;
    car.py = car.y;
  }
  updateParticles(dt);
}

/** Age and move every live particle; used by the race effects and the finish celebration. */
function updateParticles(dt) {
  for (const p of particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 42 * dt;
  }
  particles = particles.filter((p) => p.life > 0);
}

function stepRace(dt, input) {
  const events = { player: 0 };
  for (const car of race.cars) {
    if (car.isPlayer) {
      events.player = updateCar(car, input.driving(), dt, 1, race.time);
    } else {
      const profile = AI_PROFILES[race.cars.indexOf(car)];
      const { input: ai, skill } = aiInput(car, profile, race.player.progress);
      updateCar(car, ai, dt, skill, race.time);
    }
  }
  collideCars(race.cars);
  const raceEvents = updateRace(race, dt);
  if (events.player & 1) audio.boostBeep();
  if (raceEvents & 1) {
    audio.lapBeep();
    if (race.player.lap <= RACE.laps) setMessage(race.player.lap === RACE.laps ? 'FINAL LAP!' : `LAP ${race.player.lap}`, 2.2);
  }
  if (raceEvents & 4) finishRace();

  // Wrong-way detection: sustained negative progress while the car is actually moving.
  progressVelocity = (race.player.progress - lastProgress) / dt;
  lastProgress = race.player.progress;
  if (race.running && progressVelocity < -40 && Math.abs(forwardSpeed(race.player)) > 60) wrongWayFor += dt;
  else wrongWayFor = Math.max(0, wrongWayFor - dt * 2);
  spawnEffects(dt);
}

function buildView() {
  const player = race.player;
  const speed = forwardSpeed(player);
  const speedKmh = Math.abs(speed) * 0.36;
  let camX = player.x + player.vx * 0.32;
  let camY = player.y + player.vy * 0.32;
  if (player.offTrack && Math.abs(speed) > 200) {
    camX += (Math.random() - 0.5) * 7;
    camY += (Math.random() - 0.5) * 7;
  }
  // During the countdown the camera pushes in from a wide grid shot to race framing.
  const countdownZoom = screen === SCREEN_COUNTDOWN
    ? 0.5 + 0.18 * (1 - Math.max(0, countdown) / RACE.countdownSeconds)
    : null;
  return {
    race,
    screen,
    countdown,
    camX,
    camY,
    storedBest: readStoredBest(),
    zoom: countdownZoom ?? 0.68 - Math.min(0.13, speedKmh / 300 * 0.13),
    speedKmh,
    position: playerPosition(race),
    standings: classification(race),
    particles,
    skids,
    time: race.time,
    message: race.running && race.time < race.messageUntil ? race.message : '',
    wrongWay: wrongWayFor > 0.7,
    muted: false,
  };
}

function runShot(name) {
  const scene = stageShot(name, race);
  screen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(buildView());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let muted = false;

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_FINISHED) startCountdown();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_RACE;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_RACE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) screen = SCREEN_RACE;
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_PAUSED || screen === SCREEN_FINISHED)) {
      startCountdown();
    }
  }

  function step(dt) {
    if (screen === SCREEN_FINISHED) {
      // The cars are parked on the results screen; only the confetti still moves.
      updateParticles(dt);
      return;
    }
    if (screen === SCREEN_COUNTDOWN) {
      countdown -= dt;
      const whole = Math.ceil(countdown);
      if (whole !== lastCountWhole && whole >= 1) {
        lastCountWhole = whole;
        audio.countBeep(false);
      }
      if (countdown <= 0) {
        screen = SCREEN_RACE;
        race.running = true;
        audio.countBeep(true);
        setMessage('GO!', 1);
        announce('Go!');
      }
      return;
    }
    if (screen !== SCREEN_RACE) return;
    stepRace(dt, input);
    const player = race.player;
    audio.update(Math.abs(forwardSpeed(player)) * 0.36, player.drifting, true);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE || screen === SCREEN_FINISHED) {
      while (accumulator >= STEP && screen !== SCREEN_TITLE && screen !== SCREEN_PAUSED) {
        step(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      if (screen !== SCREEN_PAUSED) audio.update(0, false, false);
    }
    const view = buildView();
    view.muted = muted;
    renderer.draw(view);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Cinder Cove Grand Prix. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
