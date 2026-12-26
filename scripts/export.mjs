// Deterministic frame-by-frame exporter: headed Chrome (hardware WebGPU) -> PNG frames -> H.264 MP4.
// Usage: node scripts/export.mjs [--width 1920 --height 1080 --fps 30 --seed 2027]
//        [--start 0 --end 28] [--out out/video.mp4] [--crf 16] [--preset slow]
//        [--audio public/audio/score.wav] [--no-audio] [--keep-frames]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { launchBrowser, openPage, waitReady } from './browser.mjs';
import { DURATION, DEFAULT_SEED, FPS, stateAt, cameraAt, sectionAt } from '../src/timeline.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const o = {
    width: 1920, height: 1080, fps: FPS, seed: DEFAULT_SEED, start: 0, end: DURATION,
    out: '', crf: 16, preset: 'slow', audio: 'public/audio/score.wav', audioOn: true,
    keepFrames: false, tag: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--width') o.width = Number.parseInt(next(), 10);
    else if (a === '--height') o.height = Number.parseInt(next(), 10);
    else if (a === '--fps') o.fps = Number.parseFloat(next());
    else if (a === '--seed') o.seed = Number.parseInt(next(), 10);
    else if (a === '--start') o.start = Number.parseFloat(next());
    else if (a === '--end') o.end = Number.parseFloat(next());
    else if (a === '--out') o.out = next();
    else if (a === '--crf') o.crf = Number.parseFloat(next());
    else if (a === '--preset') o.preset = next();
    else if (a === '--audio') o.audio = next();
    else if (a === '--no-audio') o.audioOn = false;
    else if (a === '--keep-frames') o.keepFrames = true;
    else if (a === '--tag') o.tag = next();
    else if (a === '--help' || a === '-h') { console.log('See header of scripts/export.mjs'); process.exit(0); }
    else { console.warn('Unknown argument:', a); }
  }
  if (!o.out) {
    const res = o.height >= 2160 ? '2160p' : `${o.height}p`;
    o.out = o.start === 0 && o.end === DURATION
      ? `out/nova-2027-cyber-newyear-${res}${o.fps}.mp4`
      : `out/nova-2027-clip-${o.start}-${o.end}s-${res}${o.fps}.mp4`;
  }
  return o;
}

const opt = parseArgs(process.argv.slice(2));
const W = opt.width, H = opt.height, FPSOUT = opt.fps;
const startFrame = Math.round(opt.start * FPSOUT);
const endFrame = Math.round(Math.min(opt.end, DURATION) * FPSOUT);
const totalFrames = endFrame - startFrame;
if (totalFrames <= 0) { console.error('Empty frame range'); process.exit(1); }
const clipStart = startFrame / FPSOUT;
const clipDur = totalFrames / FPSOUT;
const outPath = path.resolve(ROOT, opt.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
const audioPath = path.resolve(ROOT, opt.audio);

// Generate the score if it is missing.
if (opt.audioOn && !fs.existsSync(audioPath)) {
  console.log('[audio] score.wav missing — synthesising (npm run audio)…');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'audio.mjs')], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('Audio synthesis failed'); process.exit(1); }
}
if (opt.audioOn && clipStart + clipDur > DURATION + 0.001) {
  console.error('Requested clip exceeds audio duration'); process.exit(1);
}

const is4k = W >= 3840 || H >= 2160;
const level = is4k ? '5.1' : (W > 1920 || H > 1080 ? '4.2' : '4.2');
const vf = 'scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=lanczos,format=yuv420p';
const ffArgs = [
  '-hide_banner', '-loglevel', 'warning', '-y',
  '-f', 'image2pipe', '-vcodec', 'png', '-framerate', String(FPSOUT), '-i', 'pipe:0',
];
if (opt.audioOn) {
  ffArgs.push('-ss', clipStart.toFixed(6), '-t', clipDur.toFixed(6), '-i', audioPath);
}
ffArgs.push(
  '-map', '0:v:0',
  ...(opt.audioOn ? ['-map', '1:a:0'] : []),
  '-vf', vf,
  '-c:v', 'libx264', '-preset', opt.preset, '-crf', String(opt.crf),
  '-profile:v', 'high', '-level', level, '-pix_fmt', 'yuv420p',
  '-r', String(FPSOUT), '-g', String(Math.round(FPSOUT * 2)), '-bf', '2',
  '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
  ...(opt.audioOn ? ['-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2'] : []),
  '-t', clipDur.toFixed(6),
  '-movflags', '+faststart',
  outPath,
);

const framesDir = opt.keepFrames ? path.join(ROOT, 'out', 'frames', `${W}x${H}-seed${opt.seed}-${startFrame}-${endFrame}`) : null;
if (framesDir) fs.mkdirSync(framesDir, { recursive: true });

console.log(`[export] ${W}x${H} @ ${FPSOUT} fps · seed ${opt.seed} · frames ${startFrame}..${endFrame - 1} (${totalFrames}) · ${clipStart.toFixed(3)}–${(clipStart + clipDur).toFixed(3)} s`);
console.log(`[export] out: ${path.relative(ROOT, outPath)} · x264 preset ${opt.preset} crf ${opt.crf} level ${level} · audio ${opt.audioOn ? 'yes' : 'no'}`);

const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
let ffErr = '';
ff.stderr.on('data', (d) => { ffErr += d.toString(); if (ffErr.length > 40000) ffErr = ffErr.slice(-20000); });
const ffDone = new Promise((resolve) => ff.on('close', (code) => resolve(code)));
ff.stdin.on('error', (e) => { console.error('[ffmpeg stdin]', e.message); });

