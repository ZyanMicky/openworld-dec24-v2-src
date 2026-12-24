// Procedural WebAudio: soft marimba-ish pad, waves, and interaction blips. No assets.
let ctx = null;
let master = null;
let muted = false;
let padTimer = 0;
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    startWaves();
  } catch { ctx = null; }
}
function tone(freq, dur = 0.25, type = 'sine', gain = 0.5, when = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(master);
  osc.start(t); osc.stop(t + dur + 0.05);
}
function startWaves() {
  if (!ctx) return;
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer; src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 480;
  const g = ctx.createGain(); g.gain.value = 0.10;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.05;
  lfo.connect(lfoGain); lfoGain.connect(g.gain);
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(); lfo.start();
}
export function tickAudio(now, night) {
  if (!ctx || muted || now < padTimer) return;
  padTimer = now + 2400 + Math.random() * 1800;
  const base = night ? 0 : 2;
  const note = SCALE[base + Math.floor(Math.random() * 5)];
  tone(note, 1.6, 'triangle', 0.16);
  tone(note * 1.5, 1.9, 'sine', 0.08, 0.12);
}
export const sfxPickup = () => { tone(880, 0.18, 'sine', 0.4); tone(1318, 0.3, 'sine', 0.3, 0.07); };
export const sfxTask = () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.35, i * 0.11)); };
export const sfxTalk = () => tone(660, 0.12, 'square', 0.10);
export const sfxMount = () => { tone(392, 0.2, 'triangle', 0.3); tone(587, 0.3, 'triangle', 0.3, 0.1); };
export const sfxSplash = () => tone(220, 0.35, 'sine', 0.22);
export function toggleMute() { muted = !muted; return muted; }
export const isMuted = () => muted;
