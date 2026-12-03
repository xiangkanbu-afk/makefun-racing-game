// Every tuning number and colour for Cinder Cove Grand Prix in one place.
// The world is measured in "track units": the renderer scales them to the window,
// so no rule below depends on the player's screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const RACE = {
  laps: 3,
  opponents: 5,
  countdownSeconds: 3.2,
};

/** Player and AI cars share these physics limits; AI drivers scale topSpeed by their skill. */
export const CAR = {
  length: 46,
  width: 23,
  accel: 560,
  brake: 760,
  reverseAccel: 260,
  maxReverse: -130,
  topSpeed: 640,
  boostTopSpeed: 830,
  boostAccel: 980,
  drag: 0.32,
  rollingDrag: 26,
  steerRate: 2.65,
  gripTarmac: 9.5,
  gripGrass: 3.4,
  gripDrift: 2.1,
  grassDrag: 1.9,
  boostSeconds: 0.9,
};

export const PALETTE = {
  grass: '#2e6b34',
  grassDark: '#275c2d',
  sand: '#c9a86a',
  kerbRed: '#d8402e',
  kerbWhite: '#f2ede2',
  asphalt: '#3a3f46',
  asphaltEdge: '#e8e6da',
  centreLine: '#f5d76e',
  water: '#2b7f9e',
  tree: '#1d4d26',
  treeLight: '#2c7038',
  tyre: '#22252a',
  player: '#ff7a1a',
  text: '#f4f1e6',
  panel: 'rgba(12,16,20,0.72)',
  accent: '#ffb02e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Driver colours and names: the player plus five AI rivals with distinct silhouettes. */
export const DRIVERS = [
  { name: 'YOU', color: '#ff7a1a', trim: '#1c1c22', style: 'spoiler' },
  { name: 'MIRA', color: '#e33f5e', trim: '#f4f1e6', style: 'stripe' },
  { name: 'KENJI', color: '#2e9be6', trim: '#10222e', style: 'spoiler' },
  { name: 'PETRA', color: '#37c978', trim: '#12301e', style: 'hatch' },
  { name: 'DUDA', color: '#f2d13d', trim: '#33300f', style: 'stripe' },
  { name: 'OSLO', color: '#9a6cf0', trim: '#241640', style: 'hatch' },
];
