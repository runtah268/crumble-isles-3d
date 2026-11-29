// R3: the belly Glimmer, buried Relics and the storm's strike order all draw from the same seeded
// stream, so a seed still rebuilds the same two-sided isle and the same storm.
// R2: deterministic randomness: a small PRNG plus lattice value noise, so a seed always rebuilds
// the same isle, the same sky-shard crystals and the same screenshot scenes. No Math.random
// outside texture grain. R2's night spawn angles and radii are drawn from the game's seeded stream
// too, so the same seed sends the same swarm up the same slopes.

/** mulberry32: a fast, seedable 32-bit generator returning floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer hash for a 2D lattice point, returning [0, 1). */
function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

/** Smoothly interpolated value noise over the x/z plane, in [0, 1). */
export function valueNoise2(seed, x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smooth(x - x0);
  const fy = smooth(y - y0);
  const a = hash2(x0, y0, seed);
  const b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed);
  const d = hash2(x0 + 1, y0 + 1, seed);
  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fy;
}

/** Three octaves of value noise, still in [0, 1); the isle's silhouette and hills use this. */
export function fbm2(seed, x, y, octaves = 3) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let total = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise2(seed + i * 1013, x * freq, y * freq) * amp;
    total += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / total;
}

/** Pick one element of an array with a seeded generator. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length) % items.length];
}

/** R2: a seeded in-place Fisher-Yates shuffle, so shards scatter their Glimmer the same way twice. */
export function shuffle(rng, items) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** Clamp helper used by physics and the camera. */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
