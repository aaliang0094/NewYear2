// NOVA//2027 — original procedural score, synthesized from scratch (no samples / no libraries).
// 48 kHz stereo, 28.000 s. All hits are aligned to the shared timeline (120 BPM, countdown at
// integer seconds, shockwave at 21.0 s, firework bursts, 20–21 s hard digital silence).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DURATION, BEAT, COUNTDOWN_START, SHOCK_T, SHATTER_T, FIREWORKS,
  mulberry32, clamp, smoothstep, lerp,
} from '../src/timeline.js';

const SR = 48000;
const N = Math.round(DURATION * SR);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'audio', 'score.wav');
const TAU = Math.PI * 2;

const L = new Float32Array(N);
const R = new Float32Array(N);
const REV_L = new Float32Array(N);
const REV_R = new Float32Array(N);
const DLY_L = new Float32Array(N);
const DLY_R = new Float32Array(N);
const rnd = mulberry32(20270101);

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

function mixAt(idx, v, pan = 0, rev = 0, dly = 0) {
  if (idx < 0 || idx >= N) return;
  const p = clamp(pan, -1, 1);
  const gl = Math.sqrt((1 - p) * 0.5);
  const gr = Math.sqrt((1 + p) * 0.5);
  L[idx] += v * gl;
  R[idx] += v * gr;
  if (rev) { REV_L[idx] += v * gl * rev; REV_R[idx] += v * gr * rev; }
  if (dly) { DLY_L[idx] += v * gl * dly; DLY_R[idx] += v * gr * dly; }
}

function polyBlep(ph, dt) {
  if (ph < dt) { const x = ph / dt; return x + x - x * x - 1; }
  if (ph > 1 - dt) { const x = (ph - 1) / dt; return x * x + x + x + 1; }
  return 0;
}

// General subtractive voice with glide, optional filter (SVF), vibrato, ADSR.
function voice(start, dur, o) {
  const {
    freq, freqEnd = freq, wave = 'saw', gain = 0.1, pan = 0, rev = 0, dly = 0,
    attack = 0.004, decay = 0, sustain = 1, release = 0.04,
    cutoff = 0, cutoffEnd = cutoff, q = 0.7, envCut = 0, envCutDecay = 9,
    vib = 0, vibRate = 5.2, detune = 0, drive = 0, sub = 0,
  } = o;
  const n = Math.max(1, Math.floor(dur * SR));
  const s0 = Math.round(start * SR);
  const det = Math.pow(2, detune / 1200);
  let ph = 0;
  let low = 0, band = 0;
  const useFilt = cutoff > 0;
  const wf = wave;
  const driveK = drive > 0 ? 1 + drive * 2.2 : 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= N) continue;
    const t = i / SR;
    const u = i / n;
    let f = freq * Math.pow(freqEnd / freq, u) * det;
    if (vib) f *= 1 + vib * Math.sin(TAU * vibRate * t + 0.7);
    const dt = clamp(f / SR, 1e-5, 0.45);
    ph += dt;
    if (ph >= 1) ph -= Math.floor(ph);
    let s;
    if (wf === 'sin') s = Math.sin(TAU * ph);
    else if (wf === 'tri') s = 1 - 4 * Math.abs(ph - 0.5);
    else if (wf === 'square') s = (ph < 0.5 ? 1 : -1) + polyBlep(ph, dt) - polyBlep((ph + 0.5) % 1, dt);
    else if (wf === 'saw2') s = ((2 * ph - 1) - polyBlep(ph, dt)) * 0.6 + ((ph < 0.5 ? 1 : -1) + polyBlep(ph, dt) - polyBlep((ph + 0.5) % 1, dt)) * 0.4;
    else s = (2 * ph - 1) - polyBlep(ph, dt);
    if (sub > 0) s = s * (1 - sub) + Math.sin(TAU * ph * 0.5) * sub;
    if (useFilt) {
      const fc = clamp(cutoff * Math.pow(cutoffEnd / cutoff, u) + envCut * Math.exp(-t * envCutDecay), 25, SR * 0.22);
      const ff = clamp(2 * Math.sin(Math.PI * fc / SR), 0.001, 0.98);
      low += ff * band;
      const high = s - low - q * band;
      band += ff * high;
      s = low;
    }
    // envelope
    let env = 1;
    if (t < attack) env = t / attack;
    if (decay > 0) env *= sustain + (1 - sustain) * Math.exp(-Math.max(0, t - attack) * decay);
    const rem = dur - t;
    if (rem < release) env *= Math.max(0, rem / release);
    let v = s * env * gain;
    if (driveK > 0) v = Math.tanh(v * driveK) / (0.6 + 0.4 * driveK);
    mixAt(idx, v, pan, rev, dly);
  }
}

// FM bell / metallic tone.
function bell(start, dur, freq, o = {}) {
  const {
    gain = 0.1, pan = 0, rev = 0.4, dly = 0, ratio = 3.5, index = 2.6, idxDecay = 5.0,
    decay = 3.2, attack = 0.002, detune = 0, glass = false,
  } = o;
  const n = Math.max(1, Math.floor(dur * SR));
  const s0 = Math.round(start * SR);
  const det = Math.pow(2, detune / 1200);
  let ph = 0, ph2 = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= N) continue;
    const t = i / SR;
    const f = freq * det;
    ph += f / SR; if (ph > 1) ph -= 1;
    ph2 += (f * ratio) / SR; if (ph2 > 1) ph2 -= 1;
    const mod = Math.sin(TAU * ph2) * index * Math.exp(-t * idxDecay);
    let s = Math.sin(TAU * ph + mod);
    if (glass) s += Math.sin(TAU * ph * 2.01 + 0.3) * 0.35;
    let env = 1;
    if (t < attack) env = t / attack;
    env *= 0.7 * Math.exp(-t * decay) + 0.3 * Math.exp(-t * decay * 0.28);
    const rem = dur - t;
    if (rem < 0.03) env *= Math.max(0, rem / 0.03);
    mixAt(idx, s * env * gain, pan, rev, dly);
  }
}

