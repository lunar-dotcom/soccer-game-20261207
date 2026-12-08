// audio.js — every sound is synthesised with WebAudio: crowd bed, whistle,
// kicks, post clang, goal roar and menu clicks. No audio files, no network.

let ctx = null;
let master = null;
let crowdGain = null;
let crowdFilter = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  if (typeof window === 'undefined') return null; // headless play-tests
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.85;
  master.connect(ctx.destination);
  startCrowdBed();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.85;
  return muted;
}
export function isMuted() {
  return muted;
}

function noiseBuffer(seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28; // soften into a crowd-like wash
    data[i] = last * 1.6;
  }
  return buffer;
}

// A looping filtered-noise crowd that swells with the excitement level.
function startCrowdBed() {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(4);
  source.loop = true;
  crowdFilter = ctx.createBiquadFilter();
  crowdFilter.type = 'bandpass';
  crowdFilter.frequency.value = 520;
  crowdFilter.Q.value = 0.55;
  crowdGain = ctx.createGain();
  crowdGain.gain.value = 0.035;
  source.connect(crowdFilter).connect(crowdGain).connect(master);
  source.start();
  // A second, higher layer gives the murmur its shimmer.
  const shimmer = ctx.createBufferSource();
  shimmer.buffer = noiseBuffer(3);
  shimmer.loop = true;
  const shimmerFilter = ctx.createBiquadFilter();
  shimmerFilter.type = 'highpass';
  shimmerFilter.frequency.value = 2400;
  const shimmerGain = ctx.createGain();
  shimmerGain.gain.value = 0.006;
  shimmer.connect(shimmerFilter).connect(shimmerGain).connect(master);
  shimmer.start();
}

export function setCrowdExcitement(level) {
  if (!ctx || !crowdGain) return;
  const t = ctx.currentTime;
  crowdGain.gain.setTargetAtTime(0.03 + level * 0.16, t, 0.35);
  crowdFilter.frequency.setTargetAtTime(480 + level * 700, t, 0.4);
}

function tone(freq, dur, type, gainValue, slideTo) {
  if (!ensureAudio()) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(gainValue, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, filterFreq, gainValue, type) {
  if (!ensureAudio()) return;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(dur + 0.05);
  const filter = ctx.createBiquadFilter();
  filter.type = type || 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  const t = ctx.currentTime;
  gain.gain.setValueAtTime(gainValue, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  source.connect(filter).connect(gain).connect(master);
  source.start(t);
  source.stop(t + dur + 0.05);
}

export function playWhistle(blasts) {
  if (!ensureAudio()) return;
  const count = blasts || 1;
  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      tone(2350, 0.32, 'square', 0.045, 2280);
      noiseBurst(0.3, 4200, 0.03, 'highpass');
    }, i * 380);
  }
}

export function playKick(power) {
  const p = Math.min(1, Math.max(0.15, power || 0.5));
  tone(120 + p * 60, 0.12, 'sine', 0.16 + p * 0.22, 55);
  noiseBurst(0.07, 900 + p * 1400, 0.05 + p * 0.08);
}

export function playTackle() {
  noiseBurst(0.16, 500, 0.14);
  tone(85, 0.16, 'sine', 0.14, 45);
}

export function playPostClang() {
  tone(1180, 0.55, 'triangle', 0.12, 1150);
  tone(1770, 0.4, 'sine', 0.07, 1740);
  noiseBurst(0.05, 5000, 0.04, 'highpass');
}

export function playSave() {
  noiseBurst(0.12, 1100, 0.12);
  tone(210, 0.14, 'sine', 0.1, 120);
}

export function playGoalRoar() {
  if (!ensureAudio()) return;
  setCrowdExcitement(1);
  noiseBurst(2.4, 1600, 0.34, 'bandpass');
  noiseBurst(1.8, 3200, 0.16, 'highpass');
  // A little invented terrace chant: four rising notes, sung by oscillators.
  const notes = [392, 494, 587, 784];
  notes.forEach((freq, i) => {
    setTimeout(() => {
      tone(freq, 0.42, 'triangle', 0.07);
      tone(freq * 2, 0.3, 'sine', 0.025);
    }, 180 + i * 210);
  });
  setTimeout(() => setCrowdExcitement(0.25), 2600);
}

export function playUiClick() {
  tone(660, 0.07, 'triangle', 0.06, 880);
}
export function playUiMove() {
  tone(440, 0.05, 'triangle', 0.035, 520);
}
export function playCard() {
  tone(980, 0.16, 'square', 0.03, 940);
}
export function playBounce() {
  tone(160, 0.08, 'sine', 0.06, 90);
}
