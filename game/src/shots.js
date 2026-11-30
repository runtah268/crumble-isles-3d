// The screenshot scenes behind ?shot=start|play|build|end|swarm|pad|anchor|won&seed=N. Each one
// resets the isle from the seed and paints a real frame of the real rules: a bridge under
// construction, a rim giving way, a run's last moment. R2 adds the swarm night, a Jump-Pad launch
// toward a sky-shard, a Sky Anchor braced on the rim, and the winning stats screen. Each scene sets
// game.state directly and poses one camera instead of simulating play, so a shot is deterministic.
// No screenshot is touched up; the state here is the game's own.
import {
  CANOPY, GLIMMER, HEARTWOOD, JUMP_PAD, KEYSTONE, PLANK, SEEDLING, SKY_ANCHOR, SOD,
} from './blocks.js';
import { PLAYER } from './config.js';
import { spawnBurst, spawnFall } from './particles.js';
import { raycastBlock } from './player.js';

function setBlock(game, x, y, z, id) {
  if (game.world.set(x, y, z, id) && game.onEdit) game.onEdit(x, y, z);
}

function cameraFrom(eye, target, fov = 68) {
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  return {
    eye,
    yaw: Math.atan2(dx, -dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
    fov: (fov * Math.PI) / 180,
  };
}

function growTree(game, x, z, height = 5) {
  const top = game.world.topAt(x, z);
  if (top < 0) return;
  setBlock(game, x, top, z, SOD);
  for (let h = 1; h <= height; h += 1) setBlock(game, x, top + h, z, HEARTWOOD);
  const cy = top + height;
  for (let oy = -1; oy <= 2; oy += 1) {
    for (let ox = -2; ox <= 2; ox += 1) {
      for (let oz = -2; oz <= 2; oz += 1) {
        const d = Math.hypot(ox, oy * 1.3, oz);
        if (d > 2.5 || (ox === 0 && oz === 0 && oy <= 0)) continue;
        if (game.world.get(x + ox, cy + oy, z + oz) === 0) setBlock(game, x + ox, cy + oy, z + oz, CANOPY);
      }
    }
  }
}

/** Carve a bite out of the rim near (x, z), dropping debris into the void. */
function bite(game, x, z, depth, width) {
  const top = game.world.topAt(x, z);
  for (let i = 0; i < width; i += 1) {
    for (let d = 0; d < depth; d += 1) {
      for (let y = top - d; y <= top + 1; y += 1) {
        const id = game.world.get(x + i, y, z);
        if (id !== 0) {
          setBlock(game, x + i, y, z, 0);
          if (y >= top - 1) spawnFall(game.particles, x + i, y, z, id);
        }
      }
    }
  }
}

/** The first solid column near (x, z) at isle level; used to hang a pad under a shard. */
function landNearUnder(game, x, z, maxY, maxR = 6) {
  for (let r = 0; r <= maxR; r += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        const top = game.world.topAt(x + dx, z + dz);
        if (top >= 20 && top <= maxY && game.world.get(x + dx, top, z + dz) !== 0) return { x: x + dx, z: z + dz, top };
      }
    }
  }
  return null;
}

/** A solid isle column under a shard (never the shard's own shelf), preferably a few blocks off. */
function landNearBelow(game, shard) {
  const near = landNearUnder(game, shard.x, shard.z, shard.y - 4, 2);
  if (near) return near;
  return landNearUnder(game, shard.x, shard.z, shard.y - 4, 7);
}

/** The first solid column near (x, z), spiralling outward; used to hang a pad under a shard. */
function landNear(game, x, z, maxR = 4) {
  for (let r = 0; r <= maxR; r += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        const top = game.world.topAt(x + dx, z + dz);
        if (top >= 20 && game.world.get(x + dx, top, z + dz) !== 0) return { x: x + dx, z: z + dz, top };
      }
    }
  }
  return null;
}