function kick(t, gain = 0.4, o = {}) {
  const { tone = 46, decay = 8.5, punch = 140, pan = 0, dur = 0.42, click = 0.5 } = o;
  const n = Math.floor(dur * SR);
  const s0 = Math.round(t * SR);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= N) continue;
    const tt = i / SR;
    const f = tone + punch * Math.exp(-tt * 36);
    ph += f / SR;
    let s = Math.sin(TAU * ph) * Math.exp(-tt * decay);
    if (i < 0.008 * SR) s += (rnd() * 2 - 1) * click * Math.exp(-tt * 520);
    s = Math.tanh(s * 1.5) * 0.82;
    const a = Math.min(1, tt / 0.0015);
    mixAt(idx, s * a * gain, pan, 0.06, 0);
  }
}

function clap(t, gain = 0.2, o = {}) {
  const { pan = 0, rev = 0.32, dur = 0.34 } = o;
  const n = Math.floor(dur * SR);
  const s0 = Math.round(t * SR);
  let low = 0, band = 0, low2 = 0, band2 = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= N) continue;
    const tt = i / SR;
    let env = 0;
    for (const off of [0, 0.011, 0.023, 0.038]) {
      if (tt >= off) env += Math.exp(-(tt - off) * (off < 0.03 ? 85 : 20));
    }
    env *= 0.42 + 0.58 * Math.exp(-tt * 14);
    const nz = rnd() * 2 - 1;
    for (let k = 0; k < 2; k++) {
      const ff = 0.36; // ~ bandpass around 1.4 kHz
      low += ff * band; const high = nz - low - 0.55 * band; band += ff * high;
    }
    const body = Math.sin(TAU * 185 * tt) * Math.exp(-tt * 32) * 0.4;
    mixAt(idx, (band * 0.85 + body) * env * gain, pan, rev, 0.05);
  }
}

function hat(t, gain = 0.05, o = {}) {
  const { open = false, pan = 0, rev = 0.12 } = o;
  const dur = open ? 0.28 : 0.07;
  const decay = open ? 10 : 48;
  const n = Math.floor(dur * SR);
  const s0 = Math.round(t * SR);
  let low = 0, band = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= N) continue;
    const tt = i / SR;
    const nz = rnd() * 2 - 1;
    const ff = 0.82;
    low += ff * band; const high = nz - low - 0.32 * band; band += ff * high;
    let s = high * Math.exp(-tt * decay) * Math.min(1, tt / 0.0008);
    s += (rnd() * 2 - 1) * Math.exp(-tt * 160) * 0.3;
    mixAt(idx, s * gain, pan, rev, 0);
  }
}

function crash(t, gain = 0.16, dur = 1.5, pan = 0) {
  const n = Math.floor(dur * SR);
  const s0 = Math.round(t * SR);
  let low = 0, band = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= N) continue;
    const tt = i / SR;
    const nz = rnd() * 2 - 1;
    const ff = 0.86;
    low += ff * band; const high = nz - low - 0.28 * band; band += ff * high;
    const env = Math.min(1, tt / 0.002) * (0.55 * Math.exp(-tt * 3.2) + 0.45 * Math.exp(-tt * 9.0));
    mixAt(idx, high * env * gain, pan, 0.35, 0.05);
  }
}

function impact(t, gain = 0.6, o = {}) {
  const { sub = 38, pan = 0, rev = 0.28 } = o;
  const dur = 1.4;
  const n = Math.floor(dur * SR);
  const s0 = Math.round(t * SR);
  let ph = 0, low = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= N) continue;
    const tt = i / SR;
    const f = sub + 115 * Math.exp(-tt * 16);
    ph += f / SR;
    low += 0.08 * ((rnd() * 2 - 1) - low);
    const env = Math.exp(-tt * 3.1) * Math.min(1, tt / 0.002);
    let s = Math.sin(TAU * ph) * 0.82 + low * 1.6 * Math.exp(-tt * 5) + (rnd() * 2 - 1) * 0.35 * Math.exp(-tt * 80);
    s = Math.tanh(s * 1.4) * 0.8;
    mixAt(idx, s * env * gain, pan, rev, 0);
  }
}

function sweep(t, dur, o = {}) {
  const {
    f0 = 300, f1 = 5000, gain = 0.15, q = 0.55, type = 'band',
    shape = 'up', pan = 0, rev = 0.25, dly = 0,
  } = o;
  const n = Math.floor(dur * SR);
  const s0 = Math.round(t * SR);
  let low = 0, band = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= N) continue;
    const u = i / n;
    const tt = i / SR;
    const fc = clamp(f0 * Math.pow(f1 / f0, u), 25, SR * 0.22);
    const ff = clamp(2 * Math.sin(Math.PI * fc / SR), 0.001, 0.98);
    const nz = rnd() * 2 - 1;
    low += ff * band;
    const high = nz - low - q * band;
    band += ff * high;
    let s = type === 'low' ? low : type === 'high' ? high : band * 0.9;
    let env;
    if (shape === 'swell') env = Math.pow(Math.sin(Math.PI * u), 1.4);
    else if (shape === 'down') env = Math.pow(1 - u, 1.8) * Math.min(1, tt / 0.01);
    else if (shape === 'whoosh') env = Math.pow(Math.sin(Math.PI * u), 2.2);
    else env = Math.pow(u, 1.9);
    env *= Math.min(1, (dur - tt) / 0.012);
    mixAt(idx, s * env * gain, pan, rev, dly);
  }
}

function hatPattern(start, end, gain = 0.04, o = {}) {
  for (let t = start; t < end - 1e-6; t += 0.125) {
    const pos = Math.round(t * 2) % 4; // 8th position
    const isOff = pos === 1 || pos === 3;
    hat(t + (pos % 2 ? 0.002 : 0), gain * (isOff ? 1.5 : 0.9), { open: isOff && (Math.round(t * 2) % 8 === 3 || Math.round(t * 2) % 8 === 7), pan: (pos % 2 ? 0.25 : -0.2), rev: 0.1 });
  }
}

function addRain(t0, t1, gain = 0.035) {
  const s0 = Math.max(0, Math.round(t0 * SR));
  const s1 = Math.min(N, Math.round(t1 * SR));
  let l1 = 0, l2 = 0, r1 = 0, r2 = 0;
  const rndL = mulberry32(4411), rndR = mulberry32(9973);
  for (let i = s0; i < s1; i++) {
    const t = i / SR;
    const nzL = rndL() * 2 - 1, nzR = rndR() * 2 - 1;
    l1 += 0.14 * (nzL - l1); l2 += 0.025 * (l1 - l2);
    r1 += 0.14 * (nzR - r1); r2 += 0.025 * (r1 - r2);
    const mod = 0.78 + 0.22 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1.2);
    let env = 1;
    if (t < t0 + 0.8) env *= (t - t0) / 0.8;
    if (t > t1 - 0.8) env *= Math.max(0, (t1 - t) / 0.8);
    const g = gain * env * mod;
    L[i] += (l1 - l2) * g * 2.2 + nzL * g * 0.12;
    R[i] += (r1 - r2) * g * 2.2 + nzR * g * 0.12;
  }
}

