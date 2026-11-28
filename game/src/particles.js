// Blocky debris: chips fly when a block is mined or placed, and rim blocks tumble into the void
// when they crumble. Purely visual; the renderer draws them as camera-facing squares.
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
