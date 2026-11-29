// R3: the storm reuses cloudTint at a heavier level, so a storm front reads as the same clouds
// crushed dark rather than a second sky.
// R2: a thin field of blocky clouds high above the void, built once from noise. The renderer
// drifts the whole mesh sideways, so the sky changes without a per-frame rebuild, and dims it with
// cloudTint so the clouds do not glow white through a swarm night. The whole field is one mesh, so
// dimming it at dusk costs a single tint uniform and never a rebuild.
import { fbm2 } from './random.js';

/** How bright the cloud layer reads at a night level of 0 (day) to 1 (deep night). */
export function cloudTint(night) {
  const n = Math.max(0, Math.min(1, night));
  const warm = 0.3 + 0.7 * (1 - n);
  return [warm, warm, 0.32 + 0.68 * (1 - n)];
}

const CELL = 8;
const SPAN = 30; // cells across each direction
const BASE_Y = 47;
const THICK = 2;

export function buildCloudMesh(atlasUV, seed) {
  const [u0, v0, u1, v1] = atlasUV.cloud;
  const grid = [];
  const tops = [];
  for (let j = 0; j < SPAN; j += 1) {
    grid[j] = [];
    tops[j] = [];
    for (let i = 0; i < SPAN; i += 1) {
      grid[j][i] = fbm2(seed + 811, i * 0.16, j * 0.16, 3) > 0.585;
      tops[j][i] = BASE_Y + THICK + Math.floor(fbm2(seed + 412, i * 0.31, j * 0.31, 2) * 3);
    }
  }
  const filled = (i, j) => i >= 0 && j >= 0 && i < SPAN && j < SPAN && grid[j][i];
  const verts = [];
  const ox = -((SPAN * CELL) / 2);
  const oz = -((SPAN * CELL) / 2);
  const y0 = BASE_Y;
  const y1 = BASE_Y + THICK;

  const pushQuad = (quad, shade) => {
    const uvs = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
    for (const q of [0, 1, 2, 0, 2, 3]) {
      verts.push(quad[q][0], quad[q][1], quad[q][2], uvs[q][0], uvs[q][1], shade);
    }
  };

  for (let j = 0; j < SPAN; j += 1) {
    for (let i = 0; i < SPAN; i += 1) {
      if (!grid[j][i]) continue;
      const x = ox + i * CELL;
      const z = oz + j * CELL;
      const yTop = tops[j][i];
      // Top and bottom.
      pushQuad([[x, yTop, z + CELL], [x + CELL, yTop, z + CELL], [x + CELL, yTop, z], [x, yTop, z]], 0.98);
      pushQuad([[x, y0, z], [x + CELL, y0, z], [x + CELL, y0, z + CELL], [x, y0, z + CELL]], 0.6);
      // Side skirts only on exposed edges.
      if (!filled(i + 1, j)) pushQuad([[x + CELL, y0, z + CELL], [x + CELL, y0, z], [x + CELL, yTop, z], [x + CELL, yTop, z + CELL]], 0.8);
      if (!filled(i - 1, j)) pushQuad([[x, y0, z], [x, y0, z + CELL], [x, yTop, z + CELL], [x, yTop, z]], 0.7);
      if (!filled(i, j + 1)) pushQuad([[x, y0, z + CELL], [x + CELL, y0, z + CELL], [x + CELL, yTop, z + CELL], [x, yTop, z + CELL]], 0.86);
      if (!filled(i, j - 1)) pushQuad([[x + CELL, y0, z], [x, y0, z], [x, yTop, z], [x + CELL, yTop, z]], 0.72);
    }
  }
  return new Float32Array(verts);
}