// ---------------------------------------------------------------------------
// Instruments built from the primitives above
// ---------------------------------------------------------------------------
const CH = {
  Dm:  { pad: [50, 53, 57, 62], bass: 38, arp: [62, 65, 69, 74, 77, 74, 69, 65] },
  Bb:  { pad: [46, 50, 53, 58], bass: 34, arp: [58, 62, 65, 70, 74, 70, 65, 62] },
  C:   { pad: [48, 52, 55, 60], bass: 36, arp: [60, 64, 67, 72, 76, 72, 67, 64] },
  D:   { pad: [50, 54, 57, 62, 66], bass: 38, arp: [62, 66, 69, 74, 78, 81, 78, 74] },
  Bm:  { pad: [47, 50, 54, 59], bass: 35, arp: [59, 62, 66, 71, 74, 78, 74, 71] },
  G:   { pad: [43, 47, 50, 55], bass: 31, arp: [55, 59, 62, 67, 71, 74, 71, 67] },
  A:   { pad: [45, 49, 52, 57], bass: 33, arp: [57, 61, 64, 69, 73, 76, 73, 69] },
};

function padChord(t, dur, chord, gain, o = {}) {
  const { cutoff = 1600, attack = 0.12, release = 0.45, rev = 0.5, detune = 7, cutoffEnd = null, envCut = 0 } = o;
  for (let i = 0; i < chord.pad.length; i++) {
    const m = chord.pad[i];
    const f = midi(m);
    const p = (i / Math.max(1, chord.pad.length - 1) - 0.5) * 0.9;
    for (const [d, panOff, g] of [[-detune, -0.35, 0.5], [0, 0, 0.62], [detune, 0.35, 0.5]]) {
      voice(t, dur, {
        freq: f, wave: 'saw', gain: gain * g, pan: clamp(p + panOff, -1, 1), rev, detune: d,
        attack, release, cutoff, cutoffEnd: cutoffEnd ?? cutoff, q: 0.85, envCut,
      });
    }
  }
}

function bassNote(t, dur, midiNote, gain = 0.18, o = {}) {
  const { cutoff = 320, cutoffEnd = 520, envCut = 520, rev = 0.02, drive = 0.5 } = o;
  const f = midi(midiNote);
  voice(t, dur, { freq: f, wave: 'saw2', gain, pan: 0, rev, attack: 0.004, decay: 4.5, sustain: 0.55, release: 0.035, cutoff, cutoffEnd, q: 0.6, envCut, envCutDecay: 12, sub: 0.45, drive });
  voice(t, dur, { freq: f, wave: 'sin', gain: gain * 0.7, pan: 0, rev: 0, attack: 0.004, decay: 4, sustain: 0.5, release: 0.035 });
}

function arpBar(t, chord, gain, o = {}) {
  const { cutoff = 2200, cutoffEnd = 3600, dly = 0.42, rev = 0.24, step = 0.125, octave = 0, envCut = 1500 } = o;
  const seq = chord.arp;
  for (let k = 0; k < 16; k++) {
    const m = seq[k % seq.length] + 12 * (octave + (k % 8 >= 4 ? 1 : 0));
    const f = midi(m);
    const pan = k % 2 ? 0.3 : -0.3;
    voice(t + k * step, step * 1.55, {
      freq: f, wave: 'saw2', gain, pan, rev, dly,
      attack: 0.002, decay: 11, sustain: 0.0, release: 0.03,
      cutoff, cutoffEnd, q: 0.55, envCut, envCutDecay: 22,
    });
  }
}

function leadNote(t, dur, midiNote, gain = 0.12, o = {}) {
  const { pan = 0.05, rev = 0.32, dly = 0.28, cutoff = 2800 } = o;
  const f = midi(midiNote);
  voice(t, dur, { freq: f, wave: 'saw2', gain, pan, rev, dly, attack: 0.012, release: 0.08, cutoff, cutoffEnd: cutoff * 1.15, q: 0.5, envCut: 1200, envCutDecay: 5, vib: 0.006, vibRate: 5.4, detune: 5, drive: 0.25 });
  voice(t, dur, { freq: f * 1.003, wave: 'square', gain: gain * 0.32, pan: -0.25, rev, dly, attack: 0.015, release: 0.08, cutoff: cutoff * 0.75, q: 0.6, vib: 0.006, vibRate: 5.7 });
}

// ---------------------------------------------------------------------------
// SCORE
// ---------------------------------------------------------------------------

// ==== 0.0 – 3.0 s : code builds the city =====================================
addRain(0.35, 3.0, 0.032);
padChord(0.10, 2.95, CH.Dm, 0.095, { cutoff: 380, cutoffEnd: 1500, attack: 1.0, release: 0.35, rev: 0.55, detune: 9, envCut: 300 });
// data ticks / compiler blips (D minor pentatonic)
{
  const scale = [74, 77, 79, 81, 84, 86, 89, 91, 93, 96];
  let t = 0.05;
  let k = 0;
  while (t < 2.82) {
    const m = scale[Math.floor(rnd() * scale.length)];
    const g = 0.036 + 0.036 * rnd() + 0.02 * (t / 3);
    voice(t, 0.075, { freq: midi(m), wave: 'square', gain: g, pan: (rnd() * 2 - 1) * 0.7, rev: 0.2, dly: 0.22, attack: 0.001, decay: 34, release: 0.01, cutoff: 2600, q: 0.6 });
    if (k % 4 === 2) voice(t + 0.0625, 0.05, { freq: midi(m + 12), wave: 'sin', gain: g * 0.8, pan: 0.4, rev: 0.25, attack: 0.001, decay: 40, release: 0.01 });
    t += [0.0625, 0.0625, 0.125, 0.0625, 0.09375][Math.floor(rnd() * 5)];
    k++;
  }
}
// construction thumps synced to the building wave
for (const [t, g] of [[0.05, 0.15], [0.32, 0.12], [0.58, 0.13], [0.84, 0.12], [1.10, 0.13], [1.36, 0.12], [1.62, 0.13], [1.90, 0.14]]) {
  kick(t, g, { tone: 40, decay: 11, punch: 60, dur: 0.3, click: 0.25 });
  voice(t, 0.16, { freq: midi(50 + [0, 7, 3, 10][Math.round(t * 10) % 4]), wave: 'tri', gain: 0.04, pan: (rnd() - 0.5) * 0.5, rev: 0.35, attack: 0.002, decay: 22, release: 0.02 });
}
// riser into the dive
sweep(1.45, 1.55, { f0: 260, f1: 5200, gain: 0.17, q: 0.42, shape: 'up', pan: -0.2, rev: 0.3 });
sweep(1.55, 1.45, { f0: 320, f1: 6000, gain: 0.14, q: 0.45, shape: 'up', pan: 0.2, rev: 0.3 });
voice(1.55, 1.45, { freq: midi(50), freqEnd: midi(62), wave: 'saw2', gain: 0.055, pan: 0, rev: 0.35, attack: 0.25, release: 0.02, cutoff: 600, cutoffEnd: 3600, q: 0.6 });
sweep(2.35, 0.65, { f0: 4500, f1: 9000, gain: 0.12, q: 0.4, type: 'high', shape: 'up', pan: 0, rev: 0.25 });

