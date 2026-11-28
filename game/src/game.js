// The rules of Crumble Isles. Mine and build in the voxel world, but the isle's rim crumbles into
// the void every few seconds; Keystones brace it, Heartwood trees bind it, and every block you
// take weakens it. Lose by falling or by integrity reaching zero; survive five days to win.
import { CRUMBLE, DAY_SECONDS, INTEGRITY, MINE_COOLDOWN, PLACE_COOLDOWN, SCORE, WIN_DAY } from './config.js';
import {
  AIR, CANOPY, GLIMMER, HEARTWOOD, HOTBAR, KEYSTONE, OCHRE, SEEDLING, SOD, blockDef, isTargetable,
} from './blocks.js';
import { createWorld } from './world.js';
import { blockIntersectsPlayer, createPlayer, raycastBlock, updatePlayer } from './player.js';
import { createParticles, spawnBurst, spawnFall, updateParticles } from './particles.js';
import { mulberry32 } from './random.js';

const BEST_KEY = 'crumble-isles-best';

const START_INVENTORY = {
  [SOD]: 14,
  [2]: 24,
  [3]: 18,
  [10]: 10,
  [4]: 4,
  [5]: 4,
  [8]: 3,
  [7]: 2,
  [9]: 3,
};

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Storage can be off; the best then lasts this visit only.
  }
}

