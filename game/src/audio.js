// Synthesised sound: no audio files, everything is WebAudio oscillators and noise.
let ctx = null;
let muted = false;
let ambientTimer = null;

export function setMuted(value) {
  muted = value;
  if (muted && ambientTimer) {
    clearInterval(ambientTimer);
    ambientTimer = null;
  }
}

export function isMuted() {
  return muted;
}

function ensureCtx() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, type = "sine", gain = 0.08, slideTo = null, delay = 0) {
  const ac = ensureCtx();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur = 0.25, gain = 0.12, delay = 0) {
  const ac = ensureCtx();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 900;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t);
}

export function playSound(name) {
  if (muted) return;
  switch (name) {
    case "select": tone(660, 0.07, "triangle", 0.05); break;
    case "move": tone(220, 0.12, "triangle", 0.04, 330); break;
    case "shot": noiseBurst(0.12, 0.07); tone(880, 0.14, "sawtooth", 0.03, 220); break;
    case "hit": tone(160, 0.16, "square", 0.07, 80); noiseBurst(0.1, 0.06); break;
    case "miss": tone(520, 0.18, "sine", 0.04, 240); break;
    case "boom": noiseBurst(0.45, 0.16); tone(70, 0.45, "sine", 0.14, 38); break;
    case "heal": tone(523, 0.16, "sine", 0.06); tone(659, 0.16, "sine", 0.06, null, 0.1); tone(784, 0.24, "sine", 0.06, null, 0.2); break;
    case "mark": tone(1046, 0.12, "triangle", 0.06); tone(1568, 0.18, "triangle", 0.05, null, 0.08); break;
    case "death": tone(300, 0.35, "sawtooth", 0.06, 60); noiseBurst(0.2, 0.08); break;
    case "turn": tone(392, 0.14, "triangle", 0.06); tone(587, 0.2, "triangle", 0.06, null, 0.12); break;
    case "victory": [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, "triangle", 0.08, null, i * 0.16)); break;
    case "defeat": [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, "triangle", 0.08, null, i * 0.2)); break;
    case "error": tone(180, 0.14, "square", 0.05); break;
    default: break;
  }
}

// A quiet harbour pad: two slow detuned chords under the battle.
export function startAmbient() {
  if (muted || ambientTimer || !ensureCtx()) return;
  const chords = [[196, 247, 294], [175, 220, 262], [147, 220, 294], [165, 247, 330]];
  let i = 0;
  const play = () => {
    if (muted) return;
    for (const freq of chords[i % chords.length]) tone(freq, 3.8, "sine", 0.016);
    i++;
  };
  play();
  ambientTimer = setInterval(play, 4000);
}