// ==== 3.0 – 9.0 s : FPV dive groove (120 BPM) ================================
impact(3.0, 0.62, { sub: 36 });
kick(3.0, 0.42);
crash(3.0, 0.15, 1.4, -0.1);
sweep(3.0, 0.7, { f0: 2600, f1: 260, gain: 0.14, q: 0.5, shape: 'down', pan: -0.2, rev: 0.3 });
addRain(3.0, 15.0, 0.038);

const diveChords = [CH.Dm, CH.Bb, CH.C];
const diveBassPattern = [0, 0, 12, 0, 7, 0, 12, 7, 0, 0, 12, 0, 7, 12, 0, 7];
for (let b = 0; b < 3; b++) {
  const s = 3 + b * 2;
  const chord = diveChords[b];
  padChord(s, 2.0, chord, 0.068, { cutoff: 1200 + b * 320, cutoffEnd: 1700 + b * 360, attack: 0.08, release: 0.35, rev: 0.45, detune: 8, envCut: 350 });
  // bass: 8th notes
  for (let k = 0; k < 16; k++) {
    const t = s + k * 0.125;
    const m = chord.bass + diveBassPattern[k];
    const open = (k % 4 === 0);
    bassNote(t, 0.115, m, open ? 0.19 : 0.16, { cutoff: 300, cutoffEnd: 560, envCut: 500 + b * 110, drive: 0.55 });
  }
  // kick / clap / hats
  for (let k = 0; k < 4; k++) kick(s + k * BEAT, 0.40, { tone: 46, decay: 9 });
  clap(s + 0.5, 0.20); clap(s + 1.5, 0.21);
  hatPattern(s, s + 2.0, 0.036);
  // arp 16ths
  arpBar(s, chord, 0.050, { cutoff: 1500 + b * 380, cutoffEnd: 2400 + b * 520, dly: 0.42, rev: 0.25, envCut: 1500 });
  // snare-ish offbeat ghost
  hat(s + 0.25, 0.075, { open: true, pan: 0.3 });
  hat(s + 1.25, 0.075, { open: true, pan: -0.3 });
}
// dive whooshes + transition riser into 2026
sweep(4.1, 1.1, { f0: 300, f1: 1900, gain: 0.12, q: 0.6, shape: 'whoosh', pan: -0.15, rev: 0.35 });
sweep(4.2, 1.1, { f0: 420, f1: 2400, gain: 0.10, q: 0.6, shape: 'whoosh', pan: 0.2, rev: 0.35 });
sweep(8.15, 0.85, { f0: 420, f1: 5600, gain: 0.19, q: 0.45, shape: 'up', pan: -0.15, rev: 0.3 });
sweep(8.25, 0.75, { f0: 520, f1: 6400, gain: 0.16, q: 0.45, shape: 'up', pan: 0.15, rev: 0.3 });
voice(8.2, 0.8, { freq: midi(48), freqEnd: midi(62), wave: 'saw2', gain: 0.06, pan: 0, rev: 0.35, attack: 0.15, release: 0.02, cutoff: 700, cutoffEnd: 3800, q: 0.6 });

// ==== 9.0 – 11.8 s : giant 2026 (dark half-time) =============================
impact(9.0, 0.78, { sub: 34 });
kick(9.0, 0.46, { tone: 42, decay: 7 });
crash(9.0, 0.12, 1.8, 0.1);
padChord(9.0, 2.9, CH.Dm, 0.085, { cutoff: 520, cutoffEnd: 720, attack: 0.06, release: 0.4, rev: 0.55, detune: 11, envCut: 160 });
// dark reese bass + holo hum
for (const [t, m, dur] of [[9.0, 38, 1.0], [10.0, 38, 0.9], [11.0, 36, 0.45], [11.5, 37, 0.28]]) {
  voice(t, dur, { freq: midi(m), wave: 'saw', gain: 0.16, pan: -0.15, rev: 0.04, attack: 0.02, release: 0.08, cutoff: 210, cutoffEnd: 330, q: 0.7, detune: -12, drive: 0.7 });
  voice(t, dur, { freq: midi(m), wave: 'saw', gain: 0.16, pan: 0.15, rev: 0.04, attack: 0.02, release: 0.08, cutoff: 210, cutoffEnd: 330, q: 0.7, detune: 12, drive: 0.7 });
  voice(t, dur, { freq: midi(m - 12), wave: 'sin', gain: 0.16, pan: 0, rev: 0, attack: 0.02, release: 0.08 });
}
voice(9.05, 2.7, { freq: midi(69), wave: 'saw', gain: 0.035, pan: -0.3, rev: 0.5, attack: 0.5, release: 0.4, cutoff: 900, cutoffEnd: 1300, q: 0.7, vib: 0.01, vibRate: 4.1 });
voice(9.05, 2.7, { freq: midi(76), wave: 'sin', gain: 0.045, pan: 0.3, rev: 0.5, attack: 0.7, release: 0.4, vib: 0.012, vibRate: 5.3 });
for (let k = 0; k < 6; k++) kick(9.0 + k * 0.5, k === 0 ? 0.44 : 0.34, { tone: 44, decay: 9 });
for (const t of [9.5, 10.5, 11.5]) clap(t, 0.15, { rev: 0.4 });
hatPattern(9.0, 11.3, 0.028);
arpBar(9.0, CH.Dm, 0.040, { cutoff: 1200, cutoffEnd: 2100, dly: 0.5, rev: 0.35, step: 0.25, octave: 0, envCut: 900 });
arpBar(11.0, CH.Bb, 0.036, { cutoff: 1300, cutoffEnd: 2400, dly: 0.5, rev: 0.35, step: 0.25, octave: 0, envCut: 900 });
// accelerating snare roll 11.0 → 11.8
for (let k = 0; k < 16; k++) {
  const u = k / 15;
  const t = 11.0 + 0.8 * Math.pow(u, 1.35);
  clap(t, 0.045 + 0.11 * u, { dur: 0.16, rev: 0.3 });
}
sweep(10.9, 0.9, { f0: 500, f1: 5200, gain: 0.12, q: 0.5, shape: 'up', pan: 0, rev: 0.3 });

