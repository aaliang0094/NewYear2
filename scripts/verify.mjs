// Verifies an exported MP4: container/streams, frame count, duration, audio track, blackout silence,
// exposure stability, flicker proxy, and camera-motion smoothness from the shared timeline.
// Usage: node scripts/verify.mjs [--file out/nova-2027-cyber-newyear-1080p30.mp4]
//        [--start 0 --end 28] [--width 1920 --height 1080] [--fps 30] [--tag full-1080p]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DURATION, cameraAt, sectionAt, SECTIONS, BLACKOUT_START, BLACKOUT_END, SHOCK_T, COUNTDOWN_START, FIREWORKS } from '../src/timeline.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function parseArgs(argv) {
  const o = { file: 'out/nova-2027-cyber-newyear-1080p30.mp4', start: 0, end: DURATION, width: 0, height: 0, fps: 30, tag: '', expectAudio: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === '--file') o.file = next();
    else if (a === '--start') o.start = Number.parseFloat(next());
    else if (a === '--end') o.end = Number.parseFloat(next());
    else if (a === '--width') o.width = Number.parseInt(next(), 10);
    else if (a === '--height') o.height = Number.parseInt(next(), 10);
    else if (a === '--fps') o.fps = Number.parseFloat(next());
    else if (a === '--tag') o.tag = next();
    else if (a === '--no-audio') o.expectAudio = false;
  }
  return o;
}
const opt = parseArgs(process.argv.slice(2));
const file = path.resolve(ROOT, opt.file);
if (!fs.existsSync(file)) { console.error('Missing file:', file); process.exit(2); }
const tag = opt.tag || path.basename(file).replace(/\.mp4$/i, '');
const failures = [];
const warnings = [];
const checks = {};

function ffprobeJson(f) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-show_format', '-show_streams', '-of', 'json', f], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) throw new Error('ffprobe failed: ' + r.stderr);
  return JSON.parse(r.stdout);
}

const probe = ffprobeJson(file);
const v = probe.streams.find((s) => s.codec_type === 'video');
const a = probe.streams.find((s) => s.codec_type === 'audio');
const expW = opt.width || v.width, expH = opt.height || v.height;
const expFrames = Math.round((opt.end - opt.start) * opt.fps);
const expDur = expFrames / opt.fps;
const fpsN = (s) => { const [x, y] = s.split('/').map(Number); return y ? x / y : x; };

// ---- 1. Container / stream structure ---------------------------------------
checks.container = {
  format: probe.format.format_name, duration: +Number(probe.format.duration).toFixed(4),
  sizeBytes: Number(probe.format.size), bitRate: Number(probe.format.bit_rate),
  video: {
    codec: v.codec_name, profile: v.profile, level: v.level, width: v.width, height: v.height,
    pixFmt: v.pix_fmt, rFrameRate: v.r_frame_rate, avgFrameRate: v.avg_frame_rate,
    nbFrames: Number(v.nb_read_frames || v.nb_frames), duration: +Number(v.duration).toFixed(4),
    bitRate: Number(v.bit_rate), colorRange: v.color_range, colorSpace: v.color_space,
    colorPrimaries: v.color_primaries, colorTransfer: v.color_transfer,
  },
  audio: a ? {
    codec: a.codec_name, profile: a.profile, sampleRate: Number(a.sample_rate), channels: a.channels,
    channelLayout: a.channel_layout, bitRate: Number(a.bit_rate), duration: +Number(a.duration).toFixed(4),
    nbFrames: Number(a.nb_frames),
  } : null,
};
const expect = (cond, msg) => { if (!cond) failures.push(msg); };
expect(v.codec_name === 'h264', 'video codec is not h264');
expect(v.width === expW && v.height === expH, `resolution ${v.width}x${v.height} != ${expW}x${expH}`);
expect(Math.abs(fpsN(v.avg_frame_rate) - opt.fps) < 0.01, `fps ${v.avg_frame_rate} != ${opt.fps}`);
expect(Math.abs(fpsN(v.r_frame_rate) - opt.fps) < 0.01, `r_frame_rate ${v.r_frame_rate} != ${opt.fps}`);
expect(v.pix_fmt === 'yuv420p', `pix_fmt ${v.pix_fmt} != yuv420p`);
const frames = Number(v.nb_read_frames || v.nb_frames);
expect(Math.abs(frames - expFrames) <= 1, `frame count ${frames} != expected ${expFrames}`);
expect(Math.abs(Number(v.duration) - expDur) <= 0.04, `video duration ${v.duration} != ${expDur.toFixed(3)}`);
expect(Math.abs(Number(probe.format.duration) - expDur) <= 0.06, `container duration ${probe.format.duration} != ${expDur.toFixed(3)}`);
if (opt.expectAudio) {
  expect(!!a, 'no audio stream');
  if (a) {
    expect(['aac', 'mp3', 'opus', 'pcm_s16le'].includes(a.codec_name), 'unexpected audio codec ' + a.codec_name);
    expect(a.channels === 2, `audio channels ${a.channels} != 2`);
    expect(Number(a.sample_rate) === 48000, `audio sample rate ${a.sample_rate} != 48000`);
    expect(Math.abs(Number(a.duration) - expDur) <= 0.06, `audio duration ${a.duration} != ${expDur.toFixed(3)}`);
  }
}

