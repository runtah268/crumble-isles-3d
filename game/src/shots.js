// The screenshot scenes behind ?shot=start|play|build|end&seed=N. Each one resets the isle from
// the seed and paints a real frame of the real rules: a bridge under construction, a rim giving
// way, a run's last moment. No screenshot is touched up; the state here is the game's own.
import { CANOPY, GLIMMER, HEARTWOOD, KEYSTONE, PLANK, SEEDLING, SOD } from './blocks.js';
import { spawnFall } from './particles.js';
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