// ==== 11.8 – 15.0 s : 2026 shatters ==========================================
impact(11.8, 0.72, { sub: 36 });
crash(11.8, 0.14, 1.4, -0.15);
// glass / shard cascade
{
  const scale = [86, 88, 90, 93, 95, 98, 100, 102, 105, 107];
  for (let k = 0; k < 96; k++) {
    const u = Math.pow(rnd(), 1.7);
    const t = SHATTER_T + 0.01 + u * 2.55 + rnd() * 0.05;
    const m = scale[Math.floor(rnd() * scale.length)];
    const g = 0.055 * (1 - 0.68 * (t - SHATTER_T) / 2.7) * (0.55 + 0.45 * rnd());
    bell(t, 0.25 + rnd() * 0.55, midi(m) * (0.996 + rnd() * 0.008), {
      gain: g, pan: (rnd() * 2 - 1) * 0.85, rev: 0.45, dly: 0.12,
      ratio: 2.1 + rnd() * 3.2, index: 1.4 + rnd() * 2.4, idxDecay: 9, decay: 8 + rnd() * 9, glass: true,
    });
  }
  for (const [t, g] of [[11.8, 0.16], [11.98, 0.11], [12.2, 0.08], [12.55, 0.055], [12.95, 0.04]]) {
    sweep(t, 0.32, { f0: 7000, f1: 2400, gain: g, q: 0.35, type: 'high', shape: 'down', pan: (rnd() - 0.5) * 1.2, rev: 0.4 });
  }
}
// hollow aftermath + release
padChord(11.8, 2.4, CH.Dm, 0.072, { cutoff: 480, cutoffEnd: 900, attack: 0.05, release: 1.0, rev: 0.65, detune: 14, envCut: 140 });
voice(11.85, 1.94, { freq: midi(69), freqEnd: midi(45), wave: 'saw2', gain: 0.065, pan: -0.2, rev: 0.5, attack: 0.05, release: 0.2, cutoff: 900, cutoffEnd: 320, q: 0.75, vib: 0.02, vibRate: 4.4, detune: -9 });
voice(11.85, 1.94, { freq: midi(76), freqEnd: midi(52), wave: 'saw2', gain: 0.045, pan: 0.25, rev: 0.5, attack: 0.08, release: 0.2, cutoff: 1100, cutoffEnd: 360, q: 0.75, vib: 0.025, vibRate: 5.1, detune: 9 });
for (const t of [12.0, 12.5, 13.0]) kick(t, 0.30, { tone: 40, decay: 11, click: 0.2 });
for (let k = 0; k < 5; k++) clap(12.0 + k * 0.5, 0.06 + 0.02 * k, { dur: 0.2, rev: 0.4 });
// riser 13.0 → 15.0 + ticking build
sweep(12.9, 2.1, { f0: 240, f1: 4400, gain: 0.19, q: 0.45, shape: 'up', pan: -0.15, rev: 0.3 });
sweep(13.3, 1.7, { f0: 360, f1: 6000, gain: 0.15, q: 0.45, shape: 'up', pan: 0.15, rev: 0.3 });
voice(13.0, 2.0, { freq: midi(50), freqEnd: midi(62), wave: 'saw2', gain: 0.062, pan: 0, rev: 0.35, attack: 0.5, release: 0.03, cutoff: 520, cutoffEnd: 3800, q: 0.6, vib: 0.004 });
voice(13.8, 1.2, { freq: midi(57), freqEnd: midi(69), wave: 'saw', gain: 0.042, pan: -0.3, rev: 0.35, attack: 0.4, release: 0.03, cutoff: 700, cutoffEnd: 4200, q: 0.6 });
for (let k = 0; k < 16; k++) {
  const t = 13.2 + k * 0.1125;
  const u = k / 15;
  const m = [62, 65, 69, 74, 69, 65, 62, 65, 69, 74, 77, 74, 69, 74, 77, 81][k];
  voice(t, 0.10, { freq: midi(m), wave: 'square', gain: 0.026 + 0.045 * u, pan: k % 2 ? 0.35 : -0.35, rev: 0.3, dly: 0.3, attack: 0.002, decay: 18, release: 0.02, cutoff: 1500 + 3200 * u, q: 0.6 });
}
sweep(14.2, 0.8, { f0: 3200, f1: 9500, gain: 0.14, q: 0.4, type: 'high', shape: 'up', pan: 0, rev: 0.25 });

