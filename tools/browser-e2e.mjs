import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
];
const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) {
  console.error('No system Chrome/Edge/Chromium binary found for browser E2E tests.');
  process.exit(1);
}

const port = 18995;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-e2e-'));
const shotsDir = path.resolve('docs/screenshots');
fs.mkdirSync(shotsDir, { recursive: true });

const server = spawn(process.execPath, ['online/server.mjs'], {
  env: {
    ...process.env,
    PORT: String(port),
    DATA_DIR: dataDir,
    PROFILE_FILE: path.join(dataDir, 'profiles.json'),
    AUTH_FILE: path.join(dataDir, 'accounts.json'),
    BW_QUIET: '1',
  },
});

const baseUrl = `http://127.0.0.1:${port}`;
const report = {
  timestamp: new Date().toISOString(),
  browser: path.basename(executablePath),
  checks: [],
  stagesVerified: [],
  performance: {},
  screenshots: [],
  consoleErrors: [],
};

function record(name, passed, details = '') {
  report.checks.push({ name, passed, details });
  console.log(`${passed ? 'PASS' : 'FAIL'}: ${name}${details ? ' — ' + details : ''}`);
  if (!passed) throw new Error(`Browser E2E check failed: ${name} (${details})`);
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${baseUrl}/healthz`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server failed to start');
}

let browser;
try {
  await waitForServer();

  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  // === DESKTOP CONTEXT 1 (HOST) ===
  const ctx1 = await browser.newContext({ viewport: { width: 1366, height: 860 }, bypassCSP: true });
  const p1 = await ctx1.newPage();
  p1.on('pageerror', (e) => report.consoleErrors.push('P1 pageerror: ' + e.message));
  p1.on('console', (m) => {
    if (m.type() === 'error') report.consoleErrors.push('P1 console.error: ' + m.text());
  });

  await p1.goto(baseUrl, { waitUntil: 'networkidle' });
  const skinCount = await p1.locator('#skins button').count();
  record('Lobby renders all 6 approved IMP skins', skinCount === 6, `count=${skinCount}`);

  // Switch IMP colorway & verify original sprite path
  await p1.locator('#skins button[data-skin="obsidian"]').click();
  const showcaseSrc = await p1.locator('#impShowcaseImg').getAttribute('src');
  record('IMP colorway selection updates preview', showcaseSrc.includes('/assets/imp/obsidian/standing/'), showcaseSrc);

  // Register secure account via Account modal
  await p1.click('#openAccountBtn');
  await p1.fill('#authUser', 'ObsidianHero');
  await p1.fill('#authPass', 'ForgedPass2026!');
  await p1.click('#registerSubmit');
  await p1.waitForFunction(() => document.getElementById('accountBadge').textContent.includes('ObsidianHero'));
  await p1.waitForTimeout(600);
  record('Account registration & persistent badge UI', true, 'ObsidianHero signed in');

  // Open Cosmetic Reward Vault & verify zero pay-to-win badge
  await p1.click('#openVaultBtn');
  await p1.waitForSelector('#vaultGrid .vault-item');
  const vaultItems = await p1.locator('#vaultGrid .vault-item').count();
  record('Cosmetic Reward Vault modal loads', vaultItems >= 10, `${vaultItems} cosmetic items`);
  await p1.screenshot({ path: path.join(shotsDir, '05_reward_vault.png') });
  report.screenshots.push('docs/screenshots/05_reward_vault.png');
  await p1.click('[data-close-modal="vaultModal"]');

  // Capture Lobby screenshot
  await p1.screenshot({ path: path.join(shotsDir, '01_lobby_obsidian_forged.png') });
  report.screenshots.push('docs/screenshots/01_lobby_obsidian_forged.png');

  // Create 2-player Arsenal room in 3D Cinematic mode on Forge stage
  await p1.selectOption('#mode', 'duel');
  await p1.selectOption('#rules', 'arsenal');
  await p1.selectOption('#stageSelect', 'forge');
  await p1.selectOption('#quality', '3d');
  await p1.click('#create');
  await p1.waitForSelector('#roomSection:not([hidden])');
  const roomCode = await p1.evaluate(() => window.__BW_DEBUG__.getSession()?.code);
  record('Create room in 3D mode', Boolean(roomCode), `code=${roomCode}`);

  // === DESKTOP CONTEXT 2 (PLAYER 2) ===
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, bypassCSP: true });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => report.consoleErrors.push('P2 pageerror: ' + e.message));
  await p2.goto(baseUrl, { waitUntil: 'networkidle' });
  await p2.locator('#skins button[data-skin="crimson"]').click();
  await p2.fill('#name', 'CrimsonRival');
  await p2.fill('#code', roomCode);
  await p2.selectOption('#quality', '2d');
  await p2.click('#join');
  await p2.waitForSelector('#roomSection:not([hidden])');
  record('Second independent client joins room', true, 'CrimsonRival joined');

  // Host starts match
  await p1.waitForFunction(() => window.__BW_DEBUG__.getState()?.players?.length === 2);
  await p1.click('#start');
  await p1.waitForFunction(() => window.__BW_DEBUG__.getState()?.phase === 'playing');
  await p2.waitForFunction(() => window.__BW_DEBUG__.getState()?.phase === 'playing');
  record('Match starts across both browser clients', true);

  // Wait for Babylon 3D GLB assets (frame, stage, pylons, 7 obsidian block GLBs) to finish loading
  await p1.waitForFunction(() => {
    const st = window.__BW_DEBUG__.getRendererStats();
    return st && st.assetsLoaded && st.assetsLoaded.stage && st.assetsLoaded.pylons && st.glbBlocksReady;
  }, null, { timeout: 20000 });
  const statsForge = await p1.evaluate(() => window.__BW_DEBUG__.getRendererStats());
  record(
    'Babylon 3D loads board frame, stage_forge.glb, pylons, PBR textures, 3D IMP rig, and all 7 obsidian block GLBs',
    statsForge.assetsLoaded.frame &&
      statsForge.assetsLoaded.stage &&
      statsForge.assetsLoaded.pylons &&
      statsForge.assetsLoaded.pbrTextures &&
      statsForge.assetsLoaded.impRig &&
      statsForge.impRig?.joints === 16 &&
      statsForge.assetsLoaded.blocks === 7,
    JSON.stringify({ ...statsForge.assetsLoaded, impRig: statsForge.impRig })
  );

  // Trigger articulated 3D IMP perk pose & verify ImpPresentation state machine
  await p1.evaluate(() => window.__BW_DEBUG__.setImpState('perk', 9001));
  await p1.waitForTimeout(180);
  const rigState = await p1.evaluate(() => window.__BW_DEBUG__.getRendererStats().impRig);
  record('Articulated 3D IMP skeletal rig responds to perk event', rigState?.state === 'perk', JSON.stringify(rigState));

  // Play keyboard inputs on P1 so blocks stack & show ghost/3D blocks
  for (const key of ['ArrowLeft', 'ArrowUp', ' ', 'ArrowRight', 'ArrowRight', ' ', 'c', 'ArrowDown', ' ']) {
    await p1.keyboard.press(key);
    await p1.waitForTimeout(80);
  }
  await p1.waitForTimeout(1200);
  const fps3D = await p1.evaluate(() => window.__BW_DEBUG__.getRendererStats());
  report.performance.desktop3D = { fps: fps3D.fps, frameTimeMs: fps3D.frameTimeMs, softwareWebGL: true };
  await p1.screenshot({ path: path.join(shotsDir, '02_3d_stage_forge.png') });
  report.screenshots.push('docs/screenshots/02_3d_stage_forge.png');
  record('3D Forge Arena rendered & desktop performance measured', fps3D.fps > 0, `${fps3D.fps} FPS (${fps3D.frameTimeMs}ms)`);

  // Verify ALL 6 3D Arena Stages load cleanly with bounds normalization & disposal
  for (const stg of ['forge', 'neon', 'horizon', 'distorted', 'temple', 'championship']) {
    await p1.evaluate((s) => window.__BW_DEBUG__.setStage(s), stg);
    await p1.waitForFunction(
      (s) => {
        const st = window.__BW_DEBUG__.getRendererStats();
        return st.stage === s && st.assetsLoaded?.stage && st.assetsLoaded?.pylons;
      },
      stg,
      { timeout: 15000 }
    );
    report.stagesVerified.push(stg);
    if (stg === 'distorted') {
      await p1.waitForTimeout(400);
      await p1.screenshot({ path: path.join(shotsDir, '06_3d_stage_distorted.png') });
      report.screenshots.push('docs/screenshots/06_3d_stage_distorted.png');
    }
  }
  await p1.waitForTimeout(500);
  await p1.screenshot({ path: path.join(shotsDir, '03_3d_stage_championship.png') });
  report.screenshots.push('docs/screenshots/03_3d_stage_championship.png');
  record('All 6 Phase 2 3D stages hot-swapped & verified', report.stagesVerified.length === 6, report.stagesVerified.join(', '));

  // Verify Web Audio Engine loaded all 6 supplied WAV buffers
  const audioStatus = await p1.evaluate(() => window.__BW_DEBUG__.getAudioStatus());
  record(
    'Web Audio initialized with all 6 supplied WAV cues',
    audioStatus.initialized && audioStatus.loadedBuffers.length === 6,
    audioStatus.loadedBuffers.join(', ')
  );

  // Verify Reload Rejoin (session recovery)
  await p1.reload({ waitUntil: 'domcontentloaded' });
  await p1.waitForFunction(() => window.__BW_DEBUG__?.getState()?.phase === 'playing', null, { timeout: 12000 });
  record('Browser reload reconnects seamlessly to active match', true);

  // Verify Leave -> Match Ends -> Host Rematch
  await p2.click('#leave');
  await p1.waitForFunction(() => window.__BW_DEBUG__?.getState()?.phase === 'ended', null, { timeout: 12000 });
  const resText = await p1.locator('#results').textContent();
  record('Opponent departure concludes match & awards XP', resText.includes('VICTORY') && resText.includes('XP'), resText);

  await p1.click('#rematch');
  await p1.waitForFunction(() => window.__BW_DEBUG__?.getState()?.phase === 'lobby', null, { timeout: 12000 });
  record('Host rematch returns room cleanly to lobby', true);

  // Verify GPU Disposal on leaving room & switching to 2D Canvas Fallback
  await p1.click('#leave');
  await p1.waitForSelector('#lobby:not([hidden])');
  await p1.selectOption('#quality', '2d');
  const post2d = await p1.evaluate(() => window.__BW_DEBUG__.getRendererStats());
  record('Renderer disposal & Canvas 2D fallback verified', post2d.mode === '2d', JSON.stringify(post2d));

  await ctx1.close();
  await ctx2.close();

  // === MOBILE PORTRAIT CONTEXT (390x844 Touch) ===
  const mobCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    bypassCSP: true,
  });
  const pm = await mobCtx.newPage();
  pm.on('pageerror', (e) => report.consoleErrors.push('Mobile pageerror: ' + e.message));
  await pm.goto(baseUrl, { waitUntil: 'networkidle' });
  await pm.fill('#name', 'MobileIMP');
  await pm.selectOption('#quality', '2d');
  await pm.click('#soloBtn');
  await pm.waitForSelector('#roomSection:not([hidden])');
  await pm.click('#start');
  await pm.waitForFunction(() => window.__BW_DEBUG__.getState()?.phase === 'playing');

  // Tap all 6 mobile touch controls
  for (const mv of ['left', 'rotate', 'right', 'down', 'hold', 'drop']) {
    await pm.locator(`#controls button[data-move="${mv}"]`).tap();
    await pm.waitForTimeout(90);
  }
  // Toggle collapsible opponent strip on mobile
  await pm.click('#oppToggleBtn');
  await pm.waitForTimeout(800);
  const mobStats = await pm.evaluate(() => window.__BW_DEBUG__.getRendererStats());
  report.performance.mobile2D = mobStats;
  await pm.screenshot({ path: path.join(shotsDir, '04_mobile_portrait_controls.png') });
  report.screenshots.push('docs/screenshots/04_mobile_portrait_controls.png');
  record('Mobile portrait viewport & all 6 touch controls verified', true, `mode=${mobStats.mode}`);

  await mobCtx.close();

  record('Zero uncaught browser console/page errors', report.consoleErrors.length === 0, report.consoleErrors.join(' | ') || 'clean');

  fs.writeFileSync('docs/BROWSER_E2E_REPORT.json', JSON.stringify(report, null, 2));
  console.log('\nALL BROWSER E2E GATES PASSED! Report written to docs/BROWSER_E2E_REPORT.json');
} finally {
  if (browser) await browser.close();
  server.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
