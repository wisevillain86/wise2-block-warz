import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Real Hardware GPU Performance Benchmark (no SwiftShader software rasterizer!)
const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => fs.existsSync(p));

if (!CHROME) {
  console.error('Chrome/Edge not found.');
  process.exit(1);
}

const port = 18999;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-gpu-'));
const server = spawn(process.execPath, ['online/server.mjs'], {
  env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, BW_QUIET: '1' },
});
const baseUrl = `http://127.0.0.1:${port}`;

async function waitHealth() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${baseUrl}/healthz`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server timeout');
}

async function measurePreset(browser, label, viewport, quality) {
  const ctx = await browser.newContext({
    viewport,
    hasTouch: viewport.width < 500,
    isMobile: viewport.width < 500,
    bypassCSP: true,
  });
  const p = await ctx.newPage();
  await p.goto(baseUrl, { waitUntil: 'networkidle' });
  await p.selectOption('#quality', quality);
  await p.click('#soloBtn');
  await p.waitForSelector('#roomSection:not([hidden])');
  await p.click('#start');
  await p.waitForFunction(() => window.__BW_DEBUG__?.getState()?.phase === 'playing', null, { timeout: 10000 });
  if (quality !== '2d') {
    await p.waitForFunction(() => window.__BW_DEBUG__?.getRendererStats()?.glbBlocksReady, null, { timeout: 15000 });
  }
  // Drop a few blocks and sample real hardware WebGL frame rate over 2.5 seconds
  for (let i = 0; i < 4; i++) {
    await p.keyboard.press(' ');
    await p.waitForTimeout(120);
  }
  const samples = [];
  let gpuRenderer = '2D Canvas';
  if (quality !== '2d') {
    gpuRenderer = await p.evaluate(() => {
      const c = document.getElementById('mainBoardCanvas');
      const gl = c?.getContext('webgl2') || c?.getContext('webgl');
      if (!gl) return 'unknown';
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    });
  }
  for (let i = 0; i < 5; i++) {
    await p.waitForTimeout(550);
    const st = await p.evaluate(() => window.__BW_DEBUG__.getRendererStats());
    if (st?.fps) samples.push(st.fps);
  }
  const avgFps = samples.length ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length) : 0;
  const maxFps = samples.length ? Math.max(...samples) : 0;
  const last = await p.evaluate(() => window.__BW_DEBUG__.getRendererStats());
  await ctx.close();
  return { label, quality, viewport, gpuRenderer, avgFps, maxFps, frameTimeMs: last.frameTimeMs || null, samples };
}

let browser;
try {
  await waitHealth();
  // Headed GPU-accelerated Chromium (window positioned cleanly) for genuine hardware WebGL measurement
  browser = await chromium.launch({
    executablePath: CHROME,
    headless: false,
    args: [
      '--ignore-gpu-blocklist',
      '--enable-webgl',
      '--window-position=-2400,-2400',
    ],
  });

  const results = [];
  results.push(await measurePreset(browser, 'Desktop 3D Cinematic (1366x860)', { width: 1366, height: 860 }, '3d'));
  results.push(await measurePreset(browser, 'Desktop 3D Balanced (1366x860)', { width: 1366, height: 860 }, '3d-low'));
  results.push(await measurePreset(browser, 'Mobile Portrait 3D Balanced (390x844)', { width: 390, height: 844 }, '3d-low'));

  const out = { timestamp: new Date().toISOString(), results };
  fs.writeFileSync('docs/GPU_BENCHMARK_REPORT.json', JSON.stringify(out, null, 2));
  for (const r of results) {
    console.log(`GPU BENCH [${r.label}]: avg=${r.avgFps} FPS, peak=${r.maxFps} FPS (${r.frameTimeMs}ms) | GPU: ${r.gpuRenderer}`);
  }
} finally {
  if (browser) await browser.close();
  server.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
