// R2: first-person movement with axis-separated AABB collision against the voxel grid, plus the
// gaze ray that picks the block under the crosshair, and the aim test that hits a Night Mite. The
// Mite test is a separate perpendicular-distance check, so a Mite is never mistaken for a block.
import { PLAYER, REACH } from './config.js';
import { isSolid, isTargetable } from './blocks.js';

export function createPlayer(world) {
  const spawn = world.spawn;
  return {
    pos: [spawn.x, spawn.y + 1.2, spawn.z],
    vel: [0, 0, 0],
    onGround: false,
    yaw: 0,
    pitch: -0.12,
    bob: 0,
    // R3: true while the player walks the isle's underside (gravity points up, at the belly).
    flipped: false,
  };
}

function overlaps(world, x, y, z) {
  const r = PLAYER.radius;
  const x0 = Math.floor(x - r);
  const x1 = Math.floor(x + r);
  const y0 = Math.floor(y);
  const y1 = Math.floor(y + PLAYER.height);
  const z0 = Math.floor(z - r);
  const z1 = Math.floor(z + r);
  for (let by = y0; by <= y1; by += 1) {
    for (let bz = z0; bz <= z1; bz += 1) {
      for (let bx = x0; bx <= x1; bx += 1) {
        if (isSolid(world.get(bx, by, bz))) return true;
      }
    }
  }
  return false;
}

/** True when a block cell would intersect the player's body (used to refuse placement). */
export function blockIntersectsPlayer(player, x, y, z) {
  const r = PLAYER.radius;
  const px = player.pos;
  return x + 1 > px[0] - r && x < px[0] + r
    && z + 1 > px[2] - r && z < px[2] + r
    && y + 1 > px[1] && y < px[1] + PLAYER.height;
}

export function updatePlayer(player, dt, move, world) {
  const speed = move.sprint ? PLAYER.sprint : PLAYER.speed;
  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  // Forward is where the camera looks; strafe is its right hand.
  const wishX = (move.forward * sin + move.strafe * cos) * speed;
  const wishZ = (move.forward * -cos + move.strafe * sin) * speed;
  const accel = player.onGround ? 18 : 7;
  player.vel[0] += (wishX - player.vel[0]) * Math.min(1, accel * dt);
  player.vel[2] += (wishZ - player.vel[2]) * Math.min(1, accel * dt);

  if (move.jump && player.onGround) {
    // R3: flipped, a jump pushes away from the belly — downward, into the open void.
    player.vel[1] = player.flipped ? -PLAYER.jump : PLAYER.jump;
    player.onGround = false;
    player.jumped = true;
  }
  // R3: the two gravity branches are mirror images; the normal path is untouched.
  player.vel[1] = player.flipped
    ? Math.min(PLAYER.maxFall, player.vel[1] + PLAYER.gravity * dt)
    : Math.max(-PLAYER.maxFall, player.vel[1] - PLAYER.gravity * dt);

  const p = player.pos;
  p[0] += player.vel[0] * dt;
  if (overlaps(world, p[0], p[1], p[2])) {
    p[0] -= player.vel[0] * dt;
    player.vel[0] = 0;
  }
  p[2] += player.vel[2] * dt;
  if (overlaps(world, p[0], p[1], p[2])) {
    p[2] -= player.vel[2] * dt;
    player.vel[2] = 0;
  }
  p[1] += player.vel[1] * dt;
  if (overlaps(world, p[0], p[1], p[2])) {
    if (player.flipped) {
      if (player.vel[1] > 0) {
        // R3: land with the head against the lowest solid face above the player (the belly). The
        // -0.01 keeps the head cell out of overlaps(), so standing under the isle is legal.
        let bottom = Math.floor(p[1] + PLAYER.height);
        const r = PLAYER.radius;
        for (let by = Math.floor(p[1] + PLAYER.height); by <= bottom + 1; by += 1) {
          let solid = false;
          for (let bz = Math.floor(p[2] - r); bz <= Math.floor(p[2] + r) && !solid; bz += 1) {
            for (let bx = Math.floor(p[0] - r); bx <= Math.floor(p[0] + r) && !solid; bx += 1) {
              if (isSolid(world.get(bx, by, bz))) solid = true;
            }
          }
          if (solid) { bottom = by; break; }
        }
        p[1] = bottom - PLAYER.height - 0.01;
        player.onGround = true;
      } else {
        p[1] -= player.vel[1] * dt;
        player.vel[1] = 0;
      }
    } else if (player.vel[1] < 0) {
      // Land on the highest surface under the feet.
      let top = Math.floor(p[1]) + 1;
      const r = PLAYER.radius;
      for (let by = Math.floor(p[1]) + 1; by >= Math.floor(p[1]) - 1; by -= 1) {
        let solid = false;
        for (let bz = Math.floor(p[2] - r); bz <= Math.floor(p[2] + r) && !solid; bz += 1) {
          for (let bx = Math.floor(p[0] - r); bx <= Math.floor(p[0] + r) && !solid; bx += 1) {
            if (isSolid(world.get(bx, by, bz))) solid = true;
          }
        }
        if (solid) { top = by + 1; break; }
      }
      p[1] = top;
      player.onGround = true;
    } else {
      p[1] -= player.vel[1] * dt;
      player.vel[1] = 0;
    }
  } else if (player.flipped ? player.vel[1] > 0 : player.vel[1] < 0) {
    player.onGround = false;
  }

  if (player.onGround) {
    player.bob += Math.hypot(player.vel[0], player.vel[2]) * dt * 1.6;
  }
}

/** March the gaze ray to the first targetable block; returns the hit and the face it was entered by. */
export function raycastBlock(world, player) {
  const ox = player.pos[0];
  const oy = player.pos[1] + PLAYER.eye;
  const oz = player.pos[2];
  const cp = Math.cos(player.pitch);
  const dx = Math.sin(player.yaw) * cp;
  const dy = Math.sin(player.pitch);
  const dz = -Math.cos(player.yaw) * cp;
  let last = null;
  for (let t = 0; t <= REACH; t += 0.03) {
    const x = Math.floor(ox + dx * t);
    const y = Math.floor(oy + dy * t);
    const z = Math.floor(oz + dz * t);
    if (last && last.x === x && last.y === y && last.z === z) continue;
    const id = world.get(x, y, z);
    if (isTargetable(id)) {
      return {
        x, y, z, id,
        nx: last ? last.x - x : 0,
        ny: last ? last.y - y : 0,
        nz: last ? last.z - z : 0,
      };
    }
    last = { x, y, z };
  }
  return null;
}

export function eyePosition(player) {
  return [player.pos[0], player.pos[1] + PLAYER.eye, player.pos[2]];
}

/** The gaze unit vector from the eye, the same ray raycastBlock marches. */
export function gazeDirection(player) {
  const cp = Math.cos(player.pitch);
  return [Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp];
}

/**
 * Where a point sits relative to the gaze: how far along the ray it is, and the perpendicular miss
 * distance. R2 uses this for Mites, which are not blocks and so never appear in raycastBlock.
 */
export function aimAt(player, x, y, z) {
  const eye = eyePosition(player);
  const dir = gazeDirection(player);
  const vx = x - eye[0];
  const vy = y - eye[1];
  const vz = z - eye[2];
  const along = vx * dir[0] + vy * dir[1] + vz * dir[2];
  const perp = Math.hypot(vx - dir[0] * along, vy - dir[1] * along, vz - dir[2] * along);
  return { along, perp };
}
