// The block registry. Crumble Isles uses its own materials: Sod, Loam, Basalt, Heartwood,
// Canopy, Plank, Keystone, Glimmer and Seedling, plus a hidden Ochre seam that drops Glimmer.
// R2 adds the two crafted blocks: Sky Anchor (12) and Jump-Pad (13), both of which reuse an
// existing atlas tile and never decay, so what you craft stays put. Each block names the
// texture-atlas tile for its top, side and bottom faces. Neither crafted block adds a tile: the Sky
// Anchor wears `keystone` and the Jump-Pad wears `glimmer`, so the atlas order below never grows.

export const AIR = 0;
export const SOD = 1;
export const LOAM = 2;
export const BASALT = 3;
export const HEARTWOOD = 4;
export const CANOPY = 5;
export const OCHRE = 6;
export const GLIMMER = 7;
export const KEYSTONE = 8;
export const SEEDLING = 9;
export const PLANK = 10;
export const CLOUD = 11;
export const SKY_ANCHOR = 12;
export const JUMP_PAD = 13;
// R3: buried treasure and the isle's living core. Both reuse the Glimmer tile — no new atlas art.
export const RELIC = 14;
export const HEART = 15;

// Atlas tile names, in atlas order.
export const TILES = [
  'sodTop', 'sodSide', 'loam', 'basalt', 'heartSide', 'heartTop', 'canopy',
  'ochre', 'glimmer', 'keystone', 'seedling', 'plank', 'cloud',
];

const T = Object.fromEntries(TILES.map((name, i) => [name, i]));

/**
 * id, name, solid (blocks movement), targetable (can be mined), decays (crumbles at the rim),
 * give (what mining it puts in the hotbar), colour (particles and hotbar icons) and tiles.
 */
export const BLOCKS = {
  [SOD]: {
    id: SOD, name: 'Sod', solid: true, targetable: true, decays: true, give: SOD,
    color: [0.37, 0.68, 0.36], tiles: { top: T.sodTop, side: T.sodSide, bottom: T.loam },
  },
  [LOAM]: {
    id: LOAM, name: 'Loam', solid: true, targetable: true, decays: true, give: LOAM,
    color: [0.47, 0.31, 0.21], tiles: { top: T.loam, side: T.loam, bottom: T.loam },
  },
  [BASALT]: {
    id: BASALT, name: 'Basalt', solid: true, targetable: true, decays: true, give: BASALT,
    color: [0.42, 0.44, 0.48], tiles: { top: T.basalt, side: T.basalt, bottom: T.basalt },
  },
  [HEARTWOOD]: {
    id: HEARTWOOD, name: 'Heartwood', solid: true, targetable: true, decays: false, give: HEARTWOOD,
    color: [0.55, 0.36, 0.2], tiles: { top: T.heartTop, side: T.heartSide, bottom: T.heartTop },
  },
  [CANOPY]: {
    id: CANOPY, name: 'Canopy', solid: true, targetable: true, decays: false, give: CANOPY,
    color: [0.24, 0.52, 0.35], tiles: { top: T.canopy, side: T.canopy, bottom: T.canopy },
  },
  [OCHRE]: {
    id: OCHRE, name: 'Ochre Seam', solid: true, targetable: true, decays: true, give: GLIMMER,
    color: [0.78, 0.5, 0.18], tiles: { top: T.ochre, side: T.ochre, bottom: T.ochre },
  },
  [GLIMMER]: {
    id: GLIMMER, name: 'Glimmer', solid: true, targetable: true, decays: true, give: GLIMMER,
    color: [0.36, 0.85, 0.86], tiles: { top: T.glimmer, side: T.glimmer, bottom: T.glimmer },
  },
  [KEYSTONE]: {
    id: KEYSTONE, name: 'Keystone', solid: true, targetable: true, decays: false, give: KEYSTONE,
    color: [0.85, 0.74, 0.4], tiles: { top: T.keystone, side: T.keystone, bottom: T.keystone },
  },
  [SEEDLING]: {
    id: SEEDLING, name: 'Seedling', solid: false, targetable: true, decays: false, give: SEEDLING,
    color: [0.45, 0.75, 0.35], tiles: { top: T.seedling, side: T.seedling, bottom: T.seedling },
  },
  [PLANK]: {
    id: PLANK, name: 'Plank', solid: true, targetable: true, decays: true, give: PLANK,
    color: [0.66, 0.46, 0.27], tiles: { top: T.plank, side: T.plank, bottom: T.plank },
  },
  [CLOUD]: {
    id: CLOUD, name: 'Cloud', solid: false, targetable: false, decays: false, give: AIR,
    color: [0.95, 0.95, 1.0], tiles: { top: T.cloud, side: T.cloud, bottom: T.cloud },
  },
  // R2: crafted from Glimmer. The gold-keystone face with a cold blue cast; braces the rim at 12.
  [SKY_ANCHOR]: {
    id: SKY_ANCHOR, name: 'Sky Anchor', solid: true, targetable: true, decays: false, give: SKY_ANCHOR,
    color: [0.62, 0.78, 0.98], tiles: { top: T.keystone, side: T.keystone, bottom: T.keystone },
  },
  // R2: crafted from Glimmer. Solid, never decays, and throws whatever stands on it skyward.
  [JUMP_PAD]: {
    id: JUMP_PAD, name: 'Jump-Pad', solid: true, targetable: true, decays: false, give: JUMP_PAD,
    color: [0.36, 0.85, 0.86], tiles: { top: T.glimmer, side: T.glimmer, bottom: T.glimmer },
  },
  // R3: an Ancient Relic cached in the basalt. Mining one hands over five Glimmer in total.
  [RELIC]: {
    id: RELIC, name: 'Ancient Relic', solid: true, targetable: true, decays: false, give: GLIMMER,
    color: [1.0, 0.8, 0.3], tiles: { top: T.glimmer, side: T.glimmer, bottom: T.glimmer },
  },
  // R3: the Heart of the Isle. Solid but never mineable — it is fed, not taken.
  [HEART]: {
    id: HEART, name: 'Heart of the Isle', solid: true, targetable: false, decays: false, give: AIR,
    color: [1.0, 0.35, 0.25], tiles: { top: T.glimmer, side: T.glimmer, bottom: T.glimmer },
  },
};

// R2: eleven slots now. 1-9 stay where they were; the two crafted blocks live in 10 and 11 and
// are reached with the scroll wheel (or 0 for slot 10). R3 adds no slot: Relic and Heart are never
// carried, so the hotbar stays full at eleven.
export const HOTBAR = [
  SOD, LOAM, BASALT, PLANK, HEARTWOOD, CANOPY, KEYSTONE, GLIMMER, SEEDLING, SKY_ANCHOR, JUMP_PAD,
];

export function blockDef(id) {
  return BLOCKS[id] ?? null;
}

export function isSolid(id) {
  const def = BLOCKS[id];
  return def ? def.solid : false;
}

export function isTargetable(id) {
  const def = BLOCKS[id];
  return def ? def.targetable : false;
}

export function isDecaying(id) {
  const def = BLOCKS[id];
  return def ? def.decays : false;
}

/** Atlas tile index for a block face (0 top, 1 bottom, 2..5 sides). */
export function faceTile(id, face) {
  const def = BLOCKS[id];
  if (!def) return 0;
  if (face === 2) return def.tiles.top;
  if (face === 3) return def.tiles.bottom;
  return def.tiles.side;
}
