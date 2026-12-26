// NOVA//2027 — procedural WebGPU cyberpunk city, wet street, volumetric fog and golden wave.
// All code is original and written for this project. Conceptual inspiration only
// (no code or assets copied): greggman/cyber-web-city (MIT) — tiered/setback massing,
// height fog and volumetric in-scattering.

struct Globals {
  res: vec2f,
  time: f32,
  seed: f32,

  camPos: vec3f,
  fovTan: f32,

  camTarget: vec3f,
  roll: f32,

  waveR: f32,      // golden shockwave radius (m); < 0 before 21 s
  goldMix: f32,    // 0 pre-shock, 1 golden era
  dim: f32,        // countdown city dimming
  buildAmt: f32,   // 1 during code-build blueprint phase

  holoGlow: f32,
  haloAmt: f32,
  haloHue: f32,
  exposure: f32,

  focus: vec3f,    // world plaza / hologram focus
  flash: f32,

  futureAmt: f32,
  shockEdge: f32,
  pad0: f32,
  pad1: f32,
};

@group(0) @binding(0) var<uniform> g: Globals;

const K_MIN: i32 = -18;
const K_MAX: i32 = 4;
const ZL: f32 = 26.0;
const PLAZA_A: i32 = -8;   // plaza spans lots -8 and -7 => z in [-208, -156]
const PLAZA_B: i32 = -7;
const PI: f32 = 3.14159265359;

// ---------------------------------------------------------------------------
// Deterministic hashing (PCG)
// ---------------------------------------------------------------------------
fn pcg(v: u32) -> u32 {
  let state = v * 747796405u + 2891336453u;
  let word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}
fn hash1(n: u32) -> f32 { return f32(pcg(n)) * (1.0 / 4294967295.0); }
fn hash2(a: u32, b: u32) -> f32 { return hash1(a ^ pcg(b + 0x9e3779b9u)); }
fn hash3(a: u32, b: u32, c: u32) -> f32 {
  return hash1(a ^ pcg(b + 0x9e3779b9u) ^ pcg(c + 0x85ebca6bu));
}
fn hashCell(ix: i32, iy: i32, seed: u32, salt: u32) -> f32 {
  return hash3(bitcast<u32>(ix) * 2654435761u, bitcast<u32>(iy), seed + salt * 97u);
}

fn palette(i: i32) -> vec3f {
  let k = ((i % 6) + 6) % 6;
  if (k == 0) { return vec3f(1.00, 0.10, 0.52); } // magenta
  if (k == 1) { return vec3f(0.08, 0.82, 1.00); } // cyan
  if (k == 2) { return vec3f(1.00, 0.55, 0.12); } // amber
  if (k == 3) { return vec3f(0.56, 0.26, 1.00); } // violet
  if (k == 4) { return vec3f(0.06, 1.00, 0.68); } // teal
  return vec3f(1.00, 0.20, 0.12);                // red-orange
}

fn lineMask(d: f32, halfW: f32, aa: f32) -> f32 {
  return 1.0 - smoothstep(halfW - aa * 0.5, halfW + aa * 0.5, d);
}

fn haloColor(hue: f32) -> vec3f {
  if (hue < 0.2) { return vec3f(0.22, 0.72, 1.00); }
  if (hue < 0.7) { return vec3f(0.86, 0.42, 1.00); }
  if (hue < 1.5) { return vec3f(1.00, 0.68, 0.24); }
  return vec3f(0.24, 0.95, 0.88);
}

// ---------------------------------------------------------------------------
// City: 6 rows (3 per side) of tiered setback towers along a central avenue.
// ---------------------------------------------------------------------------
struct Bldg {
  a0: vec2f, a1: vec2f,   // podium xz extents
  b0: vec2f, b1: vec2f,   // tower
  c0: vec2f, c1: vec2f,   // tier 2
  d0: vec2f, d1: vec2f,   // crown / mast
  t0: f32, t1: f32, t2: f32, t3: f32,
  grow: f32, ignite: f32, style: f32, hSeed: f32,
  acc1: vec3f, acc2: vec3f, base: vec3f, seed: u32,
};

fn buildDelay(k: i32, row: i32) -> f32 {
  let kn = clamp((f32(k) - f32(K_MIN)) / f32(K_MAX - K_MIN), 0.0, 1.0);
  return -0.06 + 1.82 * (1.0 - kn) + f32(row) * 0.13;
}

fn getBuilding(k: i32, sideIdx: i32, row: i32) -> Bldg {
  let side = f32(sideIdx) * 2.0 - 1.0;
  let baseSeed = pcg((u32(k + 64) * 73856093u) ^ (u32(sideIdx + 1) * 19349663u) ^ (u32(row + 1) * 83492791u) ^ (u32(g.seed) * 2654435761u));
  let hA = hash1(baseSeed + 1u);
  let hB = hash1(baseSeed + 2u);
  let hC = hash1(baseSeed + 3u);
  let hD = hash1(baseSeed + 4u);
  let hE = hash1(baseSeed + 5u);
  let hF = hash1(baseSeed + 6u);
  let hG = hash1(baseSeed + 7u);
  let hH = hash1(baseSeed + 8u);
  let hI = hash1(baseSeed + 9u);
  let hJ = hash1(baseSeed + 10u);
  let hK = hash1(baseSeed + 11u);
  let hL = hash1(baseSeed + 12u);
  let hM = hash1(baseSeed + 13u);
  let hN = hash1(baseSeed + 14u);
  let hO = hash1(baseSeed + 15u);
  let hP = hash1(baseSeed + 16u);
  let hQ = hash1(baseSeed + 17u);

  var b: Bldg;
  let z0 = f32(k) * ZL + 0.9 + 1.5 * hA;
  let z1 = f32(k + 1) * ZL - 0.9 - 1.5 * hB;

  let fr = f32(row);
  var inner = 13.5 + 5.0 * hC;
  if (row == 1) { inner = 39.5 + 6.5 * hC; }
  if (row == 2) { inner = 65.0 + 9.0 * hC; }
  let depth = 22.0 + 6.0 * hD;
  let xIn = side * inner;
  let xOut = side * (inner + depth);
  let xLo = min(xIn, xOut);
  let xHi = max(xIn, xOut);

  b.a0 = vec2f(xLo, z0);
  b.a1 = vec2f(xHi, z1);
  b.t0 = select(11.0 + 11.0 * hE, 14.0 + 12.0 * hE, row == 0);

  let xInset = 1.4 + 1.4 * hF;
  let zInset = 1.7 + 1.4 * hG;
  b.b0 = vec2f(xLo + xInset, z0 + zInset);
  b.b1 = vec2f(xHi - (xInset + 1.3), z1 - zInset);

  var h1Base = 44.0 + 80.0 * hH;
  if (row == 1) { h1Base = 60.0 + 104.0 * hH; }
  if (row == 2) { h1Base = 52.0 + 94.0 * hH; }
  b.t1 = max(b.t0 + 26.0, h1Base);

  let inset2 = 0.15 + 0.11 * hI;
  let cw = b.b1 - b.b0;
  b.c0 = b.b0 + cw * inset2;
  b.c1 = b.b1 - cw * (inset2 + 0.03);
  b.t2 = b.t1 + 10.0 + 24.0 * hJ;

  let mast = hK > 0.50;
  let inset3 = select(0.25 + 0.10 * hL, 0.43 + 0.04 * hL, mast);
  let cw2 = b.c1 - b.c0;
  b.d0 = b.c0 + cw2 * inset3;
  b.d1 = b.c1 - cw2 * inset3;
  b.t3 = b.t2 + select(4.0 + 9.0 * hL, 10.0 + 18.0 * hL, mast);

  b.style = hQ;
  b.hSeed = hP;
  b.seed = baseSeed;

  let pIdx = i32(floor(hM * 6.0));
  b.acc1 = palette(pIdx);
  b.acc2 = palette(pIdx + 1 + i32(floor(hN * 3.0)));
  b.base = mix(vec3f(0.030, 0.034, 0.052), vec3f(0.052, 0.040, 0.062), hO) * (0.65 + 0.7 * hP);

  var grow = 1.0;
  var ignite = 1.0;
  if (g.time < 3.6) {
    let delay = buildDelay(k, row);
    let x = clamp((g.time - delay) / 0.82, 0.0, 1.0);
    grow = max(1.0 - pow(1.0 - x, 3.0), 0.0001);
    ignite = smoothstep(delay + 0.50, delay + 1.25, g.time);
  }
  b.grow = grow;
  b.ignite = ignite;
  return b;
}

