// Shared, deterministic timeline for NOVA//2027 (28 s, 16:9).
// Pure JS so the browser renderer and the Node audio synthesiser use one source of truth.

export const DURATION = 28.0;
export const DEFAULT_SEED = 2027;
export const FPS = 30;
export const BPM = 120;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;

export const SECTIONS = [
  { id: 'build',     start: 0.0,  end: 3.0,  label: '代码创城' },
  { id: 'dive',      start: 3.0,  end: 9.0,  label: '霓虹雨夜 · FPV 穿越' },
  { id: 'year2026',  start: 9.0,  end: 15.0, label: '2026 解体' },
  { id: 'countdown', start: 15.0, end: 20.0, label: '倒数 5 → 1' },
  { id: 'blackout',  start: 20.0, end: 21.0, label: '黑场静音' },
  { id: 'newyear',   start: 21.0, end: 26.0, label: '金色冲击波 · 2027' },
  { id: 'future',    start: 26.0, end: 28.0, label: '未来 · 正在编译' },
];

export const BLACKOUT_START = 20.0;
export const BLACKOUT_END = 21.0;
export const SHOCK_T = 21.0;
export const SHATTER_T = 11.8;
export const COUNTDOWN_START = 15.0;
export const COUNTDOWN_DIGITS = [5, 4, 3, 2, 1];
export const HOLO_FOCUS = [0.0, 56.0, -182.0];
export const WAVE_SPEED = 120.0;

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (x) => 1 - Math.pow(1 - clamp(x), 3);
export const easeInCubic = (x) => Math.pow(clamp(x), 3);
export const easeInOut = (x) => {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sectionAt(t) {
  for (const s of SECTIONS) if (t >= s.start && t < s.end) return s;
  return SECTIONS[SECTIONS.length - 1];
}

// Firework bursts, shared by visuals and sound. x/y are fractions of the screen (y from top),
// radius is a fraction of frame height.
export const FIREWORKS = [
  { t: 21.28, x: 0.19, y: 0.27, r: 0.21, cols: ['gold', 'amber'], n: 110, life: 2.1 },
  { t: 21.28, x: 0.81, y: 0.25, r: 0.22, cols: ['cyan', 'ice'], n: 110, life: 2.1 },
  { t: 21.78, x: 0.50, y: 0.105, r: 0.24, cols: ['gold', 'white'], n: 132, life: 2.3 },
  { t: 22.28, x: 0.12, y: 0.20, r: 0.18, cols: ['magenta', 'violet'], n: 96, life: 2.0 },
  { t: 22.28, x: 0.88, y: 0.19, r: 0.18, cols: ['gold', 'amber'], n: 96, life: 2.0 },
  { t: 22.78, x: 0.31, y: 0.10, r: 0.17, cols: ['teal', 'cyan'], n: 92, life: 1.9 },
  { t: 22.78, x: 0.69, y: 0.10, r: 0.17, cols: ['gold', 'white'], n: 92, life: 1.9 },
  { t: 23.28, x: 0.08, y: 0.37, r: 0.17, cols: ['cyan', 'ice'], n: 96, life: 2.0 },
  { t: 23.28, x: 0.92, y: 0.35, r: 0.17, cols: ['magenta', 'violet'], n: 96, life: 2.0 },
  { t: 23.78, x: 0.50, y: 0.085, r: 0.25, cols: ['gold', 'white'], n: 144, life: 2.4 },
  { t: 24.28, x: 0.25, y: 0.13, r: 0.18, cols: ['gold', 'amber'], n: 98, life: 2.0 },
  { t: 24.28, x: 0.75, y: 0.13, r: 0.18, cols: ['teal', 'cyan'], n: 98, life: 2.0 },
  { t: 24.78, x: 0.10, y: 0.25, r: 0.16, cols: ['white', 'ice'], n: 88, life: 1.9 },
  { t: 24.78, x: 0.90, y: 0.23, r: 0.16, cols: ['gold', 'amber'], n: 88, life: 1.9 },
  { t: 25.28, x: 0.34, y: 0.11, r: 0.18, cols: ['magenta', 'violet'], n: 96, life: 2.0 },
  { t: 25.28, x: 0.66, y: 0.11, r: 0.18, cols: ['cyan', 'ice'], n: 96, life: 2.0 },
  { t: 25.70, x: 0.50, y: 0.15, r: 0.26, cols: ['gold', 'white'], n: 150, life: 2.5 },
];

// Camera keyframes: [time, position, target, fovDeg, rollRad]
const CAM_KEYS = [
  [0.0,  [0.0, 54.0, 78.0],  [0.0, 14.0, -70.0],  54, 0.0],
  [1.5,  [3.5, 45.0, 62.0],  [0.0, 16.0, -75.0],  54, 0.01],
  [2.6,  [-3.5, 33.0, 48.0], [0.0, 10.0, -78.0],  58, -0.02],
  [3.0,  [-3.0, 24.0, 40.0], [0.0, 8.0, -80.0],   62, -0.02],
  [3.7,  [2.0, 16.0, 28.0],  [0.0, 6.0, -75.0],   72, 0.08],
  [4.4,  [1.5, 6.2, 14.0],   [0.0, 4.5, -80.0],   84, 0.05],
  [5.0,  [-1.5, 2.9, 2.0],   [0.0, 4.5, -85.0],   88, -0.10],
  [5.8,  [2.8, 2.5, -16.0],  [0.0, 5.5, -90.0],   88, 0.13],
  [6.7,  [-2.8, 2.8, -48.0], [0.5, 6.5, -100.0],  86, -0.13],
  [7.6,  [2.4, 3.3, -84.0],  [0.0, 8.0, -125.0],  84, 0.12],
  [8.4,  [-1.6, 4.8, -120.0],[0.0, 16.0, -160.0], 78, -0.06],
  [9.0,  [0.0, 8.5, -142.0], [0.0, 38.0, -182.0], 64, 0.0],
  [9.6,  [0.0, 10.5, -149.0],[0.0, 46.0, -182.0], 56, 0.0],
  [11.0, [-1.5, 13.0, -147.0],[0.0, 52.0, -182.0],52, 0.0],
  [13.0, [1.5, 16.5, -139.0], [0.0, 56.0, -182.0],52, 0.0],
  [15.0, [0.0, 21.0, -128.0], [0.0, 58.0, -182.0],53, 0.0],
  [17.5, [0.0, 24.5, -117.0], [0.0, 60.0, -182.0],53, 0.0],
  [19.9, [0.0, 28.5, -104.0], [0.0, 62.0, -182.0],53, 0.0],
  // 20.0–21.0 s is a blackout; the camera path stays smooth across the hidden gap.
  [21.0, [0.0, 29.0, -100.0], [0.0, 68.0, -182.0],55, 0.0],
  [22.0, [2.0, 40.0, -68.0],  [0.0, 72.0, -182.0],57, 0.03],
  [23.5, [4.0, 78.0, -18.0],  [0.0, 76.0, -182.0],58, -0.03],
  [25.0, [-3.0, 128.0, 22.0], [0.0, 80.0, -182.0],58, 0.03],
  [26.0, [0.0, 152.0, 34.0],  [0.0, 118.0, -182.0],56, 0.0],
  [27.0, [0.0, 170.0, 16.0],  [0.0, 124.0, -182.0],52, 0.0],
  [28.0, [0.0, 184.0, 0.0],   [0.0, 130.0, -182.0],50, 0.0],
];

function hermiteScalar(p0, p1, m0, m1, h, u) {
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * h * m1;
}

function hermiteVec(a, b, ma, mb, h, u) {
  return a.map((_, i) => hermiteScalar(a[i], b[i], ma[i], mb[i], h, u));
}

function tangent(keyIdx, field) {
  const n = CAM_KEYS.length;
  const i0 = Math.max(0, keyIdx - 1), i1 = Math.min(n - 1, keyIdx + 1);
  const v0 = CAM_KEYS[i0][field], v1 = CAM_KEYS[i1][field];
  const dt = CAM_KEYS[i1][0] - CAM_KEYS[i0][0];
  if (Array.isArray(v0)) return v0.map((x, j) => (v1[j] - x) / dt);
  return [(v1 - v0) / dt];
}

// Smooth pseudo-noise for camera shake (no random jumps, so no temporal flicker).
function shakeNoise(t, s = 0) {
  return Math.sin(t * 1.9 + s * 1.3) * 0.55 + Math.sin(t * 4.3 + s * 2.7 + 1.1) * 0.3 + Math.sin(t * 7.7 + s * 0.7 + 2.3) * 0.15;
}

export function cameraAt(t) {
  const tc = clamp(t, 0, DURATION);
  let i = 0;
  while (i < CAM_KEYS.length - 2 && tc >= CAM_KEYS[i + 1][0]) i++;
  const k0 = CAM_KEYS[i], k1 = CAM_KEYS[i + 1];
  const h = k1[0] - k0[0];
  const u = clamp((tc - k0[0]) / h, 0, 1);
  const pos = hermiteVec(k0[1], k1[1], tangent(i, 1), tangent(i + 1, 1), h, u);
  const target = hermiteVec(k0[2], k1[2], tangent(i, 2), tangent(i + 1, 2), h, u);
  const fov = hermiteScalar(k0[3], k1[3], tangent(i, 3)[0], tangent(i + 1, 3)[0], h, u);
  const roll = hermiteScalar(k0[4], k1[4], tangent(i, 4)[0], tangent(i + 1, 4)[0], h, u);

  // Dive shake: low amplitude, increases with speed after 3.3 s and dies out by 9.1 s.
  const diveEnv = smoothstep(3.2, 4.3, tc) * (1 - smoothstep(8.5, 9.15, tc));
  const shakeAmp = diveEnv * 0.55;
  pos[0] += shakeNoise(tc * 2.6, 1.0) * 0.12 * shakeAmp;
  pos[1] += shakeNoise(tc * 2.9, 2.0) * 0.10 * shakeAmp;
  target[0] += shakeNoise(tc * 2.2, 3.0) * 0.35 * shakeAmp;
  target[1] += shakeNoise(tc * 2.4, 4.0) * 0.30 * shakeAmp;
  let rollShake = shakeNoise(tc * 2.8, 5.0) * 0.012 * diveEnv;

  // Countdown hits: tiny decaying punch on each digit.
  if (tc >= COUNTDOWN_START && tc < BLACKOUT_START) {
    const ph = (tc - COUNTDOWN_START) % 1.0;
    const punch = Math.exp(-ph * 7.0) * smoothstep(0.0, 0.07, ph);
    rollShake += Math.sin(ph * 42.0) * 0.006 * punch;
    target[1] -= 0.35 * punch;
  }
  // Golden impact at 21.0.
  if (tc >= SHOCK_T && tc < 22.4) {
    const dt = tc - SHOCK_T;
    const punch = Math.exp(-dt * 3.4) * smoothstep(0.0, 0.06, dt);
    rollShake += Math.sin(dt * 31.0) * 0.010 * punch;
    pos[1] += Math.sin(dt * 23.0) * 0.18 * punch;
    target[1] += Math.sin(dt * 27.0) * 0.35 * punch;
  }

  return {
    pos,
    target,
    fov,
    roll: roll + rollShake,
    tanHalfFov: Math.tan((fov * Math.PI) / 360),
  };
}

// All uniforms / params needed by renderer and overlay at absolute time t.
export function stateAt(t, seed = DEFAULT_SEED) {
  const tc = clamp(t, 0, DURATION);
  const blackout = tc >= BLACKOUT_START - 1e-9 && tc < BLACKOUT_END - 1e-9;
  const sec = sectionAt(tc);
  const cam = cameraAt(tc);

  const buildAmt = 1 - smoothstep(2.65, 3.2, tc);
  const dim = tc < 15.0 ? 1.0 : tc >= 21.0 ? 1.0 : 1.0 - 0.68 * smoothstep(15.0, 16.0, tc);
  const goldMix = smoothstep(SHOCK_T - 0.02, SHOCK_T + 0.10, tc);
  const futureAmt = smoothstep(25.75, 26.35, tc);
  const waveR = tc < SHOCK_T - 1e-9 ? -1000.0 : (tc - SHOCK_T) * WAVE_SPEED;

  // Exposure is smooth inside every section; hard cuts only at the deliberate blackout.
  let exposure;
  if (tc < 3) exposure = 0.86;
  else if (tc < 9) exposure = 0.82;
  else if (tc < 15) exposure = 0.80;
  else if (tc < 20) exposure = lerp(0.78, 0.68, smoothstep(15, 20, tc));
  else if (tc < 26) exposure = lerp(0.88, 0.82, smoothstep(21, 22.2, tc));
  else exposure = lerp(0.82, 0.76, smoothstep(26, 28, tc));

  // Golden flash: impact + soft beat pulses + tiny bursts on big fireworks.
  let flash = 0;
  if (tc >= SHOCK_T) {
    flash += 1.15 * Math.exp(-(tc - SHOCK_T) * 3.6);
    if (tc < 26.0) {
      const ph = ((tc - SHOCK_T) % BEAT) / BEAT;
      flash += 0.10 * Math.exp(-ph * 6.0);
      for (const b of FIREWORKS) {
        const dt = tc - b.t;
        if (dt >= 0 && dt < 0.6) flash += 0.06 * Math.exp(-dt * 9.0) * (b.n / 100);
      }
    }
  }

  // Hologram / halo parameters around the plaza focus.
  let holoGlow = 0.16, haloAmt = 0.18, haloHue = 0.0;
  if (tc < 3) {
    holoGlow = 0.26; haloAmt = 0.22; haloHue = 0.0;
  } else if (tc < 9) {
    holoGlow = 0.22; haloAmt = 0.16; haloHue = 0.05;
    // Beacon pulse growing as we approach the plaza.
    holoGlow += 0.35 * smoothstep(7.4, 9.0, tc) * (0.75 + 0.25 * Math.sin(tc * 6.0));
  } else if (tc < 15) {
    const decay = 1 - smoothstep(12.2, 14.8, tc);
    holoGlow = 0.25 + 0.85 * decay;
    haloAmt = 0.12 + 0.62 * decay;
    haloHue = 0.0;
  } else if (tc < 20) {
    const ph = (tc - COUNTDOWN_START) % 1.0;
    const pulse = Math.exp(-ph * 3.2) * smoothstep(0.0, 0.10, ph);
    holoGlow = 0.18 + 0.46 * pulse;
    haloAmt = 0.10 + 0.30 * pulse;
    haloHue = 0.35;
  } else if (tc < 26) {
    const ph = ((tc - SHOCK_T) % BEAT) / BEAT;
    holoGlow = 1.0 * (0.82 + 0.18 * Math.exp(-ph * 4.0));
    haloAmt = 0.52 + 0.45 * Math.exp(-(tc - SHOCK_T) * 1.6) + 0.10 * Math.exp(-ph * 4.0);
    haloHue = 1.0;
  } else {
    holoGlow = 0.50 * (1 - 0.35 * smoothstep(26.4, 27.8, tc));
    haloAmt = 0.30;
    haloHue = 2.0;
  }

  const fade = 1 - smoothstep(27.68, 27.95, tc);

  return {
    t: tc,
    seed,
    blackout,
    fade,
    section: sec,
    camera: cam,
    buildAmt,
    dim,
    goldMix,
    futureAmt,
    waveR,
    exposure,
    flash,
    holoGlow,
    haloAmt,
    haloHue,
    focus: HOLO_FOCUS,
  };
}

// Deterministic rain drops for overlay (no RNG at render time).
export function makeRain(seed = 7, countPerLayer = 150, layers = 3) {
  const rnd = mulberry32(seed);
  const drops = [];
  for (let l = 0; l < layers; l++) {
    for (let i = 0; i < countPerLayer; i++) {
      drops.push({
        layer: l,
        x: rnd(),
        y: rnd(),
        speed: 0.65 + rnd() * 0.8,
        len: 0.55 + rnd() * 1.0,
        alpha: 0.10 + rnd() * 0.30,
        thick: 0.7 + rnd() * 1.5,
        phase: rnd() * 10,
      });
    }
  }
  return drops;
}

// Deterministic firework particle sets (computed once, shared by render frames).
export function makeFireworkParticles(seed = 99) {
  const rnd = mulberry32(seed);
  return FIREWORKS.map((b, bi) => {
    const parts = [];
    for (let i = 0; i < b.n; i++) {
      // Fibonacci-ish sphere direction with jitter; bias a little upward.
      const y = 1 - (2 * (i + 0.5)) / b.n;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const ang = i * 2.399963229728653 + rnd() * 0.35;
      const speed = (0.62 + rnd() * 0.45) * (0.9 + 0.2 * rnd());
      parts.push({
        dx: Math.cos(ang) * rad * speed,
        dy: (y * 0.92 + 0.08) * speed,
        col: b.cols[i % b.cols.length],
        size: 0.55 + rnd() * 0.9,
        delay: rnd() * 0.07,
        twinkle: rnd() * 6.28,
        glitter: rnd() < 0.3,
      });
    }
    return { index: bi, ...b, parts };
  });
}
