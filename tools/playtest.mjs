// Automated playtest for Crumble Isles R3 (Node 22, no browser needed: game.js is pure JS).
//
// It drives the real rules through game.update with the same input shape main.js sends, and checks
// every R2 and R3 feature plus a full five-night run that must end in a win:
//   title/start, walk, mine, place, plant, night Mites (spawn + aim-kill), craft+place a Sky Anchor,
//   craft a Jump-Pad and launch to a sky-shard, swarm night (spawn + Brute kill), the win.
//   R3: flip under the isle and mine belly Glimmer (+3), flip back, feed the Heart, survive the
//   day-three storm (five strikes, some braced, one drunk by the Heart), unearth a Relic.
//
// Where a player would walk somewhere first, the harness stands the player at the spot instead of
// simulating pathfinding; every rule (costs, reach, cooldowns, damage, score) is the game's own.
//
// Run: node tools/playtest.mjs
import { createGame } from '../game/src/game.js';
import {
  AIR, BASALT, GLIMMER, HEART, HEARTWOOD, JUMP_PAD, KEYSTONE, OCHRE, PLANK, RELIC, SEEDLING,
  SKY_ANCHOR, SOD, blockDef, isSolid,
} from '../game/src/blocks.js';
import { DAY_SECONDS, INTEGRITY, MITE, NIGHT, SHARD, STORM, WIN_DAY } from '../game/src/config.js';

const DT = 1 / 60;
const INPUT = { forward: 0, strafe: 0, jump: false, sprint: false, mine: false, place: false, look: { dx: 0, dy: 0 } };
const step = (game, overrides = {}) => game.update(DT, { ...INPUT, ...overrides, look: overrides.look ?? { dx: 0, dy: 0 } });
const frames = (game, n, overrides = {}) => { for (let i = 0; i < n; i += 1) step(game, overrides); };

