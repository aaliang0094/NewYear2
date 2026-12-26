// Shared headed-Chrome launcher. On Linux, hardware WebGPU (NVIDIA/AMD Vulkan) is available in
// headed Chrome under X11/DISPLAY; headless Chrome only exposed SwiftShader in our tests.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

export function chromeExecutable() {
  const candidates = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('Chrome/Chromium not found. Set CHROME_PATH.');
}

export async function launchBrowser({ width = 1920, height = 1080, extraArgs = [] } = {}) {
  const args = [
    '--no-sandbox',
    '--enable-unsafe-webgpu',
    '--ignore-gpu-blocklist',
    '--enable-features=Vulkan',
    '--use-angle=vulkan',
    '--disable-gpu-sandbox',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-features=CalculateNativeWinOcclusion',
    '--autoplay-policy=no-user-gesture-required',
    '--hide-scrollbars',
    '--mute-audio',
    '--force-device-scale-factor=1',
    '--force-color-profile=srgb',
    '--window-position=0,0',
    '--window-size=1280,800',
    ...extraArgs,
  ];
  const headless = process.env.CHROME_HEADLESS === '1';
  const browser = await chromium.launch({
    executablePath: chromeExecutable(),
    headless,
    args,
    env: { ...process.env },
  });
  return browser;
}

export async function openPage(browser, url, { width = 1920, height = 1080 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => {
    const txt = `[${m.type()}] ${m.text()}`;
    logs.push(txt);
    if (process.env.VERBOSE === '1') console.log('PAGE', txt);
  });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto(url, { waitUntil: 'load' });
  return { context, page, logs };
}

export async function waitReady(page, timeoutMs = 30000) {
  await page.waitForFunction(() => window.__ready === true || window.__fatal, null, { timeout: timeoutMs });
  const fatal = await page.evaluate(() => window.__fatal || null);
  if (fatal) throw new Error('Page fatal: ' + fatal);
  const errors = await page.evaluate(() => window.__errors || []);
  if (errors.length) throw new Error('Page reported errors:\n' + errors.join('\n'));
  return page.evaluate(() => window.__info);
}
