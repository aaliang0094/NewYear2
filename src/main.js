// NOVA//2027 — WebGPU bootstrap, deterministic frame renderer, preview UI and export API.
import { stateAt, DURATION, DEFAULT_SEED, FPS, cameraAt } from './timeline.js';
import { Overlay } from './overlay.js';

const qs = new URLSearchParams(location.search);
const EXPORT_MODE = qs.has('export');
const SEED = Number.parseInt(qs.get('seed') ?? String(DEFAULT_SEED), 10) || DEFAULT_SEED;
const FPS_Q = Number.parseFloat(qs.get('fps') ?? String(FPS)) || FPS;

const stage = document.getElementById('stage');
const gpuCanvas = document.getElementById('gpu');
const hudCanvas = document.getElementById('hud');
const loadingEl = document.getElementById('loading');
const errorEl = document.getElementById('error');
const uiEl = document.getElementById('ui');

const W = EXPORT_MODE ? (Number.parseInt(qs.get('w') || '1920', 10)) : Math.min(1600, Math.max(960, Math.round(window.innerWidth * 0.9 / 16) * 16));
const H = EXPORT_MODE ? (Number.parseInt(qs.get('h') || '1080', 10)) : Math.round(W * 9 / 16);

const errors = [];
function reportError(msg) {
  errors.push(String(msg));
  console.error('NOVA_ERROR: ' + msg);
  if (errorEl) {
    errorEl.style.display = 'flex';
    errorEl.textContent = String(msg);
  }
}
window.addEventListener('error', (e) => reportError('window: ' + (e.message || e.error)));
window.addEventListener('unhandledrejection', (e) => reportError('promise: ' + (e.reason?.message || e.reason)));

if (EXPORT_MODE) {
  document.body.classList.add('export');
  if (uiEl) uiEl.style.display = 'none';
}

// Size canvases at native output pixels; CSS scales them into the stage.
function layoutCanvases() {
  gpuCanvas.width = W; gpuCanvas.height = H;
  hudCanvas.width = W; hudCanvas.height = H;
  stage.style.aspectRatio = `${W} / ${H}`;
}
layoutCanvases();

async function loadFonts() {
  const faces = [
    '500 24px "Orbitron"', '700 24px "Orbitron"', '900 24px "Orbitron"',
    '500 24px "Rajdhani"', '600 24px "Rajdhani"', '700 24px "Rajdhani"',
    '400 24px "JetBrains Mono"', '600 24px "JetBrains Mono"', '700 24px "JetBrains Mono"',
    '600 24px "Noto Sans CJK SC"', '700 24px "Noto Sans CJK SC"',
  ];
  await Promise.all(faces.map((f) => document.fonts.load(f, 'NOVA2027 正在编译未来 · 跨年倒计时').catch(() => [])));
  await document.fonts.ready;
}

async function createModuleChecked(device, code, label) {
  const mod = device.createShaderModule({ code, label });
  const info = await mod.getCompilationInfo();
  const errs = info.messages.filter((m) => m.type === 'error');
  if (errs.length) {
    const text = errs.map((m) => `${label}:${m.lineNum}:${m.linePos} ${m.message}`).join('\n');
    throw new Error('WGSL compile failed\n' + text);
  }
  return mod;
}

