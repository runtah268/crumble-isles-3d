// R3: Relics and the Heart are ordinary solid voxels wearing the Glimmer tile, so they mesh through
// the same face-culling path and need no special draw call.
// R2: only faces that touch air are emitted, so the isle draws its surface and nothing inside it.
// Every vertex carries an atlas UV and a shade (face light times corner ambient occlusion). The
// crafted Sky Anchor and Jump-Pad mesh like any other block, since both reuse an atlas tile they
// already own — and the sky-shards are ordinary voxels too, so they cull against air the same way
// and need no second draw path.
import { CHUNK } from './config.js';
import { AIR, faceTile, isSolid } from './blocks.js';

// Corners are listed counter-clockwise seen from outside; uv is [uIndex, vIndex] with v 0 = top.
const FACES = [
  {
    normal: [-1, 0, 0], shade: 0.72, t1: 1, t2: 2,
    corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    uv: [[0, 1], [1, 1], [1, 0], [0, 0]],
  },
  {
    normal: [1, 0, 0], shade: 0.82, t1: 1, t2: 2,
    corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    uv: [[0, 1], [1, 1], [1, 0], [0, 0]],
  },
  {
    normal: [0, 1, 0], shade: 1.0, t1: 0, t2: 2,
    corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    uv: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    normal: [0, -1, 0], shade: 0.5, t1: 0, t2: 2,
    corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    uv: [[0, 0], [1, 0], [1, 1], [0, 1]],
  },
  {
    normal: [0, 0, -1], shade: 0.66, t1: 0, t2: 1,
    corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]],
    uv: [[0, 1], [0, 0], [1, 0], [1, 1]],
  },
  {
    normal: [0, 0, 1], shade: 0.88, t1: 0, t2: 1,
    corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    uv: [[0, 1], [1, 1], [1, 0], [0, 0]],
  },
];

const QUAD_ORDER = [0, 1, 2, 0, 2, 3];

function solidAt(world, x, y, z) {
  return isSolid(world.get(x, y, z));
}

/** Emit all exposed faces of the chunk whose column is (cx, cz) into flat vertex data. */
export function buildChunkMesh(world, cx, cz, tileRects) {
  const verts = [];
  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;
  const x1 = Math.min(x0 + CHUNK, world.W);
  const z1 = Math.min(z0 + CHUNK, world.D);

  for (let y = 0; y < world.H; y += 1) {
    for (let z = z0; z < z1; z += 1) {
      for (let x = x0; x < x1; x += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        for (let f = 0; f < 6; f += 1) {
          const face = FACES[f];
          const [nx, ny, nz] = face.normal;
          if (world.get(x + nx, y + ny, z + nz) !== AIR) continue;
          const rect = tileRects[faceTile(id, f)];
          if (!rect) continue;
          const [u0, v0, u1, v1] = rect;

          for (let q = 0; q < QUAD_ORDER.length; q += 1) {
            const c = QUAD_ORDER[q];
            const corner = face.corners[c];
            const uv = face.uv[c];

            // Ambient occlusion: neighbours along the face's two tangent axes.
            const s1 = corner[face.t1] ? 1 : -1;
            const s2 = corner[face.t2] ? 1 : -1;
            const o = [0, 0, 0];
            o[face.t1] = s1;
            const n1x = x + nx + o[0];
            const n1y = y + ny + o[1];
            const n1z = z + nz + o[2];
            o[face.t1] = 0;
            o[face.t2] = s2;
            const n2x = x + nx + o[0];
            const n2y = y + ny + o[1];
            const n2z = z + nz + o[2];
            o[face.t1] = s1;
            const side1 = solidAt(world, n1x, n1y, n1z) ? 1 : 0;
            const side2 = solidAt(world, n2x, n2y, n2z) ? 1 : 0;
            const diag = solidAt(world, x + nx + o[0], y + ny + o[1], z + nz + o[2]) ? 1 : 0;
            const occ = side1 && side2 ? 3 : side1 + side2 + diag;
            const ao = 1 - occ * 0.15;

            verts.push(
              x + corner[0], y + corner[1], z + corner[2],
              u0 + (u1 - u0) * uv[0], v0 + (v1 - v0) * uv[1],
              face.shade * ao,
            );
          }
        }
      }
    }
  }
  return new Float32Array(verts);
}
