// Boot and the one loop. Input is read every frame, the isle advances in fixed 1/60 s steps, and
// the renderer paints what is there — including the night sky and the Mites walking it.
// ?shot=… stages a deterministic scene (see shots.js) and sets window.__shotReady.
// R2: C and V are the two crafting keys, read once per press rather than held, and a ?shot scene
// stages the same game instance the player gets — only the state and camera are posed.
import { DAY_SECONDS, PLAYER, WIN_DAY } from './config.js';
import { createGame } from './game.js';
import { createHUD } from './hud.js';
import { createInput } from './input.js';
import { createRenderer } from './renderer.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 8128;

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const game = createGame(seed);
const hud = createHUD(game);
const audio = createAudio();
const input = createInput(canvas, (slot) => { game.state.slot = slot; });

renderer.setWorld(game.world);
game.onEdit = (x, y, z) => renderer.markDirty(x, y, z);
game.onWorld = (world) => {
  renderer.setWorld(world);
  renderer.rebuildDirty();
};

const dom = {
  boot: document.getElementById('boot'),
  play: document.getElementById('play-button'),
  resume: document.getElementById('resume-button'),
  restart: document.getElementById('restart-button'),
};

function beginRun() {
  audio.unlock();
  game.reset(seed);
  input.select(0);
  input.clearClicks();
  if (document.pointerLockElement !== canvas) canvas.requestPointerLock();
  audio.play('start');
}

function endOfRun() {
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  audio.play(game.state.mode === 'won' ? 'win' : 'lose');
}

dom.play.addEventListener('click', beginRun);
dom.restart.addEventListener('click', beginRun);
dom.resume.addEventListener('click', () => {
  game.state.mode = 'play';
  canvas.requestPointerLock();
});

canvas.addEventListener('click', () => {
  if (game.state.mode === 'title') beginRun();
  else if (game.state.mode === 'play' && document.pointerLockElement !== canvas) canvas.requestPointerLock();
  else if (game.state.mode === 'paused') {
    game.state.mode = 'play';
    canvas.requestPointerLock();
  }
});

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && game.state.mode === 'play') {
    game.state.mode = 'paused';
  }
  if (document.pointerLockElement === canvas && game.state.mode === 'paused') {
    game.state.mode = 'play';
  }
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyR' && (game.state.mode === 'lost' || game.state.mode === 'won')) beginRun();
  if (event.code === 'Enter' && game.state.mode === 'title') beginRun();
  // R2: craft keys fire once per press, never while held.
  if (event.repeat) return;
  // R3: G flips under the isle, E feeds the Heart, alongside the R2 craft keys.
  if (event.code === 'KeyC') game.craftSkyAnchor();
  if (event.code === 'KeyV') game.craftJumpPad();
  if (event.code === 'KeyG') game.toggleFlip();
  if (event.code === 'KeyE') game.feedHeart();
});

function skyState() {
  const state = game.state;
  // R4: the first six seconds of play (and the won frame, which sits at dayClock 0) are golden dawn.
  const dawn = (state.mode === 'play' || state.mode === 'won')
    ? Math.max(0, 1 - (state.dayClock ?? 99) / 6) : 0;
  return {
    night: state.night ?? 0,
    swarm: state.swarm ? 1 : 0,
    storm: state.storm ?? 0,
    dawn,
  };
}

function playCamera(time) {
  const p = game.player;
  const state = game.state;
  const bob = Math.sin(p.bob * 2.4) * 0.035;
  const shake = state.shake;
  return {
    eye: [
      p.pos[0] + Math.sin(time * 37) * shake * 0.4,
      p.pos[1] + PLAYER.eye + bob + Math.sin(time * 53) * shake * 0.5,
      p.pos[2] + Math.cos(time * 41) * shake * 0.4,
    ],
    yaw: p.yaw,
    pitch: p.pitch,
    fov: (74 * Math.PI) / 180,
  };
}

function orbitCamera(seconds, mode) {
  const t = seconds;
  const title = mode === 'title';
  const angle = (title ? 0.7 + t * 0.05 : 1.1 - t * 0.015);
  const radius = title ? 40 : 44;
  const height = title ? 31 : 21;
  const target = [32, title ? 23 : 20, 32];
  const eye = [
    target[0] + Math.cos(angle) * radius,
    height + Math.sin(t * 0.3) * 1.2,
    target[2] + Math.sin(angle) * radius,
  ];
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  const flat = Math.hypot(dx, dz);
  return {
    eye,
    yaw: Math.atan2(dx, -dz),
    pitch: Math.atan2(dy, flat),
    fov: (68 * Math.PI) / 180,
  };
}

let last = performance.now();
let accumulator = 0;
let lookPending = { dx: 0, dy: 0 };

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const mode = game.state.mode;
  const time = now / 1000;

  if (mode === 'play') {
    accumulator += dt;
    const look = input.takeLook();
    lookPending = look;
    const base = {
      forward: (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0),
      strafe: (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0),
      jump: input.isDown('Space'),
      sprint: input.isDown('ShiftLeft') || input.isDown('ShiftRight'),
      mine: input.mine,
      place: input.place,
    };
    let steps = 0;
    while (accumulator >= STEP && steps < 8) {
      game.update(STEP, { ...base, look: lookPending });
      lookPending = { dx: 0, dy: 0 };
      accumulator -= STEP;
      steps += 1;
    }
    if (game.state.mode !== 'play') endOfRun();
  } else {
    accumulator = 0;
    input.takeLook();
    game.update(dt, { forward: 0, strafe: 0, jump: false, sprint: false, mine: false, place: false, look: { dx: 0, dy: 0 } });
  }

  const camera = game.state.mode === 'play' || game.state.mode === 'paused'
    ? playCamera(time)
    : orbitCamera(time, game.state.mode);
  renderer.draw({
    camera,
    time,
    particles: game.particles,
    target: game.state.mode === 'play' ? game.target : null,
    mites: game.mites,
    sky: skyState(),
  });
  hud.update();

  if (game.state.sounds.length > 0) {
    audio.playAll(game.state.sounds);
    game.state.sounds.length = 0;
  }
}

function paintShot() {
  let painted = 0;
  const camera = orbitCamera(performance.now() / 1000, game.state.mode);
  function paint() {
    renderer.draw({ camera, time: 3.2, particles: game.particles, target: game.target, mites: game.mites, sky: skyState() });
    hud.update();
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

document.getElementById('boot').classList.add('gone');
if (shot) {
  document.body.classList.add('shot');
  const staged = stageShot(shot, game);
  if (staged && staged.camera) {
    let painted = 0;
    const paint = () => {
      renderer.draw({
        camera: staged.camera,
        time: 3.2,
        particles: game.particles,
        target: staged.target ?? game.target,
        mites: game.mites,
        sky: skyState(),
      });
      hud.update();
      painted += 1;
      if (painted < 3) requestAnimationFrame(paint);
      else window.__shotReady = true;
    };
    requestAnimationFrame(paint);
  } else {
    paintShot();
  }
} else {
  requestAnimationFrame(frame);
}
window.__game = game;
window.__world = game.world;