async function runCanvasFallback(message) {
  document.body.classList.add('fallback');
  const ctx = gpuCanvas.getContext('2d');
  if (!ctx) throw new Error('此浏览器无法创建 Canvas 预览。');
  const overlay = new Overlay(hudCanvas, SEED);
  const play = document.getElementById('play');
  const scrub = document.getElementById('scrub');
  const readout = document.getElementById('readout');
  const section = document.getElementById('section');
  const score = document.getElementById('score');
  let playing = false;
  let t = 0;
  let last = performance.now();
  function render(now) {
    if (playing) t = Math.min(DURATION, t + (now - last) / 1000);
    last = now;
    const st = stateAt(t);
    ctx.fillStyle = '#02040c';
    ctx.fillRect(0, 0, W, H);
    const horizon = H * (0.37 + 0.025 * Math.sin(t * 0.8));
    const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2);
    const glow = ctx.createLinearGradient(0, horizon - 90, 0, horizon + H * 0.45);
    glow.addColorStop(0, '#1d1040');
    glow.addColorStop(0.42, '#080b24');
    glow.addColorStop(1, '#02040c');
    ctx.fillStyle = glow;
    ctx.fillRect(0, horizon - 100, W, H - horizon + 100);
    const seed = 2027;
    for (let i = 0; i < 110; i++) {
      const x = ((i * 7919 + seed * 13) % 10007) / 10007 * W;
      const width = 24 + ((i * 31) % 76) * W / 1920;
      const depth = ((i * 3571 + 19) % 1000) / 1000;
      const height = (70 + depth * H * 0.46) * (0.75 + 0.25 * Math.sin(i * 12.7));
      const y = horizon - height;
      ctx.fillStyle = i % 5 === 0 ? '#11152b' : '#090e20';
      ctx.fillRect(x, y, width, height);
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(255,55,180,.28)' : 'rgba(36,220,255,.23)';
      ctx.lineWidth = Math.max(1, W / 1400);
      ctx.strokeRect(x + .5, y + .5, width - 1, height - 1);
      for (let wy = y + 12; wy < horizon - 6; wy += 19) {
        for (let wx = x + 7; wx < x + width - 5; wx += 13) {
          if (((Math.floor(wx) * 7 + Math.floor(wy) * 11 + i) % 9) < 3) {
            ctx.fillStyle = ((i + Math.floor(wy)) % 4 === 0) ? 'rgba(255,70,190,.72)' : 'rgba(50,225,255,.68)';
            ctx.fillRect(wx, wy, 3, 5);
          }
        }
      }
    }
    ctx.strokeStyle = 'rgba(70,210,255,.30)';
    ctx.lineWidth = 1;
    for (let i = -12; i <= 12; i++) {
      ctx.beginPath(); ctx.moveTo(W / 2, horizon); ctx.lineTo(W / 2 + i * W * .09, H); ctx.stroke();
    }
    for (let j = 1; j < 13; j++) {
      const f = ((j / 13 + (t * 0.18) % 1) % 1);
      const y = horizon + f * f * (H - horizon);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    for (let i = 0; i < 90; i++) {
      const x = (i * 7919 + Math.floor(t * (80 + i % 30)) * 41) % W;
      const y = (i * 3571 + Math.floor(t * (210 + i % 90)) * 97) % H;
      ctx.strokeStyle = i % 3 ? 'rgba(90,225,255,.35)' : 'rgba(255,75,195,.32)';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 18 + (i % 21)); ctx.stroke();
    }
    if (t >= 20 && t < 21) ctx.fillStyle = '#000', ctx.fillRect(0, 0, W, H);
    overlay.draw(t, st);
    if (play) play.textContent = playing ? '❚❚ PAUSE' : '▶ PLAY';
    if (scrub) scrub.value = String(Math.round(t * 1000));
    if (readout) readout.textContent = `${String(Math.floor(t / 60)).padStart(2,'0')}:${String(Math.floor(t % 60)).padStart(2,'0')}.${String(Math.floor(t * 100) % 100).padStart(2,'0')} / 00:28.00`;
    if (section) section.textContent = st.section || 'NOVA//2027';
    requestAnimationFrame(render);
  }
  play?.addEventListener('click', async () => {
    playing = !playing;
    if (playing && score) { try { await score.play(); } catch {} }
    if (!playing) score?.pause();
  });
  document.getElementById('restart')?.addEventListener('click', () => { t = 0; if (score) { score.currentTime = 0; if (playing) score.play().catch(() => {}); } });
  document.getElementById('mute')?.addEventListener('click', (e) => { if (score) score.muted = !score.muted; e.currentTarget.textContent = score?.muted ? '🔇 MUTED' : '🔊 SOUND'; });
  scrub?.addEventListener('input', () => { t = Number(scrub.value) / 1000; last = performance.now(); if (score) score.currentTime = t; });
  const msg = document.createElement('div');
  msg.className = 'fallback-note'; msg.textContent = message;
  document.body.appendChild(msg);
  loadingEl.style.display = 'none';
  requestAnimationFrame(render);
}

