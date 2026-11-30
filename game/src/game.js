// R2: the rules of Crumble Isles. Mine and build in the voxel world, but the isle's rim crumbles
// into the void every few seconds; Keystones brace it, Heartwood trees bind it, and every block you
// take weakens it. After dusk the Night Mites climb the surface and bite the isle. Lose by falling
// or by integrity reaching zero; survive five days to win. R2's sky-shards are scored through a
// per-run Set, so a shard already reached can never be counted twice.
import {
  CRAFT, CRUMBLE, DAY_SECONDS, FLIP, GOALS, HEART as HEART_RULES, INTEGRITY, ISLAND_RADIUS,
  JUMP_PAD_LAUNCH, MINE_COOLDOWN, MITE, NIGHT, PLACE_COOLDOWN, PLAYER, REACH, SCORE, STORM,
  SWARM_DAYS, WIN_DAY,
} from './config.js';
import {
  AIR, CANOPY, GLIMMER, HEART, HEARTWOOD, HOTBAR, JUMP_PAD, KEYSTONE, OCHRE, RELIC, SEEDLING,
  SKY_ANCHOR, SOD, blockDef, isTargetable,
} from './blocks.js';
import { createWorld } from './world.js';
import { aimAt, blockIntersectsPlayer, createPlayer, raycastBlock, updatePlayer } from './player.js';
import {
  createParticles, spawnBolt, spawnBurst, spawnFall, spawnMiteBurst, spawnRain, updateParticles,
} from './particles.js';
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
  const shardsFound = new Set();
  // R3: one compass call-out per buried relic, so the hint never repeats.
  const hintedRelics = new Set();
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
    skyAnchorsPlaced: 0,
    mitesKilled: 0,
    brutesKilled: 0,
    swarmSurvived: 0,
    padCooldown: 0,
    shardsFound: 0,
    // R3: the flip state. flipOrigin remembers the top-side footing to return to.
    flipped: false,
    flipOrigin: null,
    flipCooldown: 0,
    bellySeen: false,
    bellyMined: 0,
    // R4: one-time contextual prompts so the loop is taught when it is needed, not in one long toast.
    promptedFlip: false,
    promptedHeart: false,
    // R3: buried relics, and the Heart that drinks Glimmer to heal and shield the isle.
    relicsFound: 0,
    heartFed: 0,
    heartShield: 0,
    heartHinted: false,
    heartPulseT: 0,
    shieldAbsorbed: 0,
    stormBraced: 0,
    // R3: the day-three storm front.
    storm: 0,
    stormOn: false,
    stormTimer: 0,
    stormStrikes: 0,
    stormBraceToast: false,
    stormWarned: false,
    stormsSurvived: 0,
    inventory: {},
    slot: 0,
    message: 'The isle is holding. For now.',
    messageTime: 4,
    cause: '',
    best: readBest(),
    shake: 0,
    sounds: [],
    // R2: night clock, the Mites that walk it, and whether tonight is a swarm.
    night: 0,
    nightOn: false,
    swarm: 0,
    swarmNight: false,
    mites: [],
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
    /** R2: the live Night Mites, drawn by the renderer and read by the playtest. */
    get mites() { return state.mites; },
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

  /** R4: how many of the five Isle Goals the run has completed. Reads existing counters only. */
  function goalsDone() {
    let done = 0;
    for (const goal of GOALS) if ((state[goal.stat] ?? 0) >= goal.target) done += 1;
    return done;
  }

  function score() {
    return state.mined * SCORE.perMine
      + state.placed * SCORE.perPlace
      + (state.day - 1) * SCORE.perDay
      + state.treesGrown * SCORE.perTree
      + state.keystonesPlaced * SCORE.perKeystone
      + state.skyAnchorsPlaced * SCORE.perSkyAnchor
      + state.mitesKilled * SCORE.perMite
      + state.brutesKilled * SCORE.perBrute
      + state.swarmSurvived * SCORE.perSwarmNight
      + state.relicsFound * SCORE.perRelic
      + state.heartFed * SCORE.perHeart
      + state.stormsSurvived * SCORE.perStorm
      + goalsDone() * SCORE.perGoal;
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
    state.skyAnchorsPlaced = 0;
    state.mitesKilled = 0;
    state.brutesKilled = 0;
    state.swarmSurvived = 0;
    state.padCooldown = 0;
    state.flipped = false;
    state.flipOrigin = null;
    state.flipCooldown = 0;
    state.bellySeen = false;
    state.bellyMined = 0;
    state.promptedFlip = false;
    state.promptedHeart = false;
    state.relicsFound = 0;
    state.heartFed = 0;
    state.heartShield = 0;
    state.heartHinted = false;
    state.heartPulseT = 0;
    state.shieldAbsorbed = 0;
    state.stormBraced = 0;
    state.storm = 0;
    state.stormOn = false;
    state.stormTimer = 0;
    state.stormStrikes = 0;
    state.stormBraceToast = false;
    state.stormWarned = false;
    state.stormsSurvived = 0;
    hintedRelics.clear();
    player.flipped = false;
    state.night = 0;
    state.nightOn = false;
    state.swarm = 0;
    state.swarmNight = false;
    state.mites.length = 0;
    state.shardsFound = 0;
    shardsFound.clear();
    state.slot = 0;
    state.cause = '';
    state.shake = 0;
    state.crumbleClock = 0;
    state.mineCooldown = 0;
    state.placeCooldown = 0;
    // R4: one short opening line. The controls live on the title screen and the goal line; the
    // specifics arrive as three contextual prompts exactly when each is first useful.
    state.message = 'Hold the isle for 5 days — mine, build, flip, feed the Heart.';
    state.messageTime = 4;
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
    // R3: belly economics. Glimmer and Ochre mined while flipped pay three Glimmer in total, but
    // the isle takes double wear for every block taken from its underside.
    if (state.flipped && (id === GLIMMER || id === OCHRE)) {
      state.inventory[GLIMMER] = (state.inventory[GLIMMER] ?? 0) + 2;
      addIntegrity(-INTEGRITY.mine);
      // R4: a gold spark burst whenever belly Glimmer comes loose. Purely visual; RELIC is the
      // existing gold colour, so no new palette entry is needed.
      spawnBurst(particles, x, y, z, RELIC, 6, 1.6);
      state.bellyMined += 1;
      if (!state.bellySeen) {
        state.bellySeen = true;
        say('Belly Glimmer — triple yield, double wear.', 3.6);
      }
    }
    // R3: an Ancient Relic pays out five Glimmer in total and its own score line.
    if (id === RELIC) {
      state.inventory[GLIMMER] = (state.inventory[GLIMMER] ?? 0) + 4;
      state.relicsFound += 1;
      say(`Ancient Relic unearthed (+${SCORE.perRelic})! Five Glimmer recovered.`, 4);
      sound('glimmer');
    }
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
    } else if (id === SKY_ANCHOR) {
      // R2: the crafted anchor is the wide brace — radius 12, twice a Keystone's reach.
      state.skyAnchorsPlaced += 1;
      say(`Sky Anchor set (+${SCORE.perSkyAnchor}). The rim holds across twelve blocks.`, 3.6);
      sound('keystone');
    } else if (id === JUMP_PAD) {
      say('Jump-Pad set. Step on it to be thrown skyward.', 3.2);
      sound('glimmer');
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

  // R2 — crafting. Glimmer is the currency: Ochre drops Glimmer, and nothing drops raw Ochre, so
  // both recipes spend Glimmer. One key press, one item; a failed press says what is missing.
  function craftSkyAnchor() {
    if (state.mode !== 'play') return false;
    const have = state.inventory[GLIMMER] ?? 0;
    if (have < CRAFT.skyAnchor) {
      say(`A Sky Anchor needs ${CRAFT.skyAnchor} Glimmer — you have ${have}.`, 3);
      return false;
    }
    state.inventory[GLIMMER] = have - CRAFT.skyAnchor;
    state.inventory[SKY_ANCHOR] = (state.inventory[SKY_ANCHOR] ?? 0) + 1;
    say('Sky Anchor crafted (hotbar slot 10, scroll wheel). +80 when set.', 4);
    sound('keystone');
    return true;
  }

  function craftJumpPad() {
    if (state.mode !== 'play') return false;
    const have = state.inventory[GLIMMER] ?? 0;
    if (have < CRAFT.jumpPad) {
      say(`A Jump-Pad needs ${CRAFT.jumpPad} Glimmer — you have ${have}.`, 3);
      return false;
    }
    state.inventory[GLIMMER] = have - CRAFT.jumpPad;
    state.inventory[JUMP_PAD] = (state.inventory[JUMP_PAD] ?? 0) + 1;
    say('Jump-Pad crafted (hotbar slot 11, scroll wheel). Stand on it to launch.', 4);
    sound('glimmer');
    return true;
  }

  game.craftSkyAnchor = craftSkyAnchor;
  game.craftJumpPad = craftJumpPad;

  // R3 — the Flip. G drops the player under the isle at their own column, standing on the belly;
  // G again puts them back on the top at the spot they left from. No camera roll: the flip reads
  // through the world, with the isle hanging overhead and the belly Glimmer glowing above.
  function toggleFlip() {
    if (state.mode !== 'play' || state.flipCooldown > 0) return false;
    const fx = Math.floor(player.pos[0]);
    const fz = Math.floor(player.pos[2]);
    if (!state.flipped) {
      const top = world.topAt(fx, fz);
      if (top < 8) {
        say('No isle below to flip under — move inward.', 3);
        return false;
      }
      let low = -1;
      for (let y = 0; y <= top; y += 1) if (world.isSolidAt(fx, y, fz)) { low = y; break; }
      if (low < 0) return false;
      state.flipOrigin = { x: player.pos[0], y: player.pos[1], z: player.pos[2] };
      player.pos = [fx + 0.5, low - PLAYER.height - 0.01, fz + 0.5];
      player.vel = [0, 0, 0];
      state.flipped = true;
      state.flipCooldown = FLIP.cooldown;
      say("Flipped — the isle's belly is yours. Glimmer pays triple down here.", 4);
      sound('flip');
      return true;
    }
    const origin = state.flipOrigin;
    const top = origin ? world.topAt(Math.floor(origin.x), Math.floor(origin.z)) : -1;
    if (origin && top >= 0) player.pos = [origin.x, top + 1, origin.z];
    else player.pos = [world.spawn.x, world.spawn.y, world.spawn.z];
    player.vel = [0, 0, 0];
    state.flipped = false;
    state.flipCooldown = FLIP.cooldown;
    say('Back on top — the isle held while you were below.', 3.6);
    sound('flip');
    return true;
  }
  game.toggleFlip = toggleFlip;

  // R3 — the Heart of the Isle. Stand within three blocks and press E with five Glimmer: the Heart
  // heals the isle and banks one lightning shield (up to three). It cannot be mined, only fed.
  function feedHeart() {
    if (state.mode !== 'play') return false;
    const heart = world.heart;
    if (!heart) return false;
    const dist = Math.hypot(
      player.pos[0] - (heart.x + 0.5),
      player.pos[1] + 0.9 - (heart.y + 0.5),
      player.pos[2] - (heart.z + 0.5),
    );
    if (dist > HEART_RULES.range + 1) {
      say('Stand closer to the Heart — it is three blocks deep.', 3);
      return false;
    }
    const have = state.inventory[GLIMMER] ?? 0;
    if (have < HEART_RULES.cost) {
      say(`The Heart hungers — ${HEART_RULES.cost} Glimmer to feed.`, 3);
      return false;
    }
    state.inventory[GLIMMER] = have - HEART_RULES.cost;
    state.heartFed += 1;
    addIntegrity(HEART_RULES.integrity);
    state.heartShield = Math.min(HEART_RULES.maxShield, state.heartShield + 1);
    say(`The Heart drinks deep (+${HEART_RULES.integrity} integrity, +1 shield).`, 3.8);
    sound('heart');
    spawnBurst(particles, heart.x, heart.y, heart.z, HEART, 14, 2.6);
    return true;
  }
  game.feedHeart = feedHeart;

  /** R4: is the lowest solid cell of this column Glimmer? The flip prompt's whole test. */
  function bellyGlimmerBelow(x, z) {
    const top = world.topAt(x, z);
    if (top < 1) return false;
    for (let y = 0; y <= top; y += 1) {
      if (world.isSolidAt(x, y, z)) return world.get(x, y, z) === GLIMMER;
    }
    return false;
  }

  /** R4: three prompts, each once per game — flip when a rich belly is underfoot, feed near the
   * Heart with enough Glimmer, and the storm warning ten seconds before the front. */
  function checkPrompts() {
    if (!state.flipped && !state.promptedFlip
      && bellyGlimmerBelow(Math.floor(player.pos[0]), Math.floor(player.pos[2]))) {
      state.promptedFlip = true;
      say('Flip (G) — triple Glimmer below.', 3.6);
      sound('glimmer');
    }
    const heart = world.heart;
    if (!state.promptedHeart && heart && (state.inventory[GLIMMER] ?? 0) >= HEART_RULES.cost) {
      const dist = Math.hypot(
        player.pos[0] - (heart.x + 0.5),
        player.pos[1] + 0.9 - (heart.y + 0.5),
        player.pos[2] - (heart.z + 0.5),
      );
      if (dist <= 12) {
        state.promptedHeart = true;
        say('Feed the Heart (E) — +12 integrity, +1 shield.', 3.6);
        sound('glimmer');
      }
    }
  }

  /** R3: the nearest undug relic inside eight blocks, announced once. */
  function checkRelicHints() {
    // Never talk over a fresh call-out (dusk, a storm, a feed); the hint can wait a moment.
    if (state.messageTime > 1.5) return;
    let best = null;
    let bestDist = Infinity;
    for (const r of world.relics) {
      const id = key(r.x, r.y, r.z);
      if (hintedRelics.has(id)) continue;
      if (world.get(r.x, r.y, r.z) !== RELIC) continue;
      const dist = Math.hypot(player.pos[0] - (r.x + 0.5), player.pos[2] - (r.z + 0.5));
      if (dist > 8 || dist >= bestDist) continue;
      best = r;
      bestDist = dist;
    }
    if (!best) return;
    hintedRelics.add(key(best.x, best.y, best.z));
    say('Something glints below — dig down.', 3.4);
    sound('glimmer');
  }

  /** R3: first deep dig warns that the Heart is under the isle; then it pulses while you are near. */
  function updateHeart(dt) {
    const heart = world.heart;
    if (!heart) return;
    if (!state.heartHinted && state.messageTime <= 1.5) {
      const top = world.topAt(Math.floor(player.pos[0]), Math.floor(player.pos[2]));
      if (top >= 0 && player.pos[1] <= top - 2) {
        state.heartHinted = true;
        say('Something warm pulses below — the Heart of the isle.', 4);
      }
    }
    state.heartPulseT += dt;
    if (state.heartPulseT < 2) return;
    state.heartPulseT = 0;
    const dist = Math.hypot(
      player.pos[0] - (heart.x + 0.5),
      player.pos[1] + 0.9 - (heart.y + 0.5),
      player.pos[2] - (heart.z + 0.5),
    );
    if (dist <= 12) spawnBurst(particles, heart.x, heart.y, heart.z, HEART, 1, 1.2);
  }
  /** R2: stage a night without waiting 37 s (the screenshot scenes use this). */
  game.spawnNight = (swarm = false) => spawnNightMites(swarm);

  // R2 — Night Mites. Mites are not blocks, so mining's raycast never sees them: they get their own
  // gaze test, their own movement over the surface, and a hard per-night cap on the damage they do.
  function nightFactor() {
    const t = state.dayClock;
    if (t < NIGHT.at - NIGHT.fade) return 0;
    if (t < NIGHT.at) return (t - (NIGHT.at - NIGHT.fade)) / NIGHT.fade;
    return Math.min(1, (DAY_SECONDS - t) / NIGHT.fade);
  }

  const miteCenter = (m) => [m.x, m.y + (m.brute ? 0.85 : 0.45), m.z];

  function spawnNightMites(swarm) {
    state.mites.length = 0;
    const count = swarm
      ? MITE.swarmMin + Math.floor(rng() * (MITE.swarmMax - MITE.swarmMin + 1))
      : MITE.minCount + Math.floor(rng() * (MITE.maxCount - MITE.minCount + 1));
    const cx = world.W / 2;
    const cz = world.D / 2;
    for (let i = 0; i < count; i += 1) {
      // One in every four of a swarm is a Brute: slower, bigger, two hits, a harder bite.
      const brute = swarm && i % 4 === 0;
      for (let attempt = 0; attempt < 14; attempt += 1) {
        const angle = rng() * Math.PI * 2;
        const radius = ISLAND_RADIUS * (0.2 + rng() * 0.7);
        const x = Math.floor(cx + Math.cos(angle) * radius);
        const z = Math.floor(cz + Math.sin(angle) * radius);
        const top = world.topAt(x, z);
        if (top < 1) continue;
        state.mites.push({
          x: x + 0.5,
          y: top + 1,
          z: z + 0.5,
          hp: brute ? MITE.bruteHp : 1,
          brute,
          bites: 0,
          cooldown: 0.5 + rng() * 0.9,
          phase: rng() * Math.PI * 2,
        });
        break;
      }
    }
    say(swarm ? 'The swarm comes — hold the isle!' : 'Night falls — the Mites come out', 4.5);
    sound(swarm ? 'swarm' : 'night');
  }

  /** The mite under the crosshair, if any: nearest one whose centre is within the gaze's miss radius. */
  function aimedMite() {
    let best = null;
    for (const m of state.mites) {
      const [x, y, z] = miteCenter(m);
      const hit = aimAt(player, x, y, z);
      if (hit.along <= 0 || hit.along > REACH) continue;
      if (hit.perp > MITE.hitRadius) continue;
      if (!best || hit.along < best.along) best = { mite: m, along: hit.along };
    }
    return best ? best.mite : null;
  }

  /** One pick stroke against a Mite. Returns true when the click was spent on it. */
  function hitMite(mite) {
    const [x, y, z] = miteCenter(mite);
    mite.hp -= 1;
    spawnMiteBurst(particles, x, y, z, mite.brute);
    sound('mine');
    if (mite.hp > 0) {
      say('The Brute shrugs the hit off — strike again.', 2.2);
      return;
    }
    const at = state.mites.indexOf(mite);
    if (at >= 0) state.mites.splice(at, 1);
    if (mite.brute) {
      state.brutesKilled += 1;
      say('Brute down (+50).', 2.2);
    } else {
      state.mitesKilled += 1;
      say('Mite down (+25).', 2);
    }
    spawnMiteBurst(particles, x, y, z, mite.brute);
    sound('mite');
  }

  function updateMites(dt) {
    const px = player.pos[0];
    const pz = player.pos[2];
    for (const m of state.mites) {
      if (m.cooldown > 0) m.cooldown -= dt;
      const dx = px - m.x;
      const dz = pz - m.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.9) {
        const speed = m.brute ? MITE.bruteSpeed : MITE.speed;
        const nx = m.x + (dx / dist) * speed * dt;
        const nz = m.z + (dz / dist) * speed * dt;
        const top = world.topAt(Math.floor(nx), Math.floor(nz));
        if (top >= 0) {
          m.x = nx;
          m.z = nz;
          m.y = top + 1;
        }
      }
      // The bite is a 3D reach check: a Mite standing on a tower does not chew through the block
      // above the player's head, it has to get to them.
      const cap = m.brute ? MITE.bruteBites : MITE.bitesPerNight;
      const bodyY = player.pos[1] + 0.9;
      const vertical = bodyY - (m.y + (m.brute ? 0.9 : 0.45));
      if (Math.hypot(dist, vertical) < MITE.biteRange && m.cooldown <= 0 && m.bites < cap) {
        m.bites += 1;
        m.cooldown = MITE.biteCooldown;
        addIntegrity(-(m.brute ? MITE.bruteDamage : MITE.biteDamage));
        spawnMiteBurst(particles, m.x, m.y + 0.5, m.z, m.brute);
        state.shake = Math.min(0.3, state.shake + 0.08);
        sound('bite');
      }
    }
  }

  // R2: the sky-shards. Reaching one for the first time is worth a call-out, not a score line — the
  // Glimmer on it is the reward, and mining it is what pays.
  function checkShards() {
    for (const shard of world.shards) {
      const id = `${shard.x},${shard.y},${shard.z}`;
      if (shardsFound.has(id)) continue;
      const dx = player.pos[0] - (shard.x + 0.5);
      const dz = player.pos[2] - (shard.z + 0.5);
      if (Math.hypot(dx, dz) > 3.2) continue;
      if (Math.abs(player.pos[1] - (shard.y + 2)) > 2.5) continue;
      shardsFound.add(id);
      state.shardsFound += 1;
      say('Sky-shard reached — its Glimmer is yours. Mine it before the rim takes the isle.', 3.6);
      sound('glimmer');
    }
  }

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

  /** R2: crafted Sky Anchors brace a wide circle of their own, separate from the Keystones. */
  function skyAnchorPositions() {
    const list = [];
    for (let y = 0; y < world.H; y += 1) {
      for (let z = 0; z < world.D; z += 1) {
        for (let x = 0; x < world.W; x += 1) {
          if (world.get(x, y, z) === SKY_ANCHOR) list.push([x + 0.5, y + 0.5, z + 0.5]);
        }
      }
    }
    return list;
  }

  /** R3: the shared brace test — Keystones at radius 6, Sky Anchors at 12. Storm and crumble both use it. */
  function isBraced(x, y, z, braces, anchors) {
    for (const b of braces) {
      if (Math.hypot(x + 0.5 - b[0], y + 0.5 - b[1], z + 0.5 - b[2]) <= CRUMBLE.keystoneRadius) return true;
    }
    for (const a of anchors) {
      if (Math.hypot(x + 0.5 - a[0], y + 0.5 - a[1], z + 0.5 - a[2]) <= CRUMBLE.skyAnchorRadius) return true;
    }
    return false;
  }

  function crumblePulse() {
    const rim = world.rimBlocks(rimBuffer);
    const total = rim.length / 3;
    if (total === 0) return;
    const braces = keystonePositions();
    const anchors = skyAnchorPositions();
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

      const braced = isBraced(x, y, z, braces, anchors);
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

  // R3 — the storm front. Day 3 only, a twenty-second window: the sky darkens, rain falls, and one
  // rim block is struck every four seconds. A brace shrugs it off; a fed Heart drinks one strike.
  function stormStrike() {
    const rim = world.rimBlocks(rimBuffer);
    const total = rim.length / 3;
    if (total === 0) return;
    const pickIndex = Math.floor(rng() * total) * 3;
    const x = rim[pickIndex];
    const y = rim[pickIndex + 1];
    const z = rim[pickIndex + 2];
    if (world.get(x, y, z) === AIR) return;
    state.stormStrikes += 1;
    // R4: every strike draws its own short jagged bolt, braced, shielded or not. Visual only.
    spawnBolt(particles, x + 0.5, z + 0.5, y, { steps: 36, life: 0.3, size: 0.09 });
    const braces = keystonePositions();
    const anchors = skyAnchorPositions();
    if (isBraced(x, y, z, braces, anchors)) {
      state.stormBraced += 1;
      spawnBurst(particles, x, y, z, SKY_ANCHOR, 7, 1.8);
      if (!state.stormBraceToast) {
        state.stormBraceToast = true;
        say('A brace held the lightning.', 3);
      }
      return;
    }
    if (state.heartShield > 0) {
      state.heartShield -= 1;
      state.shieldAbsorbed += 1;
      spawnBurst(particles, x, y, z, HEART, 10, 1.6);
      say("The Heart's shield drank the lightning.", 3.4);
      sound('heart');
      return;
    }
    addIntegrity(-STORM.strikeDamage);
    spawnBurst(particles, x, y, z, SKY_ANCHOR, 20, 2.4);
    state.shake = Math.min(0.3, state.shake + 0.25);
    sound('thunder');
  }

  function updateStorm(dt) {
    // R4: one warning ten seconds before the front opens, counting the rim blocks already braced.
    if (state.day === STORM.day && state.dayClock >= STORM.start - 10
      && state.dayClock < STORM.start && !state.stormWarned) {
      state.stormWarned = true;
      const rim = world.rimBlocks(rimBuffer);
      const total = rim.length / 3;
      const braces = keystonePositions();
      const anchors = skyAnchorPositions();
      let guarded = 0;
      for (let i = 0; i < total; i += 1) {
        if (isBraced(rim[i * 3], rim[i * 3 + 1], rim[i * 3 + 2], braces, anchors)) guarded += 1;
      }
      say(`Storm in 10s — ${guarded} of ${total} rim blocks braced.`, 4.5);
    }
    const inWindow = state.day === STORM.day
      && state.dayClock >= STORM.start && state.dayClock < STORM.end;
    let storm = 0;
    if (inWindow) {
      const into = state.dayClock - STORM.start;
      const left = STORM.end - state.dayClock;
      storm = Math.max(0, Math.min(1, into / STORM.ramp, left / STORM.ramp));
    }
    state.storm = storm;
    if (inWindow) {
      if (!state.stormOn) {
        state.stormOn = true;
        state.stormStrikes = 0;
        // The front opens with its first strike, then one every four seconds: five inside the window.
        state.stormTimer = 0;
        state.stormBraceToast = false;
        say('A storm front rolls in — brace the rim!', 4.5);
        sound('thunder');
      }
      state.stormTimer -= dt;
      if (state.stormTimer <= 0 && state.stormStrikes < STORM.strikes) {
        stormStrike();
        state.stormTimer = STORM.interval;
      }
      for (let i = 0; i < 6; i += 1) {
        const angle = rng() * Math.PI * 2;
        const radius = rng() * 24;
        spawnRain(particles, 32 + Math.cos(angle) * radius, 38 + rng() * 2, 32 + Math.sin(angle) * radius);
      }
    } else if (state.stormOn) {
      state.stormOn = false;
      state.stormTimer = 0;
      if (state.integrity > 0) {
        state.stormsSurvived += 1;
        say('The storm passed. The isle held.', 4);
        sound('day');
      }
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
    state.flipCooldown = Math.max(0, state.flipCooldown - dt);
    player.flipped = state.flipped;

    // Sky clock and days.
    state.dayClock += dt;
    if (state.dayClock >= DAY_SECONDS) {
      state.dayClock -= DAY_SECONDS;
      state.day += 1;
      state.nightOn = false;
      state.mites.length = 0;
      state.night = 0;
      const heldSwarm = state.swarmNight && state.integrity > 0;
      state.swarmNight = false;
      state.swarm = 0;
      if (heldSwarm) state.swarmSurvived += 1;
      addIntegrity(INTEGRITY.day);
      // R2: the fifth day's swarm is a night too, so the run ends at the sixth dawn — five full
      // nights survived. The HUD still counts the five days that were held.
      if (state.day > WIN_DAY) {
        win();
        return;
      }
      say(heldSwarm
        ? `Dawn. You held the swarm (+${SCORE.perSwarmNight}). Day ${state.day}.`
        : `Day ${state.day}. The isle held through the night (+${INTEGRITY.day} integrity).`, 4.5);
      sound('day');
    }

    // R3: the storm front runs before dusk, over the middle of day three.
    updateStorm(dt);

    // R2: dusk. The sky darkens and the night's Mites come up onto the surface once.
    state.night = nightFactor();
    if (!state.nightOn && state.dayClock >= NIGHT.at) {
      state.nightOn = true;
      state.swarmNight = SWARM_DAYS.includes(state.day);
      state.swarm = state.swarmNight ? 1 : 0;
      spawnNightMites(state.swarmNight);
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

    // R2: a Jump-Pad under the feet throws the player skyward, once a second.
    state.padCooldown = Math.max(0, (state.padCooldown ?? 0) - dt);
    const underX = Math.floor(player.pos[0]);
    const underZ = Math.floor(player.pos[2]);
    if (world.get(underX, Math.floor(player.pos[1] - 0.08), underZ) === JUMP_PAD
      && state.padCooldown <= 0) {
      player.vel[1] = JUMP_PAD_LAUNCH.velocity;
      player.onGround = false;
      state.padCooldown = JUMP_PAD_LAUNCH.cooldown;
      spawnBurst(particles, underX, Math.floor(player.pos[1]) - 1, underZ, GLIMMER, 10, 3.4);
      sound('jump');
    }

    checkShards();
    checkRelicHints();
    checkPrompts();
    updateHeart(dt);
    growTrees(dt);
    updateMites(dt);
    if (state.integrity <= 0) {
      lose('The Mites chewed through the last of the isle.');
      return;
    }
    game.target = raycastBlock(world, player);

    if (input.mine && (state.mineCooldown ?? 0) <= 0) {
      // R2: Mites sit in front of the world, so the pick checks them before any block.
      const mite = aimedMite();
      if (mite) {
        hitMite(mite);
        state.mineCooldown = MINE_COOLDOWN;
      } else if (game.target && mineBlock(game.target.x, game.target.y, game.target.z)) {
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
  game.goalsDone = goalsDone;
  game.stormStrike = stormStrike;
  game.addIntegrity = addIntegrity;
  game.lose = lose;
  game.win = win;
  game.mineBlock = mineBlock;
  game.placeAt = placeAt;

  return game;
}
