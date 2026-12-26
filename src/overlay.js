// NOVA//2027 — deterministic Canvas2D overlay: HUD, giant hologram typography,
// 2026 shatter, countdown, fireworks, rain and the "compiling the future" sequence.
import {
  DURATION, SHATTER_T, SHOCK_T, COUNTDOWN_START, COUNTDOWN_DIGITS, FIREWORKS,
  clamp, lerp, smoothstep, easeOutCubic, easeInCubic, easeInOut, mulberry32,
  makeRain, makeFireworkParticles, cameraAt, BEAT,
} from './timeline.js';

const FONT_DISP = '"Orbitron", "Noto Sans CJK SC", sans-serif';
const FONT_UI = '"Rajdhani", "Noto Sans CJK SC", sans-serif';
const FONT_MONO = '"JetBrains Mono", "Noto Sans Mono CJK SC", monospace';
const FONT_CJK = '"Noto Sans CJK SC", "Noto Sans SC", sans-serif';

const TAU = Math.PI * 2;
const CYAN = '#62e6ff';
const ICE = '#d8f6ff';
const GOLD = '#ffd166';
const GOLD_HOT = '#fff3c4';
const MAGENTA = '#ff4fc3';
const DIMTXT = 'rgba(190,225,245,0.72)';

const FIRE_COLS = {
  gold: [255, 205, 96], amber: [255, 152, 62], white: [255, 246, 222],
  cyan: [96, 226, 255], ice: [200, 236, 255], magenta: [255, 86, 192],
  violet: [176, 108, 255], teal: [82, 255, 212],
};
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1).toFixed(3)})`;

const CODE_LINES = [
  { s: 0.12, t: '// NOVA//2027 — city.compiler', c: '#6e93b5' },
  { s: 0.36, t: 'seed(2027);', c: ICE },
  { s: 0.62, t: 'for (lot : avenue.grid) {', c: CYAN },
  { s: 0.90, t: '  lot.extrude(tiers=3, setback=0.7);', c: ICE },
  { s: 1.18, t: '  lot.neon(palette.hz, wet=0.82);', c: GOLD },
  { s: 1.46, t: '}', c: CYAN },
  { s: 1.70, t: 'fog.height(0.0042).shafts(4);', c: ICE },
  { s: 1.96, t: 'street.reflect(puddles, rain);', c: CYAN },
  { s: 2.22, t: 'camera.fpv_dive(t=3.0);', c: GOLD },
  { s: 2.50, t: '// build ok → entering canyon', c: '#6e93b5' },
];

const COMPILE_LOGS = [
  { s: 26.12, t: '[OK] skyline.mesh ........ 2,048 facades rebuilt', c: '#8ff3ff' },
  { s: 26.38, t: '[OK] lights.golden ....... wave seed 2027', c: '#ffe08a' },
  { s: 26.64, t: '[OK] future.path ......... linked, latency 0 ms', c: '#8ff3ff' },
  { s: 26.90, t: '[OK] optimistic_locking .. enabled', c: '#8ff3ff' },
  { s: 27.14, t: '[DONE] BUILD SUCCESSFUL · 未来已来', c: '#ffe9a6' },
];

function trackedWidth(ctx, text, tracking) {
  const chars = Array.from(text);
  let w = 0;
  for (const ch of chars) w += ctx.measureText(ch).width + tracking;
  return w - tracking;
}

function drawTracked(ctx, text, x, y, tracking, align = 'center') {
  const chars = Array.from(text);
  const ws = chars.map((ch) => ctx.measureText(ch).width);
  const total = ws.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const prev = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx, y);
    cx += ws[i] + tracking;
  }
  ctx.textAlign = prev;
  return total;
}

function glowText(ctx, text, x, y, color, blur) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export class Overlay {
  constructor(canvas, seed = 2027) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true, willReadFrequently: true });
    this.seed = seed;
    this.w = 0; this.h = 0; this.s = 1;
    this.rain = makeRain(seed + 11, 132, 3);
    this.bursts = makeFireworkParticles(seed + 29);
    this.sprites = new Map();
    this.cacheKey = '';
  }

  resize(w, h) {
    this.w = w; this.h = h; this.s = h / 1080;
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.cacheKey = `${w}x${h}`;
    this.sprites.clear();
  }

  // -------------------------------------------------------------------------
  // Cached LED-style type sprites (canvas + blurred glow + shatter blocks)
  // -------------------------------------------------------------------------
  getSprite(kind, text, opts = {}) {
    const key = `${kind}:${text}:${this.cacheKey}`;
    if (this.sprites.has(key)) return this.sprites.get(key);
    const W = this.w, H = this.h, s = this.s;
    const meas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    let fontPx = opts.fontPx || 300 * s;
    const weight = opts.weight || 900;
    if (opts.targetW) {
      meas.font = `${weight} 200px ${FONT_DISP}`;
      const w200 = meas.measureText(text).width;
      fontPx = Math.round((200 * opts.targetW) / w200);
    }
    meas.font = `${weight} ${fontPx}px ${FONT_DISP}`;
    const tw = meas.measureText(text).width;
    const pad = Math.ceil(fontPx * 0.36);
    const cw = Math.ceil(tw + pad * 2);
    const ch = Math.ceil(fontPx * 1.06 + pad * 2);

    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.font = `${weight} ${fontPx}px ${FONT_DISP}`;
    c.textAlign = 'left';
    c.textBaseline = 'middle';

    const styles = {
      holo: { stops: ['#c9fbff', '#3fe0ff', '#2e9bff', '#9b4dff'], glow: '#22c4ff', gridX: 0.13, gridY: 0.22 },
      gold: { stops: ['#fff2bf', '#ffd15a', '#ff9f2f', '#ff6f1a'], glow: '#ff9f30', gridX: 0.13, gridY: 0.18 },
      countdown: { stops: ['#f2ffff', '#9eeaff', '#54ccff', '#2f9eff'], glow: '#3fcaff', gridX: 0.13, gridY: 0.18 },
      countdown1: { stops: ['#fff6d6', '#ffdd88', '#ffb548', '#ff8b2c'], glow: '#ffb84a', gridX: 0.13, gridY: 0.18 },
    };
    const st = styles[opts.style || kind] || styles.holo;
    const top = ch / 2 - fontPx * 0.45;
    const bot = ch / 2 + fontPx * 0.45;
    const grad = c.createLinearGradient(0, top, 0, bot);
    grad.addColorStop(0.0, st.stops[0]);
    grad.addColorStop(0.36, st.stops[1]);
    grad.addColorStop(0.72, st.stops[2]);
    grad.addColorStop(1.0, st.stops[3]);
    c.fillStyle = grad;
    c.fillText(text, pad, ch / 2 + fontPx * 0.012);

    // LED / scanline cutouts (make the type feel like a giant holo panel)
    const gs = Math.max(5, Math.round(fontPx / 15));
    c.globalCompositeOperation = 'destination-out';
    for (let y = 0; y < ch; y += gs) {
      c.fillStyle = `rgba(0,0,0,${st.gridY})`;
      c.fillRect(0, y, cw, Math.max(1, gs * 0.11));
    }
    for (let x = 0; x < cw; x += gs) {
      c.fillStyle = `rgba(0,0,0,${st.gridX})`;
      c.fillRect(x, 0, Math.max(1, gs * 0.07), ch);
    }
    c.globalCompositeOperation = 'source-over';

    // Pre-blurred monochrome glow
    const gv = document.createElement('canvas');
    gv.width = cw; gv.height = ch;
    const gc = gv.getContext('2d', { willReadFrequently: true });
    const blur = Math.max(5, fontPx * 0.085);
    gc.filter = `blur(${blur.toFixed(1)}px)`;
    gc.drawImage(cv, 0, 0);
    gc.filter = 'none';
    gc.globalCompositeOperation = 'source-in';
    gc.fillStyle = st.glow;
    gc.fillRect(0, 0, cw, ch);
    gc.globalCompositeOperation = 'source-over';

    const sp = {
      key, text, canvas: cv, glow: gv, w: cw, h: ch, pad, fontPx, grid: gs,
      glowColor: st.glow, shatter: null,
    };
    if (opts.shatter) sp.shatter = this.prepareShatter(sp, opts.shatterSeed || 5);
    this.sprites.set(key, sp);
    return sp;
  }

  prepareShatter(sp, seed) {
    const cell = Math.max(6, Math.round(sp.fontPx / 14));
    const img = sp.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sp.w, sp.h).data;
    const rnd = mulberry32(seed + Math.round(sp.fontPx));
    const blocks = [];
    for (let gy = 0; gy + cell <= sp.h; gy += cell) {
      for (let gx = 0; gx + cell <= sp.w; gx += cell) {
        let cov = 0, n = 0;
        for (let y = gy; y < gy + cell; y += 2) {
          for (let x = gx; x < gx + cell; x += 2) {
            n++;
            if (img[(y * sp.w + x) * 4 + 3] > 60) cov++;
          }
        }
        cov /= Math.max(1, n);
        if (cov > 0.10) {
          blocks.push({
            sx: gx, sy: gy, cov,
            cx: gx + cell * 0.5 - sp.w * 0.5,
            cy: gy + cell * 0.5 - sp.h * 0.5,
            r1: rnd(), r2: rnd(), r3: rnd(), r4: rnd(), r5: rnd(),
          });
        }
      }
    }
    const sparks = [];
    const nS = 130;
    for (let i = 0; i < nS && blocks.length; i++) {
      const b = blocks[Math.floor(rnd() * blocks.length)];
      sparks.push({
        x: b.cx + (rnd() - 0.5) * cell, y: b.cy + (rnd() - 0.5) * cell,
        vx: b.cx * 1.4 + (rnd() - 0.5) * sp.fontPx * 0.9,
        vy: b.cy * 1.1 - sp.fontPx * (0.15 + rnd() * 0.55),
        delay: rnd() * 1.0, life: 0.7 + rnd() * 1.3,
        size: 0.7 + rnd() * 1.8, hue: rnd(),
      });
    }
    // Crack polylines for the moments before shatter
    const cracks = [];
    const halfW = (sp.w - sp.pad * 2) * 0.5;
    const halfH = sp.fontPx * 0.40;
    for (let k = 0; k < 7; k++) {
      const pts = [];
      let x = -halfW + (k + rnd() * 0.7) / 7 * halfW * 2;
      let y = (rnd() - 0.5) * halfH * 1.7;
      const dir = rnd() < 0.5 ? 1 : -1;
      for (let j = 0; j < 6; j++) {
        pts.push([x, y]);
        x += dir * halfW * (0.07 + rnd() * 0.10);
        y += (rnd() - 0.5) * halfH * 0.75;
      }
      cracks.push(pts);
    }
    return { cell, blocks, sparks, cracks };
  }

  // -------------------------------------------------------------------------
  // Atmosphere helpers
  // -------------------------------------------------------------------------
  drawRain(t) {
    const ctx = this.ctx, W = this.w, H = this.h, s = this.s;
    let amt = 0, warm = false;
    if (t < 20) {
      amt = smoothstep(0.35, 2.3, t) * (1 - 0.30 * smoothstep(15.0, 16.0, t));
    } else if (t >= 21 && t < 26.4) {
      amt = 1.0 - 0.5 * smoothstep(25.2, 26.4, t);
      warm = true;
    }
    if (amt <= 0.002) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const d of this.rain) {
      const layer = d.layer;
      const span = 1.30;
      const yy = ((d.y + t * (1.15 + layer * 0.48) * d.speed) % span) - 0.15;
      let xx = (d.x + yy * 0.085 + Math.sin(t * 0.5 + d.phase) * 0.0025) % 1.12;
      const px = xx * W, py = yy * H;
      const len = d.len * (44 + layer * 46) * s;
      const a = d.alpha * amt * (0.62 + 0.24 * layer);
      ctx.strokeStyle = warm
        ? `rgba(255,228,176,${a.toFixed(3)})`
        : `rgba(168,222,255,${a.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, d.thick * s * (0.7 + 0.25 * layer));
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - len * 0.13, py + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawFireworks(t) {
    if (t < SHOCK_T + 0.2 || t > 27.3) return;
    const ctx = this.ctx, W = this.w, H = this.h, s = this.s;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.bursts) {
      const age = t - b.t;
      if (age < 0 || age > b.life) continue;
      const cx = b.x * W, cy = b.y * H, R = b.r * H;
      const u = age / b.life;
      if (age < 0.20) {
        const fa = 1 - age / 0.20;
        const gr = R * 0.62;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, gr);
        g.addColorStop(0, `rgba(255,250,228,${(0.92 * fa).toFixed(3)})`);
        g.addColorStop(0.25, `rgba(255,214,126,${(0.48 * fa).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,180,60,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - gr, cy - gr, gr * 2, gr * 2);
      }
      // soft bloom halo for the burst
      const haloT = clamp(age / 0.9, 0, 1);
      if (haloT < 1) {
        const hr = R * (0.35 + 0.55 * Math.sqrt(haloT));
        const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, hr);
        const c0 = FIRE_COLS[b.cols[0]] || FIRE_COLS.gold;
        hg.addColorStop(0, rgba(c0, 0.20 * (1 - haloT)));
        hg.addColorStop(0.55, rgba(c0, 0.07 * (1 - haloT)));
        hg.addColorStop(1, rgba(c0, 0));
        ctx.fillStyle = hg;
        ctx.fillRect(cx - hr, cy - hr, hr * 2, hr * 2);
      }
      const fade = Math.pow(1 - u, 1.2);
      for (const p of b.parts) {
        const a2 = age - p.delay;
        if (a2 <= 0) continue;
        const col = FIRE_COLS[p.col] || FIRE_COLS.gold;
        const drag = 1 - Math.exp(-a2 * 2.55);
        const px = cx + p.dx * R * 0.94 * drag;
        const py = cy + p.dy * R * 0.94 * drag + 0.22 * R * a2 * a2;
        const aPrev = Math.max(0, a2 - 0.060);
        const dragPrev = 1 - Math.exp(-aPrev * 2.55);
        const qx = cx + p.dx * R * 0.94 * dragPrev;
        const qy = cy + p.dy * R * 0.94 * dragPrev + 0.22 * R * aPrev * aPrev;
        const tw = 0.62 + 0.38 * Math.sin(t * 21 + p.twinkle + b.index);
        const alpha = clamp(fade * tw * smoothstep(0, 0.05, a2), 0, 1);
        if (alpha < 0.01) continue;
        ctx.strokeStyle = rgba(col, alpha * 0.55);
        ctx.lineWidth = Math.max(1.2, p.size * 1.75 * s);
        ctx.beginPath();
        ctx.moveTo(qx, qy);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.fillStyle = rgba(col, alpha);
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.3, p.size * 2.05 * s), 0, TAU);
        ctx.fill();
        if (p.glitter && alpha > 0.25) {
          ctx.fillStyle = `rgba(255,252,238,${(alpha * 0.8).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px + p.size * 2.2 * s, py - p.size * 1.6 * s, Math.max(0.7, p.size * 0.55 * s), 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  drawShockRing(t) {
    if (t < SHOCK_T || t > SHOCK_T + 1.5) return;
    const ctx = this.ctx, W = this.w, H = this.h, s = this.s;
    const age = t - SHOCK_T;
    const cx = W * 0.5, cy = H * 0.555;
    const rr = (0.04 + age * 0.95) * H;
    const alpha = Math.exp(-age * 2.6) * 0.68;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Brief radial burst at the plaza focus (never a full-frame whitewash).
    if (age < 0.55) {
      const br = (0.10 + age * 1.9) * H;
      const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, br);
      fg.addColorStop(0, `rgba(255,246,214,${(0.50 * Math.exp(-age * 8)).toFixed(3)})`);
      fg.addColorStop(0.35, `rgba(255,196,96,${(0.26 * Math.exp(-age * 6)).toFixed(3)})`);
      fg.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(cx - br, cy - br, br * 2, br * 2);
    }
    ctx.strokeStyle = `rgba(255,186,82,${(alpha * 0.42).toFixed(3)})`;
    ctx.lineWidth = (26 + age * 46) * s;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rr * 1.22, rr * 0.50, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,248,220,${alpha.toFixed(3)})`;
    ctx.lineWidth = (4.5 + age * 8) * s;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rr * 1.22, rr * 0.50, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  drawEmbers(t) {
    // Golden future embers drifting upward during the 26–28 s compile epilogue.
    const ctx = this.ctx, W = this.w, H = this.h, s = this.s;
    const amt = smoothstep(25.8, 26.6, t) * (1 - smoothstep(27.5, 27.9, t));
    if (amt <= 0.01) return;
    const rnd = mulberry32(991);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70; i++) {
      const bx = rnd(), by = rnd(), sp = 0.018 + rnd() * 0.036, sz = 0.8 + rnd() * 1.9, ph = rnd() * TAU;
      const yy = 1.06 - (((by + t * sp) % 1.14));
      const xx = bx + Math.sin(t * 0.5 + ph) * 0.012;
      const a = amt * (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.0 + ph))) * (0.5 + 0.5 * yy);
      ctx.fillStyle = i % 3 === 0 ? `rgba(130,240,255,${a.toFixed(3)})` : `rgba(255,206,116,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(xx * W, yy * H, Math.max(0.8, sz * s), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // 0–3 s: code builds the city
  // -------------------------------------------------------------------------
  drawBuild(t) {
    const ctx = this.ctx, W = this.w, H = this.h, s = this.s;
    const fadeIn = smoothstep(0.05, 0.45, t);
    const fadeOut = 1 - smoothstep(2.72, 3.05, t);
    const a = fadeIn * fadeOut;
    if (a <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textBaseline = 'middle';

    // Top-left tag
    ctx.font = `700 ${22 * s}px ${FONT_DISP}`;
    ctx.fillStyle = CYAN;
    ctx.textAlign = 'left';
    glowText(ctx, 'NOVA//2027', 0.052 * W, 0.075 * H, 'rgba(70,210,255,0.8)', 16 * s);
    ctx.font = `600 ${16 * s}px ${FONT_MONO}`;
    ctx.fillStyle = DIMTXT;
    ctx.fillText('CITY COMPILER  ·  WEBGPU', 0.052 * W + 196 * s, 0.076 * H);

    // Right side Chinese heading
    ctx.textAlign = 'right';
    ctx.font = `700 ${54 * s}px ${FONT_CJK}`;
    ctx.fillStyle = ICE;
    glowText(ctx, '代码创城', 0.946 * W, 0.15 * H, 'rgba(70,210,255,0.75)', 22 * s);
    ctx.font = `600 ${19 * s}px ${FONT_DISP}`;
    ctx.fillStyle = CYAN;
    drawTracked(ctx, 'CODE → CITY', 0.946 * W - 4 * s, 0.215 * H, 5 * s, 'right');

    // Code panel
    softPanel(ctx, 0.040 * W, 0.278 * H, 0.392 * W, 0.548 * H, 14 * s, 0.40, 0.10);
    const x0 = 0.055 * W;
    const y0 = 0.305 * H;
    const lh = 0.0465 * H;
    const fs = Math.round(23 * s);
    ctx.font = `500 ${fs}px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    for (let i = 0; i < CODE_LINES.length; i++) {
      const line = CODE_LINES[i];
      const y = y0 + i * lh;
      if (t < line.s - 0.02) continue;
      const reveal = clamp((t - line.s) / 0.24, 0, 1);
      const n = Math.ceil(reveal * line.t.length);
      const shown = line.t.slice(0, n);
      const isCur = i === CODE_LINES.length - 1 || t < (CODE_LINES[i + 1]?.s ?? 99);
      // line number gutter
      ctx.fillStyle = 'rgba(120,170,205,0.45)';
      ctx.font = `400 ${Math.round(17 * s)}px ${FONT_MONO}`;
      ctx.fillText(String(i + 1).padStart(2, '0'), x0, y + 1 * s);
      ctx.font = `500 ${fs}px ${FONT_MONO}`;
      ctx.fillStyle = line.c;
      ctx.shadowColor = 'rgba(60,190,255,0.45)';
      ctx.shadowBlur = 10 * s;
      ctx.fillText(shown, x0 + 44 * s, y);
      ctx.shadowBlur = 0;
      if (isCur) {
        const tw = ctx.measureText(shown).width;
        ctx.fillStyle = 'rgba(150,240,255,0.85)';
        ctx.fillRect(x0 + 44 * s + tw + 4 * s, y - fs * 0.52, 10 * s, fs * 1.04);
      }
    }

    // Bottom build progress
    const prog = easeInOut(clamp(t / 2.86, 0, 1));
    const bx = 0.055 * W, by = 0.858 * H, bw = 0.29 * W, bh = 6 * s;
    ctx.font = `600 ${17 * s}px ${FONT_DISP}`;
    ctx.fillStyle = ICE;
    ctx.textAlign = 'left';
    drawTracked(ctx, `COMPILING CITY  ${String(Math.round(prog * 100)).padStart(3, '0')}%`, bx, by - 22 * s, 2.5 * s, 'left');
    ctx.fillStyle = 'rgba(130,215,255,0.18)';
    ctx.fillRect(bx, by, bw, bh);
    const bg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    bg.addColorStop(0, '#48dfff'); bg.addColorStop(0.6, '#b464ff'); bg.addColorStop(1, '#ff4fc3');
    ctx.fillStyle = bg;
    ctx.fillRect(bx, by, bw * prog, bh);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(bx + bw * prog - 3 * s, by - 5 * s, 3 * s, bh + 10 * s);

    // Seed + format bottom right
    ctx.textAlign = 'right';
    ctx.font = `600 ${15 * s}px ${FONT_MONO}`;
    ctx.fillStyle = DIMTXT;
    ctx.fillText(`SEED ${this.seed}  ·  ${W}×${H}  ·  30 FPS`, 0.946 * W, 0.895 * H);

    // Corner brackets
    this.drawBrackets(0.030 * W, 0.045 * H, 0.94 * W, 0.91 * H, 0.35);
    ctx.restore();
  }

  drawBrackets(x, y, w, h, alpha = 0.4, color = CYAN, len = 34) {
    const ctx = this.ctx, s = this.s;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha *= alpha;
    ctx.lineWidth = 2 * s;
    const L = len * s;
    const pts = [
      [x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1],
    ];
    for (const [px, py, sx, sy] of pts) {
      ctx.beginPath();
      ctx.moveTo(px + sx * L, py);
      ctx.lineTo(px, py);
      ctx.lineTo(px, py + sy * L);
      ctx.stroke();
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // 3–9 s: FPV dive HUD
  // -------------------------------------------------------------------------
  drawDive(t, state) {
    const ctx = this.ctx, W = this.w, H = this.h, s = this.s;
    const a = smoothstep(2.95, 3.25, t) * (1 - smoothstep(8.55, 9.0, t));
    if (a <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textBaseline = 'middle';

    const cam = state.camera;
    const c0 = cameraAt(t - 0.03), c1 = cameraAt(t + 0.03);
    const spd = Math.hypot(c1.pos[0] - c0.pos[0], c1.pos[1] - c0.pos[1], c1.pos[2] - c0.pos[2]) / 0.06;
    const kmh = Math.round(spd * 3.6);

    // Top-left
    ctx.textAlign = 'left';
    ctx.font = `700 ${21 * s}px ${FONT_DISP}`;
    ctx.fillStyle = ICE;
    glowText(ctx, 'FPV-01', 0.052 * W, 0.075 * H, 'rgba(70,210,255,0.7)', 12 * s);
    ctx.font = `600 ${16 * s}px ${FONT_MONO}`;
    ctx.fillStyle = DIMTXT;
    ctx.fillText('// SECTOR 07 · NEON CANYON', 0.052 * W + 104 * s, 0.076 * H);
    // REC dot
    ctx.fillStyle = `rgba(255,72,96,${(0.55 + 0.45 * Math.exp(-((t * 2) % 1) * 4)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0.052 * W + 378 * s, 0.076 * H, 5.5 * s, 0, TAU);
    ctx.fill();
    ctx.font = `600 ${15 * s}px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(255,150,165,0.85)';
    ctx.fillText('REC', 0.052 * W + 391 * s, 0.077 * H);

    // Top-right telemetry
    ctx.textAlign = 'right';
    ctx.font = `700 ${26 * s}px ${FONT_DISP}`;
    ctx.fillStyle = CYAN;
    glowText(ctx, `VEL ${String(kmh).padStart(3, '0')} KM/H`, 0.948 * W, 0.076 * H, 'rgba(70,210,255,0.7)', 14 * s);
    ctx.font = `600 ${16 * s}px ${FONT_MONO}`;
    ctx.fillStyle = DIMTXT;
    ctx.fillText(`ALT ${cam.pos[1].toFixed(1).padStart(5, '0')} M   Z ${cam.pos[2].toFixed(0).padStart(4, '0')}`, 0.948 * W, 0.112 * H);

    // Location title card 3.0–4.4 s
    const titleA = smoothstep(3.12, 3.42, t) * (1 - smoothstep(4.05, 4.45, t));
    if (titleA > 0.01) {
      ctx.save();
      ctx.globalAlpha = a * titleA;
      softPanel(ctx, 0.043 * W, 0.672 * H, 0.40 * W, 0.202 * H, 12 * s, 0.42, 0.08);
      ctx.textAlign = 'left';
      ctx.font = `600 ${16 * s}px ${FONT_DISP}`;
      ctx.fillStyle = CYAN;
      drawTracked(ctx, 'ENTERING // 霓虹雨夜', 0.055 * W, 0.70 * H, 3.5 * s, 'left');
      ctx.font = `800 ${48 * s}px ${FONT_DISP}`;
      ctx.fillStyle = ICE;
      glowText(ctx, 'NEON CANYON', 0.055 * W, 0.762 * H, 'rgba(255,79,195,0.7)', 24 * s);
      ctx.font = `600 ${24 * s}px ${FONT_CJK}`;
      ctx.fillStyle = 'rgba(230,246,255,0.9)';
      ctx.fillText('雨夜 · 俯冲 · 穿越', 0.057 * W, 0.826 * H);
      ctx.fillStyle = MAGENTA;
      ctx.fillRect(0.055 * W, 0.860 * H, 0.16 * W * easeOutCubic(titleA), 3 * s);
      ctx.restore();
    }

    // Center reticle with roll
    const ra = smoothstep(3.25, 3.75, t) * (1 - smoothstep(8.4, 8.9, t));
    if (ra > 0.01) {
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.rotate(cam.roll * 1.6);
      ctx.globalAlpha = a * ra * 0.42;
      ctx.strokeStyle = ICE;
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.arc(0, 0, 46 * s, -0.34, 0.34); ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 46 * s, Math.PI - 0.34, Math.PI + 0.34); ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 76 * s, -0.16, 0.16); ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 76 * s, Math.PI - 0.16, Math.PI + 0.16); ctx.stroke();
      // wing ticks
      ctx.beginPath();
      ctx.moveTo(-170 * s, 0); ctx.lineTo(-110 * s, 0);
      ctx.moveTo(170 * s, 0); ctx.lineTo(110 * s, 0);
      ctx.moveTo(0, -96 * s); ctx.lineTo(0, -70 * s);
      ctx.stroke();
      ctx.fillStyle = ICE;
      ctx.beginPath(); ctx.arc(0, 0, 2.6 * s, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // Beat-synced tick bar bottom center
    const phase = ((t - 3.0) % BEAT) / BEAT;
    const pulse = Math.exp(-phase * 5.0);
    ctx.save();
    ctx.translate(W * 0.5, 0.918 * H);
    ctx.globalAlpha = a * 0.55;
    ctx.strokeStyle = CYAN;
    ctx.lineWidth = 1.5 * s;
    for (let i = -12; i <= 12; i++) {
      const h = (i === 0 ? 16 : 6 + 5 * (1 - Math.abs(i) / 13)) * s * (0.7 + 0.5 * pulse);
      ctx.beginPath();
      ctx.moveTo(i * 16 * s, -h);
      ctx.lineTo(i * 16 * s, h);
      ctx.stroke();
    }
    ctx.restore();

    this.drawBrackets(0.030 * W, 0.045 * H, 0.94 * W, 0.91 * H, 0.30);
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // 9–15 s: giant hologram 2026 → cracks → block shatter
  // -------------------------------------------------------------------------
  draw2026(t) {
    if (t < 9.0 || t >= 15.0) return;
    const ctx = this.ctx, W = this.w, H = this.h, s = this.s;
    const aIn = smoothstep(9.0, 9.28, t);
    const aOut = 1 - smoothstep(14.62, 15.0, t);
    const sp = this.getSprite('holo', '2026', {
      targetW: 0.62 * W, style: 'holo', shatter: true, shatterSeed: this.seed + 17,
    });
    const cx = W * 0.5, cy = H * 0.40;
    const age = t - SHATTER_T;
    const beatPh = ((t - 9.0) % BEAT) / BEAT;
    const pulse = Math.exp(-beatPh * 5.0);

    // HUD labels
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = aIn * aOut;
    ctx.textAlign = 'left';
    ctx.font = `700 ${21 * s}px ${FONT_DISP}`;
    ctx.fillStyle = ICE;
    glowText(ctx, 'ARCHIVE // 2026', 0.052 * W, 0.075 * H, 'rgba(70,210,255,0.7)', 14 * s);
    ctx.textAlign = 'right';
    ctx.font = `600 ${16 * s}px ${FONT_MONO}`;
    ctx.fillStyle = age < 0 ? DIMTXT : '#ffd166';
    ctx.fillText(age < 0 ? 'YEAR.EXE // STABLE BUILD' : 'YEAR.EXE // TERMINATING', 0.948 * W, 0.076 * H);

    // Fixed decorative line + caption above type
    const capA = smoothstep(9.25, 9.7, t) * (1 - smoothstep(11.2, 11.65, t));
    if (capA > 0.01) {
      ctx.save();
      ctx.globalAlpha = aIn * capA * 0.9;
      ctx.textAlign = 'center';
      ctx.font = `600 ${18 * s}px ${FONT_DISP}`;
      ctx.fillStyle = CYAN;
      drawTracked(ctx, 'TWO THOUSAND TWENTY-SIX', W * 0.5, 0.145 * H, 8 * s, 'center');
      ctx.strokeStyle = 'rgba(100,220,255,0.35)';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath(); ctx.moveTo(W * 0.30, 0.145 * H); ctx.lineTo(W * 0.36, 0.145 * H);
      ctx.moveTo(W * 0.64, 0.145 * H); ctx.lineTo(W * 0.70, 0.145 * H); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    if (age < 0) {
      // Intact hologram with subtle glitch slices on the beat
      const baseScale = 1.0 + 0.010 * pulse;
      const gl = 0.22 + 0.78 * Math.exp(-beatPh * 7.0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = aIn * aOut * (0.72 + 0.22 * pulse);
      ctx.drawImage(sp.glow, cx - sp.w * 0.5 * baseScale, cy - sp.h * 0.5 * baseScale, sp.w * baseScale, sp.h * baseScale);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = aIn * aOut;
      ctx.drawImage(sp.canvas, cx - sp.w * 0.5 * baseScale, cy - sp.h * 0.5 * baseScale, sp.w * baseScale, sp.h * baseScale);

      // Horizontal glitch slices
      const frame = Math.floor(t * 24);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const r1 = fract(Math.sin(frame * 13.1 + i * 71.3) * 43758.5453);
        if (r1 > 0.15 + 0.38 * gl) continue;
        const r2 = fract(Math.sin(frame * 7.7 + i * 37.1) * 24634.6345);
        const r3 = fract(Math.sin(frame * 3.3 + i * 11.9) * 15731.743);
        const bh = sp.h * (0.035 + 0.085 * r2);
        const sy = sp.pad * 0.5 + r3 * (sp.h - sp.pad - bh);
        const dx = (r1 - 0.5) * 0.045 * W * gl;
        ctx.globalAlpha = aIn * aOut * 0.48;
        ctx.drawImage(sp.canvas, 0, sy, sp.w, bh, cx - sp.w * 0.5 + dx, cy - sp.h * 0.5 * baseScale + sy * baseScale, sp.w * baseScale, bh * baseScale);
        if (i < 2) {
          ctx.globalAlpha = aIn * aOut * 0.25;
          ctx.drawImage(sp.glow, 0, sy, sp.w, bh, cx - sp.w * 0.5 - dx * 1.4, cy - sp.h * 0.5 * baseScale + sy * baseScale, sp.w * baseScale, bh * baseScale);
        }
      }

      // Cracks appearing just before shatter
      const crackA = smoothstep(11.12, 11.82, t) * (1 - smoothstep(11.94, 12.25, t));
      if (crackA > 0.01 && sp.shatter) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let pass = 0; pass < 2; pass++) {
          ctx.strokeStyle = pass === 0 ? `rgba(120,230,255,${(0.35 * crackA).toFixed(3)})` : `rgba(255,255,255,${(0.9 * crackA).toFixed(3)})`;
          ctx.lineWidth = (pass === 0 ? 10 : 2.2) * s;
          for (const pts of sp.shatter.cracks) {
            ctx.beginPath();
            for (let j = 0; j < pts.length; j++) {
              const gx = cx + pts[j][0];
              const gy = cy + pts[j][1];
              if (j === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
            }
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    } else {
      // Shatter: blocks stay in place until their delay, then drift outward / up / toward viewer.
      const sh = sp.shatter;
      const cell = sh.cell;
      const halfW = sp.w * 0.5 - sp.pad;
      ctx.save();
      // cyan release ring + brief local pop at the plaza focus
      if (age < 1.7) {
        ctx.globalCompositeOperation = 'lighter';
        const rR = sp.fontPx * (0.55 + age * 1.7);
        const rA = Math.exp(-age * 2.4) * 0.60;
        ctx.strokeStyle = `rgba(90,215,255,${(rA * 0.32).toFixed(3)})`;
        ctx.lineWidth = (30 + age * 36) * s;
        ctx.beginPath(); ctx.ellipse(cx, cy, rR * 1.55, rR * 0.62, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = `rgba(225,250,255,${rA.toFixed(3)})`;
        ctx.lineWidth = (3.5 + age * 4.5) * s;
        ctx.beginPath(); ctx.ellipse(cx, cy, rR * 1.55, rR * 0.62, 0, 0, TAU); ctx.stroke();
      }
      if (age < 0.22) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(150,232,255,${(0.07 * (1 - age / 0.22)).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      for (const b of sh.blocks) {
        const nx = b.cx / halfW;
        const ny = b.cy / (sp.fontPx * 0.46);
        const centerBias = 1 - clamp(Math.hypot(nx, ny * 0.8) / 1.4, 0, 1);
        const delay = b.r1 * 0.86 + (1 - centerBias) * 0.14;
        let x = cx + b.cx, y = cy + b.cy, rot = 0, sc = 1, alpha = aIn * aOut;
        if (age >= delay) {
          const u = clamp((age - delay) / 2.15, 0, 1);
          if (u >= 1) continue;
          const e = u * u * (3 - 2 * u);
          const ang = Math.atan2(b.cy, b.cx) + (b.r2 - 0.5) * 1.5;
          const spd = (0.09 + b.r3 * 0.33) * sp.fontPx * (0.80 + 0.50 * Math.abs(nx));
          x += Math.cos(ang) * spd * e * 1.50 + Math.sin(age * 1.8 + b.r4 * 6.0) * 5 * s * u;
          y += Math.sin(ang) * spd * e * 0.82 - sp.fontPx * 0.20 * Math.sin(Math.min(u * 1.6, 1.0) * Math.PI)
             + sp.fontPx * 0.34 * u * u + (b.r4 - 0.5) * sp.fontPx * 0.14 * e;
          rot = (b.r5 - 0.5) * 4.6 * e;
          sc = 0.86 + (0.20 + 0.62 * b.r3) * e;
          alpha *= Math.pow(1 - u, 1.05) * (0.90 + 0.10 * Math.sin(age * 26 + b.r1 * 20));
        } else {
          // tiny pre-break quiver
          x += Math.sin(t * 36 + b.r2 * 20) * 1.1 * s * smoothstep(0, 0.35, age);
          y += Math.cos(t * 31 + b.r4 * 17) * 0.9 * s * smoothstep(0, 0.35, age);
        }
        if (alpha <= 0.015) continue;
        ctx.save();
        ctx.translate(x, y);
        if (rot !== 0) ctx.rotate(rot);
        if (sc !== 1) ctx.scale(sc, sc);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(alpha * 0.85, 0, 1);
        ctx.drawImage(sp.glow, b.sx, b.sy, cell, cell, -cell / 2, -cell / 2, cell, cell);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.drawImage(sp.canvas, b.sx, b.sy, cell, cell, -cell / 2, -cell / 2, cell, cell);
        ctx.restore();
      }

      // Sparks
      ctx.globalCompositeOperation = 'lighter';
      for (const p of sh.sparks) {
        const a2 = age - p.delay;
        if (a2 <= 0 || a2 >= p.life) continue;
        const u = a2 / p.life;
        const al = Math.sin(Math.min(1, u * 2.2) * Math.PI * 0.5) * Math.pow(1 - u, 1.4);
        const px = cx + p.x + p.vx * a2 * 0.55;
        const py = cy + p.y + p.vy * a2 * 0.55 + sp.fontPx * 0.42 * a2 * a2;
        const qx = cx + p.x + p.vx * Math.max(0, a2 - 0.045) * 0.55;
        const qy = cy + p.y + p.vy * Math.max(0, a2 - 0.045) * 0.55 + sp.fontPx * 0.42 * Math.max(0, a2 - 0.045) ** 2;
        const col = p.hue < 0.5 ? [120, 230, 255] : p.hue < 0.82 ? [255, 250, 232] : [190, 124, 255];
        ctx.strokeStyle = rgba(col, al * 0.7);
        ctx.lineWidth = Math.max(1, p.size * 1.2 * s);
        ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(px, py); ctx.stroke();
        ctx.fillStyle = rgba(col, al);
        ctx.beginPath(); ctx.arc(px, py, Math.max(1.0, p.size * 1.5 * s), 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    // Bottom status
    ctx.save();
    ctx.globalAlpha = aIn * aOut;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const yb = 0.705 * H;
    fadePanelH(ctx, W * 0.5, 0.672 * H, 0.58 * W, 0.185 * H, 0.46);
    if (age < 0) {
      ctx.font = `600 ${20 * s}px ${FONT_DISP}`;
      ctx.fillStyle = GOLD;
      drawTracked(ctx, '2026 // FINAL BUILD', W * 0.5, yb, 6 * s, 'center');
      ctx.font = `500 ${21 * s}px ${FONT_CJK}`;
      ctx.fillStyle = 'rgba(225,243,255,0.86)';
      ctx.fillText('最后版本 · 即将归档', W * 0.5, yb + 0.048 * H);
    } else {
      const prog = easeInOut(clamp(age / 2.35, 0, 1));
      ctx.font = `600 ${19 * s}px ${FONT_DISP}`;
      ctx.fillStyle = GOLD;
      drawTracked(ctx, `DECOMMISSIONING 2026  ${String(Math.round(prog * 100)).padStart(3, '0')}%`, W * 0.5, yb, 4 * s, 'center');
      const barW = 0.26 * W, barX = W * 0.5 - barW * 0.5, barY = yb + 0.032 * H;
      ctx.fillStyle = 'rgba(140,225,255,0.16)';
      ctx.fillRect(barX, barY, barW, 5 * s);
      const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      g.addColorStop(0, '#5fe6ff'); g.addColorStop(1, '#ffce6a');
      ctx.fillStyle = g;
      ctx.fillRect(barX, barY, barW * prog, 5 * s);
      ctx.font = `500 ${20 * s}px ${FONT_CJK}`;
      ctx.fillStyle = 'rgba(225,243,255,0.86)';
      ctx.fillText(prog >= 0.995 ? '归档完成 → 2027 即将解锁' : '正在解构 2026 · 碎片释放中', W * 0.5, barY + 0.045 * H);
    }

    // corner brackets
    this.drawBrackets(0.030 * W, 0.045 * H, 0.94 * W, 0.91 * H, 0.30);
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // 15–20 s: countdown 5 → 1
  // -------------------------------------------------------------------------
  drawCountdown(t) {
    if (t < 15.0 || t >= 20.0) return;
    const ctx = this.ctx, W = this.w, H = this.h, s = this.s;
    const idx = Math.min(COUNTDOWN_DIGITS.length - 1, Math.floor(t - COUNTDOWN_START));
    const digit = COUNTDOWN_DIGITS[idx];
    const phase = t - (COUNTDOWN_START + idx);
    const warm = digit === 1;
    const accent = warm ? '#ffd166' : '#7ce6ff';
    const sp = this.getSprite(warm ? 'countdown1' : 'countdown', String(digit), {
      fontPx: Math.round(0.60 * H), style: warm ? 'countdown1' : 'countdown',
    });
    const cx = W * 0.5, cy = H * 0.455;
    const hit = Math.exp(-phase * 4.2);
    const R = 0.305 * H;

    // Header + HUD
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `600 ${15 * s}px ${FONT_MONO}`;
    ctx.fillStyle = DIMTXT;
    ctx.fillText('NEW YEAR PROTOCOL // T-MINUS', 0.052 * W, 0.076 * H);
    ctx.textAlign = 'right';
    ctx.fillText('SYS.2026 // FINAL SEQUENCE', 0.948 * W, 0.076 * H);

    ctx.textAlign = 'center';
    ctx.font = `700 ${24 * s}px ${FONT_DISP}`;
    ctx.fillStyle = ICE;
    drawTracked(ctx, 'T-MINUS // 跨年倒计时', W * 0.5, 0.105 * H, 5 * s, 'center');
    ctx.restore();

    // Ring + ticks + arcs
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';
    // faint filled disc glow
    const disc = ctx.createRadialGradient(0, 0, R * 0.15, 0, 0, R * 1.15);
    disc.addColorStop(0, hexA(accent, 0.08 + 0.08 * hit));
    disc.addColorStop(0.7, hexA(accent, 0.03));
    disc.addColorStop(1, hexA(accent, 0));
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.15, 0, TAU); ctx.fill();

    ctx.strokeStyle = 'rgba(160,225,255,0.20)';
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(170,230,255,0.34)';
    ctx.lineWidth = 1.5 * s;
    for (let i = 0; i < 72; i++) {
      const ang = (i / 72) * TAU - Math.PI / 2;
      const major = i % 6 === 0;
      const r0 = R + 9 * s, r1 = R + (major ? 24 : 15) * s;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.stroke();
    }
    // remaining-time arc
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5.5 * s;
    ctx.lineCap = 'round';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 18 * s;
    ctx.beginPath();
    ctx.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(1 - phase, 0.001, 1));
    ctx.stroke();
    ctx.shadowBlur = 0;
    // expanding hit ring
    const rr = R * (0.90 + phase * 0.55);
    ctx.strokeStyle = hexA(accent, Math.exp(-phase * 4.4) * 0.55);
    ctx.lineWidth = (3 + 11 * phase) * s;
    ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.stroke();
    // inner decorative arcs
    ctx.strokeStyle = hexA(accent, 0.35);
    ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.83, -0.6 + phase * 1.4, -0.15 + phase * 1.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, R * 0.83, Math.PI - 0.6 - phase * 1.4, Math.PI - 0.15 - phase * 1.4); ctx.stroke();
    ctx.restore();

    // Giant digit
    const scale = 1.0 + 0.20 * (1 - easeOutCubic(clamp(phase / 0.15, 0, 1))) + 0.028 * Math.exp(-phase * 7.0);
    const alpha = (0.42 + 0.58 * smoothstep(0.0, 0.10, phase)) * (1.0 - 0.72 * smoothstep(0.86, 1.0, phase));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * (0.74 + 0.26 * hit);
    ctx.drawImage(sp.glow, cx - sp.w * 0.5 * scale, cy - sp.h * 0.5 * scale, sp.w * scale, sp.h * scale);
    // chromatic ghosts
    ctx.globalAlpha = alpha * 0.20 * hit;
    ctx.drawImage(sp.glow, cx - sp.w * 0.5 * scale - 14 * s, cy - sp.h * 0.5 * scale - 5 * s, sp.w * scale, sp.h * scale);
    ctx.drawImage(sp.glow, cx - sp.w * 0.5 * scale + 14 * s, cy - sp.h * 0.5 * scale + 5 * s, sp.w * scale, sp.h * scale);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.drawImage(sp.canvas, cx - sp.w * 0.5 * scale, cy - sp.h * 0.5 * scale, sp.w * scale, sp.h * scale);
    ctx.restore();

    // Footer: dots + caption
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const dotY = 0.845 * H;
    for (let i = 0; i < 5; i++) {
      const dx = W * 0.5 + (i - 2) * 34 * s;
      ctx.beginPath();
      ctx.arc(dx, dotY, i === idx ? 7.5 * s : 4.5 * s, 0, TAU);
      if (i === idx) {
        ctx.fillStyle = accent;
        ctx.shadowColor = accent; ctx.shadowBlur = 14 * s;
        ctx.fill();
        ctx.shadowBlur = 0;
      } else if (i < idx) {
        ctx.fillStyle = 'rgba(180,225,255,0.45)'; ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(180,225,255,0.55)'; ctx.lineWidth = 2 * s; ctx.stroke();
      }
    }
    ctx.font = `600 ${19 * s}px ${FONT_DISP}`;
    ctx.fillStyle = DIMTXT;
    drawTracked(ctx, '2026  →  2027', W * 0.5, 0.895 * H, 6 * s, 'center');
    ctx.restore();

    ctx.save();
    this.drawBrackets(0.030 * W, 0.045 * H, 0.94 * W, 0.91 * H, 0.28, warm ? GOLD : CYAN);
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // 21–26 s: golden 2027 + celebration copy
  // -------------------------------------------------------------------------
  draw2027(t) {
    if (t < SHOCK_T || t >= 25.72) return;
    const ctx = this.ctx, W = this.w, H = this.h, s = this.s;
    const sp = this.getSprite('gold', '2027', { targetW: 0.60 * W, style: 'gold' });
    const age = t - SHOCK_T;
    const cx = W * 0.5;
    const cy = H * (0.335 - 0.008 * Math.sin(t * 1.25));
    const inScale = 1 + 0.42 * (1 - easeOutCubic(clamp(age / 0.40, 0, 1)));
    const beatPh = ((t - SHOCK_T) % BEAT) / BEAT;
    const pulse = Math.exp(-beatPh * 5.0);
    const scale = inScale * (1 + 0.012 * pulse + 0.020 * Math.exp(-age * 6.0));
    const alpha = 1;

    // Halo behind type
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, 0.48 * W);
    halo.addColorStop(0, `rgba(255,180,70,${(0.10 + 0.06 * pulse).toFixed(3)})`);
    halo.addColorStop(0.45, 'rgba(255,140,50,0.035)');
    halo.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - 0.5 * W, cy - 0.48 * W, W, 0.96 * W);

    // Star glints
    const glints = [[-0.30, -0.12, 0.7], [0.31, -0.10, 1.9], [-0.19, 0.13, 3.1], [0.24, 0.14, 4.4]];
    for (const [gx, gy, ph] of glints) {
      const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 3.0 + ph), 6.0);
      const r = (18 + 46 * tw) * s;
      const px = cx + gx * W, py = cy + gy * H;
      ctx.strokeStyle = `rgba(255,244,205,${(0.5 * tw + 0.1).toFixed(3)})`;
      ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.moveTo(px - r, py); ctx.lineTo(px + r, py); ctx.moveTo(px, py - r); ctx.lineTo(px, py + r); ctx.stroke();
    }
    // Glow + sharp type
    ctx.globalAlpha = alpha * (0.72 + 0.26 * pulse);
    ctx.drawImage(sp.glow, cx - sp.w * 0.5 * scale, cy - sp.h * 0.5 * scale, sp.w * scale, sp.h * scale);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.drawImage(sp.canvas, cx - sp.w * 0.5 * scale, cy - sp.h * 0.5 * scale, sp.w * scale, sp.h * scale);
    ctx.restore();

    // Subtitle
    const subA = smoothstep(21.16, 21.55, t) * (1 - smoothstep(24.72, 25.18, t));
    if (subA > 0.01) {
      ctx.save();
      ctx.globalAlpha = subA;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      const rise = (1 - easeOutCubic(clamp((t - 21.16) / 0.42, 0, 1))) * 16 * s;
      const y1 = 0.60 * H + rise;
      fadePanelH(ctx, W * 0.5, 0.542 * H, 0.86 * W, 0.245 * H, 0.44);
      ctx.font = `700 ${46 * s}px ${FONT_DISP}`;
      ctx.fillStyle = GOLD_HOT;
      ctx.shadowColor = 'rgba(255,170,60,0.85)';
      ctx.shadowBlur = 24 * s;
      const tw = drawTracked(ctx, 'HAPPY NEW YEAR 2027', W * 0.5, y1, 7 * s, 'center');
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,215,130,0.65)';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.moveTo(W * 0.5 - tw * 0.5 - 110 * s, y1); ctx.lineTo(W * 0.5 - tw * 0.5 - 26 * s, y1);
      ctx.moveTo(W * 0.5 + tw * 0.5 + 26 * s, y1); ctx.lineTo(W * 0.5 + tw * 0.5 + 110 * s, y1);
      ctx.stroke();
      ctx.font = `700 ${40 * s}px ${FONT_CJK}`;
      ctx.fillStyle = ICE;
      ctx.shadowColor = 'rgba(255,190,90,0.75)';
      ctx.shadowBlur = 18 * s;
      drawTracked(ctx, '新年快乐 · 2027', W * 0.5, y1 + 0.072 * H, 8 * s, 'center');
      ctx.shadowBlur = 0;
      ctx.font = `600 ${17 * s}px ${FONT_DISP}`;
      ctx.fillStyle = 'rgba(255,232,180,0.82)';
      drawTracked(ctx, '全城点亮  //  ALL LIGHTS ONLINE', W * 0.5, y1 + 0.126 * H, 4 * s, 'center');
      ctx.restore();
    }

    // Top HUD
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'left';
    ctx.font = `700 ${20 * s}px ${FONT_DISP}`;
    ctx.fillStyle = GOLD_HOT;
    glowText(ctx, '2027.01.01', 0.052 * W, 0.075 * H, 'rgba(255,176,60,0.75)', 14 * s);
    ctx.font = `600 ${15 * s}px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(255,235,190,0.78)';
    ctx.fillText('// 00:00:00 · GOLDEN WAVE', 0.052 * W + 146 * s, 0.076 * H);
    ctx.textAlign = 'right';
    ctx.font = `700 ${22 * s}px ${FONT_CJK}`;
    ctx.fillStyle = GOLD;
    glowText(ctx, '全城点亮', 0.948 * W, 0.075 * H, 'rgba(255,176,60,0.75)', 14 * s);
    ctx.restore();

    // Transition cue near 25.3–25.9
    const nextA = smoothstep(25.25, 25.62, t) * (1 - smoothstep(25.80, 25.92, t));
    if (nextA > 0.01) {
      ctx.save();
      ctx.globalAlpha = nextA;
      fadePanelH(ctx, W * 0.5, 0.815 * H, 0.68 * W, 0.075 * H, 0.46);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = `600 ${19 * s}px ${FONT_DISP}`;
      ctx.fillStyle = CYAN;
      drawTracked(ctx, 'NEXT BUILD  →  COMPILING THE FUTURE', W * 0.5, 0.855 * H, 5 * s, 'center');
      ctx.restore();
    }
    this.drawBrackets(0.030 * W, 0.045 * H, 0.94 * W, 0.91 * H, 0.30 * alpha, GOLD);
  }

  // -------------------------------------------------------------------------
  // 26–28 s: the future, compiling
  // -------------------------------------------------------------------------
  drawFuture(t) {
    if (t < 25.72 || t >= DURATION) return;
    const ctx = this.ctx, W = this.w, H = this.h, s = this.s;
    const aIn = 1;
    const spGold = this.getSprite('gold', '2027', { targetW: 0.60 * W, style: 'gold' });
    const spHolo = this.getSprite('holo', '2027', { targetW: 0.60 * W, style: 'holo' });

    // 2027 moves to the top and takes on a teal halo
    const move = easeInOut(clamp((t - 25.74) / 0.62, 0, 1));
    const cy = lerp(H * 0.335, H * 0.185, move);
    const sc = lerp(1.0, 0.62, move) * (1 + 0.006 * Math.sin(t * 2.2));
    const succ = smoothstep(27.12, 27.24, t);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = aIn;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = aIn * (0.55 * move + 0.25 + 0.25 * succ);
    ctx.drawImage(spHolo.glow, W * 0.5 - spHolo.w * 0.5 * sc, cy - spHolo.h * 0.5 * sc, spHolo.w * sc, spHolo.h * sc);
    ctx.globalAlpha = aIn * (0.62 + 0.2 * succ);
    ctx.drawImage(spGold.glow, W * 0.5 - spGold.w * 0.5 * sc, cy - spGold.h * 0.5 * sc, spGold.w * sc, spGold.h * sc);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = aIn;
    ctx.drawImage(spGold.canvas, W * 0.5 - spGold.w * 0.5 * sc, cy - spGold.h * 0.5 * sc, spGold.w * sc, spGold.h * sc);
    ctx.restore();

    const panelA = smoothstep(26.02, 26.26, t);
    ctx.save();
    ctx.globalAlpha = aIn * panelA;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    softPanel(ctx, 0.252 * W, 0.322 * H, 0.496 * W, 0.588 * H, 18 * s, 0.46, 0.16);

    // Header
    ctx.font = `700 ${28 * s}px ${FONT_DISP}`;
    ctx.fillStyle = ICE;
    glowText(ctx, '', 0, 0, '#000', 0);
    ctx.fillStyle = '#c9f4ff';
    ctx.shadowColor = 'rgba(70,220,255,0.8)';
    ctx.shadowBlur = 18 * s;
    drawTracked(ctx, 'FUTURE // COMPILE PIPELINE', W * 0.5, 0.355 * H, 6 * s, 'center');
    ctx.shadowBlur = 0;

    // Chinese headline with animated dots
    const dots = ((Math.floor((t - 26.0) * 2.6) % 4) + 4) % 4;
    ctx.font = `700 ${58 * s}px ${FONT_CJK}`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = succ > 0.5 ? 'rgba(255,205,110,0.9)' : 'rgba(70,225,255,0.85)';
    ctx.shadowBlur = 22 * s;
    drawTracked(ctx, `正在编译未来${'·'.repeat(dots)}`, W * 0.5, 0.452 * H, 6 * s, 'center');
    ctx.shadowBlur = 0;
    ctx.font = `600 ${19 * s}px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(190,232,248,0.78)';
    drawTracked(ctx, 'COMPILING 2027.0  //  PLEASE STAND BY', W * 0.5, 0.515 * H, 3 * s, 'center');

    // Progress bar
    const prog2 = easeInOut(clamp((t - 26.12) / 1.08, 0, 1));
    const bx = 0.27 * W, bw = 0.46 * W, by = 0.592 * H, bh = 10 * s;
    ctx.textAlign = 'left';
    ctx.font = `600 ${16 * s}px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(180,228,248,0.8)';
    ctx.fillText('BUILD 2027.0', bx, by - 20 * s);
    ctx.textAlign = 'right';
    ctx.font = `700 ${23 * s}px ${FONT_DISP}`;
    ctx.fillStyle = succ > 0.5 ? GOLD_HOT : '#ffdd8a';
    ctx.fillText(`${String(Math.round(prog2 * 100)).padStart(3, '0')}%`, bx + bw, by - 21 * s);
    // bar background + border
    roundRect(ctx, bx - 3 * s, by - 3 * s, bw + 6 * s, bh + 6 * s, 8 * s);
    ctx.fillStyle = 'rgba(80,180,220,0.13)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,225,255,0.38)';
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    // bar fill
    roundRect(ctx, bx, by, Math.max(bh, bw * prog2), bh, 5 * s);
    const bg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    bg.addColorStop(0, '#3fe6d2'); bg.addColorStop(0.55, '#7fe9ff'); bg.addColorStop(1, '#ffd166');
    ctx.fillStyle = bg;
    ctx.shadowColor = succ > 0.5 ? 'rgba(255,205,110,0.9)' : 'rgba(70,225,255,0.85)';
    ctx.shadowBlur = (16 + 14 * succ) * s;
    ctx.fill();
    ctx.shadowBlur = 0;
    // moving shimmer inside bar
    if (prog2 > 0.02 && prog2 < 1.0) {
      const sx = bx + ((t * 0.55) % 0.34) * bw;
      const sw = 0.08 * bw;
      ctx.save();
      roundRect(ctx, bx, by, Math.max(bh, bw * prog2), bh, 5 * s);
      ctx.clip();
      const shg = ctx.createLinearGradient(sx - sw, 0, sx + sw, 0);
      shg.addColorStop(0, 'rgba(255,255,255,0)'); shg.addColorStop(0.5, 'rgba(255,255,255,0.65)'); shg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = shg;
      ctx.fillRect(sx - sw, by, sw * 2, bh);
      ctx.restore();
    }

    // Compile log
    const lx = 0.27 * W;
    const ly0 = 0.682 * H;
    const lh = 0.0365 * H;
    ctx.textAlign = 'left';
    ctx.font = `500 ${Math.round(19 * s)}px ${FONT_MONO}`;
    for (let i = 0; i < COMPILE_LOGS.length; i++) {
      const lg = COMPILE_LOGS[i];
      if (t < lg.s) continue;
      const rev = clamp((t - lg.s) / 0.18, 0, 1);
      const n = Math.ceil(rev * lg.t.length);
      ctx.fillStyle = lg.c;
      const isDone = i === COMPILE_LOGS.length - 1;
      if (isDone) {
        ctx.font = `700 ${Math.round(21 * s)}px ${FONT_MONO}`;
        ctx.shadowColor = 'rgba(255,205,110,0.85)';
        ctx.shadowBlur = 14 * s;
      }
      ctx.fillText(lg.t.slice(0, n), lx, ly0 + i * lh);
      if (isDone) ctx.shadowBlur = 0;
      if (n > 0 && n < lg.t.length) {
        const tw = ctx.measureText(lg.t.slice(0, n)).width;
        ctx.fillStyle = 'rgba(180,240,255,0.85)';
        ctx.fillRect(lx + tw + 3 * s, ly0 + i * lh - 10 * s, 8 * s, 20 * s);
      }
    }

    // Success accent ring around the percentage when done
    if (succ > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      const gx = bx + bw, gy = by + bh * 0.5;
      const rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 0.24 * W);
      const ba = Math.sin(succ * Math.PI) * 0.34;
      rg.addColorStop(0, `rgba(255,228,160,${ba.toFixed(3)})`);
      rg.addColorStop(0.5, `rgba(255,205,110,${(ba * 0.35).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(gx - 0.24 * W, gy - 0.24 * W, 0.48 * W, 0.48 * W);
    }
    ctx.restore();

    // Footer HUD
    ctx.save();
    ctx.globalAlpha = aIn * panelA * 0.86;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `600 ${15 * s}px ${FONT_MONO}`;
    ctx.fillStyle = DIMTXT;
    ctx.fillText('FUTURE.SYS // 2027.0', 0.052 * W, 0.076 * H);
    ctx.textAlign = 'right';
    ctx.fillText('WEBGPU · SEED ' + this.seed, 0.948 * W, 0.076 * H);
    ctx.textAlign = 'center';
    ctx.font = `600 ${17 * s}px ${FONT_CJK}`;
    ctx.fillStyle = 'rgba(210,240,250,0.75)';
    drawTracked(ctx, '未来，正在编译。', W * 0.5, 0.878 * H, 6 * s, 'center');
    ctx.restore();
    this.drawBrackets(0.030 * W, 0.045 * H, 0.94 * W, 0.91 * H, 0.26 * aIn, succ > 0.5 ? GOLD : CYAN);
  }

  // -------------------------------------------------------------------------
  // Master draw
  // -------------------------------------------------------------------------
  draw(t, state) {
    const ctx = this.ctx, W = this.w, H = this.h;
    if (!W || !H) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.filter = 'none';
    ctx.clearRect(0, 0, W, H);
    if (state && state.blackout) return;
    if (t >= DURATION) return;

    this.drawRain(t);
    this.drawShockRing(t);
    this.drawFireworks(t);
    this.drawEmbers(t);

    if (t < 3.0) {
      this.drawBuild(t);
    } else if (t < 9.0) {
      this.drawDive(t, state);
    } else if (t < 15.0) {
      this.draw2026(t);
    } else if (t < 20.0) {
      this.drawCountdown(t);
    } else if (t < 25.72) {
      this.draw2027(t);
    } else if (t < DURATION) {
      this.drawFuture(t);
    }

    const fade = state ? state.fade : 1;
    if (fade < 0.999) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = `rgba(0,0,0,${clamp(fade, 0, 1).toFixed(4)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }
}

function fract(x) {
  return x - Math.floor(x);
}

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}


function softPanel(ctx, x, y, w, h, r, alpha, strokeA = 0) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = `rgba(3,7,15,${clamp(alpha, 0, 1).toFixed(3)})`;
  ctx.fill();
  if (strokeA > 0) {
    ctx.strokeStyle = `rgba(110,215,255,${clamp(strokeA, 0, 1).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.stroke();
  }
  ctx.restore();
}

function fadePanelH(ctx, cx, y, w, h, alpha) {
  ctx.save();
  const g = ctx.createLinearGradient(cx - w * 0.5, 0, cx + w * 0.5, 0);
  g.addColorStop(0, 'rgba(3,7,15,0)');
  g.addColorStop(0.14, `rgba(3,7,15,${clamp(alpha, 0, 1).toFixed(3)})`);
  g.addColorStop(0.86, `rgba(3,7,15,${clamp(alpha, 0, 1).toFixed(3)})`);
  g.addColorStop(1, 'rgba(3,7,15,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - w * 0.5, y, w, h);
  ctx.restore();
}
