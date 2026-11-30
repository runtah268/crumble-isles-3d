// R2: the HUD and screens. DOM for text and layout, canvas for the hotbar block icons, which are
// drawn as little isometric cubes in the game's own palette. The clock now reads night too, and the
// score line counts the Mites still on the isle; the end screen's last three cells are Sky Anchors,
// Mite kills and swarm nights survived.
import { BLOCKS, HOTBAR } from './blocks.js';
import { DAY_SECONDS, GOALS, WIN_DAY } from './config.js';

function shade(color, mul) {
  return `rgb(${Math.min(255, Math.round(color[0] * 255 * mul))},${Math.min(255, Math.round(color[1] * 255 * mul))},${Math.min(255, Math.round(color[2] * 255 * mul))})`;
}

function drawIcon(canvas, id) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  ctx.clearRect(0, 0, size, size);
  const def = BLOCKS[id];
  if (!def) return;
  const c = def.color;
  ctx.fillStyle = shade(c, 1.22);
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.1);
  ctx.lineTo(size * 0.9, size * 0.32);
  ctx.lineTo(size * 0.5, size * 0.54);
  ctx.lineTo(size * 0.1, size * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = shade(c, 0.82);
  ctx.beginPath();
  ctx.moveTo(size * 0.1, size * 0.32);
  ctx.lineTo(size * 0.5, size * 0.54);
  ctx.lineTo(size * 0.5, size * 0.94);
  ctx.lineTo(size * 0.1, size * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = shade(c, 0.62);
  ctx.beginPath();
  ctx.moveTo(size * 0.9, size * 0.32);
  ctx.lineTo(size * 0.5, size * 0.54);
  ctx.lineTo(size * 0.5, size * 0.94);
  ctx.lineTo(size * 0.9, size * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 8, 20, .35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (id === HOTBAR[6]) {
    ctx.fillStyle = '#6a4f1d';
    ctx.fillRect(size * 0.44, size * 0.42, size * 0.12, size * 0.3);
    ctx.fillRect(size * 0.3, size * 0.56, size * 0.4, size * 0.1);
  }
}

export function createHUD(game) {
  const el = {
    hud: document.getElementById('hud'),
    integrityValue: document.getElementById('integrity-value'),
    integrityFill: document.getElementById('integrity-fill'),
    goal: document.getElementById('goal'),
    goals: document.getElementById('goals'),
    scoreValue: document.getElementById('score-value'),
    scoreSub: document.getElementById('score-sub'),
    clock: document.getElementById('clock'),
    toast: document.getElementById('toast'),
    hotbar: document.getElementById('hotbar'),
    crosshair: document.getElementById('crosshair'),
    vignette: document.getElementById('vignette'),
    title: document.getElementById('title-screen'),
    titleBest: document.getElementById('title-best'),
    pause: document.getElementById('pause-screen'),
    end: document.getElementById('end-screen'),
    endKicker: document.getElementById('end-kicker'),
    endTitle: document.getElementById('end-title'),
    endCause: document.getElementById('end-cause'),
    endScore: document.getElementById('end-score'),
    endDay: document.getElementById('end-day'),
    endMined: document.getElementById('end-mined'),
    endTrees: document.getElementById('end-trees'),
    endKeystones: document.getElementById('end-keystones'),
    endAnchors: document.getElementById('end-anchors'),
    endMites: document.getElementById('end-mites'),
    endSwarm: document.getElementById('end-swarm'),
    // R3 cells: buried relics, the day-three storm, and feeds to the Heart of the Isle.
    endRelics: document.getElementById('end-relics'),
    endStorms: document.getElementById('end-storms'),
    endHearts: document.getElementById('end-hearts'),
    endGoals: document.getElementById('end-goals'),
    endBest: document.getElementById('end-best'),
  };

  const slots = [];
  for (let i = 0; i < HOTBAR.length; i += 1) {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const key = document.createElement('div');
    key.className = 'key';
    key.textContent = String(i + 1);
    const canvas = document.createElement('canvas');
    canvas.width = 44;
    canvas.height = 44;
    drawIcon(canvas, HOTBAR[i]);
    const count = document.createElement('div');
    count.className = 'count';
    slot.append(key, canvas, count);
    el.hotbar.append(slot);
    slots.push({ slot, count });
  }

  el.goal.textContent = `Hold the isle for ${WIN_DAY} days · C anchor · V jump-pad · G flip · E Heart (5 Glimmer)`;

  // R4: one row per Isle Goal, built once and updated in place each frame.
  const goalRows = [];
  for (const goal of GOALS) {
    const row = document.createElement('div');
    row.className = 'goal-row';
    const mark = document.createElement('span');
    mark.className = 'goal-mark';
    mark.textContent = '○';
    const text = document.createElement('span');
    text.className = 'goal-text';
    row.append(mark, text);
    el.goals.append(row);
    goalRows.push({ row, mark, text, goal });
  }

  function setVisible(mode) {
    const over = mode === 'lost' || mode === 'won';
    el.hud.classList.toggle('hidden', mode === 'title');
    el.hotbar.classList.toggle('hidden', over);
    el.crosshair.classList.toggle('hidden', over);
    el.title.classList.toggle('hidden', mode !== 'title');
    el.pause.classList.toggle('hidden', mode !== 'paused');
    el.end.classList.toggle('hidden', mode !== 'lost' && mode !== 'won');
  }

  function update() {
    const state = game.state;
    const mode = state.mode;
    setVisible(mode);

    if (mode === 'title') {
      const best = state.best;
      el.titleBest.textContent = best > 0 ? `BEST SCORE ${best.toLocaleString()}` : '';
      return;
    }

    const integrity = Math.max(0, Math.ceil(state.integrity));
    el.integrityValue.innerHTML = `${integrity}<small>%</small>`;
    el.integrityFill.style.width = `${Math.max(0, Math.min(100, state.integrity))}%`;
    el.integrityFill.classList.toggle('low', integrity < 30);
    el.vignette.classList.toggle('on', integrity < 30 && mode === 'play');

    const score = game.score();
    el.scoreValue.textContent = score.toLocaleString();
    const mites = state.mites.length;
    el.scoreSub.textContent = `mined ${state.mined} · built ${state.placed}${mites > 0 ? ` · mites ${mites}` : ''}`;
    const clock = Math.min(DAY_SECONDS, state.dayClock);
    const mm = Math.floor(clock / 60);
    const ss = String(Math.floor(clock % 60)).padStart(2, '0');
    const night = (state.night ?? 0) >= 0.5;
    const swarm = night && state.swarmNight;
    // A won run ends on the sixth dawn; the clock reads the five days that were held.
    const shownDay = mode === 'won' ? Math.min(state.day, WIN_DAY) : state.day;
    el.clock.innerHTML = night
      ? `<b>Day ${shownDay}</b> · ${swarm ? 'swarm' : 'night'} · ${mm}:${ss}`
      : `<b>Day ${shownDay}</b> · ${mm}:${ss}`;
    el.clock.classList.toggle('night', night);
    el.clock.classList.toggle('swarm', Boolean(swarm));

    for (let i = 0; i < slots.length; i += 1) {
      const id = HOTBAR[i];
      const n = state.inventory[id] ?? 0;
      const { slot, count } = slots[i];
      count.textContent = n > 0 ? String(n) : '';
      slot.classList.toggle('active', i === state.slot);
      slot.classList.toggle('empty', n <= 0);
    }
    for (const { row, mark, text, goal } of goalRows) {
      const have = state[goal.stat] ?? 0;
      const done = have >= goal.target;
      mark.textContent = done ? '✓' : '○';
      row.classList.toggle('done', done);
      text.textContent = `${goal.label} — ${Math.min(have, goal.target)}/${goal.target}`;
    }
    el.crosshair.classList.toggle('mine', Boolean(game.target));

    const showToast = state.messageTime > 0 && state.message;
    if (showToast) {
      if (el.toast.textContent !== state.message) el.toast.textContent = state.message;
      el.toast.classList.add('show');
    } else {
      el.toast.classList.remove('show');
    }

    if (mode === 'lost' || mode === 'won') {
      const won = mode === 'won';
      el.endKicker.textContent = won ? 'The isle holds' : 'Run over';
      el.endTitle.textContent = won ? 'Five days survived' : 'The isle fell';
      el.endCause.textContent = won
        ? 'Five days and four nights on a shard that wanted to fall: the rim held, the Heartwood took root, and the Mites never got the last bite.'
        : state.cause;
      el.endScore.textContent = score.toLocaleString();
      // A run ends on the sixth dawn; it is the five days held that the screen counts.
      el.endDay.textContent = String(won ? Math.min(state.day, WIN_DAY) : state.day);
      el.endMined.textContent = String(state.mined);
      el.endTrees.textContent = String(state.treesGrown);
      el.endKeystones.textContent = String(state.keystonesPlaced);
      el.endAnchors.textContent = String(state.skyAnchorsPlaced);
      el.endMites.textContent = String(state.mitesKilled);
      el.endSwarm.textContent = String(state.swarmSurvived);
      el.endRelics.textContent = String(state.relicsFound);
      el.endStorms.textContent = String(state.stormsSurvived);
      el.endHearts.textContent = String(state.heartFed);
      el.endGoals.textContent = `${game.goalsDone()}/${GOALS.length}`;
      el.endBest.textContent = `Best ${Math.max(state.best, score).toLocaleString()}`;
      el.vignette.classList.remove('on');
    }
  }

  update();
  return { update, drawIcon };
}
