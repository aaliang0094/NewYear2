// Hardware WebGPU benchmark: GPU frame time (scene + bloom + composite + HUD) and capture throughput.
// Usage: node scripts/bench.mjs [--sizes 1920x1080,3840x2160] [--count 60] [--out out/report/benchmark.json]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { launchBrowser, openPage, waitReady, chromeExecutable } from './browser.mjs';
import { DEFAULT_SEED, DURATION } from '../src/timeline.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function parseArgs(argv) {
  const o = { sizes: '1920x1080,3840x2160', count: 60, warmup: 12, out: 'out/report/benchmark.json' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === '--sizes') o.sizes = next();
    else if (a === '--count') o.count = Number.parseInt(next(), 10);
    else if (a === '--warmup') o.warmup = Number.parseInt(next(), 10);
    else if (a === '--out') o.out = next();
  }
  return o;
}
const opt = parseArgs(process.argv.slice(2));
const sizes = opt.sizes.split(',').map((s) => s.trim().toLowerCase().split('x').map(Number));

const gpuName = (() => {
  try {
    const r = spawnSync('nvidia-smi', ['--query-gpu=name,driver_version,memory.total', '--format=csv,noheader'], { encoding: 'utf8' });
    return r.status === 0 ? r.stdout.trim() : '';
  } catch (_) { return ''; }
})();

const srv = await startServer(0);
const results = [];
let adapter = null;
for (const [W, H] of sizes) {
  const browser = await launchBrowser();
  try {
    const { page, context } = await openPage(browser, `${srv.url}/?export=1&w=${W}&h=${H}&seed=${DEFAULT_SEED}`, { width: W, height: H });
    const meta = await waitReady(page, 60000);
    adapter = meta.adapter;
    // Warm up every section's shaders + HUD sprites, then benchmark.
    for (const t of [0.5, 1.6, 5.4, 7.5, 10.5, 13.0, 15.1, 16.1, 17.1, 18.1, 19.1, 21.1, 21.6, 22.8, 24.6, 25.4, 26.4, 26.9]) {
      await page.evaluate((tt) => window.__renderTime(tt, Math.round(tt * 30)), t);
    }
    const gpu = await page.evaluate(([count, warmup]) => window.__bench(count, warmup), [opt.count, opt.warmup]);
    // Export-style capture throughput (render + fast CDP PNG, no audio/ffmpeg)
    const cdp = await context.newCDPSession(page);
    const capTimes = [];
    for (let k = 0; k < 12; k++) {
      const idx = 150 + k * 11;
      const t0 = performance.now();
      await page.evaluate((i) => window.__renderFrame(i), idx);
      const r = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, fromSurface: true });
      capTimes.push(performance.now() - t0);
    }
    const capAvg = capTimes.reduce((s, x) => s + x, 0) / capTimes.length;
    results.push({
      width: W, height: H,
      gpuRender: gpu,
      exportCapture: { avgMsPerFrame: +capAvg.toFixed(1), framesPerSec: +(1000 / capAvg).toFixed(2), note: 'render + 2 rAF + fast CDP PNG; excludes ffmpeg' },
    });
    console.log(`${W}x${H}: GPU ${gpu.avgMs} ms avg (median ${gpu.medianMs}, p95 ${gpu.p95Ms}, min ${gpu.minMs}) → ${gpu.gpuFpsEquivalent} fps eq · HUD median ${gpu.hudMedianMs} ms (avg ${gpu.hudAvgMs}) · capture ${capAvg.toFixed(1)} ms/frame (${(1000 / capAvg).toFixed(2)} fps)`);
    await context.close();
  } finally {
    await browser.close();
  }
}
await srv.close();
const report = {
  timestamp: new Date().toISOString(), gpuName, chrome: chromeExecutable(), adapter,
  host: { cpu: os.cpus()[0]?.model, cores: os.cpus().length, memGb: +(os.totalmem() / 1073741824).toFixed(1), platform: process.platform },
  countPerResolution: opt.count, warmup: opt.warmup, results,
};
const outPath = path.resolve(ROOT, opt.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log('report:', path.relative(ROOT, outPath));