// ==== 15.0 – 20.0 s : countdown 5 → 1 ========================================
const countPitches = [62, 64, 65, 67, 69]; // D4 E4 F4 G4 A4
const countFreqs = [38, 37, 36, 35, 34];   // sub drop per hit
function countdownHit(t, i) {
  kick(t, 0.56, { tone: countFreqs[i], decay: 6.2, punch: 120, dur: 0.65, click: 0.75 });
  bell(t, 1.5, midi(countPitches[i]), { gain: 0.20, pan: -0.12, rev: 0.55, ratio: 2.76, index: 3.4, idxDecay: 3.8, decay: 2.4 });
  bell(t, 1.3, midi(countPitches[i] + 12), { gain: 0.075, pan: 0.3, rev: 0.55, ratio: 3.4, index: 1.8, idxDecay: 5.0, decay: 3.0, glass: true });
  clap(t, 0.14, { dur: 0.3, rev: 0.45 });
  sweep(t, 0.5, { f0: 5200, f1: 400, gain: 0.10, q: 0.4, shape: 'down', pan: 0.1, rev: 0.35 });
}
padChord(15.0, 5.0, { pad: [50, 53, 57, 64] }, 0.066, { cutoff: 520, cutoffEnd: 1500, attack: 0.25, release: 0.2, rev: 0.6, detune: 12, envCut: 200 });
for (let i = 0; i < 5; i++) {
  const t = COUNTDOWN_START + i;
  countdownHit(t, i);
  if (i < 4) {
    // heartbeat + clock ticks between hits
    kick(t + 0.5, 0.22, { tone: 44, decay: 11, punch: 70, dur: 0.32, click: 0.15 });
    for (let k = 1; k < 4; k++) {
      const tt = t + k * 0.25;
      voice(tt, 0.05, { freq: 1760, wave: 'sin', gain: 0.030 + k * 0.004, pan: k % 2 ? 0.4 : -0.4, rev: 0.25, dly: 0.22, attack: 0.001, decay: 60, release: 0.01 });
    }
    // pulsing sub
    voice(t + 0.5, 0.42, { freq: midi(38 - i), wave: 'saw2', gain: 0.10, pan: 0, rev: 0.03, attack: 0.01, release: 0.08, cutoff: 220, cutoffEnd: 360, q: 0.65, drive: 0.65, sub: 0.5 });
  }
}
// rising tension arp + riser across the countdown
for (let k = 0; k < 38; k++) {
  const t = 15.0 + k * 0.125;
  if (t >= 19.95) break;
  const u = (t - 15.0) / 5.0;
  const seq = [62, 65, 69, 74, 76, 74, 69, 65, 64, 67, 71, 76, 79, 76, 71, 67, 65, 69, 72, 77, 81, 77, 72, 69, 67, 71, 74, 79, 83, 79, 74, 71, 69, 72, 76, 81, 84, 81];
  const m = seq[k % seq.length];
  voice(t, 0.115, { freq: midi(m), wave: 'saw2', gain: 0.028 + 0.048 * u, pan: k % 2 ? 0.32 : -0.32, rev: 0.28, dly: 0.36, attack: 0.002, decay: 17, release: 0.02, cutoff: 900 + 3400 * u, cutoffEnd: 1500 + 4000 * u, q: 0.55, envCut: 900 + 900 * u, envCutDecay: 18 });
}
sweep(17.6, 2.4, { f0: 220, f1: 5200, gain: 0.20, q: 0.45, shape: 'up', pan: -0.15, rev: 0.3 });
sweep(18.0, 2.0, { f0: 300, f1: 7000, gain: 0.16, q: 0.45, shape: 'up', pan: 0.15, rev: 0.3 });
voice(17.8, 2.2, { freq: midi(45), freqEnd: midi(57), wave: 'saw2', gain: 0.068, pan: 0, rev: 0.35, attack: 0.9, release: 0.02, cutoff: 380, cutoffEnd: 4200, q: 0.65, vib: 0.008, vibRate: 5.8 });
for (let k = 0; k < 16; k++) {
  const u = k / 15;
  const t = 18.0 + 2.0 * Math.pow(u, 1.18);
  if (t > 19.93) break;
  clap(t, 0.03 + 0.105 * u, { dur: 0.14, rev: 0.3 });
}
sweep(19.0, 0.98, { f0: 1800, f1: 11000, gain: 0.15, q: 0.4, type: 'high', shape: 'up', pan: 0, rev: 0.25 });

// ==== 20.0 – 21.0 s : hard silence (zeroed in master) ========================

// ==== 21.0 – 26.0 s : golden shockwave / 2027 ================================
impact(21.0, 0.86, { sub: 38 });
kick(21.0, 0.52, { tone: 48, decay: 8 });
crash(21.0, 0.20, 2.2, 0.0);
padChord(21.0, 1.05, CH.D, 0.12, { cutoff: 4200, cutoffEnd: 3800, attack: 0.006, release: 0.35, rev: 0.5, detune: 8 });
[74, 78, 81, 86, 90, 93].forEach((m, i) => bell(21.0 + i * 0.052, 1.3, midi(m), { gain: 0.12, pan: -0.4 + i * 0.16, rev: 0.55, dly: 0.25, ratio: 3.2, index: 2.2, idxDecay: 4.5, decay: 2.8, glass: true }));
addRain(21.0, 27.4, 0.032);

const newBars = [
  { s: 21.0, ch: CH.D }, { s: 22.0, ch: CH.Bm }, { s: 23.0, ch: CH.G }, { s: 24.0, ch: CH.A }, { s: 25.0, ch: CH.D },
];
for (let b = 0; b < newBars.length; b++) {
  const { s, ch } = newBars[b];
  padChord(s, 1.0, ch, 0.072, { cutoff: 2300, cutoffEnd: 2900, attack: 0.025, release: 0.22, rev: 0.45, detune: 7, envCut: 500 });
  const isLast = b === newBars.length - 1;
  const pat = isLast ? [0, 0, 12, 0, 7, 12, 0, 7] : [0, 0, 12, 0, 7, 0, 12, 7];
  for (let k = 0; k < 8; k++) {
    const t = s + k * 0.125;
    bassNote(t, 0.115, ch.bass + pat[k], k % 4 === 0 ? 0.20 : 0.17, { cutoff: 360, cutoffEnd: 640, envCut: 720, drive: 0.55 });
  }
  arpBar(s, ch, 0.048, { cutoff: 3000, cutoffEnd: 4600, dly: 0.4, rev: 0.24, envCut: 2000, octave: 0 });
  if (b === 0 || b === 2 || b === 4) crash(s, 0.11, 1.4, b === 2 ? -0.15 : 0.15);
}
// celebrating groove: kicks, claps, hats 21.0 → 26.0
for (let k = 0; k < 10; k++) {
  const t = 21.0 + k * 0.5;
  kick(t, k % 2 === 0 ? 0.44 : 0.40, { tone: 47, decay: 10 });
  if (k % 2 === 1) clap(t, 0.19, { dur: 0.3, rev: 0.35 });
}
hatPattern(21.0, 26.0, 0.038);
for (let k = 0; k < 10; k++) hat(21.25 + k * 0.5, 0.065, { open: true, pan: k % 2 ? 0.3 : -0.3 });
// snare roll into the resolution at 26.0
for (let k = 0; k < 8; k++) clap(25.5 + k * 0.0625, 0.05 + k * 0.012, { dur: 0.13, rev: 0.3 });