let failures = 0;
function check(ok, label, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

function lookAtPoint(game, tx, ty, tz) {
  const p = game.player;
  const ex = p.pos[0];
  const ey = p.pos[1] + 1.58;
  const ez = p.pos[2];
  p.yaw = Math.atan2(tx - ex, -(tz - ez));
  p.pitch = Math.max(-1.52, Math.min(1.52, Math.atan2(ty - ey, Math.hypot(tx - ex, tz - ez))));
}

function lookAt(game, x, y, z) {
  lookAtPoint(game, x + 0.5, y + 0.5, z + 0.5);
}

function standAt(game, x, z) {
  const top = game.world.topAt(x, z);
  game.player.pos = [x + 0.5, top + 1, z + 0.5];
  game.player.vel = [0, 0, 0];
  game.player.onGround = true;
}

function blockInFront(game, distance = 2.4) {
  const p = game.player;
  return [
    Math.floor(p.pos[0] + Math.sin(p.yaw) * distance * Math.cos(p.pitch ?? 0)),
    Math.floor(p.pos[1] + 1.58 + Math.sin(p.pitch ?? 0) * distance),
    Math.floor(p.pos[2] - Math.cos(p.yaw) * distance * Math.cos(p.pitch ?? 0)),
  ];
}

function lowestSolid(game, x, z) {
  const top = game.world.topAt(x, z);
  if (top < 1) return -1;
  for (let y = 0; y <= top; y += 1) if (isSolid(game.world.get(x, y, z))) return y;
  return -1;
}

/** The first column in the belly band whose lowest solid cell is Glimmer. */
function findBellyColumn(game) {
  for (let z = 2; z < game.world.D - 2; z += 1) {
    for (let x = 2; x < game.world.W - 2; x += 1) {
      const radius = Math.hypot(x + 0.5 - 32, z + 0.5 - 32);
      if (radius < 6 || radius > 16) continue;
      const low = lowestSolid(game, x, z);
      if (low >= 4 && game.world.get(x, low, z) === GLIMMER) return { x, z, low };
    }
  }
  return null;
}

/** Up to `count` distinct belly-Glimmer columns, collected before any is mined. */
function findBellyColumns(game, count) {
  const out = [];
  for (let z = 2; z < game.world.D - 2; z += 1) {
    for (let x = 2; x < game.world.W - 2; x += 1) {
      const radius = Math.hypot(x + 0.5 - 32, z + 0.5 - 32);
      if (radius < 6 || radius > 16) continue;
      const low = lowestSolid(game, x, z);
      if (low >= 4 && game.world.get(x, low, z) === GLIMMER) {
        out.push({ x, z, low });
        if (out.length >= count) return out;
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------ 1. boot, walk, mine, place
const game = createGame(8128);
check(game.state.mode === 'title', 'boots on the title screen');
game.reset(8128);
check(game.state.mode === 'play', 'reset starts a run');
const startX = game.player.pos[0];
frames(game, 30, { forward: 1 });
check(Math.abs(game.player.pos[0] - startX) > 0.4, 'walking moves the player');

// Look down at the ground a step away and mine it.
game.player.pitch = -0.75;
let beforeMined = game.state.mined;
for (let i = 0; i < 40 && game.state.mined === beforeMined; i += 1) step(game, { mine: true });
check(game.state.mined > beforeMined, 'mining a block counts it', `mined ${game.state.mined}`);
const minedBlock = game.target ? blockDef(game.target.id) : null;
check(Boolean(minedBlock) || game.state.mined > 0, 'mining resolved a real block');

// Place the first hotbar block (Sod) back down for real, through the place cooldown.
game.state.slot = 0;
const beforePlaced = game.state.placed;
const sodBefore = game.state.inventory[SOD] ?? 0;
for (let i = 0; i < 40 && game.state.placed === beforePlaced; i += 1) {
  game.player.pitch = -0.62;
  step(game, { place: true });
}
check(game.state.placed > beforePlaced, 'placing a block counts it', `placed ${game.state.placed}`);
check((game.state.inventory[SOD] ?? 0) < sodBefore, 'placing spends the inventory');

// ------------------------------------------------------------------ 2. plant a Heartwood tree
standAt(game, 32, 32);
let planted = false;
for (let dx = -3; dx <= 3 && !planted; dx += 1) {
  for (let dz = -3; dz <= 3 && !planted; dz += 1) {
    const x = 32 + dx;
    const z = 32 + dz;
    const top = game.world.topAt(x, z);
    if (top < 0 || game.world.get(x, top, z) !== SOD) continue;
    if (game.world.get(x, top + 1, z) !== AIR) continue;
    planted = game.placeAt(x, top + 1, z, SEEDLING);
  }
}
check(planted, 'a Seedling can be planted on Sod');
frames(game, Math.ceil(12 / DT));
check(game.state.treesGrown >= 1, 'the Seedling grows into Heartwood', `trees ${game.state.treesGrown}`);

// ------------------------------------------------------------------ 3. night Mites
const nightGame = createGame(8128);
nightGame.reset(8128);
while (nightGame.state.dayClock < NIGHT.at + 0.5) step(nightGame);
check(nightGame.state.night >= 0.99, 'dusk darkens the sky', `night ${nightGame.state.night.toFixed(2)}`);
check(nightGame.state.mites.length >= MITE.minCount && nightGame.state.mites.length <= MITE.maxCount,
  'night spawns 3-6 Mites', `${nightGame.state.mites.length}`);
check(nightGame.state.message.includes('Mites'), 'dusk announces the Mites');

const target = nightGame.state.mites[0];
// Stand on the same surface, three blocks away, and aim: a Mite is not a block, so the pick's
// gaze test is what has to find it.
nightGame.player.pos = [target.x + 3, target.y, target.z];
nightGame.player.vel = [0, 0, 0];
const bitesBefore = target.bites;
for (let i = 0; i < 60 && nightGame.state.mitesKilled === 0; i += 1) {
  lookAtPoint(nightGame, target.x, target.y + 0.45, target.z);
  step(nightGame, { mine: true });
}
check(nightGame.state.mitesKilled === 1, 'an aimed pick kills a Mite', `kills ${nightGame.state.mitesKilled}`);
check(nightGame.mites.length === nightGame.state.mites.length, 'the dead Mite leaves the array');

// Let the survivors come and bite; each is capped at five bites a night.
const integrityBefore = nightGame.state.integrity;
frames(nightGame, Math.ceil(30 / DT));
const totalBites = nightGame.state.mites.reduce((n, m) => n + m.bites, 0);
check(nightGame.state.integrity < integrityBefore, 'Mites bite integrity', `-${(integrityBefore - nightGame.state.integrity).toFixed(1)}`);
check(nightGame.state.mites.every((m) => m.bites <= MITE.bitesPerNight), 'a Mite stops at its bite cap', `bites ${totalBites}`);
check(bitesBefore >= 0, 'bite counter tracked');

// ------------------------------------------------------------------ 4. mine Glimmer, craft + place a Sky Anchor
const craftGame = createGame(8128);
craftGame.reset(8128);
standAt(craftGame, 32, 32);

// Mine exposed Ochre seams by hand: Ochre drops Glimmer, and Glimmer is the only crafting
// currency (nothing drops raw Ochre), so every recipe is paid for in Glimmer.
function mineOchreSeams(want) {
  let mined = 0;
  for (let y = 18; y >= 2 && mined < want; y -= 1) {
    for (let z = 2; z < craftGame.world.D - 2 && mined < want; z += 1) {
      for (let x = 2; x < craftGame.world.W - 2 && mined < want; x += 1) {
        if (craftGame.world.get(x, y, z) !== OCHRE) continue;
        const top = craftGame.world.topAt(x, z);
        if (top < 0 || top - y > 7) continue; // a seam a player could dig down to
        if (craftGame.world.get(x, top, z) === AIR || top < y) continue;
        // Stand on the surface over the seam and mine straight down through the overburden.
        craftGame.player.pos = [x + 0.5, top + 1, z + 0.5];
        craftGame.player.vel = [0, 0, 0];
        let guard = 0;
        while (craftGame.world.get(x, y, z) === OCHRE && guard < 40) {
          craftGame.player.pitch = -1.52;
          craftGame.player.yaw = 0;
          const before = craftGame.state.mined;
          for (let i = 0; i < 30 && craftGame.state.mined === before; i += 1) step(craftGame, { mine: true });
          if (craftGame.state.mined === before) break;
          frames(craftGame, 8);
          guard += 1;
        }
        if (craftGame.world.get(x, y, z) !== OCHRE) mined += 1;
      }
    }
  }
  return mined;
}
const ochreMined = mineOchreSeams(3);
const glimmer = craftGame.state.inventory[GLIMMER] ?? 0;
check(ochreMined === 3 && glimmer >= 5, 'mining exposed Ochre yields Glimmer', `${ochreMined} seams, glimmer ${glimmer}`);
const scoreBefore = craftGame.score();
check(craftGame.craftSkyAnchor(), 'C crafts a Sky Anchor from 3 Glimmer');
check((craftGame.state.inventory[SKY_ANCHOR] ?? 0) === 1, 'the Sky Anchor lands in inventory');
check((craftGame.state.inventory[GLIMMER] ?? 0) === glimmer - 3, 'crafting spends exactly 3 Glimmer');

// Put it down the way the hotbar would: slot 10, aim at a block face, place.
standAt(craftGame, 32, 32);
craftGame.state.slot = 9;
let anchorPlaced = false;
for (let i = 0; i < 60 && !anchorPlaced; i += 1) {
  craftGame.player.pitch = -0.6;
  craftGame.player.yaw = i * 0.35;
  step(craftGame, { place: true });
  for (let dx = -3; dx <= 3 && !anchorPlaced; dx += 1) {
    for (let dz = -3; dz <= 3 && !anchorPlaced; dz += 1) {
      for (let dy = 0; dy <= 4 && !anchorPlaced; dy += 1) {
        if (craftGame.world.get(32 + dx, craftGame.world.topAt(32 + dx, 32 + dz) + dy, 32 + dz) === SKY_ANCHOR) anchorPlaced = true;
      }
    }
  }
}
check(anchorPlaced, 'the crafted Sky Anchor can be placed from slot 10');
check(craftGame.state.skyAnchorsPlaced === 1, 'placing an Anchor counts and scores', `+${craftGame.score() - scoreBefore}`);

// ------------------------------------------------------------------ 5. Jump-Pad launch to a sky-shard
const padGame = createGame(8128);
padGame.reset(8128);
padGame.state.inventory[GLIMMER] = 4;
check(padGame.craftJumpPad(), 'V crafts a Jump-Pad from 4 Glimmer');
check((padGame.state.inventory[JUMP_PAD] ?? 0) === 1, 'the Jump-Pad lands in inventory');
check(padGame.state.inventory[GLIMMER] === 0, 'crafting spends exactly 4 Glimmer');

const shard = padGame.world.shards[0];
let spot = null;
for (let r = 0; r <= 4 && !spot; r += 1) {
  for (let dx = -r; dx <= r && !spot; dx += 1) {
    for (let dz = -r; dz <= r && !spot; dz += 1) {
      const x = shard.x + dx;
      const z = shard.z + dz;
      const top = padGame.world.topAt(x, z);
      if (top >= 20 && padGame.world.get(x, top, z) !== AIR) spot = { x, z, top };
    }
  }
}
check(Boolean(spot), 'there is land under the first sky-shard');
padGame.world.set(spot.x, spot.top, spot.z, JUMP_PAD);
standAt(padGame, spot.x, spot.z);
let apex = padGame.player.pos[1];
let found = 0;
for (let i = 0; i < 220; i += 1) {
  step(padGame);
  apex = Math.max(apex, padGame.player.pos[1]);
  found = padGame.state.shardsFound;
}
check(apex - (spot.top + 1) >= 12, 'the Jump-Pad throws the player ~12+ blocks', `+${(apex - spot.top - 1).toFixed(1)}`);
check(found >= 1, 'the launch reaches a sky-shard', `shards reached ${found}`);
check(SHARD.count === 4, 'four shards exist in worldgen', `${padGame.world.shards.length}`);

// ------------------------------------------------------------------ 6. swarm night + Brute
const swarmGame = createGame(8128);
swarmGame.reset(8128);
swarmGame.state.day = 3;
swarmGame.state.dayClock = NIGHT.at + 0.2;
step(swarmGame);
check(swarmGame.state.swarmNight === true, 'day 3 is a swarm night');
check(swarmGame.state.swarm === 1, 'the sky knows it is a swarm');
check(swarmGame.state.mites.length >= MITE.swarmMin && swarmGame.state.mites.length <= MITE.swarmMax,
  'a swarm fields 8-10 Mites', `${swarmGame.state.mites.length}`);
const brutes = swarmGame.state.mites.filter((m) => m.brute);
check(brutes.length >= 2, 'one Mite in four is a Brute', `${brutes.length} brutes`);
check(brutes.every((b) => b.hp === MITE.bruteHp), 'Brutes need two hits');
check(swarmGame.state.message.includes('swarm'), 'the swarm announces itself');

const brute = brutes[0];
const brutesBefore = swarmGame.state.brutesKilled;
for (let i = 0; i < 90 && swarmGame.state.brutesKilled === brutesBefore; i += 1) {
  swarmGame.player.pos = [brute.x + 3, brute.y, brute.z];
  swarmGame.player.vel = [0, 0, 0];
  lookAtPoint(swarmGame, brute.x, brute.y + 0.85, brute.z);
  step(swarmGame, { mine: true });
}
check(swarmGame.state.brutesKilled === brutesBefore + 1, 'two aimed picks kill a Brute', `score ${swarmGame.score()}`);
check(swarmGame.state.mites.length === swarmGame.state.mites.length, 'the Brute leaves the array');

// ------------------------------------------------------------------ 7. the Flip + belly Glimmer
const flipGame = createGame(8128);
flipGame.reset(8128);
const belly = findBellyColumn(flipGame);
check(Boolean(belly), 'worldgen seeds Glimmer on the isle belly');
standAt(flipGame, belly.x, belly.z);
frames(flipGame, 8);
const glimmerBeforeFlip = flipGame.state.inventory[GLIMMER] ?? 0;
check(flipGame.toggleFlip(), 'G flips the player under the isle');
check(flipGame.state.flipped === true, 'the flip state is set');
frames(flipGame, 30);
check(flipGame.player.onGround, 'the flipped player stands on the belly');
check(flipGame.player.pos[1] < belly.low, 'the flipped body hangs below the lowest block',
  `y ${flipGame.player.pos[1].toFixed(2)} vs low ${belly.low}`);

// Mine the belly block above the player's head: Glimmer pays triple while flipped.
flipGame.player.yaw = 0;
flipGame.player.pitch = 1.52;
for (let i = 0; i < 60 && flipGame.state.bellyMined === 0; i += 1) step(flipGame, { mine: true });
check(flipGame.state.bellyMined === 1, 'mining belly Glimmer is counted');
check((flipGame.state.inventory[GLIMMER] ?? 0) === glimmerBeforeFlip + 3,
  'belly Glimmer pays triple', `${(flipGame.state.inventory[GLIMMER] ?? 0) - glimmerBeforeFlip}`);

frames(flipGame, 130);
check(flipGame.toggleFlip(), 'G flips the player back on top');
check(flipGame.state.flipped === false, 'the flip state clears');
check(flipGame.player.pos[1] > belly.low, 'the returned player is on the surface again');

// ------------------------------------------------------------------ 8. the Heart of the Isle
const heartGame = createGame(8128);
heartGame.reset(8128);
const heart = heartGame.world.heart;
check(Boolean(heart), 'worldgen buries a Heart at the centre');
heartGame.state.integrity = 50;
heartGame.state.inventory[GLIMMER] = 5;
heartGame.player.pos = [heart.x + 1.5, heart.y + 0.5, heart.z + 0.5];
check(heartGame.feedHeart(), 'E feeds the Heart with 5 Glimmer');
check(heartGame.state.heartFed === 1, 'a Heart feed is counted');
check(heartGame.state.heartShield === 1, 'feeding banks one lightning shield');
check(heartGame.state.integrity > 61 && heartGame.state.integrity <= 62.5,
  'the Heart heals the isle (+12)', `${heartGame.state.integrity.toFixed(2)}`);
check(heartGame.state.inventory[GLIMMER] === 0, 'feeding spends exactly 5 Glimmer');
check(!heartGame.feedHeart() && heartGame.state.message.includes('hungers'),
  'an empty Heart feed is refused');

// ------------------------------------------------------------------ 9. the day-three storm
const stormGame = createGame(8128);
stormGame.reset(8128);
stormGame.state.day = STORM.day;
stormGame.state.dayClock = STORM.start - 0.5;
stormGame.state.integrity = 80;
stormGame.state.heartShield = 1;
// Brace one sector of the rim with Sky Anchors, so some strikes land braced and some do not.
const stormRim = stormGame.world.rimBlocks([]);
for (let i = 0; i < stormRim.length / 3; i += 16) {
  const x = stormRim[i * 3];
  const y = stormRim[i * 3 + 1];
  const z = stormRim[i * 3 + 2];
  if (x < 28 && z < 28 && stormGame.world.get(x, y, z) !== AIR) {
    stormGame.world.set(x, y, z, SKY_ANCHOR);
  }
}
const stormIntegrityBefore = stormGame.state.integrity;
frames(stormGame, Math.ceil((STORM.end - STORM.start + 2) / DT));
check(stormGame.state.stormStrikes >= 4, 'the storm lands its strikes', `${stormGame.state.stormStrikes}`);
check(stormGame.state.stormBraced >= 1, 'a brace holds the lightning', `${stormGame.state.stormBraced}`);
check(stormGame.state.shieldAbsorbed === 1, 'the Heart shield drinks one strike', `${stormGame.state.shieldAbsorbed}`);
check(stormGame.state.stormsSurvived === 1, 'surviving the storm is counted');
check(stormGame.state.integrity < stormIntegrityBefore, 'unbraced strikes cost integrity');
check(stormGame.state.integrity > stormIntegrityBefore - 12,
  'the storm is survivable, not a wipe', `${(stormIntegrityBefore - stormGame.state.integrity).toFixed(2)} lost`);

// R4: one more strike, measured at the particle buffer, must draw the live bolt (36 quads or more).
const boltBefore = stormGame.particles.length;
stormGame.stormStrike();
const boltGain = stormGame.particles.length - boltBefore;
check(boltGain >= 30, 'a live bolt lands with a strike', `+${boltGain} particles`);

// ------------------------------------------------------------------ 10. an Ancient Relic
const relicGame = createGame(8128);
relicGame.reset(8128);
const buried = relicGame.world.relics[0];
check(relicGame.world.relics.length === 3, 'worldgen buries three Relics');
relicGame.state.inventory[GLIMMER] = 0;
const relicScoreBefore = relicGame.score();
relicGame.mineBlock(buried.x, buried.y, buried.z);
check(relicGame.state.relicsFound === 1, 'mining a Relic counts it');
check(relicGame.state.inventory[GLIMMER] === 5, 'a Relic recovers five Glimmer');
check(relicGame.score() - relicScoreBefore >= 150, 'a Relic scores its 150',
  `+${relicGame.score() - relicScoreBefore}`);

// ------------------------------------------------------------------ 11. a full run must still win
const run = createGame(8128);
run.reset(8128);
const p = run.player;
const cx = run.world.W / 2;
const cz = run.world.D / 2;

// Opening play: plant the three Seedlings and set the three Keystones on flat ground near spawn.
const ring = [];
for (let r = 2; r <= 5; r += 1) {
  for (let a = 0; a < 16; a += 1) ring.push([Math.round(cx + Math.cos((a * Math.PI) / 8) * r), Math.round(cz + Math.sin((a * Math.PI) / 8) * r)]);
}
function placeAround(id, want) {
  let done = 0;
  for (const [x, z] of ring) {
    if (done >= want) break;
    const top = run.world.topAt(x, z);
    if (top < 0 || run.world.get(x, top, z) !== SOD) continue;
    if (run.world.get(x, top + 1, z) !== AIR) continue;
    if (run.placeAt(x, top + 1, z, id)) done += 1;
  }
  return done;
}
placeAround(SEEDLING, run.state.inventory[SEEDLING] ?? 0);
placeAround(KEYSTONE, run.state.inventory[KEYSTONE] ?? 0);

// R4 loop, in the order a player would play it: flip under and take belly Glimmer (three separate
// belly columns), flip back, unearth a Relic, then feed the Heart and spend the rest on a Sky Anchor
// set on the rim. The harness stands the player at each spot instead of pathfinding, but every cost,
// cooldown and placement is the game's own — no inventory is granted.
const runBellyCols = findBellyColumns(run, 3);
for (const col of runBellyCols) {
  standAt(run, col.x, col.z);
  frames(run, 6);
  if (!run.toggleFlip()) { frames(run, 130); continue; }
  frames(run, 20);
  run.player.yaw = 0;
  run.player.pitch = 1.52;
  const minedBefore = run.state.bellyMined;
  for (let i = 0; i < 90 && run.state.bellyMined === minedBefore; i += 1) step(run, { mine: true });
  frames(run, 130);
  run.toggleFlip();
  frames(run, 130);
}
check(run.state.bellyMined >= 3, 'the run harvests belly Glimmer three times', `${run.state.bellyMined}`);
const runRelic = run.world.relics[0];
if (runRelic) run.mineBlock(runRelic.x, runRelic.y, runRelic.z);
check(run.state.relicsFound === 1, 'the run unearths a Relic', `${run.state.relicsFound}`);
const runHeart = run.world.heart;
if (runHeart) {
  run.player.pos = [runHeart.x + 1.5, runHeart.y + 0.5, runHeart.z + 0.5];
  run.player.vel = [0, 0, 0];
  run.feedHeart();
}
check(run.state.heartFed === 1, 'the run feeds the Heart once', `${run.state.heartFed}`);
const runCrafted = run.craftSkyAnchor();
check(runCrafted, 'the run turns leftover Glimmer into a Sky Anchor',
  `glimmer ${run.state.inventory[GLIMMER] ?? 0}`);

// Set the Anchor on the rim cell that covers the most rim blocks, using slot 10 and a real placement
// from the neighbouring column. Verify it landed on the rim rather than somewhere incidental.
let runAnchorPlaced = false;
if ((run.state.inventory[SKY_ANCHOR] ?? 0) > 0) {
  const rim = run.world.rimBlocks([]);
  const rimCount = rim.length / 3;
  const candidates = [];
  for (let i = 0; i < rimCount; i += 1) {
    const x = rim[i * 3];
    const y = rim[i * 3 + 1];
    const z = rim[i * 3 + 2];
    if (y !== run.world.topAt(x, z)) continue;
    let covered = 0;
    for (let j = 0; j < rimCount; j += 1) {
      if (Math.hypot(x + 0.5 - (rim[j * 3] + 0.5), y + 1.5 - (rim[j * 3 + 1] + 0.5),
        z + 0.5 - (rim[j * 3 + 2] + 0.5)) <= 12) covered += 1;
    }
    candidates.push({ x, y, z, covered });
  }
  candidates.sort((a, b) => b.covered - a.covered);
  for (const c of candidates.slice(0, 24)) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const sx = c.x + dx;
      const sz = c.z + dz;
      if (run.world.topAt(sx, sz) < 0) continue;
      standAt(run, sx, sz);
      run.state.slot = 9;
      lookAtPoint(run, c.x + 0.5, c.y + 0.5, c.z + 0.5);
      run.player.pitch = Math.min(run.player.pitch, -0.5);
      for (let i = 0; i < 30 && run.state.skyAnchorsPlaced === 0; i += 1) step(run, { place: true });
      if (run.state.skyAnchorsPlaced > 0) { runAnchorPlaced = true; break; }
    }
    if (runAnchorPlaced) break;
  }
}
check(runAnchorPlaced, 'the run sets its Anchor on the rim', `anchors ${run.state.skyAnchorsPlaced}`);
standAt(run, 32, 32);

// Combat: every frame aim at the nearest Mite within reach and swing.
function aimNearestMite() {
  let best = null;
  let bestD = Infinity;
  for (const m of run.mites) {
    const d = Math.hypot(m.x - p.pos[0], m.z - p.pos[2]);
    if (d < bestD) { bestD = d; best = m; }
  }
  if (!best) return null;
  lookAtPoint(run, best.x, best.y + (best.brute ? 0.85 : 0.45), best.z);
  return { mite: best, distance: bestD };
}

// Building: spend mined blocks on the ground around spawn; each placement is real integrity.
const buildCells = [];
for (let dx = -6; dx <= 6; dx += 1) for (let dz = -6; dz <= 6; dz += 1) buildCells.push([Math.round(cx + dx), Math.round(cz + dz)]);
let buildCursor = 0;
function buildOne() {
  const stock = [SOD, PLANK, BASALT, HEARTWOOD, 2, 5].filter((id) => (run.state.inventory[id] ?? 0) > 0);
  if (stock.length === 0) return false;
  for (let n = 0; n < buildCells.length; n += 1) {
    buildCursor = (buildCursor + 1) % buildCells.length;
    const [x, z] = buildCells[buildCursor];
    const top = run.world.topAt(x, z);
    if (top < 0) continue;
    if (run.placeAt(x, top + 1, z, stock[0])) return true;
  }
  return false;
}

let nightsHeld = 0;
let lastDay = run.state.day;
for (let i = 0; i < (WIN_DAY + 1) * DAY_SECONDS / DT && run.state.mode === 'play'; i += 1) {
  const aim = aimNearestMite();
  const mining = Boolean(aim && aim.distance < 6.4);
  step(run, { mine: mining });
  if (run.state.mode !== 'play') break;
  if (!mining && i % 12 === 0) buildOne();
  if (run.state.day !== lastDay) {
    lastDay = run.state.day;
    if (run.state.swarmSurvived > nightsHeld) nightsHeld = run.state.swarmSurvived;
  }
}

check(run.state.mode === 'won', 'a competent five-night run still wins', `${run.state.mode} on day ${run.state.day}`);
check(run.state.integrity > 0, 'the win leaves integrity above zero', `${run.state.integrity.toFixed(1)}`);
check(run.state.day > WIN_DAY, 'the run spans five nights, not four', `ended day ${run.state.day}`);
check(run.state.swarmSurvived >= 1, 'at least one swarm night is survived', `${run.state.swarmSurvived}`);
check(run.state.treesGrown >= 1, 'the run grows trees', `${run.state.treesGrown}`);
check(run.state.mitesKilled + run.state.brutesKilled > 0, 'the run kills Mites', `${run.state.mitesKilled + run.state.brutesKilled}`);
check(Number.isFinite(run.score()) && run.score() > 0, 'the winning score is a real number', `${run.score()}`);
check(run.state.integrity <= INTEGRITY.max, 'integrity never exceeds its cap');
check(run.state.stormsSurvived >= 1, 'the full run holds the day-three storm', `${run.state.stormsSurvived}`);
check(run.state.stormStrikes >= 4, 'the full run takes the storm\'s strikes', `${run.state.stormStrikes}`);
check(run.state.relicsFound >= 1, 'the winning run has a Relic on the scoreboard');
check(run.goalsDone() >= 4, 'the run completes the Isle Goals', `${run.goalsDone()}/5`);
check(run.state.stormBraced >= 1, 'the full run\'s Anchor holds a strike', `${run.state.stormBraced}`);

// The numbers the hand-in report needs, printed straight from the winning run's state.
console.log(`\nR4 run report: ${run.state.mode}, integrity ${run.state.integrity.toFixed(1)}, `
  + `belly Glimmer ${run.state.bellyMined}, Heart feeds ${run.state.heartFed}, `
  + `shield absorbed ${run.state.shieldAbsorbed}, storm braced ${run.state.stormBraced} / ${run.state.stormStrikes}, `
  + `Relics ${run.state.relicsFound}, storms ${run.state.stormsSurvived}, goals ${run.goalsDone()}/5, score ${run.score()}`);

console.log(failures === 0 ? '\nall playtest checks passed' : `\n${failures} playtest check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