async function runWebGPU() {
  if (!navigator.gpu) {
    await runCanvasFallback('当前浏览器没有启用 WebGPU，已切换到兼容预览。');
    return;
  }
  if (!navigator.gpu) {
    throw new Error('WebGPU is not available in this browser. Use Chrome/Chromium 113+ with --enable-unsafe-webgpu on a secure origin (http://localhost).');
  }
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) {
    await runCanvasFallback('浏览器未提供可用 GPU，已切换到兼容预览。');
    return;
  }
  const device = await adapter.requestDevice();
  const adapterInfo = adapter.info || {};
  if (adapterInfo.vendor === 'google' && /swiftshader/i.test(adapterInfo.architecture || adapterInfo.description || '')) {
    console.warn('NOVA_WARN: using software SwiftShader adapter; hardware GPU expected for smooth capture.');
  }
  device.addEventListener('uncapturederror', (e) => reportError('GPU: ' + e.error.message));
  device.lost.then((info) => { if (info.reason !== 'destroyed') reportError('GPU device lost: ' + info.message); });

  const context = gpuCanvas.getContext('webgpu');
  if (!context) throw new Error('Failed to create WebGPU canvas context');
  const presentFormat = 'rgba8unorm';
  context.configure({ device, format: presentFormat, alphaMode: 'opaque' });

  await loadFonts();

  const [sceneCode, postCode] = await Promise.all([
    fetch(new URL('./shaders/scene.wgsl', import.meta.url)).then((r) => r.text()),
    fetch(new URL('./shaders/post.wgsl', import.meta.url)).then((r) => r.text()),
  ]);
  const sceneModule = await createModuleChecked(device, sceneCode, 'scene.wgsl');
  const postModule = await createModuleChecked(device, postCode, 'post.wgsl');

  const SCENE_FORMAT = 'rgba16float';
  const scenePipeline = await device.createRenderPipelineAsync({
    label: 'scene', layout: 'auto',
    vertex: { module: sceneModule, entryPoint: 'vs' },
    fragment: { module: sceneModule, entryPoint: 'fs', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list' },
  });
  const prefilterPipeline = await device.createRenderPipelineAsync({
    label: 'prefilter', layout: 'auto',
    vertex: { module: postModule, entryPoint: 'vs' },
    fragment: { module: postModule, entryPoint: 'prefilter', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list' },
  });
  const blurHPipeline = await device.createRenderPipelineAsync({
    label: 'blurH', layout: 'auto',
    vertex: { module: postModule, entryPoint: 'vs' },
    fragment: { module: postModule, entryPoint: 'blurH', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list' },
  });
  const blurVPipeline = await device.createRenderPipelineAsync({
    label: 'blurV', layout: 'auto',
    vertex: { module: postModule, entryPoint: 'vs' },
    fragment: { module: postModule, entryPoint: 'blurV', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list' },
  });
  const compositePipeline = await device.createRenderPipelineAsync({
    label: 'composite', layout: 'auto',
    vertex: { module: postModule, entryPoint: 'vs' },
    fragment: { module: postModule, entryPoint: 'composite', targets: [{ format: presentFormat }] },
    primitive: { topology: 'triangle-list' },
  });

  // HDR render targets
  const sceneTex = device.createTexture({
    label: 'sceneHDR', size: [W, H], format: SCENE_FORMAT,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  const bloomW = Math.max(1, Math.floor(W / 4));
  const bloomH = Math.max(1, Math.floor(H / 4));
  const makeBloomTex = (label) => device.createTexture({
    label, size: [bloomW, bloomH], format: SCENE_FORMAT,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  const bloomA = makeBloomTex('bloomA');
  const bloomB = makeBloomTex('bloomB');
  const sceneView = sceneTex.createView();
  const bloomAView = bloomA.createView();
  const bloomBView = bloomB.createView();
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });

  const sceneUniform = device.createBuffer({ label: 'sceneUniform', size: 112, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const postUniform = device.createBuffer({ label: 'postUniform', size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

  const sceneBG = device.createBindGroup({
    label: 'sceneBG', layout: scenePipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: sceneUniform } }],
  });
  const prefilterBG = device.createBindGroup({
    label: 'prefilterBG', layout: prefilterPipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: postUniform } },
      { binding: 1, resource: sceneView },
      { binding: 2, resource: sampler },
    ],
  });
  const blurHBG = device.createBindGroup({
    label: 'blurHBG', layout: blurHPipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: postUniform } },
      { binding: 1, resource: bloomAView },
      { binding: 2, resource: sampler },
    ],
  });
  const blurVBG = device.createBindGroup({
    label: 'blurVBG', layout: blurVPipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: postUniform } },
      { binding: 1, resource: bloomBView },
      { binding: 2, resource: sampler },
    ],
  });
  const compositeBG = device.createBindGroup({
    label: 'compositeBG', layout: compositePipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: postUniform } },
      { binding: 1, resource: sceneView },
      { binding: 2, resource: sampler },
      { binding: 3, resource: bloomAView },
    ],
  });

  const overlay = new Overlay(hudCanvas, SEED);
  overlay.resize(W, H);

  const sceneData = new Float32Array(28);
  const postData = new Float32Array(16);
  let currentFrame = 0;

  // Tunable post constants. Kept in one place so preview and exports match exactly.
  const POST = { bloomStrength: 0.55, ca: 0.0045, vignette: 0.38, threshold: 1.05 };

  function writeUniforms(st, frameIndex) {
    const cam = st.camera;
    sceneData[0] = W; sceneData[1] = H; sceneData[2] = st.t; sceneData[3] = st.seed;
    sceneData[4] = cam.pos[0]; sceneData[5] = cam.pos[1]; sceneData[6] = cam.pos[2]; sceneData[7] = cam.tanHalfFov;
    sceneData[8] = cam.target[0]; sceneData[9] = cam.target[1]; sceneData[10] = cam.target[2]; sceneData[11] = cam.roll;
    sceneData[12] = st.waveR; sceneData[13] = st.goldMix; sceneData[14] = st.dim; sceneData[15] = st.buildAmt;
    sceneData[16] = st.holoGlow; sceneData[17] = st.haloAmt; sceneData[18] = st.haloHue; sceneData[19] = st.exposure;
    sceneData[20] = st.focus[0]; sceneData[21] = st.focus[1]; sceneData[22] = st.focus[2]; sceneData[23] = st.flash;
    sceneData[24] = st.futureAmt; sceneData[25] = 1.0; sceneData[26] = 0; sceneData[27] = 0;
    device.queue.writeBuffer(sceneUniform, 0, sceneData);

    postData[0] = W; postData[1] = H; postData[2] = bloomW; postData[3] = bloomH;
    postData[4] = st.exposure; postData[5] = POST.bloomStrength; postData[6] = st.fade; postData[7] = st.blackout ? 1 : 0;
    postData[8] = frameIndex; postData[9] = st.t; postData[10] = POST.ca; postData[11] = POST.vignette; postData[12] = POST.threshold;
    postData[13] = 0; postData[14] = 0; postData[15] = 0;
    device.queue.writeBuffer(postUniform, 0, postData);
  }

  function submitFrame(st, frameIndex, withHud = true) {
    let overlayMs = 0;
    if (withHud) {
      const h0 = performance.now();
      overlay.draw(st.t, st);
      overlayMs = performance.now() - h0;
    }
    writeUniforms(st, frameIndex);
    const encoder = device.createCommandEncoder();
    if (st.blackout) {
      // Hard blackout: pure black swapchain, no scene pass, HUD already empty.
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: context.getCurrentTexture().createView(), clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
      });
      pass.end();
    } else {
      let pass = encoder.beginRenderPass({
        colorAttachments: [{ view: sceneView, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
      });
      pass.setPipeline(scenePipeline); pass.setBindGroup(0, sceneBG); pass.draw(3); pass.end();

      pass = encoder.beginRenderPass({
        colorAttachments: [{ view: bloomAView, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
      });
      pass.setPipeline(prefilterPipeline); pass.setBindGroup(0, prefilterBG); pass.draw(3); pass.end();

      const blurSeq = [
        [blurHPipeline, blurHBG, bloomBView],
        [blurVPipeline, blurVBG, bloomAView],
        [blurHPipeline, blurHBG, bloomBView],
        [blurVPipeline, blurVBG, bloomAView],
      ];
      for (const [pipe, bg, view] of blurSeq) {
        pass = encoder.beginRenderPass({
          colorAttachments: [{ view, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
        });
        pass.setPipeline(pipe); pass.setBindGroup(0, bg); pass.draw(3); pass.end();
      }

      pass = encoder.beginRenderPass({
        colorAttachments: [{ view: context.getCurrentTexture().createView(), clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
      });
      pass.setPipeline(compositePipeline); pass.setBindGroup(0, compositeBG); pass.draw(3); pass.end();
    }
    device.queue.submit([encoder.finish()]);
    return overlayMs;
  }

  async function renderTime(t, frameIndex = Math.round(t * FPS_Q), withHud = true) {
    const st = stateAt(t, SEED);
    submitFrame(st, frameIndex, withHud);
    await device.queue.onSubmittedWorkDone();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return st;
  }

  async function renderFrame(frameIndex, withHud = true) {
    const t = frameIndex / FPS_Q;
    await renderTime(t, frameIndex, withHud);
    return t;
  }

  window.__renderFrame = renderFrame;
  window.__renderTime = renderTime;

  // Benchmark: GPU-bound frame time (no screenshot, no rAF wait) + overlay draw time.
  window.__bench = async (count = 48, warmup = 8) => {
    const times = [];
    const hudTimes = [];
    const sampleTimes = [0.8, 3.4, 5.2, 7.0, 10.5, 13.0, 16.5, 18.0, 21.2, 22.6, 24.5, 26.8];
    for (let i = 0; i < warmup + count; i++) {
      const t = sampleTimes[i % sampleTimes.length] + (i % 7) * 0.013;
      const st = stateAt(t, SEED);
      const t0 = performance.now();
      const hudMs = submitFrame(st, 1000 + i, true);
      await device.queue.onSubmittedWorkDone();
      const dt = performance.now() - t0;
      if (i >= warmup) { times.push(dt); hudTimes.push(hudMs); }
    }
    const sorted = [...times].sort((a, b) => a - b);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    const hs = [...hudTimes].sort((a, b) => a - b);
    return {
      width: W, height: H, seed: SEED, frames: count,
      avgMs: +avg.toFixed(2),
      medianMs: +sorted[Math.floor(sorted.length / 2)].toFixed(2),
      p95Ms: +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))].toFixed(2),
      minMs: +sorted[0].toFixed(2),
      maxMs: +sorted[sorted.length - 1].toFixed(2),
      gpuFpsEquivalent: +(1000 / avg).toFixed(1),
      hudAvgMs: +(hudTimes.reduce((a, b) => a + b, 0) / hudTimes.length).toFixed(2),
      hudMedianMs: +hs[Math.floor(hs.length / 2)].toFixed(2),
      hudP95Ms: +hs[Math.min(hs.length - 1, Math.floor(hs.length * 0.95))].toFixed(2),
      hudMaxMs: +hs[hs.length - 1].toFixed(2),
      hudTop: hudTimes.map((ms, i) => ({ i, ms: +ms.toFixed(2) })).sort((a, b) => b.ms - a.ms).slice(0, 4),
    };
  };

  // Metadata for reports and the preview UI.
  window.__info = {
    width: W, height: H, seed: SEED, fps: FPS_Q, duration: DURATION, exportMode: EXPORT_MODE,
    presentFormat, sceneFormat: SCENE_FORMAT, bloomSize: [bloomW, bloomH],
    adapter: {
      vendor: adapterInfo.vendor || '', architecture: adapterInfo.architecture || '',
      device: adapterInfo.device || '', description: adapterInfo.description || '',
      isFallback: !!adapter.isFallbackAdapter,
      maxTextureDimension2D: device.limits.maxTextureDimension2D,
    },
    userAgent: navigator.userAgent,
  };
  window.__errors = errors;

  // -------------------------------------------------------------------------
  // Preview player
  // -------------------------------------------------------------------------
  const playBtn = document.getElementById('play');
  const restartBtn = document.getElementById('restart');
  const muteBtn = document.getElementById('mute');
  const scrub = document.getElementById('scrub');
  const timeReadout = document.getElementById('readout');
  const sectionReadout = document.getElementById('section');
  const audio = document.getElementById('score');
  let playing = false;
  let muted = false;
  let previewT = 0;
  let previewStartPerf = 0;
  let previewStartT = 0;
  let lastRenderedT = -1;

  function fmtTime(t) {
    const sec = Math.floor(t);
    const fr = Math.floor((t - sec) * 30);
    return `00:${String(sec).padStart(2, '0')}.${String(fr).padStart(2, '0')}`;
  }

  function updateUi(t, st) {
    if (!timeReadout) return;
    timeReadout.textContent = `${fmtTime(t)} / 00:28.00`;
    if (sectionReadout) sectionReadout.textContent = st.section.label;
    if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(t * 1000));
  }

  async function previewRender(t, force = false) {
    const st = await renderTime(t, Math.round(t * FPS), true);
    updateUi(t, st);
    lastRenderedT = t;
  }

  function previewLoop(now) {
    if (!EXPORT_MODE) {
      if (playing) {
        let t;
        if (audio && !audio.paused && !muted) t = audio.currentTime;
        else t = previewStartT + (now - previewStartPerf) / 1000;
        if (t >= DURATION) {
          t = DURATION - 1 / 30;
          stopPlayback();
          previewT = 0;
        } else {
          previewT = t;
        }
        if (Math.abs(t - lastRenderedT) >= 1 / (FPS * 1.5)) {
          previewRender(Math.min(t, DURATION - 0.001));
        }
      }
      requestAnimationFrame(previewLoop);
    }
  }

  function startPlayback() {
    if (playing) return;
    playing = true;
    if (playBtn) playBtn.textContent = '❚❚ PAUSE';
    if (previewT >= DURATION - 0.05) previewT = 0;
    previewStartT = previewT;
    previewStartPerf = performance.now();
    if (audio && audio.src && !muted) {
      try {
        audio.currentTime = previewT;
        const p = audio.play();
        if (p && p.catch) p.catch(() => {});
      } catch (_) {}
    }
  }

  function stopPlayback() {
    playing = false;
    if (playBtn) playBtn.textContent = '▶ PLAY';
    if (audio) { try { audio.pause(); } catch (_) {} }
  }

  if (!EXPORT_MODE) {
    if (playBtn) playBtn.addEventListener('click', () => { if (playing) stopPlayback(); else startPlayback(); });
    if (restartBtn) restartBtn.addEventListener('click', () => { stopPlayback(); previewT = 0; previewRender(0, true); });
    if (muteBtn) muteBtn.addEventListener('click', () => {
      muted = !muted;
      if (audio) audio.muted = muted;
      muteBtn.textContent = muted ? '🔇 MUTED' : '🔊 SOUND';
      if (!muted && playing && audio) { audio.currentTime = previewT; audio.play().catch(() => {}); }
    });
    if (scrub) scrub.addEventListener('input', () => {
      previewT = Number(scrub.value) / 1000;
      previewStartT = previewT; previewStartPerf = performance.now();
      if (audio) { try { audio.currentTime = previewT; } catch (_) {} }
      previewRender(previewT, true);
    });
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space') { e.preventDefault(); if (playing) stopPlayback(); else startPlayback(); }
      if (e.code === 'ArrowRight') { previewT = Math.min(DURATION - 0.05, previewT + 1); previewStartT = previewT; previewStartPerf = performance.now(); if (audio) audio.currentTime = previewT; previewRender(previewT, true); }
      if (e.code === 'ArrowLeft') { previewT = Math.max(0, previewT - 1); previewStartT = previewT; previewStartPerf = performance.now(); if (audio) audio.currentTime = previewT; previewRender(previewT, true); }
    });
  }

  // First frame (export renders frame 0 through the API; preview shows the opening frame).
  await previewRender(0, true);
  if (loadingEl) loadingEl.style.display = 'none';
  window.__ready = true;
  window.__readyAt = performance.now();
  if (!EXPORT_MODE) requestAnimationFrame(previewLoop);
  else document.body.classList.add('ready');
}

async function main() {
  if (!navigator.gpu) {
    await runCanvasFallback('当前浏览器没有启用 WebGPU，已切换到兼容预览。');
    return;
  }
  try {
    await runWebGPU();
  } catch (e) {
    // WebGPU can be exposed but still fail adapter/device/context creation or
    // shader compilation (common with blocked or software-only environments).
    // Keep the preview usable by falling back to the 2D renderer.
    console.warn('NOVA_WARN: WebGPU initialization failed; using Canvas fallback.', e);
    await runCanvasFallback('WebGPU 初始化失败，已切换到兼容预览。');
  }
}

main().catch((e) => {
  reportError(e.stack || e.message || String(e));
  if (loadingEl) loadingEl.style.display = 'none';
  window.__fatal = String(e.message || e);
});