struct Hit {
  t: f32,
  n: vec3f,
  id: u32,
};

fn tryBox(ro: vec3f, rd: vec3f, invD: vec3f, bmin: vec3f, bmax: vec3f, tier: u32, idBase: u32, cur: Hit) -> Hit {
  let t0 = (bmin - ro) * invD;
  let t1 = (bmax - ro) * invD;
  let tsm = min(t0, t1);
  let tbg = max(t0, t1);
  let tnv = max(max(tsm.x, tsm.y), tsm.z);
  let tf = min(min(tbg.x, tbg.y), tbg.z);
  if (tnv > 0.002 && tnv < cur.t && tf >= tnv) {
    var n = vec3f(0.0, 0.0, 0.0);
    if (tnv == tsm.x) {
      n = vec3f(-sign(rd.x), 0.0, 0.0);
    } else if (tnv == tsm.y) {
      n = vec3f(0.0, -sign(rd.y), 0.0);
    } else {
      n = vec3f(0.0, 0.0, -sign(rd.z));
    }
    return Hit(tnv, n, idBase | (tier << 9u));
  }
  return cur;
}

fn traceCity(ro: vec3f, rd: vec3f, tMax: f32, maxRow: i32) -> Hit {
  var best = Hit(1e9, vec3f(0.0, 1.0, 0.0), 0u);
  let invD = 1.0 / vec3f(
    select(-1.0, 1.0, rd.x >= 0.0) * max(abs(rd.x), 1e-6),
    select(-1.0, 1.0, rd.y >= 0.0) * max(abs(rd.y), 1e-6),
    select(-1.0, 1.0, rd.z >= 0.0) * max(abs(rd.z), 1e-6)
  );

  let za = ro.z;
  let zb = ro.z + rd.z * tMax;
  var kLo = max(K_MIN, i32(floor(min(za, zb) / ZL)));
  var kHi = min(K_MAX, i32(floor(max(za, zb) / ZL)));
  if (abs(rd.z) < 0.04) {
    let kc = clamp(i32(floor(ro.z / ZL)), K_MIN, K_MAX);
    kLo = max(K_MIN, min(kLo, kc - 1));
    kHi = min(K_MAX, max(kHi, kc + 1));
  }
  if (kLo > kHi) { return best; }

  for (var k = kLo; k <= kHi; k = k + 1) {
    if (k == PLAZA_A || k == PLAZA_B) { continue; }
    let kPart = u32(k - K_MIN);
    for (var s = 0; s < 2; s = s + 1) {
      for (var r = 0; r <= maxRow; r = r + 1) {
        let b = getBuilding(k, s, r);
        if (b.grow < 0.015) { continue; }
        let g0 = b.grow;
        let idBase = kPart | (u32(s) << 6u) | (u32(r) << 7u);
        best = tryBox(ro, rd, invD, vec3f(b.a0.x, 0.0, b.a0.y), vec3f(b.a1.x, b.t0 * g0, b.a1.y), 0u, idBase, best);
        best = tryBox(ro, rd, invD, vec3f(b.b0.x, 0.0, b.b0.y), vec3f(b.b1.x, b.t1 * g0, b.b1.y), 1u, idBase, best);
        best = tryBox(ro, rd, invD, vec3f(b.c0.x, 0.0, b.c0.y), vec3f(b.c1.x, b.t2 * g0, b.c1.y), 2u, idBase, best);
        best = tryBox(ro, rd, invD, vec3f(b.d0.x, 0.0, b.d0.y), vec3f(b.d1.x, b.t3 * g0, b.d1.y), 3u, idBase, best);
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Value noise / fbm (seeded deterministically)
// ---------------------------------------------------------------------------
fn vnoise(x: vec2f) -> f32 {
  let i = floor(x);
  let f = fract(x);
  let u = f * f * (3.0 - 2.0 * f);
  let ns = u32(g.seed) * 40503u;
  let ix = i32(i.x);
  let iy = i32(i.y);
  let a = hash3(bitcast<u32>(ix), bitcast<u32>(iy), 7u ^ ns);
  let b = hash3(bitcast<u32>(ix + 1), bitcast<u32>(iy), 7u ^ ns);
  let c = hash3(bitcast<u32>(ix), bitcast<u32>(iy + 1), 7u ^ ns);
  let d = hash3(bitcast<u32>(ix + 1), bitcast<u32>(iy + 1), 7u ^ ns);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn fbm2(p: vec2f) -> f32 {
  var v = 0.0;
  var amp = 0.5;
  var q = p;
  for (var i = 0; i < 4; i = i + 1) {
    v = v + amp * vnoise(q);
    q = q * 2.03 + vec2f(17.1, 9.3);
    amp = amp * 0.5;
  }
  return v;
}

fn horizonTint(az: f32) -> vec3f {
  let neonA = vec3f(0.32, 0.055, 0.42);
  let neonB = vec3f(0.035, 0.17, 0.34);
  let neon = mix(neonA, neonB, 0.5 + 0.5 * sin(az * 1.7 + 0.8));
  let gold = vec3f(0.40, 0.16, 0.045) + vec3f(0.13, 0.045, 0.15) * (0.5 + 0.5 * sin(az * 2.0));
  let fut = vec3f(0.018, 0.21, 0.33) + vec3f(0.15, 0.10, 0.035) * (0.5 + 0.5 * cos(az * 1.3));
  var c = mix(neon, gold, g.goldMix);
  c = mix(c, fut, g.futureAmt * 0.85);
  let dimSky = mix(g.dim, 1.0, max(g.goldMix, g.futureAmt * 0.85));
  return c * mix(0.28, 1.0, dimSky);
}

fn fogColor(rd: vec3f) -> vec3f {
  let az = atan2(rd.x, -rd.z);
  let h = horizonTint(az);
  return h * (0.60 + 0.32 * exp(-abs(rd.y) * 3.0));
}

fn fogIntegral(ro: vec3f, rd: vec3f, t: f32) -> f32 {
  let k = 0.016;
  let y0 = max(ro.y, 0.0);
  let a = exp(-k * y0);
  let dy = rd.y;
  let tt = max(t, 0.0);
  var integ = a * tt;
  if (abs(dy) > 0.0005) {
    integ = a * (1.0 - exp(-k * dy * tt)) / (k * dy);
  }
  return max(integ, 0.0);
}

fn applyFog(col: vec3f, ro: vec3f, rd: vec3f, t: f32) -> vec3f {
  // Height fog (analytical) + extra low mist near the street.
  let integ = fogIntegral(ro, rd, t);
  let fa = clamp(1.0 - exp(-0.0038 * integ), 0.0, 0.90);
  let fc = fogColor(rd);
  return mix(col, fc, fa);
}

// ---------------------------------------------------------------------------
// Sky, halo, aurora and far skyline silhouettes
// ---------------------------------------------------------------------------
fn skyColor(rd: vec3f, haloDir: vec3f) -> vec3f {
  let el = max(rd.y, 0.0);
  let az = atan2(rd.x, -rd.z);
  let ns = u32(g.seed) * 40503u;
  let horizon = horizonTint(az) * 1.05;

  // Base gradient
  var col = mix(vec3f(0.003, 0.004, 0.012), horizon * 0.30, pow(1.0 - el, 3.2));

  // Storm clouds: slow drift, no high-frequency temporal noise.
  let cuv = rd.xz / (el + 0.26) * 1.15 + vec2f(g.time * 0.010, g.time * 0.004);
  let cl = fbm2(cuv * 0.72 + vec2f(0.0, 3.0));
  let cl2 = fbm2(cuv * 1.85 + vec2f(4.0, 1.0));
  let cloudMask = smoothstep(0.40, 0.74, cl * 0.74 + cl2 * 0.26) * smoothstep(0.015, 0.18, el);
  let cloudCol = mix(vec3f(0.010, 0.012, 0.030), horizon * 0.52, 0.32 + 0.45 * (1.0 - el));
  col = mix(col, cloudCol, cloudMask * 0.88);

  // Aurora energy curtains — faint in golden era, stronger in the future section.
  let aur = g.futureAmt * 1.0 + g.goldMix * 0.14;
  if (aur > 0.01) {
    let center = 0.30 + 0.09 * sin(az * 2.0 + 0.7 + g.time * 0.12);
    let band = exp(-pow((el - center) / 0.15, 2.0));
    let curtainN = fbm2(vec2f(az * 3.2 + g.time * 0.08, el * 4.0 - g.time * 0.14));
    let curtain = pow(0.5 + 0.5 * sin(az * 15.0 + curtainN * 7.0 + g.time * 0.32), 3.0);
    let aurCol = mix(vec3f(0.08, 0.78, 0.68), vec3f(1.0, 0.68, 0.28), 0.35 + 0.35 * sin(az * 2.1 + 1.7));
    col = col + aurCol * band * curtain * 0.62 * aur * smoothstep(0.0, 0.10, el);
  }

  // Stars (future)
  if (g.futureAmt > 0.02 && rd.y > 0.05) {
    let q = vec2f(az * 26.0, rd.y * 42.0);
    let cell = floor(q);
    let f = fract(q) - 0.5;
    let h = hash3(bitcast<u32>(i32(cell.x)), bitcast<u32>(i32(cell.y)), ns + 211u);
    let h2 = hash3(bitcast<u32>(i32(cell.x)), bitcast<u32>(i32(cell.y)), ns + 223u);
    let star = step(0.86, h) * exp(-dot(f, f) * 80.0) * (0.55 + 0.45 * sin(g.time * (0.8 + h2 * 1.8) + h * 40.0));
    col = col + vec3f(0.72, 0.86, 1.0) * star * g.futureAmt * 0.85 * smoothstep(0.05, 0.25, rd.y);
  }

  // Hologram halo around the plaza focus (adds an in-world anchor for the giant type).
  let hc = haloColor(g.haloHue);
  let ang = acos(clamp(dot(rd, haloDir), -1.0, 1.0));
  let glow = exp(-ang * ang * 9.0) * 0.30
           + exp(-pow((ang - 0.335) / 0.014, 2.0)) * 0.20
           + exp(-pow((ang - 0.50) / 0.010, 2.0)) * 0.08;
  let scan = 0.86 + 0.14 * sin(ang * 60.0 - g.time * 1.6) * smoothstep(0.55, 0.25, ang);
  col = col + hc * glow * scan * g.haloAmt * (0.85 + 0.15 * sin(g.time * 1.7));

  // Distant skyline silhouettes on the horizon (two layers).
  let elc = rd.y;
  if (elc > -0.04) {
    let a = (az + PI) / (2.0 * PI);
    for (var l = 0; l < 2; l = l + 1) {
      let fl = f32(l);
      let cols = select(46.0, 84.0, l == 1);
      let q = a * cols;
      let cid = i32(floor(q));
      let f = fract(q);
      let hh = hash3(bitcast<u32>(cid), u32(l) + 3u, ns + 41u);
      let top0 = (0.018 + 0.095 * pow(hh, 1.7)) * select(1.0, 0.72, l == 1);
      let subId = cid * 3 + i32(floor(f * 3.0));
      let hh2 = hash3(bitcast<u32>(subId), u32(l) + 5u, ns + 43u);
      let topY = top0 * (0.78 + 0.35 * hh2);
      let sil = 1.0 - smoothstep(topY - 0.003, topY + 0.002, elc);
      if (sil > 0.001) {
        let silCol = mix(vec3f(0.006, 0.008, 0.022), horizon * 0.22, 0.45 + 0.25 * fl);
        // Window lights on the silhouettes
        let wgx = f * 20.0;
        let wgy = max(elc, 0.0) * 380.0;
        let wCellX = i32(floor(wgx));
        let wCellY = i32(floor(wgy));
        let ww = hash3(bitcast<u32>(wCellX + cid * 64), bitcast<u32>(wCellY), ns + 47u + u32(l));
        let winM = smoothstep(0.18, 0.32, fract(wgx)) * (1.0 - smoothstep(0.68, 0.82, fract(wgx)))
                 * smoothstep(0.22, 0.38, fract(wgy));
        let win = select(0.0, 1.0, ww > 0.80) * winM;
        let wc = mix(vec3f(1.0, 0.72, 0.42), vec3f(0.52, 0.80, 1.0), hash3(bitcast<u32>(wCellX + cid * 64), u32(l) + 9u, ns + 53u));
        let wdim = clamp(1.0 - elc / max(topY, 0.001), 0.0, 1.0);
        let wI = win * (0.22 + 0.65 * wdim) * 0.70 * select(0.55, 1.0, (g.goldMix > 0.5) || (l == 0));
        let wcol = mix(wc, vec3f(1.0, 0.76, 0.40), g.goldMix * 0.55) * wI;
        let mood = mix(0.55, 1.0, mix(g.dim, 1.0, max(g.goldMix, g.futureAmt * 0.85)));
        col = mix(col, silCol * mood + wcol * mood, sil * 0.94);
      }
    }
  }

  // Fade into ground fog at the horizon.
  col = mix(col, fogColor(rd), smoothstep(0.06, -0.01, rd.y) * 0.70);
  return col;
}

// ---------------------------------------------------------------------------
// Volumetric light shafts + plaza glow (analytical beams, sampled along ray)
// ---------------------------------------------------------------------------
fn beamField(p: vec3f, t: f32) -> vec3f {
  var sum = vec3f(0.0, 0.0, 0.0);
  let gold = g.goldMix;
  let fut = g.futureAmt;
  for (var i = 0; i < 4; i = i + 1) {
    let fi = f32(i);
    let side = select(-1.0, 1.0, (i - 2 * (i / 2)) == 1);
    let orig = vec3f(
      side * (25.0 + 4.0 * fi),
      56.0 + 11.0 * fi + 7.0 * sin(t * 0.45 + fi * 1.3),
      -34.0 - fi * 52.0
    );
    let sweep = sin(t * 0.31 + fi * 1.7) * 0.36 + sin(t * 0.17 + fi) * 0.14;
    let dir = normalize(vec3f(-side * (0.10 + 0.16 * sin(t * 0.21 + fi * 2.1)) + sweep * 0.34, 1.0, sweep * 0.42));
    let rel = p - orig;
    let s = clamp(dot(rel, dir), 0.0, 150.0);
    let dv = rel - dir * s;
    let d2 = dot(dv, dv);
    let w = (5.0 + 1.4 * fi) * (1.0 + s * 0.010);
    let fall = exp(-d2 / (w * w)) * smoothstep(0.0, 12.0, s) * (1.0 - smoothstep(105.0, 150.0, s));
    var c = palette(i * 2 + 1) * 0.55 + vec3f(0.18, 0.32, 0.55) * 0.45;
    c = mix(c, vec3f(1.0, 0.72, 0.30), gold * 0.82);
    c = mix(c, vec3f(0.24, 0.85, 0.90), fut * 0.55);
    sum = sum + c * fall;
  }
  return sum;
}

fn scatterVol(ro: vec3f, rd: vec3f, tMax: f32) -> vec3f {
  var acc = vec3f(0.0, 0.0, 0.0);
  let tEnd = min(tMax, 175.0);
  let steps = 8;
  let dt = tEnd / f32(steps);
  for (var i = 0; i < steps; i = i + 1) {
    let tt = (f32(i) + 0.5) * dt;
    let p = ro + rd * tt;
    acc = acc + beamField(p, g.time) * exp(-max(p.y, 0.0) * 0.011);
  }
  acc = acc * dt * 0.013;

  // In-scattered glow around the plaza hologram focus.
  let fdir = normalize(g.focus - ro);
  let fang = acos(clamp(dot(rd, fdir), -1.0, 1.0));
  let hc = haloColor(g.haloHue);
  let glow = exp(-fang * fang * 14.0) * 0.50 + exp(-pow((fang - 0.335) / 0.055, 2.0)) * 0.10;
  let dimVol = mix(g.dim, 1.0, max(g.goldMix, g.futureAmt * 0.85));
  acc = acc * mix(0.45, 1.0, dimVol);
  acc = acc + hc * glow * g.holoGlow * g.haloAmt * 0.15 * smoothstep(0.015, 0.10, abs(rd.y));
  return acc;
}

// ---------------------------------------------------------------------------
// Building facade shading: procedural windows, neon framing, signage, billboards,
// blueprint "code build" overlay and the golden wavefront that lights up the city.
// ---------------------------------------------------------------------------
fn shadeBuilding(p: vec3f, n: vec3f, id: u32, ro: vec3f, dist: f32) -> vec3f {
  let k = i32(id & 63u) + K_MIN;
  let sideIdx = i32((id >> 6u) & 1u);
  let row = i32((id >> 7u) & 3u);
  let tier = (id >> 9u) & 3u;
  let b = getBuilding(k, sideIdx, row);
  let fp = max(dist, 1.0) * (2.0 * g.fovTan / g.res.y);
  let sideSign = f32(sideIdx) * 2.0 - 1.0;
  let goldCol = mix(vec3f(1.0, 0.64, 0.22), vec3f(0.55, 0.90, 1.0), g.futureAmt * 0.55);

  let dXZ = length(p.xz - g.focus.xz);
  let passed = 1.0 - smoothstep(g.waveR - 8.0, g.waveR + 14.0, dXZ);
  let waveLit = g.goldMix * passed;
  let waveEdge = g.goldMix * exp(-pow((dXZ - g.waveR) / 9.0, 2.0));

  var mn = b.a0;
  var mx = b.a1;
  var topH = b.t0;
  if (tier == 1u) { mn = b.b0; mx = b.b1; topH = b.t1; }
  else if (tier == 2u) { mn = b.c0; mx = b.c1; topH = b.t2; }
  else if (tier == 3u) { mn = b.d0; mx = b.d1; topH = b.t3; }
  let topY = topH * b.grow;
  let stripC = mix(b.acc1, vec3f(1.0, 0.78, 0.40), waveLit * 0.64);
  let litAmt = b.ignite;
  let normalDim = mix(g.dim, 1.0, waveLit);
  let aaS = fp * 1.15;

  // ---- Roofs / crown caps -------------------------------------------------
  if (n.y > 0.5) {
    let e = min(min(p.x - mn.x, mx.x - p.x), min(p.z - mn.y, mx.y - p.z));
    let trim = lineMask(e, 0.32, fp * 1.4);
    let seamX = lineMask(abs(fract(p.x / 3.2) - 0.5) * 3.2, 0.04, fp * 1.3);
    let seamZ = lineMask(abs(fract(p.z / 3.2) - 0.5) * 3.2, 0.04, fp * 1.3);
    var rc = vec3f(0.026, 0.030, 0.044) * (0.7 + 0.5 * hash1(b.seed + 71u));
    rc = rc + b.base * 0.4 * max(seamX, seamZ);
    rc = rc * normalDim + stripC * trim * 1.05 * litAmt;
    if (tier == 3u) {
      let center = (mn + mx) * 0.5;
      let cr2 = abs(p.x - center.x) + abs(p.z - center.y);
      let cap = lineMask(cr2, 0.55, fp * 1.6);
      rc = rc + mix(b.acc1, vec3f(1.0, 0.85, 0.6), 0.4 + 0.5 * waveLit)
                * cap * (1.05 + 0.3 * sin(g.time * 2.2 + f32(k))) * litAmt;
    }
    rc = rc + goldCol * waveEdge * (0.40 + 0.85 * trim);
    return rc;
  }

  // ---- Wall coordinates ---------------------------------------------------
  let isXFace = abs(n.x) > 0.5;
  let innerFace = isXFace && (n.x * sideSign < -0.5);
  var u = p.z;
  var uMin = mn.y;
  var uMax = mx.y;
  if (!isXFace) { u = p.x; uMin = mn.x; uMax = mx.x; }
  let dU = min(u - uMin, uMax - u);
  let v = p.y;
  let dTop = topY - v;

  let amb = mix(vec3f(0.045, 0.055, 0.110), vec3f(0.085, 0.045, 0.095), 0.5 + 0.5 * n.y);
  var col = b.base * amb * (1.0 + 0.6 * abs(n.x) + 0.4 * abs(n.z)) * 2.2;

  // ---- Window grid --------------------------------------------------------
  let winW = 1.72;
  let winH = 3.10;
  let gu = u / winW;
  let gv = v / winH;
  let cu = i32(floor(gu));
  let cv = i32(floor(gv));
  let fu = fract(gu);
  let fv = fract(gv);
  let aaU = clamp(fp / winW * 1.1, 0.0, 0.24);
  let aaV = clamp(fp / winH * 1.1, 0.0, 0.24);
  let wmu = smoothstep(0.20 - aaU, 0.20 + aaU, fu) * (1.0 - smoothstep(0.80 - aaU, 0.80 + aaU, fu));
  let wmv = smoothstep(0.26 - aaV, 0.26 + aaV, fv) * (1.0 - smoothstep(0.74 - aaV, 0.74 + aaV, fv));
  let lod = smoothstep(winW * 0.45, winW * 1.5, fp);
  let mull = 1.0 - (1.0 - smoothstep(0.032, 0.050, abs(fu - 0.5))) * (1.0 - lod);
  let winM = wmu * wmv * mull;

  let r1 = hashCell(cu, cv, b.seed, 3u);
  let r2 = hashCell(cu, cv, b.seed, 5u);
  let r3 = hashCell(cu, cv, b.seed, 7u);
  let r4 = hashCell(cu, cv, b.seed, 9u);
  let occ = 0.32 + 0.34 * b.hSeed;
  let isLit = select(0.0, 1.0, r1 < occ);
  let waveLitWin = select(0.0, 1.0, r1 < 0.72) * waveLit;
  let lit = max(isLit, waveLitWin);

  let coolCol = vec3f(0.42, 0.72, 1.00);
  let warmCol = vec3f(1.00, 0.62, 0.32);
  let iceCol = vec3f(0.70, 0.88, 1.00);
  let hTint = hash1(b.seed + 23u);
  var wc = mix(coolCol, warmCol, clamp(hTint + (r2 - 0.5) * 0.6, 0.0, 1.0));
  let accentChance = 0.16 + 0.28 * b.style;
  if (r4 < accentChance) {
    wc = mix(b.acc1, iceCol, 0.15 + 0.25 * r2);
  }
  wc = mix(wc, vec3f(1.00, 0.62, 0.24), waveLit * 0.62);
  let blind = 0.72 + 0.28 * smoothstep(0.34, 0.46, fv);
  let wBright = (0.14 + 0.58 * r3) * blind * (0.60 + 0.40 * (1.0 - fv));
  var winE = wc * lit * winM * wBright * (1.0 + 0.24 * waveLit);

  // Distance LOD: blend to average window glow so the marching camera never shimmers.
  let avgWin = mix(warmCol, b.acc1, accentChance * 0.8) * occ * (0.50 + 0.20 * waveLit) * 0.38;
  winE = mix(winE, avgWin, lod) * litAmt;
  col = col + winE;

  // ---- Neon framing: corner strips, ledge rims and floor bands -------------
  let edgeM = lineMask(dU, 0.16, aaS) * step(0.10, b.style);
  let rimM = lineMask(dTop, 0.22, aaS) * step(0.22, b.hSeed);
  let pulse = 0.88 + 0.12 * sin(g.time * 1.15 + f32(k) * 1.7 + f32(sideIdx) * 0.9);
  col = col + stripC * edgeM * (1.25 * pulse) * litAmt;
  col = col + stripC * rimM * (0.95 * pulse) * litAmt;

  let bandSpacing = winH * 6.0;
  let bf = abs(fract(v / bandSpacing) - 0.5);
  let bandM = (1.0 - smoothstep(0.030, 0.030 + fp / bandSpacing * 1.15, bf)) * step(0.34, b.hSeed);
  let bandC = mix(b.acc2, vec3f(1.0, 0.78, 0.42), waveLit * 0.60);
  col = col + bandC * bandM * 0.62 * litAmt;

  // ---- Street-level shopfronts + neon sign band (podium inner face) --------
  if (tier == 0u && innerFace) {
    let sc = i32(floor(u / 4.2));
    let sf = fract(u / 4.2);
    let sh = hash3(bitcast<u32>(sc), b.seed, 101u);
    let sh2 = hash3(bitcast<u32>(sc), b.seed, 103u);
    let aaSf = clamp(fp / 4.2 * 1.2, 0.0, 0.2);
    let sm = smoothstep(0.06 - aaSf, 0.06 + aaSf, sf) * (1.0 - smoothstep(0.90 - aaSf, 0.90 + aaSf, sf));
    let ym = smoothstep(2.9, 3.25, v) * (1.0 - smoothstep(5.5, 5.9, v));
    let shopCol = mix(b.acc1, b.acc2, sh2) * 0.85 + vec3f(0.22, 0.16, 0.10);
    let sf3 = fract(sf * 3.0);
    let shopPan = smoothstep(0.06, 0.20, sf3) * (1.0 - smoothstep(0.80, 0.94, sf3));
    let shopE = shopCol * sm * ym * select(0.10, 0.72, sh > 0.22) * (0.70 + 0.30 * shopPan);
    col = col + shopE * litAmt * (1.0 + 0.4 * waveLit);
    col = col + stripC * lineMask(abs(v - 6.7), 0.16, aaS) * 1.35 * litAmt;
    col = col + vec3f(1.0, 0.76, 0.40) * lineMask(abs(v - 2.9), 0.10, aaS) * 0.32 * waveLit * litAmt;
  }

  // ---- Large billboard on inner tower face ---------------------------------
  if (innerFace && tier == 1u && b.style > 0.30 && b.style < 0.96 && b.grow > 0.9) {
    let zc = mix(b.b0.y + 4.6, b.b1.y - 4.6, 0.24 + 0.52 * hash1(b.seed + 41u));
    let hw = 3.1 + 2.1 * hash1(b.seed + 43u);
    let ylo = max(b.t0 + 6.5, 12.0);
    let yhi = max(ylo + 1.0, min(b.t1 - 10.0, b.t0 + 30.0));
    let yc = mix(ylo, yhi, 0.25 + 0.5 * hash1(b.seed + 47u));
    let hh = min(3.2 + 3.0 * hash1(b.seed + 53u), (yhi - ylo) * 0.5);
    let dx = abs(p.z - zc) - hw;
    let dy = abs(v - yc) - hh;
    let sd = max(dx, dy);
    let aaP = fp * 1.15;
    let inPanel = 1.0 - smoothstep(-aaP, aaP, sd);
    if (inPanel > 0.001) {
      let lu = clamp((p.z - (zc - hw)) / (2.0 * hw), 0.0, 1.0);
      let lv = clamp((v - (yc - hh)) / (2.0 * hh), 0.0, 1.0);
      let seedP = b.seed + 59u;
      let variant = i32(floor(hash1(seedP + 4u) * 3.0));
      let colA = mix(b.acc2, b.acc1, hash1(seedP + 1u)) * 0.85;
      let colB = mix(b.acc1, vec3f(1.0, 0.90, 0.74), 0.22);
      var pat = 0.10;
      if (variant == 0) {
        // diagonal neon bands + offset disc
        let d = abs(fract(lu * 2.2 + lv * 1.4) - 0.5) * 2.0;
        pat = pat + 0.52 * (1.0 - smoothstep(0.28, 0.40, d));
        let cd = length(vec2f((lu - 0.68) * 2.0, (lv - 0.55) * 1.4));
        pat = pat + 0.55 * (1.0 - smoothstep(0.28, 0.34, abs(cd - 0.34)));
        pat = pat + 0.22 * (1.0 - smoothstep(0.13, 0.19, cd));
      } else if (variant == 1) {
        // equalizer bars + glyph blocks
        let bi = i32(floor(lu * 11.0));
        let bh = 0.18 + 0.72 * hash3(bitcast<u32>(bi), 1u, seedP + 5u);
        let bx = fract(lu * 11.0);
        let bar = smoothstep(0.14, 0.26, bx) * (1.0 - smoothstep(0.74, 0.86, bx)) * (1.0 - smoothstep(bh - 0.03, bh + 0.03, lv));
        pat = pat + 0.58 * bar;
        let gx = lu * 5.0;
        let gy = lv * 4.0;
        let gi = i32(floor(gx));
        let gj = i32(floor(gy));
        let gl = select(0.0, 1.0, hash3(bitcast<u32>(gi), bitcast<u32>(gj), seedP + 6u) > 0.58)
               * smoothstep(0.18, 0.30, fract(gx)) * (1.0 - smoothstep(0.70, 0.82, fract(gx)))
               * smoothstep(0.20, 0.32, fract(gy)) * (1.0 - smoothstep(0.68, 0.80, fract(gy)));
        pat = pat + 0.48 * gl * step(0.55, lv);
      } else {
        // chevrons + horizon stripe + disc
        let chev = abs(fract(lv * 3.0 + abs(lu - 0.5) * 2.4 + 0.25) - 0.5) * 2.0;
        pat = pat + 0.50 * (1.0 - smoothstep(0.24, 0.36, chev));
        pat = pat + 0.38 * (1.0 - smoothstep(0.06, 0.10, abs(lv - 0.22)));
        let cd = length(vec2f((lu - 0.30) * 2.2, (lv - 0.62) * 1.5));
        pat = pat + 0.40 * (1.0 - smoothstep(0.32, 0.38, cd));
      }
      let splitM = smoothstep(0.0, 0.022, abs(lv - 0.5));
      let frame = lineMask(abs(sd + 0.26), 0.12, aaP * 1.5);
      let px = abs(fract(p.z / 0.55) - 0.5);
      let ledMod = (1.0 - smoothstep(0.30, 0.48, px)) * clamp(1.0 - fp / 0.5, 0.0, 1.0);
      let led = 0.74 + 0.26 * ledMod;
      let panelC = mix(colA * 0.35, colB, clamp(pat, 0.0, 1.0)) * (0.52 + 0.52 * pat) * led;
      let pcol = panelC * (0.42 + 0.58 * splitM) + colB * frame * 0.85;
      col = mix(col, pcol * (0.18 + 0.82 * litAmt) * (1.0 + 0.18 * waveLit), inPanel);
    }
  }

  // ---- Vertical neon glyph banner on the podium ----------------------------
  if (tier == 0u && innerFace && b.t0 > 17.5 && b.grow > 0.9) {
    let bh = hash1(b.seed + 131u);
    let zc = select(b.a0.y + 2.7 + 0.8 * bh, b.a1.y - 2.7 - 0.8 * bh, bh < 0.5);
    let hwb = 1.15 + 0.45 * hash1(b.seed + 133u);
    let y0 = 7.4;
    let y1 = max(y0 + 2.0, min(b.t0 - 1.8, 24.0));
    let sdb = max(abs(p.z - zc) - hwb, max(y0 - v, v - y1));
    let inB = 1.0 - smoothstep(-fp * 1.1, fp * 1.1, sdb);
    if (inB > 0.001) {
      let lu = clamp((p.z - (zc - hwb)) / (2.0 * hwb), 0.0, 1.0);
      let chh = 2.3;
      let rowf = (v - y0) / chh;
      let ri = i32(floor(rowf));
      let rv = fract(rowf);
      let c3 = lu * 3.0;
      let ci = i32(floor(c3));
      let cuvv = fract(c3);
      let gg = hash3(bitcast<u32>(ri), bitcast<u32>(ci), b.seed + 137u);
      let block = select(0.0, 1.0, gg > 0.40)
                * smoothstep(0.12, 0.22, cuvv) * (1.0 - smoothstep(0.78, 0.88, cuvv))
                * smoothstep(0.12, 0.20, rv) * (1.0 - smoothstep(0.78, 0.86, rv));
      let bg = mix(b.acc2, vec3f(0.02, 0.03, 0.08), 0.62) * 0.62;
      let glyphCol = mix(vec3f(1.0, 0.92, 0.78), b.acc1, 0.38);
      let bcol = bg + glyphCol * block * 1.15;
      col = mix(col, bcol * (0.15 + 0.85 * litAmt) * (1.0 + 0.25 * waveLit), inB);
    }
  }

  // ---- "Code build" blueprint overlay --------------------------------------
  let bp = g.buildAmt * (1.0 - litAmt);
  if (bp > 0.001) {
    let scanStep = 1.5;
    let scanD = abs(fract(v / scanStep) - 0.5) * scanStep;
    let scanM = lineMask(scanD, 0.07, fp * 1.2);
    let gridU = lineMask(abs(fract(u / 3.1) - 0.5) * 3.1, 0.05, fp * 1.2);
    let gridV = lineMask(abs(fract(v / 3.1) - 0.5) * 3.1, 0.05, fp * 1.2);
    let eB = lineMask(dU, 0.15, fp * 1.2);
    let topB = lineMask(dTop, 0.42, fp * 1.5);
    let bpCol = vec3f(0.08, 0.72, 1.0);
    let fill = vec3f(0.008, 0.036, 0.066) * (0.65 + 0.35 * sin(g.time * 3.0 + v * 0.35));
    let wire = bpCol * (0.10 + 0.34 * max(gridU, gridV) + 0.40 * scanM + 1.10 * eB)
             + vec3f(0.68, 0.94, 1.0) * topB * 1.15;
    col = mix(col, fill + wire, bp);
  }

  // ---- Golden wavefront -----------------------------------------------------
  col = col * normalDim;
  col = col + goldCol * waveEdge * (0.45 + 0.80 * edgeM + 0.62 * rimM + 0.45 * bandM);
  return col;
}

// ---------------------------------------------------------------------------
// Wet street: ripples, puddles, planar ray-traced reflection, lane markings
// ---------------------------------------------------------------------------
fn rainRipples(xz: vec2f, t: f32) -> vec3f {
  var res = vec3f(0.0, 0.0, 0.0);
  for (var l = 0; l < 2; l = l + 1) {
    let scale = select(1.5, 3.2, l == 1);
    let q = xz / scale + vec2f(f32(l) * 3.7, f32(l) * 1.9);
    let cell = floor(q);
    let f = fract(q) - 0.5;
    for (var j = 0; j < 2; j = j + 1) {
      let salt = u32(l * 2 + j);
      let cix = bitcast<u32>(i32(cell.x));
      let ciy = bitcast<u32>(i32(cell.y));
      let h1v = hash3(cix, ciy, 901u + salt);
      let h2v = hash3(cix, ciy, 911u + salt);
      let cycle = 1.0 + 0.6 * h2v;
      let ph = fract(t / cycle + h1v * 7.0);
      let center = (vec2f(h1v, h2v) - 0.5) * 0.55;
      let d = f - center;
      let r = length(d);
      let radius = ph * 0.42;
      let ring = exp(-pow((r - radius) / 0.045, 2.0)) * (1.0 - ph) * (1.0 - ph);
      res = res + vec3f((d.x / max(r, 0.001)) * ring * (0.7 + 0.5 * h1v), (d.y / max(r, 0.001)) * ring * (0.7 + 0.5 * h1v), ring);
    }
  }
  return res;
}

fn shadeGround(ro: vec3f, rd: vec3f, tG: f32) -> vec3f {
  let p = ro + rd * tG;
  let fp = max(tG, 1.0) * (2.0 * g.fovTan / g.res.y);
  let w1 = fbm2(p.xz * 0.22 + vec2f(3.1, 7.7));
  let w2 = fbm2(p.xz * 0.92 + vec2f(11.0, 2.0));
  let puddle = smoothstep(0.42, 0.68, w1);
  let rr = rainRipples(p.xz, g.time);
  let rip = vec2f(
    sin(p.x * 2.3 + g.time * 2.1 + w2 * 6.0) + sin(p.z * 1.7 - g.time * 1.7 + w1 * 5.0),
    sin(p.z * 2.6 + g.time * 1.9 + w1 * 7.0) + sin(p.x * 1.9 - g.time * 2.3 + w2 * 4.0)
  ) * 0.5;
  let nrm = normalize(vec3f(rip.x * 0.012 + rr.x * 0.022, 1.0, rip.y * 0.012 + rr.y * 0.022));
  var refl = reflect(rd, nrm);
  refl.y = max(refl.y, 0.01);
  let rdir = normalize(refl);
  let start = vec3f(p.x, 0.035, p.z);

  // Trace the reflected city (rows 0 and 1 are plenty for mirror image in the wet street).
  let hit = traceCity(start, rdir, 190.0, 1);
  var rcol = vec3f(0.0, 0.0, 0.0);
  if (hit.t < 1e8) {
    let hp = start + rdir * hit.t;
    rcol = shadeBuilding(hp, hit.n, hit.id, start, hit.t);
  } else {
    let hd = normalize(g.focus - start);
    rcol = skyColor(rdir, hd);
  }

  let dXZ = length(p.xz - g.focus.xz);
  let passed = 1.0 - smoothstep(g.waveR - 8.0, g.waveR + 14.0, dXZ);
  let waveLit = g.goldMix * passed;
  let waveEdge = g.goldMix * exp(-pow((dXZ - g.waveR) / 9.0, 2.0));
  let goldCol = mix(vec3f(1.0, 0.62, 0.20), vec3f(0.70, 0.90, 1.0), g.futureAmt * 0.35);

  let gr = hash2(bitcast<u32>(i32(floor(p.x * 3.0))), bitcast<u32>(i32(floor(p.z * 3.0))) ^ u32(g.seed));
  let grainFade = 1.0 - smoothstep(20.0, 70.0, tG);
  var base = vec3f(0.007, 0.009, 0.014) * (0.8 + 0.4 * gr * grainFade);
  base = base + goldCol * waveLit * 0.018;

  // Lane markings
  let laneW = max(0.10, fp * 0.9);
  let dz8 = fract(p.z / 8.0);
  let aaD8 = clamp(fp / 8.0 * 1.2, 0.0, 0.20);
  let dashM = smoothstep(0.36 - aaD8, 0.36 + aaD8, dz8) * (1.0 - smoothstep(0.94 - aaD8, 0.94 + aaD8, dz8));
  let cLine = lineMask(abs(p.x) - 0.18, laneW, fp * 1.2) * dashM;
  let dz5 = fract(p.z / 5.0 + 0.25);
  let aaD5 = clamp(fp / 5.0 * 1.2, 0.0, 0.20);
  let dashS = smoothstep(0.44 - aaD5, 0.44 + aaD5, dz5) * (1.0 - smoothstep(0.86 - aaD5, 0.86 + aaD5, dz5));
  let sLine = lineMask(abs(abs(p.x) - 6.2), laneW * 0.9, fp * 1.2) * dashS;
  let curb = lineMask(abs(abs(p.x) - 12.85), 0.22, fp * 1.4);
  let laneFade = 1.0 - smoothstep(130.0, 260.0, tG);
  let laneCol = mix(vec3f(0.46, 0.50, 0.44), vec3f(1.0, 0.72, 0.32), max(waveLit * 0.7, g.futureAmt * 0.4));

  let cosv = clamp(-rd.y, 0.0, 1.0);
  let fres = 0.04 + 0.96 * pow(1.0 - cosv, 5.0);
  let rs = mix(0.22, 0.68, puddle) * (0.42 + 0.68 * fres) * (0.86 + 0.12 * waveLit) * mix(0.22, 1.0, g.dim);

  var col = base + rcol * rs;
  col = col + laneCol * (cLine * 0.20 + sLine * 0.11) * laneFade * (1.0 - 0.55 * puddle);
  let curbCol = mix(vec3f(0.06, 0.46, 0.66), goldCol, max(waveLit, g.futureAmt * 0.6));
  col = col + curbCol * curb * (0.35 + 0.85 * waveLit + 1.25 * waveEdge) * laneFade;

  // Hologram emitter rings on the plaza floor
  let pr = length(p.xz - g.focus.xz);
  let ring = lineMask(abs(pr - 15.5), 0.22, fp * 1.5)
           + lineMask(abs(pr - 21.0), 0.16, fp * 1.5)
           + lineMask(abs(pr - 27.0), 0.12, fp * 1.5) * 0.6;
  let pzMask = 1.0 - smoothstep(26.0, 36.0, pr);
  let ringCol = haloColor(g.haloHue) * (0.25 + 0.85 * g.holoGlow) * pzMask;
  col = col + ringCol * ring * (1.0 + waveLit) * (1.0 - 0.5 * puddle);

  // Ripple sparkle and golden wavefront sweep
  let nearRipple = 1.0 - smoothstep(22.0, 70.0, tG);
  col = col + vec3f(0.55, 0.78, 1.0) * rr.z * nearRipple * (0.10 + 0.35 * waveLit) * 0.32;
  col = col + goldCol * waveEdge * (0.22 + 0.45 * puddle + 0.30 * curb);
  return col;
}

// ---------------------------------------------------------------------------
// Scene vertex/fragment entry points
// ---------------------------------------------------------------------------
struct VSOut {
  @builtin(position) pos: vec4f,
};

@vertex fn vs(@builtin(vertex_index) vi: u32) -> VSOut {
  var out: VSOut;
  let p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  out.pos = vec4f(p[vi], 0.0, 1.0);
  return out;
}

@fragment fn fs(@builtin(position) frag: vec4f) -> @location(0) vec4f {
  let res = g.res;
  let uv = frag.xy / res * 2.0 - vec2f(1.0);
  let p2 = vec2f(uv.x, -uv.y);

  let fwd = normalize(g.camTarget - g.camPos);
  let right0 = normalize(cross(fwd, vec3f(0.0, 1.0, 0.0)));
  let up0 = cross(right0, fwd);
  let cr = cos(g.roll);
  let sr = sin(g.roll);
  let right = right0 * cr + up0 * sr;
  let up = up0 * cr - right0 * sr;
  let aspect = res.x / res.y;
  let rd = normalize(fwd + g.fovTan * (p2.x * aspect * right + p2.y * up));
  let ro = g.camPos;
  let haloDir = normalize(g.focus - ro);

  let hit = traceCity(ro, rd, 330.0, 2);
  var tG = -1.0;
  if (rd.y < -0.0001) {
    tG = -ro.y / rd.y;
  }

  var col = vec3f(0.0, 0.0, 0.0);
  var tHit = 600.0;
  var surface = 0; // 0 sky, 1 building, 2 ground
  if (hit.t < 1e8 && (tG < 0.0 || hit.t < tG)) {
    let hp = ro + rd * hit.t;
    col = shadeBuilding(hp, hit.n, hit.id, ro, hit.t);
    tHit = hit.t;
    surface = 1;
  } else if (tG > 0.0) {
    col = shadeGround(ro, rd, tG);
    tHit = tG;
    surface = 2;
  } else {
    col = skyColor(rd, haloDir);
    tHit = 600.0;
    surface = 0;
  }

  if (surface == 0) {
    col = applyFog(col, ro, rd, 520.0);
  } else {
    col = applyFog(col, ro, rd, tHit);
  }

  col = col + scatterVol(ro, rd, min(tHit, 520.0));
  col = col + vec3f(1.0, 0.72, 0.34) * g.flash * 0.006;
  return vec4f(max(col, vec3f(0.0, 0.0, 0.0)), 1.0);
}