const srv = await startServer(0);
const browser = await launchBrowser();
const t0 = Date.now();
let exitCode = 0;
let meta = null;
try {
  const pageUrl = `${srv.url}/?export=1&w=${W}&h=${H}&seed=${opt.seed}&fps=${FPSOUT}`;
  const { page, context, logs } = await openPage(browser, pageUrl, { width: W, height: H });
  meta = await waitReady(page, 45000);
  if (meta.adapter?.isFallback || /swiftshader/i.test(meta.adapter?.architecture || '')) {
    console.warn('[export] WARNING: software WebGPU adapter detected:', JSON.stringify(meta.adapter));
  }
  console.log(`[export] adapter: ${meta.adapter?.vendor}/${meta.adapter?.architecture} · WebGPU format ${meta.presentFormat} · scene ${meta.sceneFormat} · bloom ${meta.bloomSize.join('x')}`);

  // CDP capture with optimizeForSpeed is lossless PNG and ~3.5x faster than page.screenshot() here.
  const cdp = await context.newCDPSession(page);
  const capture = async () => {
    const r = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, fromSurface: true });
    return Buffer.from(r.data, 'base64');
  };

  // Warm up shaders/pipelines/sprites on representative frames (not written to the video).
  for (const wt of [1.5, 5.2, 10.5, 16.3, 21.2, 26.8]) {
    const wf = Math.min(endFrame - 1, Math.max(startFrame, Math.round(wt * FPSOUT)));
    await page.evaluate((idx) => window.__renderFrame(idx), wf);
    await capture();
  }

  for (let k = 0; k < totalFrames; k++) {
    const frameIdx = startFrame + k;
    await page.evaluate((idx) => window.__renderFrame(idx), frameIdx);
    const png = await capture();
    if (framesDir) fs.writeFileSync(path.join(framesDir, `f_${String(frameIdx).padStart(5, '0')}.png`), png);
    if (!ff.stdin.write(png)) await once(ff.stdin, 'drain');
    if (k % 30 === 0 || k === totalFrames - 1) {
      const el = (Date.now() - t0) / 1000;
      const fpsEff = (k + 1) / Math.max(el, 0.001);
      const eta = (totalFrames - k - 1) / Math.max(fpsEff, 0.001);
      const sec = sectionAt(frameIdx / FPSOUT);
      process.stdout.write(`[export] frame ${String(k + 1).padStart(4)}/${totalFrames} (t=${(frameIdx / FPSOUT).toFixed(2)}s ${sec.id}) · ${el.toFixed(1)}s elapsed · ${fpsEff.toFixed(2)} fps · ETA ${eta.toFixed(0)}s\n`);
    }
    if (k % 60 === 59) {
      const errs = await page.evaluate(() => window.__errors || []);
      if (errs.length) throw new Error('Renderer errors: ' + errs.join(' | '));
    }
  }
  const errs = await page.evaluate(() => window.__errors || []);
  if (errs.length) throw new Error('Renderer errors: ' + errs.join(' | '));
  ff.stdin.end();
  const code = await ffDone;
  if (code !== 0) throw new Error(`ffmpeg exited with code ${code}\n${ffErr.slice(-3000)}`);
  await context.close();
} catch (e) {
  exitCode = 1;
  console.error('[export] FAILED:', e.stack || e.message);
  if (ffErr) console.error('[ffmpeg]', ffErr.slice(-3000));
  try { ff.stdin.destroy(); ff.kill('SIGKILL'); } catch (_) {}
} finally {
  try { await browser.close(); } catch (_) {}
  try { await srv.close(); } catch (_) {}
}

if (exitCode === 0) {
  const elapsed = (Date.now() - t0) / 1000;
  const st = fs.statSync(outPath);
  const sha = crypto.createHash('sha256').update(fs.readFileSync(outPath)).digest('hex');
  const report = {
    output: path.relative(ROOT, outPath), bytes: st.size, sha256: sha,
    width: W, height: H, fps: FPSOUT, frames: totalFrames, frameStart: startFrame, frameEndExclusive: endFrame,
    timelineStart: clipStart, timelineEnd: clipStart + clipDur, duration: clipDur,
    seed: opt.seed, crf: opt.crf, preset: opt.preset, x264Level: level,
    audio: opt.audioOn ? path.relative(ROOT, audioPath) : null,
    elapsedSec: +elapsed.toFixed(2), exportFps: +(totalFrames / elapsed).toFixed(3),
    adapter: meta?.adapter, webgpu: { presentFormat: meta?.presentFormat, sceneFormat: meta?.sceneFormat, bloomSize: meta?.bloomSize },
    userAgent: meta?.userAgent, finishedAt: new Date().toISOString(),
  };
  const tag = opt.tag || path.basename(outPath).replace(/\.mp4$/i, '');
  const reportPath = path.join(ROOT, 'out', 'report', `export-${tag}.json`);
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`[export] DONE ${path.relative(ROOT, outPath)} · ${(st.size / 1048576).toFixed(2)} MB · ${totalFrames} frames in ${elapsed.toFixed(1)}s (${(totalFrames / elapsed).toFixed(2)} fps) · sha256 ${sha.slice(0, 16)}…`);
  console.log(`[export] report: ${path.relative(ROOT, reportPath)}`);
} else {
  process.exitCode = 1;
}
