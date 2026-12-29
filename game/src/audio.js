// Synthesised rink sound: stone rumble, granite clack, brush and chimes.
// Everything is generated with WebAudio; the game loads no audio files.
let context = null;
let rumble = null;

export function ensureAudio() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) context = new AudioCtor();
  }
  if (context && context.state === "suspended") context.resume();
  return context;
}

function tone(freq, seconds, type, gainValue, slideTo) {
  if (!ensureAudio()) return;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, context.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, context.currentTime + seconds);
  gain.gain.setValueAtTime(gainValue, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + seconds);
  osc.connect(gain).connect(context.destination);
  osc.start();
  osc.stop(context.currentTime + seconds);
}

export function playClack(strength) {
  tone(1900 + strength * 900, 0.09, "triangle", 0.05 + strength * 0.16, 700);
  tone(420, 0.12, "sine", 0.04 + strength * 0.1, 180);
}
export function playRelease() { tone(240, 0.25, "sine", 0.06, 130); }
export function playScore(points) {
  for (let i = 0; i < Math.min(4, points + 1); i++) {
    setTimeout(() => tone(523 * Math.pow(1.335, i), 0.35, "sine", 0.09), i * 130);
  }
}
export function playWhistle() { tone(2200, 0.18, "square", 0.025, 2600); }

export function startRumble() {
  if (!ensureAudio() || rumble) return;
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 320;
  const gain = context.createGain();
  gain.gain.value = 0.0;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start();
  rumble = { source, gain, filter };
}
export function setRumble(speed, sweeping) {
  if (!rumble) return;
  const level = Math.min(0.14, speed / 5200) * (sweeping ? 1.7 : 1);
  rumble.gain.gain.setTargetAtTime(level, context.currentTime, 0.08);
  rumble.filter.frequency.setTargetAtTime(240 + speed * 0.7, context.currentTime, 0.08);
}
export function stopRumble() {
  if (!rumble) return;
  const old = rumble;
  rumble = null;
  old.gain.gain.setTargetAtTime(0, context.currentTime, 0.06);
  setTimeout(() => { try { old.source.stop(); } catch { /* already stopped */ } }, 260);
}
