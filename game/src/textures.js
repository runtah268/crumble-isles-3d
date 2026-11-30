// R3: Relics and the Heart reuse the existing Glimmer tile, so the atlas is still exactly the same
// fourteen painted tiles and R3 adds no art file.
// R2: the game's only art asset is painted here, pixel by pixel, into one RGBA atlas: own palette,
// own patterns, no image files and no network request. Tiles ship padded so mipmaps do not bleed.
// The crafted blocks add no tile: the Sky Anchor wears the Keystone face and the Jump-Pad the
// Glimmer face, so the atlas stays exactly the fourteen tiles painted below and is built only once,
// at boot.
import { mulberry32 } from './random.js';
import { TILES } from './blocks.js';

export const ATLAS_SIZE = 256;
export const CELL = 64; // 4 x 4 cells
const PAD = 8;
const ART = 32; // the painted 32 x 32 face inside each padded cell
const COLS = 4;

const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

function paint(name, seed) {
  const rng = mulberry32(seed);
  const px = new Uint8ClampedArray(ART * ART * 4);
  const set = (x, y, c, a = 255) => {
    if (x < 0 || y < 0 || x >= ART || y >= ART) return;
    const i = (y * ART + x) * 4;
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
    px[i + 3] = a;
  };
  const jitter = (c, amount) => c.map((v) => Math.max(0, Math.min(255, v + (rng() - 0.5) * amount)));

  if (name === 'sodTop') {
    const base = rgb(0x4f9448);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) {
      const fleck = rng() < 0.07 ? 16 : rng() < 0.06 ? -16 : 0;
      set(x, y, jitter(base, 18 + fleck));
    }
    for (let i = 0; i < 2; i += 1) {
      const x = 5 + Math.floor(rng() * 22);
      const y = 5 + Math.floor(rng() * 22);
      set(x, y, rgb(0xd9d18a));
      set(x, y + 1, rgb(0x7fb85a));
    }
  } else if (name === 'sodSide') {
    const grass = rgb(0x4f9448);
    const soil = rgb(0x6d4a2f);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) {
      const fringe = 7 + Math.floor(2 * Math.sin(x * 0.9) + 2);
      set(x, y, jitter(y < fringe ? grass : soil, 24));
    }
    for (let i = 0; i < 16; i += 1) set(Math.floor(rng() * ART), 6 + Math.floor(rng() * 3), rgb(0x4b8a3f));
  } else if (name === 'loam') {
    const base = rgb(0x6d4a2f);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) {
      const pebble = rng() < 0.05 ? -26 : 0;
      set(x, y, jitter(base, 22 + pebble));
    }
    for (let i = 0; i < 10; i += 1) set(Math.floor(rng() * ART), Math.floor(rng() * ART), rgb(0x8c6644));
  } else if (name === 'basalt') {
    const base = rgb(0x565b68);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) {
      set(x, y, jitter(base, 18));
    }
    for (let i = 0; i < 4; i += 1) {
      let x = Math.floor(rng() * ART);
      let y = Math.floor(rng() * ART);
      for (let s = 0; s < 9; s += 1) {
        set(x, y, rgb(0x3c404b));
        x += rng() < 0.5 ? 1 : 0;
        y += 1;
      }
    }
  } else if (name === 'heartSide') {
    const bark = rgb(0x7a5231);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) {
      const stripe = Math.sin(x * 1.7) > 0.45 ? -16 : 0;
      set(x, y, jitter(bark, 16 + stripe));
    }
    for (let i = 0; i < 4; i += 1) {
      const x = 4 + Math.floor(rng() * 24);
      for (let y = 0; y < ART; y += 1) set(x, y, rgb(0x5a3a22));
    }
  } else if (name === 'heartTop') {
    const base = rgb(0x9a6a3c);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) {
      const d = Math.hypot(x - 15.5, y - 15.5);
      const ring = Math.floor(d * 0.85) % 3 === 0 ? -20 : 0;
      set(x, y, jitter(base, 12 + ring));
    }
  } else if (name === 'canopy') {
    const base = rgb(0x2f6b45);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) {
      const leaf = (Math.floor(x / 5) + Math.floor(y / 5)) % 2 === 0 ? 10 : -10;
      set(x, y, jitter(base, 30 + leaf));
    }
    for (let i = 0; i < 5; i += 1) set(Math.floor(rng() * ART), Math.floor(rng() * ART), rgb(0x63a35a));
  } else if (name === 'ochre') {
    const base = rgb(0x565b68);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) set(x, y, jitter(base, 18));
    for (let i = 0; i < 18; i += 1) {
      const x = 4 + Math.floor(rng() * 24);
      const y = 4 + Math.floor(rng() * 24);
      set(x, y, rgb(0xe0a03a));
      set(x + 1, y, rgb(0xb87a28));
      set(x, y + 1, rgb(0xb87a28));
    }
  } else if (name === 'glimmer') {
    // R4: warm gold instead of teal-dark, so the isle's rich belly reads at a glance.
    const base = rgb(0x6b4a1f);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) set(x, y, jitter(base, 22));
    for (let i = 0; i < 5; i += 1) {
      const cx = 5 + Math.floor(rng() * 22);
      const cy = 5 + Math.floor(rng() * 22);
      const len = 4 + Math.floor(rng() * 4);
      for (let s = 0; s < len; s += 1) {
        set(cx + s, cy + s, rgb(0xffd27a));
        set(cx + s + 1, cy + s, rgb(0xd8a445));
      }
    }
  } else if (name === 'keystone') {
    const base = rgb(0xcbb27a);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) {
      const edge = x < 2 || y < 2 || x > 29 || y > 29 ? -28 : 0;
      set(x, y, jitter(base, 14 + edge));
    }
    for (let i = 0; i < 9; i += 1) set(9 + i, 9 + i, rgb(0x8a6a2c));
    for (let i = 0; i < 9; i += 1) set(22 - i, 9 + i, rgb(0x8a6a2c));
    for (let i = 0; i < 6; i += 1) set(15, 20 + i, rgb(0x8a6a2c));
  } else if (name === 'seedling') {
    const soil = rgb(0x6d4a2f);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) set(x, y, jitter(soil, 20));
    for (let i = 0; i < 9; i += 1) set(15, 15 + i, rgb(0x74b84e));
    set(13, 14, rgb(0x8fd465));
    set(17, 12, rgb(0x8fd465));
    set(12, 18, rgb(0x8fd465));
    set(19, 17, rgb(0x8fd465));
  } else if (name === 'plank') {
    const base = rgb(0xa97a48);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) {
      const seam = y % 8 === 0 ? -34 : 0;
      set(x, y, jitter(base, 14 + seam));
    }
    for (let i = 0; i < 8; i += 4) {
      for (let y = 0; y < ART; y += 1) set(10 + i * 3, y, rgb(0x7d5732));
    }
  } else if (name === 'cloud') {
    const base = rgb(0xf5f1f4);
    for (let y = 0; y < ART; y += 1) for (let x = 0; x < ART; x += 1) {
      const shade = (x + y) % 16 < 7 ? -8 : 0;
      set(x, y, jitter(base, 8 + shade));
    }
  }
  return px;
}