// Lead melody (D major), aligned to the 1 s harmonic bars: D | Bm | G | A | D.
const melodyBars = [
  // 21.0 D
  [21.0, 0.5, 78], [21.5, 0.25, 81], [21.75, 0.25, 83],
  // 22.0 Bm
  [22.0, 0.25, 81], [22.25, 0.25, 78], [22.5, 0.5, 74], [23.0 - 0.25, 0.25, 78],
  // 23.0 G
  [23.0, 0.5, 79], [23.5, 0.25, 83], [23.75, 0.25, 86],
  // 24.0 A
  [24.0, 0.25, 85], [24.25, 0.25, 88], [24.5, 0.5, 85], [25.0 - 0.25, 0.25, 81],
  // 25.0 D
  [25.0, 0.5, 86], [25.5, 0.25, 81], [25.75, 0.25, 78],
];
for (const [t, d, m] of melodyBars) {
  leadNote(t, d * 0.94, m, 0.115, { pan: 0.05 });
  leadNote(t, d * 0.94, m - 12, 0.040, { pan: -0.25, rev: 0.28, dly: 0.18, cutoff: 2000 });
}
// firework SFX synced with every burst in the timeline
for (const b of FIREWORKS) {
  const pan = clamp((b.x - 0.5) * 1.7, -0.9, 0.9);
  const g = 0.085 + (b.n / 140) * 0.075;
  // launch thump
  kick(b.t, g * 1.15, { tone: 64, decay: 13, punch: 90, dur: 0.32, click: 0.4, pan });
  // crackling tail
  const dur = 1.15;
  const n = Math.floor(dur * SR);
  const s0 = Math.round(b.t * SR);
  let low = 0, band = 0, crack = 0;
  const crnd = mulberry32(Math.floor(b.t * 1000) + 77);
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= N) continue;
    const tt = i / SR;
    if (crnd() < 0.006 + 0.010 * Math.exp(-tt * 2.5)) crack = 1;
    crack *= 0.86;
    const nz = crnd() * 2 - 1;
    const ff = 0.62;
    low += ff * band; const high = nz - low - 0.5 * band; band += ff * high;
    const env = Math.exp(-tt * 4.6) * (0.35 + 0.65 * crack) + 0.35 * Math.exp(-tt * 22);
    const v = (high * 0.55 + nz * crack * 0.35) * env * g * 1.1;
    const gl = Math.sqrt((1 - pan) * 0.5), gr = Math.sqrt((1 + pan) * 0.5);
    L[idx] += v * gl; R[idx] += v * gr;
    REV_L[idx] += v * gl * 0.35; REV_R[idx] += v * gr * 0.35;
  }
  // golden sparkle chime
  bell(b.t + 0.04, 0.9, midi(86 + (Math.floor(b.x * 13) % 5) * 2), { gain: g * 0.55, pan: pan * 0.7, rev: 0.5, ratio: 3.1, index: 1.5, decay: 4.0, glass: true });
}

// ==== 26.0 – 28.0 s : the future, compiling ==================================
kick(26.0, 0.32, { tone: 44, decay: 10, click: 0.2 });
crash(26.0, 0.085, 2.0, 0.0);
padChord(26.0, 2.05, { pad: [50, 57, 62, 66, 69, 76] }, 0.105, { cutoff: 1400, cutoffEnd: 2600, attack: 0.16, release: 0.8, rev: 0.62, detune: 9, envCut: 450 });
for (const [m, f] of [[38, 0], [50, 1]]) voice(26.0, 1.9, { freq: midi(m), wave: 'sin', gain: 0.12, pan: 0, rev: 0.08, attack: 0.04, release: 0.6 });
// shimmering resolution arpeggio
[74, 78, 81, 86, 88, 90, 93, 98, 102].forEach((m, i) => {
  bell(26.03 + i * 0.072, 1.5, midi(m), { gain: 0.085 * (1 - i * 0.055), pan: -0.5 + i * 0.125, rev: 0.6, dly: 0.25, ratio: 2.4, index: 1.9, idxDecay: 4.4, decay: 2.2 + i * 0.12, glass: true });
});
// compile ticks
for (let k = 0; k < 20; k++) {
  const t = 26.14 + k * 0.055;
  if (t > 27.10) break;
  const u = k / 19;
  const m = [86, 90, 93, 98, 93, 90][k % 6] + (k % 5 === 0 ? 12 : 0);
  voice(t, 0.06, { freq: midi(m), wave: 'square', gain: 0.022 + 0.018 * u, pan: k % 2 ? 0.42 : -0.42, rev: 0.25, dly: 0.3, attack: 0.001, decay: 32, release: 0.012, cutoff: 3200 + 1800 * u, q: 0.55 });
}
sweep(26.4, 0.78, { f0: 900, f1: 5200, gain: 0.085, q: 0.5, shape: 'up', pan: 0.1, rev: 0.35 });
// BUILD SUCCESSFUL at 27.18
[86, 90, 93, 98, 102].forEach((m, i) => bell(27.18 + i * 0.055, 1.4, midi(m), { gain: 0.105, pan: -0.35 + i * 0.18, rev: 0.62, dly: 0.22, ratio: 3.0, index: 2.3, idxDecay: 4.0, decay: 2.3, glass: true }));
voice(27.18, 0.9, { freq: midi(50), wave: 'sin', gain: 0.16, pan: 0, rev: 0.08, attack: 0.005, release: 0.4, decay: 3.2, sustain: 0.25 });
crash(27.18, 0.055, 1.0, 0.2);
padChord(27.15, 0.86, { pad: [50, 57, 62, 66, 69, 74] }, 0.07, { cutoff: 2800, attack: 0.05, release: 0.5, rev: 0.6, detune: 8 });
voice(27.2, 0.78, { freq: midi(69), wave: 'saw2', gain: 0.045, pan: -0.1, rev: 0.55, dly: 0.25, attack: 0.08, release: 0.5, cutoff: 1800, cutoffEnd: 800, q: 0.6, vib: 0.008, vibRate: 5.0 });
for (let k = 0; k < 6; k++) bell(27.32 + k * 0.07, 0.9, midi([86, 90, 93, 98, 102, 105][k]), { gain: 0.05 * (1 - k * 0.08), pan: (k % 2 ? 0.45 : -0.45), rev: 0.65, dly: 0.2, ratio: 3.2, index: 1.4, decay: 3.4, glass: true });

