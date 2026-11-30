// R2: blocky debris (chips when a block is mined or placed, rim blocks tumbling into the void)
// plus the ember burst a Night Mite leaves when the pick finds it, with a Brute's burst larger and
// redder. Purely visual — particle positions never feed back into the rules.
import { BLOCKS } from './blocks.js';

export function createParticles() {
  return [];
}

export function spawnBurst(particles, x, y, z, id, count, upward = 2.2) {
  const color = (BLOCKS[id] && BLOCKS[id].color) || [0.8, 0.8, 0.8];
  for (let i = 0; i < count; i += 1) {
    particles.push({
      x: x + 0.5 + (Math.random() - 0.5) * 0.6,
      y: y + 0.5 + (Math.random() - 0.5) * 0.6,
      z: z + 0.5 + (Math.random() - 0.5) * 0.6,
      vx: (Math.random() - 0.5) * 3.4,
      vy: Math.random() * upward + 0.8,
      vz: (Math.random() - 0.5) * 3.4,
      life: 0.45 + Math.random() * 0.35,
      size: 0.07 + Math.random() * 0.07,
      color,
    });
  }
}

/** R2: a hot ember burst for a Mite (or Brute) going down; it never touches the block atlas. */
export function spawnMiteBurst(particles, x, y, z, brute = false) {
  const count = brute ? 16 : 9;
  for (let i = 0; i < count; i += 1) {
    particles.push({
      x: x + (Math.random() - 0.5) * 0.5,
      y: y + (Math.random() - 0.5) * 0.4,
      z: z + (Math.random() - 0.5) * 0.5,
      vx: (Math.random() - 0.5) * 4.2,
      vy: Math.random() * 2.8 + 1.2,
      vz: (Math.random() - 0.5) * 4.2,
      life: 0.4 + Math.random() * 0.35,
      size: 0.06 + Math.random() * 0.08,
      color: i % 3 === 0 ? [1, 0.93, 0.62] : brute ? [0.95, 0.26, 0.16] : [1, 0.55, 0.2],
    });
  }
}

/**
 * R4: one short-lived jagged lightning column, ported from the staged storm scene so gameplay and the
 * screenshot share their geometry. `steps` quads run from topY + 19.5 down to about topY + 1.2.
 */
export function spawnBolt(particles, x, z, topY, { steps = 36, life = 0.3, size = 0.09 } = {}) {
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
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    particles.push({
      x: x + jag(t) + (Math.random() - 0.5) * 0.06,
      y: topY + 19.5 - t * 18.3,
      z: z + jag(t * 0.83 + 0.07) * 0.7 + (Math.random() - 0.5) * 0.06,
      vx: 0,
      vy: 0,
      vz: 0,
      life,
      size: size + (i % 3) * 0.012,
      color: i % 4 === 0 ? [0.8, 0.9, 1] : [1, 0.98, 0.9],
    });
  }
}

/** R3: a single rain streak for the day-three storm front. Purely visual, like every particle. */
export function spawnRain(particles, x, y, z) {
  particles.push({
    x,
    y,
    z,
    vx: (Math.random() - 0.5) * 0.8,
    vy: -9,
    vz: (Math.random() - 0.5) * 0.8,
    life: 1.1,
    size: 0.05,
    color: [0.62, 0.7, 0.85],
  });
}

export function spawnFall(particles, x, y, z, id) {
  const color = (BLOCKS[id] && BLOCKS[id].color) || [0.8, 0.8, 0.8];
  particles.push({
    x: x + 0.5,
    y: y + 0.5,
    z: z + 0.5,
    vx: (Math.random() - 0.5) * 0.4,
    vy: -0.6,
    vz: (Math.random() - 0.5) * 0.4,
    life: 3.2,
    size: 0.24,
    color,
    fall: true,
  });
}

export function updateParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.vy -= 17 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.life -= dt;
    if (p.life <= 0 || p.y < -14) particles.splice(i, 1);
  }
}