export function createGame(seed) {
  let world = createWorld(seed);
  let player = createPlayer(world);
  const rng = mulberry32(seed ^ 0x51ed270b);
  const particles = createParticles();
  const trees = [];
  const groves = [];
  const grace = new Map();
  const rimBuffer = [];
  const key = (x, y, z) => `${x},${y},${z}`;

  const state = {
    mode: 'title',
    seed,
    time: 0,
    day: 1,
    dayClock: 0,
    integrity: INTEGRITY.start,
    mined: 0,
    placed: 0,
    treesGrown: 0,
    keystonesPlaced: 0,
    inventory: {},
    slot: 0,
    message: 'The isle is holding. For now.',
    messageTime: 4,
    cause: '',
    best: readBest(),
    shake: 0,
    sounds: [],
  };

  function resetInventory() {
    state.inventory = {};
    for (const [id, n] of Object.entries(START_INVENTORY)) state.inventory[id] = n;
  }
  resetInventory();

  const game = {
    get world() { return world; },
    get player() { return player; },
    state,
    particles,
    trees,
    target: null,
    onEdit: null,
    onWorld: null,
  };

  function sound(name) {
    state.sounds.push(name);
  }

  function say(text, seconds = 3.2) {
    state.message = text;
    state.messageTime = seconds;
  }

  function addIntegrity(delta) {
    state.integrity = Math.max(0, Math.min(INTEGRITY.max, state.integrity + delta));
  }

  function score() {
    return state.mined * SCORE.perMine
      + state.placed * SCORE.perPlace
      + (state.day - 1) * SCORE.perDay
      + state.treesGrown * SCORE.perTree
      + state.keystonesPlaced * SCORE.perKeystone;
  }

  function edit(x, y, z, id) {
    const changed = world.set(x, y, z, id);
    if (changed && game.onEdit) game.onEdit(x, y, z);
    return changed;
  }

  game.reset = function reset(nextSeed) {
    const useSeed = Number.isInteger(nextSeed) ? nextSeed : state.seed;
    world = createWorld(useSeed);
    player = createPlayer(world);
    player.yaw = 0.75;
    player.pitch = -0.1;
    state.seed = useSeed;
    state.mode = 'play';
    state.time = 0;
    state.day = 1;
    state.dayClock = 0;
    state.integrity = INTEGRITY.start;
    state.mined = 0;
    state.placed = 0;
    state.treesGrown = 0;
    state.keystonesPlaced = 0;
    state.slot = 0;
    state.cause = '';
    state.shake = 0;
    state.crumbleClock = 0;
    state.mineCooldown = 0;
    state.placeCooldown = 0;
    state.message = 'The rim is already thinning. Mine inward, build outward.';
    state.messageTime = 4.5;
    particles.length = 0;
    trees.length = 0;
    groves.length = 0;
    grace.clear();
    resetInventory();
    if (game.onWorld) game.onWorld(world);
    game.target = null;
  };

  function start() {
    state.mode = 'play';
    sound('start');
  }
  game.start = start;

  function mineBlock(x, y, z) {
    const id = world.get(x, y, z);
    const def = blockDef(id);
    if (!def || !def.targetable) return false;
    edit(x, y, z, AIR);
    state.mined += 1;
    addIntegrity(-INTEGRITY.mine);
    if (def.give !== AIR) state.inventory[def.give] = (state.inventory[def.give] ?? 0) + 1;
    spawnBurst(particles, x, y, z, id, 7);
    sound(id === GLIMMER ? 'glimmer' : 'mine');
    if (id === OCHRE) say('An Ochre seam splits open: Glimmer!', 2.4);
    if (id === KEYSTONE) say('A Keystone recovered. It will brace the rim.', 2.6);
    return true;
  }
  game.mineBlock = mineBlock;

  function placeAt(x, y, z, id, options = {}) {
    if (world.get(x, y, z) !== AIR) return false;
    const def = blockDef(id);
    if (!def) return false;
    if (!options.free && (state.inventory[id] ?? 0) <= 0) return false;
    if (!options.throughPlayer && blockIntersectsPlayer(player, x, y, z)) return false;
    if (id === SEEDLING && !world.isSolidAt(x, y - 1, z)) {
      say('Seedlings need soil under them.', 2.2);
      return false;
    }
    edit(x, y, z, id);
    if (!options.free) state.inventory[id] -= 1;
    state.placed += 1;
    addIntegrity(INTEGRITY.place);
    grace.set(key(x, y, z), state.time + CRUMBLE.graceSeconds);
    spawnBurst(particles, x, y, z, id, 4, 1.4);

    if (id === KEYSTONE) {
      state.keystonesPlaced += 1;
      say('Keystone set. The rim around it slows.', 3);
      sound('keystone');
    } else if (id === SEEDLING) {
      trees.push({ x, y, z, timer: 6.5 + rng() * 2.5, stage: 0, height: 4 + Math.floor(rng() * 3) });
      say('A seedling takes root. Give it a moment.', 3);
      sound('seed');
    } else {
      sound('place');
    }
    return true;
  }
  game.placeAt = placeAt;

  function growTrees(dt) {
    for (let i = trees.length - 1; i >= 0; i -= 1) {
      const tree = trees[i];
      tree.timer -= dt;
      if (tree.timer > 0) continue;
      if (tree.stage === 0) {
        if (world.get(tree.x, tree.y, tree.z) === SEEDLING) edit(tree.x, tree.y, tree.z, AIR);
        for (let h = 0; h < tree.height; h += 1) edit(tree.x, tree.y + h, tree.z, HEARTWOOD);
        tree.stage = 1;
        tree.timer = 0.85;
        addIntegrity(2);
        sound('grow');
        spawnBurst(particles, tree.x, tree.y + 1, tree.z, HEARTWOOD, 10, 2.6);
      } else if (tree.stage === 1) {
        const top = tree.y + tree.height - 1;
        for (let oy = -1; oy <= 2; oy += 1) {
          for (let ox = -2; ox <= 2; ox += 1) {
            for (let oz = -2; oz <= 2; oz += 1) {
              const dist = Math.hypot(ox, oy * 1.3, oz);
              if (dist > 2.5 || (ox === 0 && oz === 0 && oy <= 0)) continue;
              if (rng() < 0.16) continue;
              if (world.get(tree.x + ox, top + oy, tree.z + oz) === AIR) {
                edit(tree.x + ox, top + oy, tree.z + oz, CANOPY);
              }
            }
          }
        }
        state.treesGrown += 1;
        groves.push({ x: tree.x, y: tree.y, z: tree.z });
        addIntegrity(INTEGRITY.tree);
        say(`Heartwood grown (+${INTEGRITY.tree} integrity). Its roots slow the rim.`, 3.6);
        spawnBurst(particles, tree.x, top, tree.z, CANOPY, 16, 3);
        sound('tree');
        trees.splice(i, 1);
      }
    }
  }

  function keystonePositions() {
    const list = [];
    for (let y = 0; y < world.H; y += 1) {
      for (let z = 0; z < world.D; z += 1) {
        for (let x = 0; x < world.W; x += 1) {
          if (world.get(x, y, z) === KEYSTONE) list.push([x + 0.5, y + 0.5, z + 0.5]);
        }
      }
    }
    return list;
  }

  function crumblePulse() {
    const rim = world.rimBlocks(rimBuffer);
    const total = rim.length / 3;
    if (total === 0) return;
    const braces = keystonePositions();
    const wanted = Math.min(CRUMBLE.pulseMax, CRUMBLE.pulseBase + Math.floor((state.day - 1) * CRUMBLE.pulsePerDay));
    let removed = 0;

    // One pick per crumbling block: a braced pick is a real save, never retried, so the number of
    // blocks the isle loses in a pulse falls as braces and roots cover more of the rim.
    for (let pick = 0; pick < wanted; pick += 1) {
      const pickIndex = Math.floor(rng() * total) * 3;
      const x = rim[pickIndex];
      const y = rim[pickIndex + 1];
      const z = rim[pickIndex + 2];
      if (world.get(x, y, z) === AIR) continue;

      const until = grace.get(key(x, y, z));
      if (until !== undefined) {
        if (until > state.time) continue;
        grace.delete(key(x, y, z));
      }

      let braced = false;
      for (const b of braces) {
        if (Math.hypot(x + 0.5 - b[0], y + 0.5 - b[1], z + 0.5 - b[2]) <= CRUMBLE.keystoneRadius) {
          braced = true;
          break;
        }
      }
      if (braced && rng() < CRUMBLE.braceSlow) continue;


      let rooted = false;
      for (const grove of groves) {
        if (Math.hypot(x - grove.x, y - grove.y, z - grove.z) < CRUMBLE.treeRadius) { rooted = true; break; }
      }
      if (!rooted) {
        for (const tree of trees) {
          if (Math.hypot(x - tree.x, y - tree.y, z - tree.z) < CRUMBLE.treeRadius) { rooted = true; break; }
        }
      }
      if (rooted && rng() < CRUMBLE.treeSlow) continue;

      const id = world.get(x, y, z);
      edit(x, y, z, AIR);
      addIntegrity(-INTEGRITY.decay);
      spawnFall(particles, x, y, z, id);
      removed += 1;
    }

    if (removed > 0) {
      state.shake = Math.min(0.28, state.shake + 0.05 + removed * 0.02);
      sound('crumble');
    }
  }

  function lose(cause) {
    if (state.mode !== 'play') return;
    state.mode = 'lost';
    state.cause = cause;
    sound('lose');
    if (score() > state.best) {
      state.best = score();
      saveBest(state.best);
    }
  }

  function win() {
    state.mode = 'won';
    state.cause = '';
    sound('win');
    if (score() > state.best) {
      state.best = score();
      saveBest(state.best);
    }
  }

  game.update = function update(dt, input) {
    if (state.mode !== 'play') {
      updateParticles(particles, dt);
      return;
    }
    state.time += dt;
    state.messageTime = Math.max(0, state.messageTime - dt);
    state.shake = Math.max(0, state.shake - dt * 1.6);

    // Sky clock and days.
    state.dayClock += dt;
    if (state.dayClock >= DAY_SECONDS) {
      state.dayClock -= DAY_SECONDS;
      state.day += 1;
      addIntegrity(INTEGRITY.day);
      say(`Day ${state.day}. The isle held through the night (+${INTEGRITY.day} integrity).`, 4);
      sound('day');
      if (state.day >= WIN_DAY) {
        win();
        return;
      }
    }

    updatePlayer(player, dt, input, world);
    player.yaw += input.look.dx;
    player.pitch = Math.max(-1.52, Math.min(1.52, player.pitch + input.look.dy));
    if (player.jumped) {
      sound('jump');
      player.jumped = false;
    }
    if (player.pos[1] < -12) {
      lose('You stepped off the isle and the void took you.');
      return;
    }

    growTrees(dt);
    game.target = raycastBlock(world, player);

    if (input.mine && (state.mineCooldown ?? 0) <= 0 && game.target) {
      if (mineBlock(game.target.x, game.target.y, game.target.z)) {
        state.mineCooldown = MINE_COOLDOWN;
      }
    }
    if (input.place && (state.placeCooldown ?? 0) <= 0 && game.target) {
      const id = HOTBAR[state.slot];
      const t = game.target;
      if (placeAt(t.x + t.nx, t.y + t.ny, t.z + t.nz, id)) {
        state.placeCooldown = PLACE_COOLDOWN;
      }
    }
    state.mineCooldown = Math.max(0, (state.mineCooldown ?? 0) - dt);
    state.placeCooldown = Math.max(0, (state.placeCooldown ?? 0) - dt);

    state.crumbleClock = (state.crumbleClock ?? 0) + dt;
    while (state.crumbleClock >= CRUMBLE.every) {
      state.crumbleClock -= CRUMBLE.every;
      crumblePulse();
      if (state.integrity <= 0) {
        lose('Island integrity reached zero. The last of it fell away.');
        return;
      }
    }

    updateParticles(particles, dt);
    state.score = score();
  };

  game.score = score;
  game.addIntegrity = addIntegrity;
  game.lose = lose;
  game.win = win;
  game.mineBlock = mineBlock;
  game.placeAt = placeAt;

  return game;
}
