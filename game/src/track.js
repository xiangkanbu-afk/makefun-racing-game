// The Cinder Cove circuit: a closed Catmull-Rom loop through fourteen corners,
// sampled into evenly spaced points with cumulative lengths, edge lines, boost pads,
// a lakeside pond and deterministic scenery. Everything the physics, the AI and the
// renderer need to know about the track's shape lives in this one module.
import { PALETTE } from './config.js';

/** Hand-placed centreline control points: a long coastal loop with a hairpin at the west end. */
const CONTROL_POINTS = [
  [0, -1500], [850, -1380], [1450, -950], [1380, -350],
  [1800, 250], [1650, 950], [950, 1420], [150, 1250],
  [-450, 1520], [-1150, 1250], [-1450, 550], [-1100, -50],
  [-1550, -650], [-950, -1200],
];

const SAMPLES_PER_SEGMENT = 26;

export const TRACK_WIDTH = 156;

/** A tiny seeded random so the scenery is the same on every visit and in every screenshot. */
function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const points = [];
  const count = CONTROL_POINTS.length;
  for (let i = 0; i < count; i += 1) {
    const p0 = CONTROL_POINTS[(i + count - 1) % count];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % count];
    const p3 = CONTROL_POINTS[(i + 2) % count];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j += 1) {
      points.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  const samples = [];
  let length = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x, y] = points[i];
    const [nx, ny] = points[(i + 1) % points.length];
    const [px, py] = points[(i + points.length - 1) % points.length];
    const segLength = Math.hypot(nx - x, ny - y);
    let tx = nx - px;
    let ty = ny - py;
    const tLen = Math.hypot(tx, ty) || 1;
    tx /= tLen;
    ty /= tLen;
    samples.push({
      x, y,
      tx, ty,
      nx: -ty, ny: tx,
      angle: Math.atan2(ty, tx),
      cum: length,
      seg: segLength,
    });
    length += segLength;
  }
  return { samples, length };
}

const built = buildSamples();

export const SAMPLES = built.samples;
export const TRACK_LENGTH = built.length;
export const SAMPLE_COUNT = SAMPLES.length;

/** Sample index wrapped into range. */
export function wrapIndex(index) {
  return ((index % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
}

/** The sample nearest to a world point (full scan: 364 samples is cheap at six cars). */
export function nearestSample(x, y) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    const dx = SAMPLES[i].x - x;
    const dy = SAMPLES[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return { index: best, distance: Math.sqrt(bestDist) };
}

/** Signed sideways distance from the centreline: positive to the left of travel. */
export function lateralOffset(x, y, index) {
  const s = SAMPLES[index];
  return (x - s.x) * s.nx + (y - s.y) * s.ny;
}

/** Curvature ahead at a sample: how sharply the heading changes over the next few samples. */
export function curvatureAt(index) {
  const a = SAMPLES[wrapIndex(index)];
  const b = SAMPLES[wrapIndex(index + 6)];
  let diff = b.angle - a.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff);
}

/** Boost pads sit on the racing line at fixed sample indices, drawn as orange chevrons. */
export const BOOST_PADS = [52, 143, 235, 318].map((index) => {
  const s = SAMPLES[index];
  return { index, x: s.x, y: s.y, angle: s.angle, hit: new Set() };
});

/** Where the grid lines up: slot 0 is pole; the player takes the last slot and fights forward. */
export function gridPose(slot) {
  const back = 70 + Math.floor(slot / 2) * 78;
  const side = slot % 2 === 0 ? -38 : 38;
  const index = wrapIndex(-Math.round(back / (TRACK_LENGTH / SAMPLE_COUNT)));
  const s = SAMPLES[index];
  return {
    x: s.x + s.nx * side - s.tx * (back % 60),
    y: s.y + s.ny * side - s.ty * (back % 60),
    angle: s.angle,
    index,
  };
}

/** Deterministic scenery: trees and tyre stacks kept clear of the asphalt, plus the pond. */
function buildScenery() {
  const random = createSeededRandom(20261202);
  const props = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 5) {
    const s = SAMPLES[i];
    const side = random() > 0.5 ? 1 : -1;
    const away = TRACK_WIDTH / 2 + 90 + random() * 260;
    const x = s.x + s.nx * side * away;
    const y = s.y + s.ny * side * away;
    if (nearestSample(x, y).distance < TRACK_WIDTH / 2 + 55) continue;
    if (random() > 0.24) props.push({ kind: 'tree', x, y, r: 17 + random() * 16 });
    else props.push({ kind: 'tyres', x, y, r: 13 + random() * 6 });
  }
  return props;
}

export const SCENERY = buildScenery();

/** The infield lake, west grandstand and start gantry: landmarks that make the circuit recognisable. */
export const LANDMARKS = {
  pond: { x: -250, y: -250, rx: 430, ry: 300, color: PALETTE.water },
  grandstand: { x: 120, y: -1690, angle: 0.1, width: 430, height: 92 },
  gantryText: 'CINDER COVE GP',
};