export function stageShot(name, game) {
  if (name === 'start') {
    game.reset();
    game.state.mode = 'title';
    game.state.messageTime = 0;
    return { camera: cameraFrom([12, 34.5, 62], [32, 26, 32], 64) };
  }

  if (name === 'build') {
    game.reset();
    game.state.mode = 'play';
    const baseX = 27;
    const baseZ = 31;
    const ground = game.world.topAt(baseX, baseZ);
    const deck = ground + 3;
    for (let x = baseX - 3; x <= baseX + 4; x += 1) {
      for (let z = baseZ - 4; z <= baseZ + 3; z += 1) {
        setBlock(game, x, deck, z, PLANK);
      }
    }
    for (const [x, z] of [[baseX - 3, baseZ - 4], [baseX + 4, baseZ - 4], [baseX - 3, baseZ + 3], [baseX + 4, baseZ + 3]]) {
      setBlock(game, x, deck + 1, z, KEYSTONE);
      for (let y = ground; y < deck; y += 1) setBlock(game, x, y, z, HEARTWOOD);
    }
    for (let z = baseZ - 2; z <= baseZ + 1; z += 1) {
      for (let x = baseX + 2; x <= baseX + 8; x += 1) {
        if (game.world.get(x, deck, z) === 0) setBlock(game, x, deck, z, PLANK);
      }
    }
    setBlock(game, baseX + 6, deck + 1, baseZ - 1, GLIMMER);
    setBlock(game, baseX + 8, deck + 1, baseZ, GLIMMER);
    growTree(game, baseX - 1, baseZ - 8, 5);
    // The new far edge is already cracking.
    setBlock(game, baseX + 8, deck, baseZ + 1, 0);
    setBlock(game, baseX + 9, deck, baseZ, 0);
    for (let i = 0; i < 5; i += 1) spawnFall(game.particles, baseX + 8, deck - i * 0.4, baseZ + 1, PLANK);
    game.state.mode = 'play';
    game.state.integrity = 88;
    game.state.day = 3;
    game.state.dayClock = 21;
    game.state.mined = 52;
    game.state.placed = 47;
    game.state.treesGrown = 1;
    game.state.keystonesPlaced = 4;
    game.state.message = 'Keystones hold the corners. Keep building outward.';
    game.state.messageTime = 99;
    return { camera: cameraFrom([50, 38, 55], [29, 26, 31], 62) };
  }

  if (name === 'end') {
    game.reset();
    game.state.mode = 'lost';
    game.state.integrity = 0;
    game.state.day = 4;
    game.state.dayClock = 48;
    game.state.mined = 63;
    game.state.placed = 22;
    game.state.cause = 'Island integrity reached zero. The last of it fell away.';
    game.state.messageTime = 0;
    bite(game, 16, 46, 6, 5);
    bite(game, 22, 51, 5, 6);
    bite(game, 28, 53, 4, 5);
    bite(game, 42, 15, 5, 5);
    for (let i = 0; i < 12; i += 1) spawnFall(game.particles, 18 + i * 1.6, 22 - i * 0.9, 47 + i * 0.5, SOD);
    return { camera: cameraFrom([32 - 30, 20, 32 + 32], [32, 19, 32], 64) };
  }

  // R2 — a swarm night: the red sky, ten Mites on the surface, and the isle already bitten.
  if (name === 'swarm') {
    game.reset();
    game.state.mode = 'play';
    game.state.day = 3;
    game.state.dayClock = 41;
    game.state.integrity = 58;
    game.state.mined = 64;
    game.state.placed = 51;
    game.state.treesGrown = 2;
    game.state.keystonesPlaced = 3;
    game.state.skyAnchorsPlaced = 1;
    game.state.mitesKilled = 7;
    game.state.dayClock = 41;
    game.state.night = 1;
    game.state.nightOn = true;
    game.state.swarmNight = true;
    game.state.swarm = 1;
    game.spawnNight(true);
    bite(game, 18, 43, 4, 5);
    bite(game, 45, 21, 3, 4);
    growTree(game, 26, 40, 5);
    // Gather the swarm onto the near ground in front of the camera, so the pack reads at a glance.
    for (let i = 0; i < game.mites.length; i += 1) {
      const angle = -1.9 + (i / Math.max(1, game.mites.length - 1)) * 3.8;
      const radius = 3 + (i % 4) * 2.1;
      let ax = Math.round(36 + Math.cos(angle) * radius);
      let az = Math.round(40 + Math.sin(angle) * radius);
      let top = game.world.topAt(ax, az);
      if (top < 1) {
        ax = 35;
        az = 38;
        top = game.world.topAt(ax, az);
      }
      if (top < 1) continue;
      game.mites[i].x = ax + 0.5;
      game.mites[i].z = az + 0.5;
      game.mites[i].y = top + 1;
    }
    game.state.message = 'The swarm comes — hold the isle!';
    game.state.messageTime = 99;
    return { camera: cameraFrom([45, 31.5, 50], [31, 26, 31], 74) };
  }

  // R2 — mid-launch off a Jump-Pad, looking up at the Glimmer on a sky-shard.
  if (name === 'pad') {
    game.reset();
    game.state.mode = 'play';
    game.state.day = 2;
    game.state.dayClock = 46;
    game.state.night = 1;
    game.state.mitesKilled = 6;
    game.state.mined = 38;
    game.state.placed = 26;
    // A shard with real isle under it, and a launch spot a few blocks to the side.
    const shard = game.world.shards.find((s) => landNearBelow(game, s) !== null) ?? game.world.shards[0];
    const spot = landNearBelow(game, shard) ?? { x: shard.x - 6, z: shard.z, top: game.world.topAt(shard.x - 6, shard.z) };
    setBlock(game, spot.x, spot.top, spot.z, JUMP_PAD);
    const rimDir = [shard.x - spot.x, shard.z - spot.z];
    const rimLen = Math.hypot(rimDir[0], rimDir[1]) || 1;
    setBlock(game, spot.x + Math.round(rimDir[0] / rimLen), spot.top, spot.z + Math.round(rimDir[1] / rimLen), GLIMMER);
    for (let i = 0; i < 16; i += 1) spawnBurst(game.particles, spot.x, spot.top + 1 + i * 0.55, spot.z, GLIMMER, 1, 4.5);
    const px = spot.x + 0.5;
    const pz = spot.z + 0.5;
    const py = spot.top + 1 + 7.5;
    game.player.pos = [px, py, pz];
    game.state.slot = 10;
    game.state.inventory[JUMP_PAD] = 2;
    game.state.inventory[SKY_ANCHOR] = 1;
    game.state.message = 'Jump-Pad launch — 26 blocks/s, straight for the shard.';
    game.state.messageTime = 99;
    // Over-the-shoulder: the pad low in frame, the Glimmer shard up ahead.
    const back = 5.5;
    const eye = [px - (rimDir[0] / rimLen) * back, py + 1.2, pz - (rimDir[1] / rimLen) * back];
    return { camera: cameraFrom(eye, [shard.x + 0.5, shard.y + 1.4, shard.z + 0.5], 70) };
  }

  // R2 — a crafted Sky Anchor set on the crumbling rim, its wide brace holding.
  if (name === 'anchor') {
    game.reset();
    game.state.mode = 'play';
    game.state.day = 2;
    game.state.dayClock = 14;
    game.state.integrity = 74;
    game.state.mined = 47;
    game.state.placed = 34;
    game.state.treesGrown = 1;
    // Walk the rim outward from the middle until a column hangs over the void.
    let ax = 47;
    let az = 33;
    let bestEdge = -1;
    for (let a = 0; a < 32; a += 1) {
      const angle = (a / 32) * Math.PI * 2;
      for (let r = 15; r < 24; r += 1) {
        const x = Math.round(32 + Math.cos(angle) * r);
        const z = Math.round(32 + Math.sin(angle) * r);
        const t = game.world.topAt(x, z);
        if (t < 20) continue;
        if (game.world.topAt(x + Math.round(Math.cos(angle)), z + Math.round(Math.sin(angle))) >= 0) continue;
        if (r > bestEdge) { bestEdge = r; ax = x; az = z; }
        break;
      }
    }
    const top = game.world.topAt(ax, az);
    const outX = ax - 32;
    const outZ = az - 32;
    const outLen = Math.hypot(outX, outZ) || 1;
    const inX = -Math.round(outX / outLen);
    const inZ = -Math.round(outZ / outLen);
    // A heartwood shelf under the Anchor, two Keystones flanking it, Glimmer at its foot.
    const sideX = -inZ;
    const sideZ = inX;
    setBlock(game, ax, top, az, HEARTWOOD);
    setBlock(game, ax + inX, top, az + inZ, HEARTWOOD);
    setBlock(game, ax + sideX, top, az + sideZ, HEARTWOOD);
    setBlock(game, ax - sideX, top, az - sideZ, HEARTWOOD);
    setBlock(game, ax + sideX * 2, top + 1, az + sideZ * 2, KEYSTONE);
    setBlock(game, ax - sideX * 2, top + 1, az - sideZ * 2, KEYSTONE);
    setBlock(game, ax, top + 1, az, SKY_ANCHOR);
    setBlock(game, ax + inX, top + 1, az + inZ, GLIMMER);
    setBlock(game, ax + inX, top + 2, az + inZ, GLIMMER);
    spawnBurst(game.particles, ax, top + 2.4, az, GLIMMER, 12, 3.6);
    game.state.keystonesPlaced = 4;
    game.state.skyAnchorsPlaced = 1;
    game.state.slot = 9;
    game.state.inventory[SKY_ANCHOR] = 2;
    game.state.inventory[GLIMMER] = 4;
    game.state.message = 'Sky Anchor set (+80). The rim holds across twelve blocks.';
    game.state.messageTime = 99;
    game.player.pos = [ax + inX * 3, top + 1, az + inZ * 3];
    const eye = [
      ax + (outX / outLen) * 6 + sideX * 3,
      top + 4.2,
      az + (outZ / outLen) * 6 + sideZ * 3,
    ];
    return { camera: cameraFrom(eye, [ax + 0.5, top + 1.7, az + 0.5], 60) };
  }

  // R3 — the Flip: the player standing under the isle, the belly Glimmer shining overhead.
  if (name === 'flip') {
    game.reset();
    game.state.mode = 'play';
    game.state.day = 2;
    game.state.dayClock = 20;
    game.state.integrity = 74;
    game.state.mined = 36;
    game.state.placed = 18;
    game.state.treesGrown = 1;
    // Find a flat patch of the belly: the lowest solid cell of each column, all at one depth, so a
    // cluster of Glimmer reads as one seam instead of a single floating block.
    const lowAt = (x, z) => {
      const top = game.world.topAt(x, z);
      if (top < 1) return -1;
      for (let y = 0; y <= top; y += 1) if (game.world.get(x, y, z) !== 0) return y;
      return -1;
    };
    // R4: a wider seam (up to twelve blocks) so the belly reads as a rich face, not one small patch.
    // The extra offsets are tried first and the scan falls back to the six-block shape if the belly
    // there is not flat enough, so this scene can never fail to stage.
    const seam = [
      [0, 0], [1, 0], [0, 1], [1, 1], [-1, 1], [1, -1],
      [2, 0], [2, 1], [-1, 0], [0, -1], [1, 2], [2, -1],
    ];
    let pick = null;
    for (let z = 8; z < game.world.D - 8 && !pick; z += 1) {
      for (let x = 8; x < game.world.W - 8 && !pick; x += 1) {
        const radius = Math.hypot(x + 0.5 - 32, z + 0.5 - 32);
        if (radius < 8 || radius > 14) continue;
        const low = lowAt(x, z);
        if (low < 5 || low > 14) continue;
        for (const size of [12, 10, 6]) {
          const patch = seam.slice(0, size);
          let flat = true;
          for (const [ox, oz] of patch) {
            const l = lowAt(x + ox, z + oz);
            if (l < 0 || Math.abs(l - low) > 1) { flat = false; break; }
          }
          if (!flat) continue;
          pick = { x, z, low, patch: patch.map(([ox, oz]) => [x + ox, lowAt(x + ox, z + oz), z + oz]) };
          break;
        }
      }
    }
    if (pick) {
      const px = pick.x + 0.5;
      const pz = pick.z + 0.5;
      const py = pick.low - PLAYER.height - 0.01;
      game.state.flipped = true;
      game.player.flipped = true;
      game.player.pos = [px, py, pz];
      game.player.vel = [0, 0, 0];
      game.player.onGround = true;
      // The whole belly patch is Glimmer, so the underside glows across the frame.
      for (const [x, y, z] of pick.patch) setBlock(game, x, y, z, GLIMMER);
      // Sparks hanging off the underside, thickest at the seam the camera is pointed at. Every third
      // spark is gold and a little larger, so the warm glints break up the cyan.
      for (let i = 0; i < 40; i += 1) {
        const [x, y, z] = pick.patch[i % pick.patch.length];
        const gold = i % 3 === 0;
        game.particles.push({
          x: x + 0.15 + Math.random() * 0.7,
          y: y - 0.05 - Math.random() * 0.4,
          z: z + 0.15 + Math.random() * 0.7,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 99,
          size: gold ? 0.03 + Math.random() * 0.03 : 0.018 + Math.random() * 0.026,
          color: gold ? [1, 0.85, 0.4] : i % 4 === 0 ? [0.86, 1, 1] : [0.36, 0.9, 0.95],
        });
      }
      game.state.message = "Flipped — triple Glimmer on the isle's belly.";
      game.state.messageTime = 99;
      // Low and close under the seam, looking up at it: the Glimmer fills the centre of frame.
      const eye = [px + 2.3, pick.low - 2.5, pz + 2.5];
      return { camera: cameraFrom(eye, [px + 0.5, pick.low - 0.1, pz + 0.5], 64) };
    }
    return { camera: cameraFrom([32, 2, 60], [32, 12, 32], 70) };
  }

  // R3 — the storm front over the rim, rain falling and a braced Anchor catching the strike.
  if (name === 'storm') {
    game.reset();
    game.state.mode = 'play';
    game.state.day = 3;
    game.state.dayClock = 18;
    game.state.integrity = 66;
    game.state.mined = 58;
    game.state.placed = 44;
    game.state.treesGrown = 2;
    game.state.keystonesPlaced = 3;
    game.state.skyAnchorsPlaced = 1;
    game.state.storm = 1;
    game.state.stormOn = true;
    game.state.stormStrikes = 3;
    // Choose the rim edge with the clearest inward space: the strike wants a sky-backed rim, not a
    // wall of canopy behind the lens.
    let sx = 47;
    let sz = 33;
    let stop = game.world.topAt(sx, sz);
    let clearest = Infinity;
    for (let angle = 0; angle < Math.PI * 2; angle += 0.12) {
      let rim = null;
      for (let r = 10; r < 30; r += 1) {
        const x = Math.round(32 + Math.cos(angle) * r);
        const z = Math.round(32 + Math.sin(angle) * r);
        const top = game.world.topAt(x, z);
        if (top >= 0) rim = { x, z, top };
      }
      if (!rim || rim.top < 20) continue;
      const ox = Math.cos(angle);
      const oz = Math.sin(angle);
      if (game.world.topAt(rim.x + Math.round(ox), rim.z + Math.round(oz)) >= 0) continue;
      const ex = Math.round(rim.x - ox * 6.5);
      const ez = Math.round(rim.z - oz * 6.5);
      let clutter = 0;
      for (let bx = -5; bx <= 5; bx += 1) {
        for (let bz = -5; bz <= 5; bz += 1) {
          for (let by = 1; by <= 6; by += 1) {
            if (game.world.get(ex + bx, rim.top + by, ez + bz) !== 0) clutter += 1;
          }
        }
      }
      if (clutter < clearest) { clearest = clutter; sx = rim.x; sz = rim.z; stop = rim.top; }
    }
    setBlock(game, sx, stop, sz, SKY_ANCHOR);
    setBlock(game, sx - 2, stop, sz, KEYSTONE);
    setBlock(game, sx + 2, stop, sz, KEYSTONE);
    spawnBurst(game.particles, sx, stop, sz, SKY_ANCHOR, 16, 2.6);
    const outX = sx - 32;
    const outZ = sz - 32;
    const outLen = Math.hypot(outX, outZ) || 1;
    const outNX = outX / outLen;
    const outNZ = outZ / outLen;
    const strikeX = sx + 0.5;
    const strikeZ = sz + 0.5;
    // The bolt itself, caught at the instant it lands on the braced Anchor. A sharp piecewise path
    // keeps it jagged, and enough overlapping quads keep the column unbroken. It goes in first so a
    // crowded particle buffer can never clip it.
    const knots = [
      [0, 0.2], [0.14, -1.5], [0.28, 1.2], [0.43, -0.6],
      [0.58, 1.7], [0.73, -0.9], [0.87, 0.8], [1, 0.1],
    ];
    const jag = (t) => {
      for (let i = 1; i < knots.length; i += 1) {
        if (t <= knots[i][0]) {
          const [t0, o0] = knots[i - 1];
          const [t1, o1] = knots[i];
          return o0 + (o1 - o0) * ((t - t0) / (t1 - t0));
        }
      }
      return 0;
    };
    for (let i = 0; i <= 140; i += 1) {
      const t = i / 140;
      game.particles.push({
        x: strikeX + jag(t) + (Math.random() - 0.5) * 0.06,
        y: stop + 19.5 - t * 18.3,
        z: strikeZ + jag(t * 0.83 + 0.07) * 0.7 + (Math.random() - 0.5) * 0.06,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 99,
        size: 0.055 + (i % 3) * 0.012,
        color: i % 4 === 0 ? [0.8, 0.9, 1] : [1, 0.98, 0.9],
      });
    }
    // Two short forks peeling off the main channel.
    for (const [start, dir] of [[0.34, 1], [0.6, -1]]) {
      for (let i = 1; i <= 12; i += 1) {
        const t = start - i * 0.011;
        game.particles.push({
          x: strikeX + jag(t) + dir * i * 0.11,
          y: stop + 19.5 - t * 18.3,
          z: strikeZ + jag(t * 0.83 + 0.07) * 0.7 + dir * i * 0.04,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 99,
          size: 0.05,
          color: [0.86, 0.94, 1],
        });
      }
    }
    // The white burst at the Anchor's head: a small hot core ringed by brighter sparks.
    for (let i = 0; i < 4; i += 1) {
      game.particles.push({
        x: strikeX + (Math.random() - 0.5) * 0.4,
        y: stop + 1.5 + Math.random() * 0.6,
        z: strikeZ + (Math.random() - 0.5) * 0.4,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 99,
        size: 0.12 + Math.random() * 0.04,
        color: [1, 0.99, 0.94],
      });
    }
    for (let i = 0; i < 20; i += 1) {
      const angle = (i / 20) * Math.PI * 2;
      const spread = 0.4 + Math.random() * 1.3;
      game.particles.push({
        x: strikeX + Math.cos(angle) * spread,
        y: stop + 1.3 + Math.random() * 1.6,
        z: strikeZ + Math.sin(angle) * spread,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 99,
        size: 0.04 + Math.random() * 0.04,
        color: i % 3 === 0 ? [1, 1, 1] : [0.78, 0.9, 1],
      });
    }
    game.state.message = 'A brace held the lightning.';
    game.state.messageTime = 99;
    // Stand inside the rim and look up over the braced edge: the storm sky, the bolt and the rain
    // own the frame, with the rim and its Anchor along the bottom third.
    const eyeX = sx - outNX * 6.5;
    const eyeZ = sz - outNZ * 6.5;
    const eyeY = Math.max(stop + 2.0, game.world.topAt(Math.floor(eyeX), Math.floor(eyeZ)) + 1.7);
    const eye = [eyeX, eyeY, eyeZ];
    const camera = cameraFrom(eye, [sx + outNX * 5.5, eyeY + 2.1, sz + outNZ * 5.5], 74);
    // Rain streaks in front of the lens: each drop is a short vertical smear of small quads rather
    // than a single dot, so the downpour reads against the dark sky.
    const fwdX = Math.sin(camera.yaw);
    const fwdZ = -Math.cos(camera.yaw);
    const rightX = Math.cos(camera.yaw);
    const rightZ = Math.sin(camera.yaw);
    for (let i = 0; i < 52; i += 1) {
      const ahead = 2 + Math.random() * 14;
      const side = (Math.random() - 0.5) * 16;
      const rx = eye[0] + fwdX * ahead + rightX * side;
      const rz = eye[2] + fwdZ * ahead + rightZ * side;
      const ry = stop + 1.5 + Math.random() * 15;
      for (let k = 0; k < 2; k += 1) {
        game.particles.push({
          x: rx - k * 0.05,
          y: ry + k * 0.7,
          z: rz,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 99,
          size: 0.035,
          color: [0.68, 0.76, 0.94],
        });
      }
    }
    return { camera };
  }

  // R3 — a dug shaft: the player a few blocks from a golden Ancient Relic in the basalt.
  if (name === 'relic') {
    game.reset();
    game.state.mode = 'play';
    game.state.day = 3;
    game.state.dayClock = 16;
    game.state.integrity = 61;
    game.state.mined = 66;
    game.state.placed = 28;
    game.state.relicsFound = 0;
    const relic = game.world.relics[0] ?? { x: 32, y: 12, z: 32 };
    const top = game.world.topAt(relic.x, relic.z);
    for (let y = relic.y + 1; y <= top; y += 1) setBlock(game, relic.x, y, relic.z, 0);
    for (let dx = 1; dx <= 5; dx += 1) {
      for (let dy = 0; dy < 2; dy += 1) setBlock(game, relic.x + dx, relic.y + dy, relic.z, 0);
    }
    game.player.pos = [relic.x + 2.5, relic.y, relic.z + 0.5];
    game.player.vel = [0, 0, 0];
    game.player.onGround = true;
    game.player.yaw = -Math.PI / 2;
    game.player.pitch = -0.16;
    game.state.inventory[GLIMMER] = 7;
    // Gold sparks around the cache, and the pick's own wireframe, so the Relic reads as treasure.
    for (let i = 0; i < 16; i += 1) {
      game.particles.push({
        x: relic.x + 1.02,
        y: relic.y + 0.15 + Math.random() * 0.7,
        z: relic.z + 0.15 + Math.random() * 0.7,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 99,
        size: 0.03,
        color: [1, 0.86, 0.38],
      });
    }
    game.state.message = 'Something glints below — dig down.';
    game.state.messageTime = 99;
    game.target = raycastBlock(game.world, game.player);
    const eye = [game.player.pos[0], game.player.pos[1] + PLAYER.eye, game.player.pos[2]];
    return { camera: cameraFrom(eye, [relic.x + 0.5, relic.y + 0.5, relic.z + 0.5], 70), target: game.target };
  }

  // R2 — the winning stats screen after five held nights.
  if (name === 'won') {
    game.reset();
    game.state.mode = 'won';
    game.state.day = 6;
    game.state.dayClock = 0;
    game.state.integrity = 34;
    game.state.mined = 88;
    game.state.placed = 63;
    game.state.treesGrown = 3;
    game.state.keystonesPlaced = 3;
    game.state.skyAnchorsPlaced = 2;
    game.state.mitesKilled = 27;
    game.state.brutesKilled = 4;
    game.state.swarmSurvived = 2;
    game.state.relicsFound = 2;
    game.state.stormsSurvived = 1;
    game.state.heartFed = 2;
    game.state.heartShield = 1;
    game.state.messageTime = 0;
    growTree(game, 27, 36, 5);
    growTree(game, 38, 28, 4);
    setBlock(game, 42, game.world.topAt(42, 40) + 1, 40, SKY_ANCHOR);
    // R4: a plank walkway running off the southern rim toward the camera, one Keystone holding the
    // middle of the span and the far end already dropping into the void. The won camera is unchanged.
    const bridgeX = 20;
    let bridgeRim = -1;
    for (let z = 32; z < game.world.D - 1; z += 1) {
      if (game.world.topAt(bridgeX, z) >= 0) bridgeRim = z;
    }
    if (bridgeRim >= 0) {
      const deck = game.world.topAt(bridgeX, bridgeRim);
      for (let i = 1; i <= 9; i += 1) {
        const z = bridgeRim + i;
        if (z < game.world.D && game.world.get(bridgeX, deck, z) === 0) {
          setBlock(game, bridgeX, deck, z, PLANK);
        }
      }
      setBlock(game, bridgeX, deck, bridgeRim + 5, KEYSTONE);
      setBlock(game, bridgeX, deck, bridgeRim + 8, 0);
      setBlock(game, bridgeX, deck, bridgeRim + 9, 0);
      for (let i = 0; i < 6; i += 1) {
        spawnFall(game.particles, bridgeX, deck - i * 0.4, bridgeRim + 9, PLANK);
      }
    }
    // Stand the camera near the Heart's shaft so the core reads in the world behind the stats.
    if (game.world.heart) {
      const h = game.world.heart;
      game.player.pos = [h.x + 1.5, h.y, h.z + 0.5];
      game.player.flipped = false;
    }
    return { camera: cameraFrom([32 - 31, 23, 32 + 33], [32, 20, 32], 64) };
  }

  // play: a first-person frame at the rim, with a bridge, a brace and debris in the air.
  game.reset();
  game.state.mode = 'play';
  const px = 43;
  const pz = 47;
  const top = game.world.topAt(px, pz);
  const dirX = 0.62;
  const dirZ = 0.78;
  const sideX = -dirZ;
  const sideZ = dirX;
  for (let i = 1; i <= 9; i += 1) {
    const x = Math.round(px + dirX * i);
    const z = Math.round(pz + dirZ * i);
    if (game.world.get(x, top, z) === 0) setBlock(game, x, top, z, PLANK);
    if (i <= 3 && game.world.get(x + Math.round(sideX), top, z + Math.round(sideZ)) === 0) {
      setBlock(game, x + Math.round(sideX), top, z + Math.round(sideZ), PLANK);
    }
  }
  setBlock(game, Math.round(px + dirX * 5), top, Math.round(pz + dirZ * 5), KEYSTONE);
  setBlock(game, Math.round(px + dirX * 8), top, Math.round(pz + dirZ * 8), 0);
  setBlock(game, Math.round(px + dirX * 9), top, Math.round(pz + dirZ * 9), 0);
  for (let i = 0; i < 8; i += 1) spawnFall(game.particles, px + dirX * 10, top - i * 0.6, pz + dirZ * 10, PLANK);
  bite(game, px - 4, pz - 6, 3, 4);
  growTree(game, px - 8, pz - 8, 5);

  game.player.pos = [px + 0.5 - dirX * 1.6, top + 1, pz + 0.5 - dirZ * 1.6];
  game.player.yaw = Math.atan2(dirX, -dirZ);
  game.player.pitch = -0.44;
  game.state.integrity = 72;
  game.state.day = 2;
  game.state.dayClock = 33;
  game.state.mined = 41;
  game.state.placed = 29;
  game.state.treesGrown = 1;
  game.state.message = 'A Keystone braces the span. The far end still crumbles.';
  game.state.messageTime = 99;
  game.target = raycastBlock(game.world, game.player);
  const eye = [game.player.pos[0], game.player.pos[1] + 1.58, game.player.pos[2]];
  const camera = {
    eye,
    yaw: game.player.yaw,
    pitch: game.player.pitch,
    fov: (74 * Math.PI) / 180,
  };
  return { camera, target: game.target };
}