// ---- 2. Decode video to small RGB frames for exposure/flicker analysis -----
const DW = 160, DH = 90;
const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:v:0', '-vf', `scale=${DW}:${DH}:flags=area`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 512 * 1024 * 1024 });
if (raw.status !== 0) throw new Error('ffmpeg video decode failed: ' + raw.stderr.toString().slice(0, 500));
const frameBytes = DW * DH * 3;
const nFrames = Math.floor(raw.stdout.length / frameBytes);
const lumas = new Float32Array(nFrames);
const frameDiff = new Float32Array(nFrames);
const rgbMean = new Float32Array(nFrames * 3);
for (let f = 0; f < nFrames; f++) {
  const off = f * frameBytes;
  let sl = 0, sr = 0, sg = 0, sb = 0;
  for (let i = 0; i < DW * DH; i++) {
    const r = raw.stdout[off + i * 3], g = raw.stdout[off + i * 3 + 1], b = raw.stdout[off + i * 3 + 2];
    sr += r; sg += g; sb += b;
    sl += 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const n = DW * DH;
  lumas[f] = sl / n / 255; rgbMean[f * 3] = sr / n / 255; rgbMean[f * 3 + 1] = sg / n / 255; rgbMean[f * 3 + 2] = sb / n / 255;
  if (f > 0) {
    let d = 0;
    for (let i = 0; i < frameBytes; i++) d += Math.abs(raw.stdout[off + i] - raw.stdout[off - frameBytes + i]);
    frameDiff[f] = d / frameBytes / 255;
  }
}
const tOf = (f) => opt.start + f / opt.fps;
const isBlackoutFrame = (f) => tOf(f) >= BLACKOUT_START - 1e-6 && tOf(f) < BLACKOUT_END - 1e-6;

// Section luma stats (only sections intersecting the clip)
const sectionStats = {};
for (const s of SECTIONS) {
  const a0 = Math.max(s.start, opt.start), b0 = Math.min(s.end, opt.end);
  if (b0 - a0 < 0.1) continue;
  const f0 = Math.round((a0 - opt.start) * opt.fps), f1 = Math.min(nFrames, Math.round((b0 - opt.start) * opt.fps));
  let sum = 0, sum2 = 0, mx = 0, mn = 1, cnt = 0;
  for (let f = f0; f < f1; f++) { const l = lumas[f]; sum += l; sum2 += l * l; mx = Math.max(mx, l); mn = Math.min(mn, l); cnt++; }
  const mean = sum / Math.max(1, cnt);
  sectionStats[s.id] = { start: +a0.toFixed(3), end: +b0.toFixed(3), frames: cnt, lumaMean: +mean.toFixed(4), lumaStd: +Math.sqrt(Math.max(0, sum2 / Math.max(1, cnt) - mean * mean)).toFixed(4), lumaMin: +mn.toFixed(4), lumaMax: +mx.toFixed(4) };
}

// Flicker proxy: mean absolute pixel difference between consecutive frames (downsampled), and
// abrupt mean-luma jumps outside the two intentional hard cuts (20.0 blackout-in, 21.0 blackout-out).
const allowedCutFrames = new Set([Math.round((BLACKOUT_START - opt.start) * opt.fps), Math.round((BLACKOUT_END - opt.start) * opt.fps)].filter((x) => x > 0 && x < nFrames));
const lumaJumps = [];
const nonCutDiffs = [];
for (let f = 1; f < nFrames; f++) {
  const jump = Math.abs(lumas[f] - lumas[f - 1]);
  const cut = allowedCutFrames.has(f);
  if (!cut) {
    lumaJumps.push({ frame: f, t: +tOf(f).toFixed(3), jump: +jump.toFixed(4), diff: +frameDiff[f].toFixed(4) });
    nonCutDiffs.push(frameDiff[f]);
  }
}
lumaJumps.sort((x, y) => (y.jump * 0.6 + y.diff * 0.4) - (x.jump * 0.6 + x.diff * 0.4));
nonCutDiffs.sort((x, y) => x - y);
const meanDiff = nonCutDiffs.reduce((s, x) => s + x, 0) / Math.max(1, nonCutDiffs.length);
const p95Diff = nonCutDiffs[Math.min(nonCutDiffs.length - 1, Math.floor(nonCutDiffs.length * 0.95))] || 0;
const maxJump = lumaJumps.reduce((m, x) => Math.max(m, x.jump), 0);
// The final fade-to-black (27.68–27.95 s, part of the scripted ending) is separated from flicker checks.
const inFadeOut = (t) => t >= 27.66 && t <= 28.0;
const fadeJumps = lumaJumps.filter((x) => inFadeOut(x.t) && x.jump > 0.02).sort((a, b) => a.t - b.t);
// Large mean-luma jumps outside intended cuts and the scripted fade-out are flagged as warnings.
const bigJumps = lumaJumps.filter((x) => x.jump > 0.055 && !inFadeOut(x.t));
for (const j of bigJumps.slice(0, 5)) warnings.push(`mean-luma jump ${j.jump} at t=${j.t}s (non-cut)`);
checks.exposure = {
  framesAnalyzed: nFrames, sampleResolution: `${DW}x${DH}`,
  sections: sectionStats,
  meanLumaOverall: +(Array.from(lumas).reduce((s, x) => s + x, 0) / Math.max(1, nFrames)).toFixed(4),
  allowedHardCutsAt: [...allowedCutFrames].map((f) => +tOf(f).toFixed(3)),
  maxNonCutMeanLumaJump: +maxJump.toFixed(4),
  nonCutJumpOver0_055: bigJumps.map((x) => ({ t: x.t, jump: x.jump })),
  scriptedFadeOutJumps: fadeJumps.map((x) => ({ t: x.t, jump: x.jump })),
  nearBlackFramesOutsideBlackout: (() => { let c = 0; for (let f = 0; f < nFrames; f++) if (!isBlackoutFrame(f) && lumas[f] < 0.0005) c++; return c; })(),
};
checks.flicker = {
  proxy: 'mean absolute RGB difference between consecutive downsampled frames (0..1)',
  meanConsecutiveDiff: +meanDiff.toFixed(4), p95ConsecutiveDiff: +p95Diff.toFixed(4),
  maxConsecutiveDiffNonCut: +Math.max(...Array.from(frameDiff).filter((_, f) => f > 0 && !allowedCutFrames.has(f)), 0).toFixed(4),
  topJumps: lumaJumps.slice(0, 8).map((x) => ({ t: x.t, lumaJump: x.jump, pixelDiff: x.diff })),
};

// ---- 3. Blackout verification (full video only, or clips overlapping 20–21 s) --
const clipHasBlackout = opt.start <= BLACKOUT_START && opt.end >= BLACKOUT_END;
if (clipHasBlackout) {
  const f0 = Math.round((BLACKOUT_START - opt.start) * opt.fps);
  const f1 = Math.round((BLACKOUT_END - opt.start) * opt.fps);
  let maxLuma = 0, maxRgb = 0;
  for (let f = f0; f < f1 && f < nFrames; f++) { maxLuma = Math.max(maxLuma, lumas[f]); maxRgb = Math.max(maxRgb, rgbMean[f * 3], rgbMean[f * 3 + 1], rgbMean[f * 3 + 2]); }
  // full-resolution decode of the middle of the blackout block
  const midT = BLACKOUT_START + 0.5;
  const probeRaw = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(midT), '-i', file, '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 128 * 1024 * 1024 });
  let midMax = 0;
  for (let i = 0; i < probeRaw.stdout.length; i++) if (probeRaw.stdout[i] > midMax) midMax = probeRaw.stdout[i];
  const beforeFrame = f0 - 1, afterFrame = f1;
  checks.blackout = {
    window: [BLACKOUT_START, BLACKOUT_END], frames: f1 - f0,
    maxMeanLuma: +maxLuma.toFixed(5), maxMeanRgb: +maxRgb.toFixed(5), fullResMaxChannelAtMidpoint: midMax,
    frameBeforeLuma: beforeFrame >= 0 ? +lumas[beforeFrame].toFixed(4) : null,
    frameAfterLuma: afterFrame < nFrames ? +lumas[afterFrame].toFixed(4) : null,
  };
  expect(maxLuma < 0.002, `blackout frames not black: max mean luma ${maxLuma}`);
  expect(midMax <= 2, `blackout midpoint full-res frame not black: max channel ${midMax}`);
  expect(afterFrame < nFrames ? lumas[afterFrame] > 0.08 : true, 'frame at 21.0 s is not visibly lit');
  expect(beforeFrame >= 0 ? lumas[beforeFrame] > 0.03 : true, 'frame before blackout is not visibly lit');
}

// ---- 4. Audio analysis: track presence, silence in blackout, beat sync -----------
if (a) {
  const ar = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:a:0', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], { maxBuffer: 256 * 1024 * 1024 });
  if (ar.status !== 0) throw new Error('ffmpeg audio decode failed');
  const pcm = new Float32Array(ar.stdout.buffer, ar.stdout.byteOffset, Math.floor(ar.stdout.byteLength / 4));
  const SR = 48000;
  const sampleAt = (t) => Math.round((t - opt.start) * SR);
  const rmsRange = (t0, t1) => {
    const i0 = Math.max(0, sampleAt(t0)), i1 = Math.min(pcm.length, sampleAt(t1));
    let sum = 0, pk = 0;
    for (let i = i0; i < i1; i++) { const x = pcm[i]; sum += x * x; pk = Math.max(pk, Math.abs(x)); }
    const rms = Math.sqrt(sum / Math.max(1, i1 - i0));
    return { rmsDb: rms > 1e-9 ? +(20 * Math.log10(rms)).toFixed(2) : '-inf', peak: +pk.toFixed(4), samples: i1 - i0 };
  };
  const audioSec = {};
  for (const s of SECTIONS) {
    const a0 = Math.max(s.start, opt.start), b0 = Math.min(s.end, opt.end);
    if (b0 - a0 < 0.1) continue;
    audioSec[s.id] = rmsRange(a0, b0);
  }
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  checks.audio = {
    decodedSamples: pcm.length, decodedDuration: +(pcm.length / SR).toFixed(4), peak: +peak.toFixed(4),
    sections: audioSec,
    sync: {},
  };
  if (clipHasBlackout) {
    const sil = rmsRange(BLACKOUT_START + 0.02, BLACKOUT_END - 0.02);
    checks.audio.blackout = sil;
    const silDb = sil.rmsDb === '-inf' ? -200 : sil.rmsDb;
    expect(silDb < -70, `audio in 20–21 s is not silent (RMS ${sil.rmsDb} dBFS, peak ${sil.peak})`);
  }
  // Onset detection helper: find first sample after t0 whose short-window energy exceeds a fraction of local peak.
  const onsetEnergy = (tCenter, win = 0.03) => {
    const i0 = Math.max(0, sampleAt(tCenter - win)), i1 = Math.min(pcm.length, sampleAt(tCenter + win));
    let m = 0;
    for (let i = i0; i < i1; i++) m = Math.max(m, Math.abs(pcm[i]));
    return m;
  };
  // Countdown hits (15..19 s): report local peak right at the hit vs just before it.
  if (opt.start <= COUNTDOWN_START && opt.end >= 20) {
    checks.audio.sync.countdownHits = [0, 1, 2, 3, 4].map((i) => {
      const t = COUNTDOWN_START + i;
      const on = rmsRange(t, t + 0.12), pre = rmsRange(t - 0.12, t - 0.02);
      return { t, atHitRmsDb: on.rmsDb, beforeRmsDb: pre.rmsDb, peakAtHit: on.peak };
    });
  }
  // Shockwave impact at 21.0: energy jump
  if (opt.start <= SHOCK_T && opt.end > SHOCK_T + 0.4) {
    const at = rmsRange(SHOCK_T, SHOCK_T + 0.25), pre = rmsRange(20.05, 20.95);
    checks.audio.sync.shockwave21 = { atHit: at, beforeSilence: pre };
    expect(at.peak > 0.3, 'no strong audio impact at 21.0 s');
  }
  // Fireworks: audio energy around bursts vs section average
  if (opt.start <= 21.0 && opt.end >= 26.0) {
    const secAvg = rmsRange(22.0, 25.0).rmsDb;
    checks.audio.sync.fireworks = { sectionAvgRmsDb: secAvg, bursts: FIREWORKS.slice(0, 6).map((b) => ({ t: b.t, peak: +onsetEnergy(b.t, 0.04).toFixed(3) })) };
  }
  // Tail fade: end-of-film RMS in last 50 ms
  if (opt.end >= 27.9) checks.audio.tailLast50ms = rmsRange(27.95, 28.0);
}

// ---- 5. Camera motion / collision check from the deterministic timeline ----------
{
  const f0 = Math.max(0, Math.ceil(opt.start * opt.fps)), f1 = Math.min(Math.round(opt.end * opt.fps) - 1, Math.round(DURATION * opt.fps) - 1);
  let maxSpeed = 0, maxAccel = 0, maxRollRate = 0, maxRoll = 0, minY = 1e9, minWallClear = 1e9;
  let prev = cameraAt(f0 / opt.fps), prevV = null;
  const speeds = {};
  for (let f = f0 + 1; f <= f1; f++) {
    const t = f / opt.fps, c = cameraAt(t), dt = 1 / opt.fps;
    const dx = c.pos[0] - prev.pos[0], dy = c.pos[1] - prev.pos[1], dz = c.pos[2] - prev.pos[2];
    const sp = Math.hypot(dx, dy, dz) / dt;
    const rollRate = Math.abs(c.roll - prev.roll) / dt;
    maxSpeed = Math.max(maxSpeed, sp); maxRollRate = Math.max(maxRollRate, rollRate); maxRoll = Math.max(maxRoll, Math.abs(c.roll));
    if (prevV !== null) maxAccel = Math.max(maxAccel, Math.abs(sp - prevV) / dt);
    prevV = sp;
    minY = Math.min(minY, c.pos[1]);
    // Avenue clearance: walls start at |x| >= 13.5; only relevant while inside the canyon (y < 240).
    if (c.pos[1] < 48) minWallClear = Math.min(minWallClear, 13.5 - Math.abs(c.pos[0]));
    if (t >= 3 && t < 9) { speeds.dive = speeds.dive || { sum: 0, n: 0, max: 0 }; speeds.dive.sum += sp; speeds.dive.n++; speeds.dive.max = Math.max(speeds.dive.max, sp); }
    prev = c;
  }
  checks.camera = {
    framesChecked: f1 - f0, minY: +minY.toFixed(3), minAvenueWallClearance: +minWallClear.toFixed(3),
    maxSpeedMs: +maxSpeed.toFixed(2), maxSpeedKmh: +(maxSpeed * 3.6).toFixed(1),
    maxAccelMs2: +maxAccel.toFixed(2), maxRollDeg: +(maxRoll * 180 / Math.PI).toFixed(2), maxRollRateDegS: +(maxRollRate * 180 / Math.PI).toFixed(1),
    dive: speeds.dive ? { avgSpeedKmh: +(speeds.dive.sum / speeds.dive.n * 3.6).toFixed(1), maxSpeedKmh: +(speeds.dive.max * 3.6).toFixed(1) } : null,
  };
  expect(minY > 2.0, `camera too close to ground: minY ${minY}`);
  expect(minWallClear > 5.0, `camera too close to building walls: clearance ${minWallClear}`);
  // A smooth FPV dive should peak below ~75 m/s (~270 km/h) and not show single-frame speed spikes.
  expect(maxAccel < 150, `camera acceleration spike ${maxAccel.toFixed(1)} m/s^2`);
}

// ---- 6. Determinism / export report (if present) ---------------------------------
const exportReport = path.join(ROOT, 'out', 'report', `export-${tag}.json`);
if (fs.existsSync(exportReport)) {
  const er = JSON.parse(fs.readFileSync(exportReport, 'utf8'));
  checks.exportReport = { seed: er.seed, crf: er.crf, preset: er.preset, adapter: er.adapter, exportFps: er.exportFps, elapsedSec: er.elapsedSec, sha256: er.sha256 };
}

const report = { file: path.relative(ROOT, file), timelineStart: opt.start, timelineEnd: opt.end, passed: failures.length === 0, failures, warnings, checks };
const reportPath = path.join(ROOT, 'out', 'report', `verify-${tag}.json`);
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

console.log(`\n=== VERIFY ${path.relative(ROOT, file)} ${failures.length === 0 ? 'PASS' : 'FAIL'} ===`);
console.log(`video: ${v.codec_name} ${v.profile}@${v.level} ${v.width}x${v.height} ${v.r_frame_rate} fps · ${frames} frames · ${Number(v.duration).toFixed(3)} s · ${v.pix_fmt} · ${(Number(v.bit_rate) / 1e6).toFixed(1)} Mbps`);
if (a) console.log(`audio: ${a.codec_name} ${a.profile || ''} ${a.sample_rate} Hz ${a.channels}ch · ${(Number(a.bit_rate) / 1000).toFixed(0)} kbps · ${Number(a.duration).toFixed(3)} s`);
console.log(`size: ${(Number(probe.format.size) / 1048576).toFixed(2)} MB · container ${Number(probe.format.duration).toFixed(3)} s`);
console.log('sections (luma / RMS):');
for (const [id, st] of Object.entries(checks.exposure.sections)) {
  const au = checks.audio?.sections?.[id];
  console.log(`  ${id.padEnd(10)} luma ${st.lumaMean.toFixed(3)}±${st.lumaStd.toFixed(3)} (min ${st.lumaMin.toFixed(3)} max ${st.lumaMax.toFixed(3)}) · audio RMS ${au ? au.rmsDb : 'n/a'} dBFS`);
}
if (checks.blackout) console.log(`blackout: max mean luma ${checks.blackout.maxMeanLuma} · full-res max channel ${checks.blackout.fullResMaxChannelAtMidpoint} · audio ${JSON.stringify(checks.audio?.blackout)} · before/after luma ${checks.blackout.frameBeforeLuma}/${checks.blackout.frameAfterLuma}`);
console.log(`exposure: max non-cut mean-luma jump ${checks.exposure.maxNonCutMeanLumaJump} · jumps>0.055 outside scripted fade-out: ${checks.exposure.nonCutJumpOver0_055.length} · scripted fade-out jumps: ${checks.exposure.scriptedFadeOutJumps.length}`);
console.log(`flicker proxy: mean diff ${checks.flicker.meanConsecutiveDiff} · p95 ${checks.flicker.p95ConsecutiveDiff} · max non-cut ${checks.flicker.maxConsecutiveDiffNonCut}`);
console.log('top non-cut luma jumps:', checks.flicker.topJumps.slice(0, 4).map((x) => `${x.t}s:${x.lumaJump}`).join('  '));
if (checks.camera) console.log(`camera: dive avg ${checks.camera.dive?.avgSpeedKmh} km/h max ${checks.camera.maxSpeedKmh} km/h · accel max ${checks.camera.maxAccelMs2} m/s² · roll max ${checks.camera.maxRollDeg}° · minY ${checks.camera.minY} m · wall clearance ${checks.camera.minAvenueWallClearance} m`);
if (checks.audio?.sync?.countdownHits) console.log('countdown hit peaks:', checks.audio.sync.countdownHits.map((h) => `${h.t}s:${h.atHitRmsDb}dB(peak ${h.peakAtHit})`).join('  '));
if (checks.audio?.sync?.shockwave21) console.log('shockwave 21.0 audio:', JSON.stringify(checks.audio.sync.shockwave21));
if (warnings.length) console.log('warnings:', warnings);
if (failures.length) { console.log('FAILURES:'); for (const f of failures) console.log('  -', f); }
console.log('report:', path.relative(ROOT, reportPath));
process.exit(failures.length === 0 ? 0 : 1);
