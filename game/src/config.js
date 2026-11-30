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

// R2: the second twist. Half of every day is night, and night is when the Mites come out of the void.
// The sky fades over NIGHT.fade seconds on either side, so dusk reads as dusk.
export const NIGHT = { at: DAY_SECONDS / 2, fade: 5 };

// Night Mites: slow surface walkers that bite the isle's integrity. Their damage is capped per
// night so a careful player can always hold out; the swarm numbers arrive on days 3 and 5.
// R2: nights 3 and 5 are swarm nights — triple the Mites, a red sky, and one Brute in every four.
export const SWARM_DAYS = [3, 5];

export const MITE = {
  minCount: 3,
  maxCount: 6,
  speed: 1.6,
  biteCooldown: 1.5,
  biteRange: 1.7,
  bitesPerNight: 5,
  biteDamage: 1,
  hitRadius: 0.7,
  bruteSpeed: 1.1,
  bruteBites: 3,
  bruteDamage: 2,
  bruteHp: 2,
  swarmMin: 8,
  swarmMax: 10,
  surviveBonus: 50,
};

export const REACH = 6.5;

// R2: crafting costs, the Sky Anchor's own brace radius, and the Jump-Pad launch. The pad's 26
// blocks/s reach an apex ~14 blocks up, enough for a sky-shard from the lowest ground.
export const CRAFT = { skyAnchor: 3, jumpPad: 4 };

// R2: four small Glimmer shards hung over the isle, high enough that only a Jump-Pad reaches them.
export const SHARD = { count: 4, minRadius: 10, maxRadius: 18, minY: 32, maxY: 35 };
export const ANCHOR_BRACE = { radius: 12 };
// R2: the one-second pad cooldown keeps a chained landing from stacking a second launch onto the first.
export const JUMP_PAD_LAUNCH = { velocity: 26, cooldown: 1 };
export const MINE_COOLDOWN = 0.13;
export const PLACE_COOLDOWN = 0.16;

// R3 — the Flip. One isle, two sides: press G to drop under the rim and stand on the belly. The
// cooldown is long enough that a flip is a decision, not a dodge. Belly Glimmer pays triple.
export const FLIP = { cooldown: 2 };
// R3 — the belly seam: a seeded Glimmer block is swapped into the lowest solid cell of some mid-radius
// columns. 0.12 of ~700 columns is deliberately rich but not a shortcut.
export const BELLY = { minRadius: 6, maxRadius: 16, chance: 0.12 };

// R3 — buried Ancient Relics: three caches in the basalt, each worth five Glimmer and 150 score.
export const RELIC = { count: 3, minRadius: 6, maxRadius: 14, minDepth: 8, maxDepth: 12, spacing: 6 };

// R3 — the Heart of the Isle: feed it five Glimmer to heal and to bank a lightning shield.
export const HEART = { cost: 5, integrity: 12, maxShield: 3, range: 3 };

// R3 — one storm front, day 3 only. Five strikes over a twenty-second window; a braced rim cell
// shrugs the hit off, and a fed Heart can drink one strike whole.
export const STORM = {
  day: 3, start: 10, end: 30, strikes: 5, strikeDamage: 1, interval: 4, ramp: 3,
};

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
  // R2: lighter than the first pass so five days stay winnable with Mites biting through the night;
  // the isle still visibly sheds hundreds of blocks over a run.
  decay: 0.12,
  tree: 8,
  day: 6,
  low: 30,
};

// Crumbling: one pulse every CRUMBLE_EVERY seconds, removing a few rim blocks.
export const CRUMBLE = {
  every: 0.5,
  graceSeconds: 18,
  keystoneRadius: 6,
  // R2: a crafted Sky Anchor braces a much wider circle than a Keystone.
  skyAnchorRadius: ANCHOR_BRACE.radius,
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
  perMite: 25,
  perSkyAnchor: 80,
  perBrute: 50,
  perSwarmNight: 50,
  // R3: the belly loop pays for itself.
  perRelic: 150,
  perHeart: 100,
  perStorm: 25,
  // R4: each completed Isle Goal pays a small bonus. Five goals cap the bonus at 125, under 150.
  perGoal: 25,
};

// R4 — the visible progression ladder. Each goal reads a counter the state already keeps; no new
// counter is introduced. The HUD shows all five in order, so the next thing to do is always on screen.
export const GOALS = [
  { key: 'mine', label: 'Mine 25 blocks', stat: 'mined', target: 25 },
  { key: 'belly', label: 'Flip & mine belly Glimmer', stat: 'bellyMined', target: 3 },
  { key: 'heart', label: 'Feed the Heart', stat: 'heartFed', target: 1 },
  { key: 'relic', label: 'Find a Relic', stat: 'relicsFound', target: 1 },
  { key: 'storm', label: 'Survive the day-3 storm', stat: 'stormsSurvived', target: 1 },
];

export const PALETTE = {
  zenith: [0.09, 0.11, 0.3],
  sky: [0.4, 0.43, 0.78],
  horizon: [1.0, 0.66, 0.46],
  void: [0.03, 0.035, 0.09],
  fog: [0.78, 0.6, 0.66],
};

// R2: the palette the day fades into after dusk, and the darker one a swarm night turns red.
export const NIGHT_PALETTE = {
  zenith: [0.01, 0.014, 0.045],
  sky: [0.035, 0.05, 0.13],
  horizon: [0.11, 0.09, 0.22],
  void: [0.01, 0.012, 0.035],
  fog: [0.05, 0.06, 0.14],
};

export const SWARM_PALETTE = {
  zenith: [0.055, 0.012, 0.03],
  sky: [0.19, 0.035, 0.07],
  horizon: [0.42, 0.08, 0.09],
  void: [0.05, 0.01, 0.02],
  fog: [0.2, 0.05, 0.07],
};

// R4: golden dawn, mixed in last for the first six seconds of a day. The won shot opens on it.
export const DAWN_PALETTE = {
  zenith: [0.42, 0.32, 0.52],
  sky: [0.98, 0.62, 0.38],
  horizon: [1.0, 0.78, 0.42],
  void: [0.10, 0.06, 0.12],
  fog: [0.85, 0.55, 0.35],
};

// R3: the storm front's own palette, mixed in last so a daytime storm reads as a bruise on the sky.
export const STORM_PALETTE = {
  zenith: [0.05, 0.06, 0.10],
  sky: [0.16, 0.19, 0.28],
  horizon: [0.32, 0.33, 0.42],
  void: [0.02, 0.02, 0.05],
  fog: [0.23, 0.25, 0.32],
};
