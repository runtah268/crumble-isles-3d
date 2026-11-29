// R2: the isle itself, plus the sky-shards that float above it. Worldgen carves a wobbly disc,
// layers Sod over Loam over Basalt, seeds Ochre and Glimmer seams, buries Keystones, plants
// Heartwood trees, and hangs four small Glimmer islands 7-10 blocks over the isle: reachable with a
// Jump-Pad, and deliberately outside the crumble (shard blocks are never rim picks). The shards are
// laid out after the disc is carved, so their shelves are never treated as rim to chip away.
import {
  BELLY, ISLAND_RADIUS, ISLAND_TOP, RELIC as RELIC_RULES, SHARD, WORLD_X, WORLD_Y, WORLD_Z,
} from './config.js';
import { fbm2, mulberry32, shuffle } from './random.js';
import {
  AIR, BASALT, CANOPY, GLIMMER, HEART, HEARTWOOD, KEYSTONE, LOAM, OCHRE, RELIC, SOD,
  isDecaying, isSolid,
} from './blocks.js';

export function createWorld(seed) {
  const W = WORLD_X;
  const H = WORLD_Y;
  const D = WORLD_Z;
  const blocks = new Uint8Array(W * H * D);
  const heights = new Int16Array(W * D);
  let solidCount = 0;
  const rng = mulberry32(seed ^ 0x9e3779b9);

  const index = (x, y, z) => x + W * (z + D * y);
  const inBounds = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < D;

  function get(x, y, z) {
    if (!inBounds(x, y, z)) return AIR;
    return blocks[index(x, y, z)];
  }

  function set(x, y, z, id) {
    if (!inBounds(x, y, z)) return false;
    const i = index(x, y, z);
    const prev = blocks[i];
    if (prev === id) return false;
    blocks[i] = id;
    if (prev === AIR && id !== AIR) solidCount += 1;
    else if (prev !== AIR && id === AIR) solidCount -= 1;
    if (y >= heights[x + W * z]) heights[x + W * z] = topAtRaw(x, z);
    return true;
  }

  function topAtRaw(x, z) {
    for (let y = H - 1; y >= 0; y -= 1) if (blocks[index(x, y, z)] !== AIR) return y;
    return -1;
  }

  function topAt(x, z) {
    if (x < 0 || z < 0 || x >= W || z >= D) return -1;
    return heights[x + W * z];
  }

  const cx = W / 2;
  const cz = D / 2;

  // Carve the island disc: a noise-wobbled radius, a hill line, and a thickness that tapers to
  // a point at the rim so the isle reads as a floating shard with a jagged underside.
  for (let z = 0; z < D; z += 1) {
    for (let x = 0; x < W; x += 1) {
      const dx = (x + 0.5 - cx) / ISLAND_RADIUS;
      const dz = (z + 0.5 - cz) / ISLAND_RADIUS;
      const wobble = (fbm2(seed, x * 0.06, z * 0.06) - 0.5) * 0.42;
      const d = Math.hypot(dx, dz) + wobble;
      if (d >= 1) continue;
      const edge = 1 - d;
      const hill = Math.round((fbm2(seed + 71, x * 0.05, z * 0.05) - 0.5) * 6);
      const top = ISLAND_TOP + hill - Math.round(d * d * 2);
      const thickness = 2 + Math.round(Math.pow(edge, 0.62) * 15);
      heights[x + W * z] = top;
      for (let y = top; y > top - thickness && y >= 0; y -= 1) {
        let id = BASALT;
        if (y === top) id = SOD;
        else if (y > top - 3) id = LOAM;
        blocks[index(x, y, z)] = id;
      }
    }
  }

  // Seams: Ochre pockets in the stone, Glimmer only deep down; both read as treasure from above.
  for (let z = 2; z < D - 2; z += 1) {
    for (let x = 2; x < W - 2; x += 1) {
      for (let y = 2; y < H - 2; y += 1) {
        if (blocks[index(x, y, z)] !== BASALT) continue;
        const vein = fbm2(seed + 313, x * 0.17 + y * 0.11, z * 0.17 - y * 0.09);
        if (vein > 0.7) blocks[index(x, y, z)] = OCHRE;
        else if (vein > 0.655 && y < 18) blocks[index(x, y, z)] = GLIMMER;
      }
    }
  }

  // R3: the isle's belly seam. For every mid-radius column, the lowest solid cell has a seeded
  // chance to become Glimmer. That is what makes a flip pay: the underside is the rich side.
  const belly = mulberry32(seed ^ 0x9e3779b9);
  for (let z = 1; z < D - 1; z += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      const dx = x + 0.5 - cx;
      const dz = z + 0.5 - cz;
      const radius = Math.hypot(dx, dz);
      if (radius < BELLY.minRadius || radius > BELLY.maxRadius) continue;
      const top = topAt(x, z);
      if (top < 1) continue;
      let low = -1;
      for (let y = 0; y <= top; y += 1) if (isSolid(get(x, y, z))) { low = y; break; }
      if (low < 1) continue;
      if (belly() < BELLY.chance) set(x, low, z, GLIMMER);
    }
  }

  // Bury a ring of Keystones near the heart so a careful miner can find braces.
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + 0.35;
    const r = 4 + (i % 3) * 1.6;
    const x = Math.round(cx + Math.cos(angle) * r);
    const z = Math.round(cz + Math.sin(angle) * r);
    const top = topAt(x, z);
    if (top < 8) continue;
    for (let y = top - 4; y <= top - 2; y += 1) set(x, y, z, KEYSTONE);
  }

  // Heartwood groves: a few trees on the higher ground, away from the spawn point.
  let planted = 0;
  for (let attempt = 0; attempt < 90 && planted < 11; attempt += 1) {
    const angle = rng() * Math.PI * 2;
    const r = 8.5 + rng() * (ISLAND_RADIUS * 0.58);
    const x = Math.round(cx + Math.cos(angle) * r);
    const z = Math.round(cz + Math.sin(angle) * r);
    if (x < 3 || z < 3 || x > W - 4 || z > D - 4) continue;
    const top = topAt(x, z);
    if (top < 0 || get(x, top, z) !== SOD) continue;
    let clear = true;
    for (let ox = -1; ox <= 1 && clear; ox += 1) {
      for (let oz = -1; oz <= 1; oz += 1) if (get(x + ox, top + 1, z + oz) !== AIR) clear = false;
    }
    if (!clear) continue;
    const trunk = 4 + Math.floor(rng() * 3);
    for (let h = 1; h <= trunk; h += 1) set(x, top + h, z, HEARTWOOD);
    const cy = top + trunk;
    for (let oy = -2; oy <= 2; oy += 1) {
      for (let ox = -2; ox <= 2; ox += 1) {
        for (let oz = -2; oz <= 2; oz += 1) {
          const dist = Math.hypot(ox, oy * 1.25, oz);
          if (dist > 2.5 || (ox === 0 && oz === 0 && oy < 1)) continue;
          if (rng() < 0.12) continue;
          if (get(x + ox, cy + oy, z + oz) === AIR) set(x + ox, cy + oy, z + oz, CANOPY);
        }
      }
    }
    planted += 1;
  }

  // R2: sky-shards. A 3x3x2 leaf-and-heartwood shelf with a few Glimmer crystals on its top face,
  // hung 7-10 blocks over the isle. They never crumble, so the reward for a Jump-Pad stays put.
  const shards = [];
  for (let i = 0; i < SHARD.count; i += 1) {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = SHARD.minRadius + rng() * (SHARD.maxRadius - SHARD.minRadius);
      const shardX = Math.round(cx + Math.cos(angle) * radius);
      const shardZ = Math.round(cz + Math.sin(angle) * radius);
      const baseY = SHARD.minY + Math.floor(rng() * (SHARD.maxY - SHARD.minY + 1));
      if (shardX < 3 || shardZ < 3 || shardX > W - 4 || shardZ > D - 4) continue;
      if (baseY + 1 >= H - 1) continue;
      if (shards.some((s) => Math.hypot(s.x - shardX, s.z - shardZ) < 7)) continue;
      for (let oy = 0; oy < 2; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          for (let oz = -1; oz <= 1; oz += 1) {
            set(shardX + ox, baseY + oy, shardZ + oz, oy === 0 ? HEARTWOOD : CANOPY);
          }
        }
      }
      // Three to five Glimmer on distinct top cells, so every shard really holds that much.
      const cells = [];
      for (let ox = -1; ox <= 1; ox += 1) for (let oz = -1; oz <= 1; oz += 1) cells.push([ox, oz]);
      shuffle(rng, cells);
      const crystals = 3 + Math.floor(rng() * 3);
      for (let c = 0; c < crystals; c += 1) {
        const [ox, oz] = cells[c];
        set(shardX + ox, baseY + 1, shardZ + oz, GLIMMER);
      }
      shards.push({ x: shardX, y: baseY, z: shardZ });
      break;
    }
  }

  // R3: three Ancient Relics, cached in the basalt eight to twelve blocks down. Each column above
  // one is solid up to the surface, so a relic is always a dig away, never sealed in a cave.
  const relics = [];
  for (let i = 0; i < RELIC_RULES.count; i += 1) {
    for (let attempt = 0; attempt < 400; attempt += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = RELIC_RULES.minRadius + rng() * (RELIC_RULES.maxRadius - RELIC_RULES.minRadius);
      const x = Math.round(cx + Math.cos(angle) * radius);
      const z = Math.round(cz + Math.sin(angle) * radius);
      if (x < 2 || z < 2 || x > W - 3 || z > D - 3) continue;
      const top = topAt(x, z);
      if (top < 1) continue;
      const depth = RELIC_RULES.minDepth
        + Math.floor(rng() * (RELIC_RULES.maxDepth - RELIC_RULES.minDepth + 1));
      const y = top - depth;
      if (y < 1) continue;
      if (get(x, y, z) !== BASALT) continue;
      if (relics.some((r) => Math.hypot(r.x - x, r.z - z) < RELIC_RULES.spacing)) continue;
      let buried = true;
      for (let yy = y + 1; yy <= top; yy += 1) if (!isSolid(get(x, yy, z))) { buried = false; break; }
      if (!buried) continue;
      set(x, y, z, RELIC);
      relics.push({ x, y, z });
      break;
    }
  }

  // R3: the Heart of the Isle, three blocks under the centre. Untargetable: it is fed, not mined.
  const heartTop = topAt(Math.floor(cx), Math.floor(cz));
  const heart = { x: Math.floor(cx), y: heartTop - 3, z: Math.floor(cz) };
  if (heart.y >= 0) set(heart.x, heart.y, heart.z, HEART);

  // Recount surfaces after the seams, trees and shards, then take the initial mass as the baseline.
  for (let z = 0; z < D; z += 1) for (let x = 0; x < W; x += 1) heights[x + W * z] = topAtRaw(x, z);

  solidCount = 0;
  for (let i = 0; i < blocks.length; i += 1) if (blocks[i] !== AIR) solidCount += 1;

  const spawn = { x: cx, y: topAt(Math.floor(cx), Math.floor(cz)) + 3, z: cz };

  /** R2: true inside the shelf of a sky-shard (1 block of margin), so it is never a rim pick. */
  function isShardBlock(x, y, z) {
    for (const s of shards) {
      if (Math.abs(x - s.x) <= 1 && Math.abs(z - s.z) <= 1 && y >= s.y && y <= s.y + 1) return true;
    }
    return false;
  }

  return {
    seed,
    W,
    H,
    D,
    blocks,
    spawn,
    shards,
    // R3: the buried caches and the isle's core, both fixed by the seed.
    relics,
    heart,
    isShardBlock,
    initialSolid: solidCount,
    get solidCount() { return solidCount; },
    index,
    inBounds,
    get,
    set,
    topAt,
    isSolidAt: (x, y, z) => isSolid(get(x, y, z)),
    /** Every decaying block with an exposed side: the rim the isle crumbles from. */
    rimBlocks(out) {
      out.length = 0;
      for (let y = 0; y < H; y += 1) {
        for (let z = 0; z < D; z += 1) {
          for (let x = 0; x < W; x += 1) {
            const id = blocks[index(x, y, z)];
            if (id === AIR || !isDecaying(id)) continue;
            if (isShardBlock(x, y, z)) continue;
            if (get(x + 1, y, z) === AIR || get(x - 1, y, z) === AIR
              || get(x, y, z + 1) === AIR || get(x, y, z - 1) === AIR) {
              out.push(x, y, z);
            }
          }
        }
      }
      return out;
    },
    countSolid() {
      let n = 0;
      for (let i = 0; i < blocks.length; i += 1) if (blocks[i] !== AIR) n += 1;
      solidCount = n;
      return n;
    },
  };
}