// ---------------------------------------------------------------------------
// FX buses: ping-pong delay + Schroeder reverb
// ---------------------------------------------------------------------------
{
  const D = Math.round(0.375 * SR);
  const dl = new Float32Array(D), dr = new Float32Array(D);
  let lpL = 0, lpR = 0, pos = 0;
  for (let i = 0; i < N; i++) {
    const oL = dl[pos], oR = dr[pos];
    const inL = DLY_L[i] + oR * 0.40;
    const inR = DLY_R[i] + oL * 0.40;
    lpL += (inL - lpL) * 0.42; lpR += (inR - lpR) * 0.42;
    dl[pos] = lpL; dr[pos] = lpR;
    L[i] += oL * 0.80; R[i] += oR * 0.80;
    pos++; if (pos >= D) pos = 0;
  }
}

function reverbChannel(input, delaysMs, allpassMs, fb = 0.865, damp = 0.24) {
  const out = new Float32Array(N);
  const combs = delaysMs.map((ms) => ({
    buf: new Float32Array(Math.round((ms / 1000) * SR)),
    pos: 0, filt: 0, len: Math.round((ms / 1000) * SR),
  }));
  const aps = allpassMs.map((ms) => ({
    buf: new Float32Array(Math.round((ms / 1000) * SR)),
    pos: 0, len: Math.round((ms / 1000) * SR),
  }));
  for (let i = 0; i < N; i++) {
    const x = input[i];
    let sum = 0;
    for (let c = 0; c < combs.length; c++) {
      const cb = combs[c];
      const y = cb.buf[cb.pos];
      cb.filt = y * (1 - damp) + cb.filt * damp;
      cb.buf[cb.pos] = x + cb.filt * fb;
      cb.pos++; if (cb.pos >= cb.len) cb.pos = 0;
      sum += y;
    }
    sum *= 0.25;
    for (let a = 0; a < aps.length; a++) {
      const ap = aps[a];
      const y = ap.buf[ap.pos];
      const v = sum + y * 0.5;
      ap.buf[ap.pos] = v;
      ap.pos++; if (ap.pos >= ap.len) ap.pos = 0;
      sum = y - v * 0.5;
    }
    out[i] = sum;
  }
  return out;
}

{
  const wetL = reverbChannel(REV_L, [29.7, 37.1, 41.1, 43.7], [5.0, 1.7]);
  const wetR = reverbChannel(REV_R, [30.9, 35.3, 39.7, 45.1], [5.6, 2.1]);
  const wetGain = 0.95;
  for (let i = 0; i < N; i++) {
    L[i] += wetL[i] * wetGain;
    R[i] += wetR[i] * wetGain;
  }
}

// ---------------------------------------------------------------------------
// Master: fades, hard blackout 20–21 s, level report, normalise, WAV export
// ---------------------------------------------------------------------------
for (let i = 0; i < N; i++) {
  const t = i / SR;
  let g = 1;
  if (t < 0.012) g *= t / 0.012;
  if (t >= 19.965 && t < 20.0) g *= clamp((20.0 - t) / 0.035, 0, 1);
  if (t >= 20.0 && t < 21.0) g = 0;
  if (t >= 21.0 && t < 21.004) g *= (t - 21.0) / 0.004;
  if (t >= 27.68) g *= clamp(1 - (t - 27.68) / (28.0 - 27.68), 0, 1);
  L[i] *= g; R[i] *= g;
}

// Section loudness report (pre-normalisation)
function analyze() {
  const sections = [
    ['build', 0, 3], ['dive', 3, 9], ['year2026', 9, 15], ['countdown', 15, 20],
    ['blackout', 20, 21], ['newyear', 21, 26], ['future', 26, 28],
  ];
  const rows = [];
  let peak = 0;
  for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  for (const [name, a, b] of sections) {
    let sum = 0, pk = 0, count = 0;
    const i0 = Math.round(a * SR), i1 = Math.round(b * SR);
    for (let i = i0; i < i1; i++) {
      const l = L[i], r = R[i];
      sum += l * l + r * r; count += 2;
      pk = Math.max(pk, Math.abs(l), Math.abs(r));
    }
    const rms = Math.sqrt(sum / Math.max(1, count));
    rows.push({ name, rmsDb: rms > 0 ? +(20 * Math.log10(rms)).toFixed(2) : '-inf', peak: +pk.toFixed(4), peakDb: pk > 0 ? +(20 * Math.log10(pk)).toFixed(2) : '-inf' });
  }
  return { peak: +peak.toFixed(4), rows };
}

const pre = analyze();
console.log('Pre-master:', JSON.stringify(pre));

// Gentle soft-knee limiter then normalise to -0.5 dBFS.
const DRIVE = 1.05;
let peak = 0;
for (let i = 0; i < N; i++) {
  L[i] = Math.tanh(L[i] * DRIVE) / DRIVE;
  R[i] = Math.tanh(R[i] * DRIVE) / DRIVE;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const norm = peak > 1e-6 ? 0.944 / peak : 1;
for (let i = 0; i < N; i++) { L[i] *= norm; R[i] *= norm; }
// Guarantee exact digital silence in the blackout window after processing.
for (let i = Math.round(20.0 * SR); i < Math.round(21.0 * SR); i++) { L[i] = 0; R[i] = 0; }
for (let i = 0; i < 4; i++) { L[i] = 0; R[i] = 0; L[N - 1 - i] = 0; R[N - 1 - i] = 0; }

const post = analyze();
console.log('Post-master:', JSON.stringify(post));

// Write 16-bit stereo WAV
const out = Buffer.alloc(44 + N * 4);
out.write('RIFF', 0); out.writeUInt32LE(36 + N * 4, 4); out.write('WAVE', 8);
out.write('fmt ', 12); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22);
out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34);
out.write('data', 36); out.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  const l = clamp(L[i], -1, 1), r = clamp(R[i], -1, 1);
  out.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  out.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
fs.mkdirSync(path.join(ROOT, 'out', 'report'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'out', 'report', 'audio-report.json'), JSON.stringify({ sampleRate: SR, channels: 2, duration: DURATION, samples: N, preMaster: pre, postMaster: post, output: path.relative(ROOT, OUT) }, null, 2));
console.log(`Wrote ${OUT} (${(out.length / 1024 / 1024).toFixed(2)} MB, ${N} samples @ ${SR} Hz)`);
