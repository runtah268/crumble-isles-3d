// R3: G (flip) and E (feed the Heart) are read by main.js as one-shot presses, the same path as C
// and V, so nothing here changes for the two new keys.
// Keyboard and pointer-lock mouse input. Clicks only become mine/place once the pointer is locked;
// the first click on the canvas is what asks the browser for the lock. R2: the hotbar is eleven slots
// wide, so 0 jumps to slot 10 and the wheel cycles into the two crafted blocks. C and V are read by
// main.js as one-shot key presses, not held here, so crafting never repeats while a key is down.
import { HOTBAR } from './blocks.js';
import { PLAYER } from './config.js';

export function createInput(canvas, onSlot) {
  const keys = new Set();
  const look = { dx: 0, dy: 0 };
  let mine = false;
  let place = false;
  let locked = false;
  const state = { slot: 0 };

  const isDown = (code) => keys.has(code);

  function select(slot) {
    state.slot = ((slot % HOTBAR.length) + HOTBAR.length) % HOTBAR.length;
    if (onSlot) onSlot(state.slot);
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    keys.add(event.code);
    const digit = /^Digit([0-9])$/.exec(event.code);
    if (digit) select(digit[1] === '0' ? 9 : Number(digit[1]) - 1);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => {
    keys.clear();
    mine = false;
    place = false;
  });

  canvas.addEventListener('mousedown', (event) => {
    if (document.pointerLockElement !== canvas) return;
    if (event.button === 0) mine = true;
    if (event.button === 2) place = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) mine = false;
    if (event.button === 2) place = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  document.addEventListener('mousemove', (event) => {
    if (!locked) return;
    look.dx += event.movementX * PLAYER.mouseLook;
    look.dy -= event.movementY * PLAYER.mouseLook;
  });

  window.addEventListener('wheel', (event) => {
    if (!locked) return;
    select(state.slot + (event.deltaY > 0 ? 1 : -1));
  }, { passive: true });

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    canvas.classList.toggle('locked', locked);
  });

  return {
    isDown,
    get mine() { return mine; },
    get place() { return place; },
    get slot() { return state.slot; },
    get locked() { return locked; },
    select,
    takeLook() {
      const delta = { dx: look.dx, dy: look.dy };
      look.dx = 0;
      look.dy = 0;
      return delta;
    },
    clearClicks() {
      mine = false;
      place = false;
    },
  };
}
