// Builds a visual contact sheet and a per-frame luma/diff curve CSV for an exported video.
// Usage: node scripts/analyze.mjs [--file out/nova-2027-cyber-newyear-1080p30.mp4] [--tag full-1080p]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = { file: 'out/nova-2027-cyber-newyear-1080p30.mp4', tag: '', fps: 30, start: 0, full: true };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i], next = () => argv[++i];
  if (a === '--file') opt.file = next();
  else if (a === '--tag') opt.tag = next();
  else if (a === '--fps') opt.fps = Number(next());
  else if (a === '--start') { opt.start = Number(next()); opt.full = false; }
}
const file = path.resolve(ROOT, opt.file);
const tag = opt.tag || path.basename(file).replace(/\.mp4$/i, '');
const outDir = path.join(ROOT, 'out', 'report');
fs.mkdirSync(outDir, { recursive: true });

// 1) Contact sheet: 24 hand-picked frames spanning every beat of the 28 s film (full video only).
if (opt.full) {
  const picks = [0, 15, 45, 75, 100, 135, 165, 210, 255, 285, 330, 360, 390, 435, 480, 525, 570, 600, 630, 660, 720, 780, 810, 825];
  const expr = picks.map((n) => `eq(n\\,${n})`).join('+');
  const sheet = path.join(outDir, `contact-sheet-${tag}.jpg`);
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-vf', `select='${expr}',scale=640:360:flags=lanczos,tile=6x4:padding=4:margin=4:color=0x05060a`, '-vsync', '0', '-frames:v', '1', '-q:v', '2', sheet], { encoding: 'utf8' });
  if (r.status !== 0) console.error('contact sheet failed:', r.stderr.slice(0, 500));
  else console.log('contact sheet:', path.relative(ROOT, sheet), 'frames:', picks.join(','));
}

// 2) Per-frame downsampled luma + consecutive-frame diff CSV.
const DW = 160, DH = 90, FB = DW * DH * 3;
const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:v:0', '-vf', `scale=${DW}:${DH}:flags=area`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 512 * 1024 * 1024 });
if (raw.status !== 0) throw new Error('decode failed: ' + raw.stderr.toString().slice(0, 300));
const n = Math.floor(raw.stdout.length / FB);
let csv = 'frame,t,luma,r,g,b,diff_prev\n';
let prev = null;
let prevLuma = 0;
for (let f = 0; f < n; f++) {
  const off = f * FB;
  let sl = 0, sr = 0, sg = 0, sb = 0;
  for (let i = 0; i < DW * DH; i++) {
    const r = raw.stdout[off + i * 3], g = raw.stdout[off + i * 3 + 1], b = raw.stdout[off + i * 3 + 2];
    sr += r; sg += g; sb += b; sl += 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  let d = 0;
  if (prev) for (let i = 0; i < FB; i++) d += Math.abs(raw.stdout[off + i] - prev[i]);
  const cnt = DW * DH;
  const luma = sl / cnt / 255;
  csv += `${f},${(opt.start + f / opt.fps).toFixed(4)},${luma.toFixed(5)},${(sr / cnt / 255).toFixed(5)},${(sg / cnt / 255).toFixed(5)},${(sb / cnt / 255).toFixed(5)},${prev ? (d / FB / 255).toFixed(5) : '0'}\n`;
  prev = raw.stdout.subarray(off, off + FB);
  prevLuma = luma;
}
const csvPath = path.join(outDir, `luma-curve-${tag}.csv`);
fs.writeFileSync(csvPath, csv);
console.log('luma curve:', path.relative(ROOT, csvPath), `frames: ${n}`);
