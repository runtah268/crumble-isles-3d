// Shared constants: world size, player feel, the day clock, and the integrity economy.
// Everything the game balances lives here so tuning is one file.

export const CHUNK = 16;

// The isle is a 64 x 64 column slab, 40 blocks tall; the void is everything below y = 0.
export const WORLD_X = 64;
export const WORLD_Y = 40;
export const WORLD_Z = 64;

export const ISLAND_RADIUS = 22;
export const ISLAND_TOP = 25;

export const DAY_SECONDS = 75;
export const WIN_DAY = 5;

export const REACH = 6.5;
export const MINE_COOLDOWN = 0.13;
export const PLACE_COOLDOWN = 0.16;

export const PLAYER = {
  radius: 0.3,
  height: 1.72,
  eye: 1.58,
  speed: 5.4,
  sprint: 7.6,
  jump: 8.1,
  gravity: 24,
  maxFall: 34,
  mouseLook: 0.0021,
};

export const INTEGRITY = {
  start: 100,
  max: 100,
  mine: 0.16,
  place: 0.22,
  decay: 0.2,
  tree: 8,
  day: 6,
  low: 30,
};

// Crumbling: one pulse every CRUMBLE_EVERY seconds, removing a few rim blocks.
export const CRUMBLE = {
  every: 0.5,
  graceSeconds: 18,
  keystoneRadius: 6,
  braceSlow: 0.9,
  treeRadius: 8,
  treeSlow: 0.75,
  pulseBase: 1,
  pulsePerDay: 0.35,
  pulseMax: 4,
};

export const SCORE = {
  perMine: 5,
  perPlace: 3,
  perDay: 120,
  perTree: 60,
  perKeystone: 40,
};

export const PALETTE = {
  zenith: [0.09, 0.11, 0.3],
  sky: [0.4, 0.43, 0.78],
  horizon: [1.0, 0.66, 0.46],
  void: [0.03, 0.035, 0.09],
  fog: [0.78, 0.6, 0.66],
};