/** Build the atlas RGBA bytes and the UV rects for every named tile. */
export function makeAtlas() {
  const size = ATLAS_SIZE;
  const data = new Uint8Array(size * size * 4);
  const uv = {};
  const byIndex = [];
  TILES.forEach((name, index) => {
    const art = paint(name, 9001 + index * 7717);
    const col = index % COLS;
    const row = Math.floor(index / COLS);
    const ox = col * CELL + PAD;
    const oy = row * CELL + PAD;
    // Paint the tile and extend its edge pixels into the padding so mip levels stay in-cell.
    for (let py = -PAD; py < ART + PAD; py += 1) {
      for (let pxx = -PAD; pxx < ART + PAD; pxx += 1) {
        const sx = pxx < 0 ? 0 : pxx >= ART ? ART - 1 : pxx;
        const sy = py < 0 ? 0 : py >= ART ? ART - 1 : py;
        const s = (sy * ART + sx) * 4;
        const o = ((oy + py) * size + (ox + pxx)) * 4;
        data[o] = art[s];
        data[o + 1] = art[s + 1];
        data[o + 2] = art[s + 2];
        data[o + 3] = art[s + 3];
      }
    }
    const rect = [
      (ox + 0.02) / size,
      (oy + 0.02) / size,
      (ox + ART - 0.02) / size,
      (oy + ART - 0.02) / size,
    ];
    uv[name] = rect;
    byIndex[index] = rect;
  });
  return { data, size, uv, byIndex };
}
