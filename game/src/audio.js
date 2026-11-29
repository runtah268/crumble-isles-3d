// R2: all sound is synthesized at run time with WebAudio: no audio files, no network. Short
// envelopes keep mining and placing snappy; a low filtered rumble sells the rim giving way, and a
// dry chitter marks the Mites closing in after dark, and the swarm cue layers a sawtooth under the
// same noise so a swarm night opens lower and heavier than an ordinary dusk.
export function createAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let master = null;
  let noiseBuffer = null;

  function buildNoise() {
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  function ensure() {
    if (!ctx) {
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
      noiseBuffer = buildNoise();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function tone(freq, dur, type, gain, slideTo = 0, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, freq, gain, kind = 'bandpass', delay = 0) {
    if (!ctx || !noiseBuffer) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = kind;
    filter.frequency.value = freq;
    filter.Q.value = kind === 'bandpass' ? 1.1 : 0.7;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(env).connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  const sounds = {
    start: () => { tone(180, 0.5, 'sine', 0.08, 360); noise(0.35, 700, 0.04); },
    mine: () => { noise(0.11, 950, 0.3); tone(120, 0.1, 'square', 0.05, 70); },
    place: () => { tone(220, 0.09, 'triangle', 0.11, 130); noise(0.05, 1400, 0.08); },
    jump: () => tone(300, 0.09, 'sine', 0.05, 420),
    // R3: the flip is a short swoop down (or up) with a breath of air behind it.
    flip: () => { tone(520, 0.18, 'sine', 0.06, 180); noise(0.2, 900, 0.05); },
    crumble: () => { noise(0.55, 150, 0.16, 'lowpass'); tone(58, 0.45, 'sine', 0.09, 40); },
    seed: () => { tone(520, 0.12, 'sine', 0.07, 700); tone(700, 0.16, 'sine', 0.05, 900, 0.08); },
    grow: () => { tone(330, 0.18, 'triangle', 0.07); tone(440, 0.2, 'triangle', 0.06, 0, 0.1); },
    tree: () => { tone(392, 0.5, 'sine', 0.07); tone(523, 0.55, 'sine', 0.05, 0, 0.05); tone(659, 0.6, 'sine', 0.04, 0, 0.1); },
    keystone: () => { tone(880, 0.35, 'sine', 0.07, 1180); tone(1320, 0.4, 'sine', 0.04, 0, 0.05); },
    glimmer: () => { tone(1180, 0.16, 'sine', 0.06, 1560); tone(1760, 0.2, 'sine', 0.04, 0, 0.06); },
    // R3: the Heart answers a feed with a low, warm two-note beat.
    heart: () => { tone(392, 0.3, 'sine', 0.08, 120); tone(523, 0.3, 'sine', 0.06, 120); },
    day: () => { tone(392, 0.4, 'sine', 0.06, 494); tone(587, 0.6, 'sine', 0.04, 0, 0.16); },
    bite: () => { noise(0.09, 620, 0.18); tone(86, 0.16, 'sawtooth', 0.05, 58); },
    mite: () => { noise(0.14, 2400, 0.07); tone(1240, 0.1, 'square', 0.02, 900); },
    night: () => { tone(196, 0.7, 'sine', 0.05, 147); tone(147, 0.9, 'sine', 0.04, 110, 0.12); noise(0.6, 300, 0.05, 'lowpass', 0.1); },
    swarm: () => { noise(0.8, 420, 0.1, 'lowpass'); tone(110, 0.8, 'sawtooth', 0.05, 74); tone(147, 0.7, 'sawtooth', 0.035, 98, 0.2); },
    // R3: a low pressure-drop rumble for the storm front.
    thunder: () => { noise(1.1, 120, 0.2, 'lowpass'); tone(48, 0.9, 'sine', 0.1, 30); },
    lose: () => { tone(220, 0.55, 'sawtooth', 0.06, 110); tone(146, 0.9, 'sine', 0.07, 62, 0.22); noise(0.7, 260, 0.07, 'lowpass', 0.2); },
    win: () => { [392, 494, 587, 784].forEach((f, i) => tone(f, 0.6, 'sine', 0.06, 0, i * 0.12)); },
  };

  return {
    unlock() { ensure(); },
    play(name) {
      if (!ensure() || !sounds[name]) return;
      sounds[name]();
    },
    playAll(names) {
      if (!ensure()) return;
      for (const name of names) if (sounds[name]) sounds[name]();
    },
  };
}
