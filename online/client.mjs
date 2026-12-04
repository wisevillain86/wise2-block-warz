import { createRenderer, STAGES } from './renderer.mjs';
import { createAudioEngine } from './audio.mjs';
import { COSMETIC_VAULT, rankTier } from './progression.mjs';
import { PERK_META } from './arsenal.mjs';
import { ImpPresentation } from './imp-presentation.mjs';
import { IMP_SKIN_MATERIALS, RIG_CLIPS, ASSET_VER } from './imp-rig.mjs';
import { createGamepadController, XBOX_CONTROLS_LEGEND } from './gamepad.mjs';
import { createBackdropEngine, STAGE_THEMES } from './backdrop.mjs';
import { resolveAsset } from './paths.mjs';
import { createLocalEngine } from './local-engine.mjs';

const $ = (id) => document.getElementById(id);
const SKINS = ['ivory', 'obsidian', 'crimson', 'cobalt', 'phantom', 'emerald'];
const BLOCK_COLORS = ['', '#00d9ff', '#eab846', '#a067ff', '#345fff', '#ff8734', '#27d88a', '#d51e36', '#697485'];
const COLORBLIND_GLYPHS = ['', '━', '■', '▲', '◢', '◣', '◆', '●', '✕'];
const SHAPES = [
  [[0, 0], [1, 0], [2, 0], [3, 0]],
  [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [0, 1]],
  [[0, 0], [1, 0], [2, 0], [2, 1]],
  [[0, 0], [1, 0], [1, 1], [2, 1]],
  [[1, 0], [2, 0], [0, 1], [1, 1]],
];

const DEFAULT_KEYS = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  rotate: 'ArrowUp',
  rotate_ccw: 'z',
  down: 'ArrowDown',
  drop: ' ',
  hold: 'c',
};

const audio = createAudioEngine();
const backdrop = createBackdropEngine($('bwBackdropCanvas'));
let useLocalEngine = location.hostname.endsWith('github.io') || location.protocol === 'file:';
const localEngine = createLocalEngine({
  onState: (d) => {
    if (session) render(d);
  },
});

// Persisted user preferences
let settings = {
  quality: new URLSearchParams(location.search).has('3d')
    ? '3d'
    : localStorage.getItem('bw-quality') || (window.innerWidth < 720 ? '2d' : '3d'),
  reducedMotion:
    localStorage.getItem('bw-reduced-motion') === '1' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  disableFlashes: localStorage.getItem('bw-disable-flashes') === '1',
  colorblind: localStorage.getItem('bw-colorblind') === '1',
  touchGestures: localStorage.getItem('bw-touch-gestures') !== '0',
  rumble: localStorage.getItem('bw-rumble') !== '0',
  show3DImp: localStorage.getItem('bw-3d-imp') !== '0',
  experimentalAtlas:
    new URLSearchParams(location.search).has('rig') ||
    localStorage.getItem('bw-exp-atlas') === '1',
  keys: { ...DEFAULT_KEYS },
};
try {
  const savedKeys = JSON.parse(localStorage.getItem('bw-keys') || 'null');
  if (savedKeys) settings.keys = { ...DEFAULT_KEYS, ...savedKeys };
} catch {}

let skin = localStorage.getItem('bw-skin') || 'obsidian';
if (!SKINS.includes(skin)) skin = 'obsidian';
let debugSkinOverride = null;

let authState = {
  authToken: localStorage.getItem('bw-auth-token') || null,
  username: localStorage.getItem('bw-username') || null,
  profileKey: localStorage.getItem('bw-profile-key') || null,
  profile: null,
  unlocked: [],
};

let session = null;
let latestRoom = null;
let sse = null;
let requestChain = Promise.resolve();
let pollingBusy = false;
let rankedPolling = null;
let lastEventId = 0;
let impAnimFrame = 0;
let impReactionUntil = 0;
let activeRenderer = null;
let activeRendererCanvas = null;
let rendererAttempted = false;
let lastSyncedStage = null;

// Single authoritative ImpPresentation controller for the 2D HUD & Lobby IMP (approved 92-frame V05 rig atlas)
const hudMascot = new ImpPresentation({
  clips: RIG_CLIPS,
  apply: ({ frame }) => {
    impAnimFrame = frame;
  },
});
let rebindingAction = null;
let opponentsCollapsed = window.innerWidth < 720;
let recordedMatches = new Set();
let fps2dCount = 0;
let fps2dStamp = performance.now();
let measured2dFps = 60;

// Approved V11.1 Studio IMP image caches (assets/visual_v05 — zero legacy IMP sprite references)
const standingCache = {};
const rigAtlasCache = {};

function getSkinSpec(s) {
  const base = IMP_SKIN_MATERIALS[s] || IMP_SKIN_MATERIALS.obsidian;
  return {
    ...base,
    standing: resolveAsset(base.standing),
    standingPng: resolveAsset(base.standingPng),
    rigAtlas: resolveAsset(base.rigAtlas),
    rigAtlasPng: resolveAsset(base.rigAtlasPng),
  };
}

function preloadStanding(s) {
  const key = IMP_SKIN_MATERIALS[s] ? s : 'obsidian';
  if (standingCache[key]) return standingCache[key];
  const spec = getSkinSpec(key);
  const im = new Image();
  im.decoding = 'async';
  im.onerror = () => {
    if (!im.dataset.fb) {
      im.dataset.fb = '1';
      im.src = spec.standingPng;
    }
  };
  im.src = spec.standing;
  standingCache[key] = im;
  return im;
}

function ensureRigAtlas(s) {
  const key = IMP_SKIN_MATERIALS[s] ? s : 'obsidian';
  if (rigAtlasCache[key]) return rigAtlasCache[key];
  const spec = getSkinSpec(key);
  const im = new Image();
  im.decoding = 'async';
  im.onerror = () => {
    if (!im.dataset.fb) {
      im.dataset.fb = '1';
      im.src = spec.rigAtlasPng;
    }
  };
  im.src = spec.rigAtlas;
  rigAtlasCache[key] = im;
  return im;
}

for (const s of SKINS) preloadStanding(s);

const IMP_QUIPS = {
  lobby: [
    "Impin' ain't easy... watch this.",
    'Obsidian Forged. Built different.',
    'Locked in. Who wants smoke?',
    'WISE² in the building.',
    'No crowns needed — the board speaks.',
    'Wise Villain mode: ON.',
  ],
  clear: [
    'CLEAN SWEEP!',
    "STACK 'EM UP!",
    'WISE VILLAIN MODE!',
    'TOO SMOOTH!',
    'LINE WIPED — KEEP GOING!',
  ],
  attack: [
    'HOLD THAT!',
    'SPECIAL DELIVERY!',
    'ARSENAL UNLEASHED!',
    'PRESSURE SENT!',
  ],
  shield: [
    'NOT TODAY!',
    'RETURN TO SENDER!',
    'FORTRESS LOCKED!',
  ],
  damage: [
    'OH WE TRADING NOW?',
    'SHAKE IT OFF — LOCK IN.',
    'PRESSURE MAKES DIAMONDS.',
  ],
  victory: [
    'TOO EASY. RUN IT BACK.',
    'WISE² OWNS THIS ARENA.',
    "IMPIN' AIN'T EASY — WE MADE IT LOOK IT.",
  ],
};

let impQuipIdx = 0;
let impDropStomp = 0;
let impBurst = 0;
let impBurstColor = null;
let impHudBubbleTimer = null;

// Deterministic depth-layered bokeh embers for the IMP showcase & HUD (back + front parallax)
const IMP_EMBERS = Array.from({ length: 14 }, (_, i) => ({
  x: 0.14 + ((i * 0.6180339) % 1) * 0.72,
  phase: i * 1.37,
  speed: 0.14 + (i % 5) * 0.045,
  drift: 0.03 + (i % 3) * 0.018,
  radius: i >= 10 ? 0.022 + (i % 3) * 0.01 : 0.011 + (i % 4) * 0.005,
  foreground: i >= 10,
  useGold: i % 3 === 0,
}));

function triggerImpBurst(color = null, strength = 1.0) {
  impBurst = Math.max(impBurst, strength);
  impBurstColor = color;
}

function speakImp(category = 'lobby', customText = null) {
  const pool = IMP_QUIPS[category] || IMP_QUIPS.lobby;
  const text = customText || pool[impQuipIdx++ % pool.length];
  const lobbyEl = $('impLobbyBubble');
  if (lobbyEl && !$('lobby')?.hidden) {
    lobbyEl.textContent = text;
    lobbyEl.style.animation = 'none';
    void lobbyEl.offsetWidth;
    lobbyEl.style.animation = '';
  }
  const hudEl = $('impHudBubble');
  if (hudEl && !$('roomSection')?.hidden) {
    hudEl.textContent = text;
    hudEl.hidden = false;
    hudEl.style.animation = 'none';
    void hudEl.offsetWidth;
    hudEl.style.animation = '';
    if (impHudBubbleTimer) clearTimeout(impHudBubbleTimer);
    impHudBubbleTimer = setTimeout(() => {
      if (hudEl) hudEl.hidden = true;
    }, 2800);
  }
}

function drawBokehEmber(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.28, color);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawImpCanvas(canvas, skinKey, frameIndex = 0) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const key = IMP_SKIN_MATERIALS[skinKey] ? skinKey : 'obsidian';
  const spec = getSkinSpec(key);
  const secondary = key === 'obsidian' || key === 'emerald' ? '#eab846' : key === 'crimson' ? '#ff8734' : '#00d9ff';
  const atlas = ensureRigAtlas(key);
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const nowSec = performance.now() / 1000;
  const st = hudMascot.state || 'idle';
  if (impDropStomp > 0) impDropStomp = Math.max(0, impDropStomp - 0.09);
  if (impBurst > 0) impBurst = Math.max(0, impBurst - 0.032);

  // Subtle, weighty character motion (zero rubbery distortion of studio IMP artwork)
  let bobY = 0;
  let swayX = 0;
  let tilt = 0;
  const beat = Math.sin(nowSec * 3.4) * 0.5 + 0.5;
  if (!settings.reducedMotion) {
    if (st === 'perk' || st === 'victory') {
      bobY = -h * (0.025 + Math.abs(Math.sin(nowSec * 6.5)) * 0.028);
      tilt = Math.sin(nowSec * 5.2) * 0.035;
    } else if (st === 'takeoff' || st === 'airborne') {
      bobY = -h * (0.048 + Math.sin(nowSec * 5.0) * 0.016);
    } else if (st === 'damage') {
      swayX = Math.sin(nowSec * 34) * w * 0.026;
      tilt = Math.sin(nowSec * 28) * 0.06;
    } else {
      bobY = -beat * h * 0.014 + impDropStomp * h * 0.022;
      tilt = Math.sin(nowSec * 1.55) * 0.016;
    }
  }

  const cx = w * 0.5;
  const floorY = h * 0.885;

  // LAYER 1: Volumetric atmospheric rim-lighting & angled studio light shafts (behind IMP)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const rimGrad = ctx.createRadialGradient(cx, h * 0.46, w * 0.04, cx, h * 0.48, w * 0.46);
  rimGrad.addColorStop(0, spec.accent);
  rimGrad.addColorStop(0.45, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = 0.22 + beat * 0.06 + impBurst * 0.16;
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, w, h);

  // Angled volumetric light shafts
  const shaft1 = ctx.createLinearGradient(w * 0.1, 0, w * 0.58, h * 0.92);
  shaft1.addColorStop(0, spec.accent);
  shaft1.addColorStop(0.75, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.09 + impBurst * 0.08;
  ctx.fillStyle = shaft1;
  ctx.beginPath();
  ctx.moveTo(w * 0.02, 0);
  ctx.lineTo(w * 0.28, 0);
  ctx.lineTo(w * 0.68, h);
  ctx.lineTo(w * 0.34, h);
  ctx.closePath();
  ctx.fill();

  const shaft2 = ctx.createLinearGradient(w * 0.9, 0, w * 0.42, h * 0.92);
  shaft2.addColorStop(0, secondary);
  shaft2.addColorStop(0.75, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.07 + impBurst * 0.07;
  ctx.fillStyle = shaft2;
  ctx.beginPath();
  ctx.moveTo(w * 0.72, 0);
  ctx.lineTo(w * 0.98, 0);
  ctx.lineTo(w * 0.66, h);
  ctx.lineTo(w * 0.32, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // LAYER 2: Forged perspective pedestal — floor glow, counter-rotating segmented tech arcs & grounding shadow
  ctx.save();
  const floorGlow = ctx.createRadialGradient(cx, floorY, 2, cx, floorY, w * 0.36);
  floorGlow.addColorStop(0, spec.accent);
  floorGlow.addColorStop(0.55, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.26 + beat * 0.08 + impBurst * 0.2;
  ctx.fillStyle = floorGlow;
  ctx.save();
  ctx.translate(cx, floorY);
  ctx.scale(1, 0.26);
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const rot1 = settings.reducedMotion ? 0.3 : nowSec * 0.55;
  const rot2 = settings.reducedMotion ? -0.4 : -nowSec * 0.38;
  ctx.save();
  ctx.translate(cx, floorY);
  ctx.scale(1, 0.27);
  ctx.lineCap = 'round';

  ctx.strokeStyle = spec.accent;
  ctx.lineWidth = Math.max(1.4, w * 0.006);
  ctx.globalAlpha = 0.48 + beat * 0.16;
  for (let i = 0; i < 3; i++) {
    const a0 = rot1 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.31, a0, a0 + 1.15);
    ctx.stroke();
  }

  ctx.strokeStyle = secondary;
  ctx.lineWidth = Math.max(1.0, w * 0.004);
  ctx.globalAlpha = 0.36 + impBurst * 0.25;
  for (let i = 0; i < 4; i++) {
    const a0 = rot2 + (i * Math.PI * 2) / 4;
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.37, a0, a0 + 0.65);
    ctx.stroke();
  }
  ctx.restore();

  // Realistic dark contact shadow directly under IMP boots (anchors weight)
  const shadowScale = Math.max(0.75, 1 + bobY / (h * 0.18));
  const contactGrad = ctx.createRadialGradient(cx, floorY, 2, cx, floorY, w * 0.24 * shadowScale);
  contactGrad.addColorStop(0, 'rgba(0, 0, 0, 0.82)');
  contactGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0.32)');
  contactGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = contactGrad;
  ctx.save();
  ctx.translate(cx + swayX * 0.5, floorY);
  ctx.scale(1, 0.28);
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.24 * shadowScale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // LAYER 3: Background depth-of-field bokeh embers (behind IMP)
  if (!settings.reducedMotion) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const e of IMP_EMBERS) {
      if (e.foreground) continue;
      const yFrac = 1 - ((nowSec * e.speed + e.phase) % 1);
      const xFrac = e.x + Math.sin(nowSec * 1.3 + e.phase) * e.drift;
      const edgeFade = Math.sin(yFrac * Math.PI);
      const col = e.useGold ? secondary : spec.accent;
      drawBokehEmber(ctx, xFrac * w, (0.1 + yFrac * 0.82) * h, w * e.radius, col, 0.42 * edgeFade);
    }
    ctx.restore();
  }

  // LAYER 4: Approved Studio IMP Artwork (crisp, non-mirrored W² emblem)
  ctx.save();
  ctx.translate(cx + swayX, h * 0.51 + bobY);
  ctx.rotate(tilt);
  if (atlas.complete && atlas.naturalWidth >= 3840) {
    const f = Math.max(0, Math.min(91, Math.floor(frameIndex || 0)));
    const sx = (f % 10) * 384;
    const sy = Math.floor(f / 10) * 384;
    ctx.drawImage(atlas, sx, sy, 384, 384, -w * 0.46, -h * 0.48, w * 0.92, h * 0.92);
  } else {
    const stImg = preloadStanding(key);
    if (stImg.complete && stImg.naturalWidth > 0) {
      ctx.drawImage(stImg, 0, 0, stImg.naturalWidth, stImg.naturalHeight, -w * 0.46, -h * 0.48, w * 0.92, h * 0.92);
    }
  }
  ctx.restore();

  // LAYER 5: Foreground depth-of-field parallax embers + feathered energy shockwave on emotes/perks
  if (!settings.reducedMotion) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const e of IMP_EMBERS) {
      if (!e.foreground) continue;
      const yFrac = 1 - ((nowSec * e.speed * 1.25 + e.phase) % 1);
      const xFrac = e.x + Math.cos(nowSec * 1.1 + e.phase) * e.drift * 1.4;
      const edgeFade = Math.sin(yFrac * Math.PI);
      const col = st === 'damage' ? '#ff2e4c' : e.useGold ? secondary : spec.accent;
      drawBokehEmber(ctx, xFrac * w, (0.18 + yFrac * 0.74) * h, w * e.radius, col, 0.34 * edgeFade);
    }

    if (impBurst > 0.02) {
      const progress = 1 - impBurst;
      const ringR = w * (0.12 + progress * 0.38);
      const bCol = impBurstColor || spec.accent;
      ctx.strokeStyle = bCol;
      ctx.lineWidth = Math.max(1.5, w * 0.012 * impBurst);
      ctx.globalAlpha = impBurst * 0.55;
      ctx.beginPath();
      ctx.arc(cx, h * 0.5, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// Unlock Web Audio + soundtrack on user gesture (keeps retrying until audio actually starts)
const unlockOnce = () => {
  audio.unlock();
  const st = audio.getCurrentTrack();
  if (st.playing || st.id === 'off' || audio.getPrefs().muted) {
    removeEventListener('pointerdown', unlockOnce);
    removeEventListener('keydown', unlockOnce);
  }
};
addEventListener('pointerdown', unlockOnce, { passive: true });
addEventListener('keydown', unlockOnce, { passive: true });

function applyBodyPrefs() {
  document.body.classList.toggle('reduced-motion', settings.reducedMotion);
  backdrop.setReducedMotion(settings.reducedMotion);
  if (activeRenderer) {
    activeRenderer.setOptions({
      reducedMotion: settings.reducedMotion,
      disableFlashes: settings.disableFlashes,
      show3DImp: settings.show3DImp,
      quality: settings.quality === '3d-low' ? '3d-low' : '3d',
    });
  }
}

function applyArenaBackdrop(stageKey) {
  const isMob = window.innerWidth <= 720;
  if (!stageKey || !STAGES[stageKey]) {
    backdrop.setStage('lobby');
    document.body.style.backgroundImage =
      `radial-gradient(ellipse at 50% 25%, rgba(6, 12, 22, 0.24), rgba(5, 8, 14, 0.68) 78%), url('${resolveAsset('/assets/ui/hero_lobby_bg.jpg')}')`;
    const wrap = $('mainCanvasWrap');
    if (wrap) wrap.style.backgroundImage = '';
    return;
  }
  const meta = STAGES[stageKey];
  const url = resolveAsset(isMob ? meta.bgMobile : meta.bgDesktop);
  backdrop.setStage(stageKey);
  document.body.style.backgroundImage = `radial-gradient(ellipse at 50% 30%, rgba(6, 12, 22, 0.18), rgba(4, 7, 13, 0.56) 80%), url('${url}')`;
  const wrap = $('mainCanvasWrap');
  if (wrap) {
    wrap.style.backgroundImage = `radial-gradient(circle at 50% 45%, rgba(6, 10, 17, 0.12), rgba(6, 10, 17, 0.42)), url('${url}')`;
  }
}

function saveSettings() {
  localStorage.setItem('bw-quality', settings.quality);
  localStorage.setItem('bw-reduced-motion', settings.reducedMotion ? '1' : '0');
  localStorage.setItem('bw-disable-flashes', settings.disableFlashes ? '1' : '0');
  localStorage.setItem('bw-colorblind', settings.colorblind ? '1' : '0');
  localStorage.setItem('bw-touch-gestures', settings.touchGestures ? '1' : '0');
  localStorage.setItem('bw-rumble', settings.rumble ? '1' : '0');
  localStorage.setItem('bw-3d-imp', settings.show3DImp ? '1' : '0');
  localStorage.setItem('bw-exp-atlas', settings.experimentalAtlas ? '1' : '0');
  localStorage.setItem('bw-keys', JSON.stringify(settings.keys));
  applyBodyPrefs();
}

function authHeaders() {
  const h = { 'Content-Type': 'application/json' };
  if (authState.authToken) h.Authorization = 'Bearer ' + authState.authToken;
  return h;
}

function api(op, extra = {}) {
  const task = requestChain.then(() => rawApi(op, extra));
  requestChain = task.catch(() => {});
  return task;
}

async function rawApi(op, extra = {}) {
  if (useLocalEngine) {
    return localEngine.handleApi(op, { ...session, ...extra });
  }
  const r = await fetch('/api', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      ...session,
      profileKey: authState.profileKey,
      authToken: authState.authToken,
      op,
      ...extra,
    }),
  });
  if (r.status === 405 || r.status === 404) {
    const ct = r.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      useLocalEngine = true;
      return localEngine.handleApi(op, { ...session, ...extra });
    }
  }
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
}

function updateAccountBadge() {
  const badge = $('accountBadge');
  const p = authState.profile || { level: 1, rating: 1000, wins: 0 };
  if (authState.username) {
    badge.innerHTML = `<strong>${escapeHtml(authState.username)}</strong> · LVL ${p.level} · ${p.rating} ELO`;
  } else {
    badge.innerHTML = `<strong>GUEST</strong> · LVL ${p.level} · ${p.rating} ELO`;
  }
  const nameInput = $('name');
  if (authState.username && !nameInput.value) nameInput.value = authState.username;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

async function refreshProfile() {
  if (useLocalEngine) {
    const d = localEngine.getAuthMe();
    authState.profile = d.profile;
    authState.unlocked = d.unlockedCosmetics || [];
    updateAccountBadge();
    return;
  }
  try {
    const q = authState.profileKey ? `?profileKey=${encodeURIComponent(authState.profileKey)}` : '';
    const r = await fetch('/api/auth/me' + q, { headers: authHeaders() });
    if (!r.ok) return;
    const d = await r.json();
    authState.profile = d.profile;
    authState.unlocked = d.unlockedCosmetics || [];
    if (d.profileKey) {
      authState.profileKey = d.profileKey;
      localStorage.setItem('bw-profile-key', d.profileKey);
    }
    if (d.authenticated && d.username) {
      authState.username = d.username;
      localStorage.setItem('bw-username', d.username);
    } else if (!d.authenticated && authState.authToken) {
      authState.authToken = null;
      authState.username = null;
      localStorage.removeItem('bw-auth-token');
      localStorage.removeItem('bw-username');
    }
    updateAccountBadge();
  } catch {}
}

// Build skin selector buttons with original approved IMP art
function initLobbyControls() {
  $('quality').value = settings.quality;
  $('quality').onchange = (e) => {
    settings.quality = e.target.value;
    saveSettings();
    audio.playSelect();
    if (latestRoom && session) {
      disposeRenderer();
      rendererAttempted = false;
      render(latestRoom);
    }
  };

  const skinsBox = $('skins');
  skinsBox.replaceChildren();
  for (const s of SKINS) {
    const spec = getSkinSpec(s);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'skin-btn' + (s === skin ? ' selected' : '');
    b.dataset.skin = s;
    const im = new Image();
    im.src = spec.standing;
    im.onerror = () => {
      if (!im.dataset.fb) {
        im.dataset.fb = '1';
        im.src = spec.standingPng;
      }
    };
    im.alt = `IMP ${spec.label}`;
    b.append(im, document.createTextNode(s));
    b.onclick = () => {
      skin = s;
      localStorage.setItem('bw-skin', s);
      document.body.dataset.skin = s;
      backdrop.setSkin(s);
      backdrop.triggerPulse(null, 0.45);
      audio.playSelect();
      ensureRigAtlas(s);
      hudMascot.setState('perk');
      speakImp('lobby');
      document.querySelectorAll('#skins button').forEach((x) => x.classList.toggle('selected', x === b));
      $('impShowcaseLabel').textContent = `IMP // ${spec.label}`;
      drawImpCanvas($('impShowcaseCanvas'), skin, settings.reducedMotion ? 0 : impAnimFrame);
    };
    skinsBox.append(b);
  }
  const triggerLobbyEmote = (emote = 'perk') => {
    audio.unlock();
    audio.playSelect();
    if (emote === 'taunt') {
      hudMascot.setState('perk');
      speakImp('lobby');
    } else if (emote === 'victory') {
      hudMascot.setState('victory');
      speakImp('victory');
    } else if (emote === 'takeoff') {
      hudMascot.setState('takeoff');
      speakImp('clear');
    } else {
      hudMascot.setState('perk');
      speakImp('attack');
    }
    backdrop.triggerPulse(getSkinSpec(skin).accent, 0.55);
    triggerImpBurst(getSkinSpec(skin).accent, 1.0);
  };
  if ($('impShowcaseFrame')) {
    $('impShowcaseFrame').onclick = () => triggerLobbyEmote('taunt');
  }
  if ($('impEmotes')) {
    $('impEmotes').querySelectorAll('button[data-emote]').forEach((btn) => {
      btn.onclick = () => triggerLobbyEmote(btn.dataset.emote);
    });
  }
  document.body.dataset.skin = skin;
  backdrop.setSkin(skin);
  ensureRigAtlas(skin);
  $('impShowcaseLabel').textContent = `IMP // ${getSkinSpec(skin).label}`;
  drawImpCanvas($('impShowcaseCanvas'), skin, 0);

  // Populate 6 arena stage options + live lobby stage preview & pills
  const stageSel = $('stageSelect');
  const lobbyStageSel = $('lobbyStage');
  const stagePills = $('stagePills');
  for (const sel of [stageSel, lobbyStageSel]) {
    sel.replaceChildren();
    for (const [key, meta] of Object.entries(STAGES)) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = meta.name;
      sel.append(opt);
    }
  }
  function syncLobbyStagePreview(key) {
    const meta = STAGES[key] || STAGES.forge;
    const theme = STAGE_THEMES[key] || STAGE_THEMES.forge;
    const card = $('stagePreviewCard');
    if (card) {
      card.style.backgroundImage = `linear-gradient(180deg, rgba(6, 10, 18, 0.12), rgba(5, 8, 14, 0.86)), url('${resolveAsset(meta.bgDesktop)}')`;
    }
    if ($('stagePreviewTitle')) $('stagePreviewTitle').textContent = meta.name;
    if ($('stagePreviewDesc')) $('stagePreviewDesc').textContent = theme.tagline;
    if (stagePills) {
      stagePills.querySelectorAll('button').forEach((btn) => btn.classList.toggle('active', btn.dataset.stage === key));
    }
    if (!session) applyArenaBackdrop(key);
  }
  if (stagePills) {
    stagePills.replaceChildren();
    for (const [key, meta] of Object.entries(STAGES)) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'stage-pill';
      pill.dataset.stage = key;
      pill.textContent = meta.name;
      pill.onclick = () => {
        stageSel.value = key;
        audio.playSelect();
        backdrop.triggerPulse(STAGE_THEMES[key]?.primary, 0.55);
        syncLobbyStagePreview(key);
      };
      stagePills.append(pill);
    }
  }
  stageSel.onchange = () => {
    audio.playSelect();
    backdrop.triggerPulse(STAGE_THEMES[stageSel.value]?.primary, 0.55);
    syncLobbyStagePreview(stageSel.value);
  };
  syncLobbyStagePreview(stageSel.value || 'forge');
  lobbyStageSel.onchange = async () => {
    if (!session) return;
    try {
      render(await api('stage', { stage: lobbyStageSel.value }));
      audio.playSelect();
    } catch (e) {
      $('status').textContent = e.message;
    }
  };
}

function connectSSE() {
  if (useLocalEngine) return;
  if (sse) {
    sse.close();
    sse = null;
  }
  if (!session || typeof EventSource === 'undefined') return;
  const url = `/events?code=${encodeURIComponent(session.code)}&token=${encodeURIComponent(session.token)}`;
  sse = new EventSource(url);
  sse.onmessage = (ev) => {
    try {
      const data = JSON.parse(ev.data);
      render(data);
    } catch {}
  };
  sse.onerror = () => {
    // Graceful fallback to background HTTP polling
  };
}

function disposeRenderer() {
  if (activeRenderer) {
    try { activeRenderer.dispose(); } catch {}
    activeRenderer = null;
    activeRendererCanvas = null;
  }
  backdrop.setStaticMode(false);
}

async function enter(op, extra = {}) {
  audio.unlock();
  audio.playSelect();
  try {
    const d = await api(op, {
      name: $('name').value || authState.username || 'IMP',
      mode: $('mode').value,
      rules: $('rules').value,
      stage: $('stageSelect').value,
      code: $('code').value.trim().toUpperCase(),
      skin,
      ...extra,
    });
    if (d.profileKey) {
      authState.profileKey = d.profileKey;
      localStorage.setItem('bw-profile-key', d.profileKey);
    }
    session = { code: d.code, token: d.token, id: d.id };
    sessionStorage.setItem('bw-session', JSON.stringify(session));
    lastEventId = 0;
    $('lobby').hidden = true;
    $('roomSection').hidden = false;
    connectSSE();
    render(d);
  } catch (e) {
    $('status').textContent = e.message;
  }
}

async function act(op, extra = {}) {
  if (!session) return;
  try {
    const d = await api(op, extra);
    render(d);
  } catch (e) {
    $('status').textContent = e.message;
  }
}

// Draw mini piece preview (NEXT or HOLD)
function drawMiniPiece(canvas, pieceId, blocked = false) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (blocked) {
    ctx.fillStyle = '#d51e36';
    ctx.font = 'bold 11px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('SIGNAL LOST', canvas.width / 2, canvas.height / 2 + 4);
    return;
  }
  if (pieceId === null || pieceId === undefined || !SHAPES[pieceId]) return;
  const cells = SHAPES[pieceId];
  const maxX = Math.max(...cells.map((c) => c[0])) + 1;
  const maxY = Math.max(...cells.map((c) => c[1])) + 1;
  const sz = 18;
  const ox = Math.floor((canvas.width - maxX * sz) / 2);
  const oy = Math.floor((canvas.height - maxY * sz) / 2);
  for (const [x, y] of cells) {
    ctx.fillStyle = BLOCK_COLORS[pieceId + 1];
    ctx.fillRect(ox + x * sz + 1, oy + y * sz + 1, sz - 2, sz - 2);
    ctx.strokeStyle = '#d7e8f5';
    ctx.strokeRect(ox + x * sz + 2, oy + y * sz + 2, sz - 4, sz - 4);
    if (settings.colorblind) {
      ctx.fillStyle = '#05080d';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(COLORBLIND_GLYPHS[pieceId + 1], ox + x * sz + sz / 2, oy + y * sz + sz - 4);
    }
  }
}

// High-contrast OBSIDIAN // FORGED 2D Canvas renderer (used for opponents & 2D performance mode)
function draw2DBoard(canvas, b, effects = {}, incoming = 0, isMain = false) {
  const ctx = canvas.getContext('2d');
  const cw = canvas.width;
  const ch = canvas.height;
  const cellW = cw / 10;
  const cellH = ch / 20;

  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, cw, ch);

  if (!b) return;

  // Danger zone subtle crimson backdrop on top 4 rows
  const inDanger = b.grid.slice(0, 5).some((r) => r.some(Boolean));
  if (inDanger) {
    ctx.fillStyle = 'rgba(213, 30, 54, 0.14)';
    ctx.fillRect(0, 0, cw, cellH * 4);
  }

  function paintCell(x, y, v) {
    const px = x * cellW;
    const py = y * cellH;
    const g = ctx.createLinearGradient(px, py, px + cellW, py + cellH);
    g.addColorStop(0, '#e6f7ff');
    g.addColorStop(0.16, BLOCK_COLORS[v] || '#737e8e');
    g.addColorStop(0.84, BLOCK_COLORS[v] || '#737e8e');
    g.addColorStop(1, '#0e1520');
    ctx.fillStyle = g;
    ctx.fillRect(px + 1, py + 1, cellW - 2, cellH - 2);
    ctx.strokeStyle = 'rgba(191, 200, 212, 0.65)';
    ctx.strokeRect(px + 2.5, py + 2.5, cellW - 5, cellH - 5);
    if (settings.colorblind && isMain && COLORBLIND_GLYPHS[v]) {
      ctx.fillStyle = '#060a10';
      ctx.font = `bold ${Math.max(10, Math.floor(cellW * 0.55))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(COLORBLIND_GLYPHS[v], px + cellW / 2, py + cellH / 2 + 1);
    }
  }

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(30, 52, 74, 0.55)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 10; x++) {
      ctx.strokeRect(x * cellW, y * cellH, cellW, cellH);
      if (b.grid[y][x]) paintCell(x, y, b.grid[y][x]);
    }
  }

  // Ghost landing indicator (hidden when phantom active)
  const now = Date.now();
  if (b.alive && !(effects.phantom > now)) {
    let gy = b.y;
    while (
      b.cells.every(
        ([x, y]) => gy + 1 + y < 20 && b.x + x >= 0 && b.x + x < 10 && !b.grid[gy + 1 + y][b.x + x]
      )
    ) {
      gy++;
    }
    ctx.strokeStyle = 'rgba(0, 217, 255, 0.65)';
    ctx.lineWidth = 2;
    for (const [x, y] of b.cells) {
      ctx.strokeRect((b.x + x) * cellW + 3, (gy + y) * cellH + 3, cellW - 6, cellH - 6);
    }
    ctx.lineWidth = 1;
  }

  if (b.alive) {
    for (const [x, y] of b.cells) paintCell(b.x + x, b.y + y, b.id + 1);
  }

  // Incoming garbage telegraph gauge along right edge
  if (incoming > 0) {
    const h = Math.min(ch, incoming * cellH);
    ctx.fillStyle = '#ff2e47';
    ctx.fillRect(cw - 5, ch - h, 5, h);
  }

  if (isMain) {
    fps2dCount++;
    const t = performance.now();
    if (t - fps2dStamp >= 500) {
      measured2dFps = Math.round((fps2dCount * 1000) / (t - fps2dStamp));
      fps2dCount = 0;
      fps2dStamp = t;
    }
  }
}

// Animated SVG Attack Arc connecting attacker panel -> target panel outside active cells
function spawnAttackArc(fromId, toId, color = '#00d9ff', label = '') {
  if (settings.reducedMotion) return;
  const svg = $('fxOverlay');
  const fromEl = fromId === session?.id ? $('mainPanel') : document.getElementById('opp-' + fromId);
  const toEl = toId === session?.id ? $('mainPanel') : document.getElementById('opp-' + toId);
  if (!fromEl || !toEl) return;
  const r1 = fromEl.getBoundingClientRect();
  const r2 = toEl.getBoundingClientRect();
  const x1 = r1.left + r1.width / 2;
  const y1 = r1.top + 24;
  const x2 = r2.left + r2.width / 2;
  const y2 = r2.top + 24;
  const cx = (x1 + x2) / 2;
  const cy = Math.min(y1, y2) - 85;

  const ns = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(ns, 'g');
  const pathEl = document.createElementNS(ns, 'path');
  pathEl.setAttribute('d', `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`);
  pathEl.setAttribute('fill', 'none');
  pathEl.setAttribute('stroke', color);
  pathEl.setAttribute('stroke-width', '4');
  pathEl.setAttribute('stroke-linecap', 'round');
  pathEl.setAttribute('opacity', '0.92');
  g.append(pathEl);

  if (label) {
    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', String(cx));
    txt.setAttribute('y', String(Math.max(24, cy + 16)));
    txt.setAttribute('fill', color);
    txt.setAttribute('font-size', '13');
    txt.setAttribute('font-weight', '900');
    txt.setAttribute('text-anchor', 'middle');
    txt.textContent = label;
    g.append(txt);
  }
  svg.append(g);
  setTimeout(() => g.remove(), 750);
}

function appendFeed(text) {
  const feed = $('battleFeed');
  const row = document.createElement('div');
  row.textContent = text;
  feed.prepend(row);
  while (feed.children.length > 24) feed.lastElementChild.remove();
}

let boardCalloutTimer = null;
function showBoardCallout(text, color = '#eab846') {
  const el = $('boardCallout');
  if (!el) return;
  el.textContent = text;
  el.style.borderColor = color;
  el.hidden = false;
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  if (boardCalloutTimer) clearTimeout(boardCalloutTimer);
  boardCalloutTimer = setTimeout(() => {
    if (el) el.hidden = true;
  }, 1400);
}

function processServerEvents(d) {
  if (!Array.isArray(d.events) || !d.events.length) return;
  const nameOf = (id) => d.players.find((p) => p.id === id)?.name || 'IMP';
  for (const ev of d.events) {
    if (ev.id <= lastEventId) continue;
    lastEventId = ev.id;
    audio.handleGameEvent(ev, session?.id);

    if (ev.type === 'level_up' && ev.fromId === session?.id) {
      showBoardCallout(`LEVEL UP! · LVL ${ev.level}`, '#eab846');
      speakImp('victory', `LEVEL ${ev.level}! SPEEDING UP!`);
      triggerImpBurst('#eab846', 1.0);
      backdrop.triggerPulse('#eab846', 0.95);
      audio.playSelect();
      triggerRumble(0.55, 130, 0.35);
      if (activeRenderer) activeRenderer.setImpState('victory', ev.id);
      hudMascot.setState('victory', ev.id);
      impReactionUntil = Date.now() + 1200;
      appendFeed(`LEVEL UP! Reached Level ${ev.level} (${STAGES[ev.stage]?.name || ev.stage})`);
    } else if (ev.type === 'line_clear' && ev.fromId === session?.id) {
      backdrop.triggerPulse(ev.lines >= 4 ? '#eab846' : null, ev.lines >= 2 ? 0.85 : 0.45);
      if (ev.lines >= 4) showBoardCallout('BLOCK WARZ TETRA!', '#eab846');
      else if (ev.lines === 3) showBoardCallout('TRIPLE CLEAR!', '#00d9ff');
      else if (ev.lines === 2) showBoardCallout((ev.combo || 1) >= 2 ? `DOUBLE · COMBO x${ev.combo}!` : 'DOUBLE CLEAR!', '#00d9ff');
      else if ((ev.combo || 0) >= 3) showBoardCallout(`COMBO x${ev.combo}!`, '#a067ff');
      if (activeRenderer) {
        activeRenderer.triggerLineClear(ev.lines, ev.rows || []);
        activeRenderer.setImpState(ev.lines >= 2 ? 'perk' : 'takeoff', ev.id);
      }
      hudMascot.setState(ev.lines >= 2 ? 'perk' : 'airborne', ev.id);
      impReactionUntil = Date.now() + 900;
      if (ev.lines >= 2) {
        speakImp('clear');
        appendFeed(`${nameOf(ev.fromId)} cleared ${ev.lines} lines (Combo x${ev.combo || 1})`);
      }
    } else if (ev.type === 'attack_sent') {
      spawnAttackArc(ev.fromId, ev.toId, '#ff4655', `+${ev.rows} ROWS`);
      appendFeed(`${nameOf(ev.fromId)} sent ${ev.rows} garbage rows -> ${nameOf(ev.toId)}`);
      if (ev.fromId === session?.id) speakImp('attack');
      if (ev.toId === session?.id) {
        backdrop.triggerPulse('#ff2e4c', 0.9);
        speakImp('damage');
      }
      if (ev.toId === session?.id && activeRenderer) {
        activeRenderer.triggerImpact('attack');
        activeRenderer.setImpState('damage', ev.id);
      }
      if (ev.toId === session?.id) hudMascot.setState('damage', ev.id);
      if (ev.fromId === session?.id || ev.toId === session?.id) impReactionUntil = Date.now() + 950;
    } else if (ev.type === 'attack_shielded' || ev.type === 'perk_shielded') {
      spawnAttackArc(ev.fromId, ev.toId, '#00d9ff', 'SHIELD BLOCKED');
      appendFeed(`${nameOf(ev.toId)} BLOCKED ${ev.perk || 'attack'} with Fortress Shield!`);
      if (ev.toId === session?.id) {
        backdrop.triggerPulse('#00d9ff', 0.7);
        speakImp('shield');
      }
      if (ev.toId === session?.id && activeRenderer) {
        activeRenderer.triggerImpact('shield');
        activeRenderer.setImpState('perk', ev.id);
      }
    } else if (ev.type === 'attack_reflected' || ev.type === 'perk_reflected') {
      spawnAttackArc(ev.fromId, ev.toId, '#a067ff', 'REFLECTED!');
      appendFeed(`${nameOf(ev.fromId)} REFLECTED ${ev.perk || 'attack'} back at ${nameOf(ev.toId)}!`);
      if (ev.fromId === session?.id) speakImp('shield');
      if (ev.toId === session?.id && activeRenderer) activeRenderer.triggerImpact('reflect');
    } else if (ev.type === 'perk_hit') {
      const meta = PERK_META[ev.perk];
      spawnAttackArc(ev.fromId, ev.toId, '#eab846', (meta?.name || ev.perk).toUpperCase());
      appendFeed(`${nameOf(ev.fromId)} hit ${nameOf(ev.toId)} with ${meta?.name || ev.perk}`);
      if (ev.fromId === session?.id) speakImp('attack');
      if (ev.toId === session?.id || ev.fromId === session?.id) backdrop.triggerPulse('#eab846', 0.85);
      if (ev.toId === session?.id && activeRenderer) {
        activeRenderer.triggerImpact('attack');
        activeRenderer.setImpState('damage', ev.id);
      }
      if (ev.fromId === session?.id && activeRenderer) activeRenderer.setImpState('perk', ev.id);
      if (ev.toId === session?.id) hudMascot.setState('damage', ev.id);
      if (ev.fromId === session?.id || ev.toId === session?.id) impReactionUntil = Date.now() + 1100;
    } else if (ev.type === 'perk_self') {
      const meta = PERK_META[ev.perk];
      appendFeed(`${nameOf(ev.fromId)} activated ${meta?.name || ev.perk}`);
      if (ev.fromId === session?.id) {
        if (activeRenderer) activeRenderer.setImpState('perk', ev.id);
        hudMascot.setState('perk', ev.id);
        impReactionUntil = Date.now() + 850;
      }
    } else if (ev.type === 'perk_revive') {
      spawnAttackArc(ev.fromId, ev.toId, '#27d88a', 'RESURRECTED');
      appendFeed(`${nameOf(ev.fromId)} RESURRECTED ${nameOf(ev.toId)}!`);
    } else if (ev.type === 'second_chance') {
      appendFeed(`${nameOf(ev.toId)} triggered SECOND CHANCE rescue!`);
    } else if (ev.type === 'eliminated') {
      appendFeed(`${nameOf(ev.toId)} was ELIMINATED.`);
      if (ev.toId === session?.id && activeRenderer) activeRenderer.setImpState('defeat', ev.id);
    } else if (ev.type === 'player_disconnected') {
      appendFeed(`${ev.name} disconnected (30s reconnect grace active).`);
    } else if (ev.type === 'player_rejoined') {
      appendFeed(`${ev.name} reconnected to the arena.`);
    } else if (ev.type === 'match_end') {
      appendFeed(`MATCH COMPLETE — WINNER: ${ev.winner}`);
      const myRes = d.results?.find((x) => x.id === session?.id);
      const endState = myRes?.won ? 'victory' : 'defeat';
      if (activeRenderer) activeRenderer.setImpState(endState, ev.id);
      hudMascot.setState(endState, ev.id);
    }
  }
}

function renderArsenal(d, me) {
  const sec = $('arsenal');
  sec.hidden = d.phase !== 'playing' || d.rules === 'classic';
  if (sec.hidden || !me) return;

  const now = Date.now();
  const activeFx = Object.entries(me.effects || {})
    .filter(([, exp]) => exp > now)
    .map(([k]) => k.toUpperCase());

  $('energy').textContent = `IMP ARSENAL · ${me.energy} ENERGY` + (activeFx.length ? ` · ACTIVE: ${activeFx.join(' / ')}` : '');
  $('energyFill').style.width = `${Math.min(100, (me.energy % 200) / 1)}%`;

  const t = $('target');
  const prevTarget = t.value;
  t.replaceChildren();
  const candidates = d.players.filter(
    (q) =>
      q.id !== me.id &&
      (d.mode.startsWith('team')
        ? (q.team !== me.team && q.board?.alive) || (q.team === me.team && !q.board?.alive)
        : q.board?.alive)
  );
  for (const q of candidates) {
    const opt = document.createElement('option');
    opt.value = q.id;
    const tag = d.mode.startsWith('team') && q.team === me.team ? ' [ALLY KO]' : '';
    opt.textContent = `${q.name}${tag}`;
    t.append(opt);
  }
  if ([...t.options].some((o) => o.value === prevTarget)) t.value = prevTarget;

  const box = $('perks');
  box.replaceChildren();
  const metaMap = PERK_META;
  let hotkeyTagged = false;
  for (const [op, keys] of [['choose', me.offer || []], ['perk', me.inventory || []]]) {
    for (const k of keys) {
      const m = metaMap[k] || { name: k, icon: '/assets/ui/attack.svg', desc: '', tier: 'standard' };
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `perk-btn ${op === 'choose' ? 'earn' : ''} ${m.tier === 'legendary' ? 'legendary' : ''}`;
      b.dataset.perkOp = op;
      b.dataset.perkKey = k;
      b.title = `${m.name}: ${m.desc}`;
      b.setAttribute('aria-label', `${op === 'choose' ? 'Earn' : 'Use'} ${m.name} — ${m.desc}`);
      const ic = document.createElement('img');
      ic.src = resolveAsset(m.icon);
      ic.onerror = () => { ic.src = resolveAsset('/assets/ui/attack.svg'); };
      ic.alt = m.name;
      const txt = document.createElement('span');
      const badge = !hotkeyTagged ? '<span class="perk-hotkey">Y / RT / E</span>' : '';
      hotkeyTagged = true;
      txt.innerHTML = `${op === 'choose' ? 'EARN' : 'FIRE'}: ${escapeHtml(m.name)}${badge}<small>${escapeHtml(m.desc)}</small>`;
      b.append(ic, txt);
      b.onclick = async () => {
        audio.unlock();
        audio.playSelect();
        try {
          render(await api(op, { action: k, target: t.value }));
        } catch (e) {
          $('status').textContent = e.message;
        }
      };
      box.append(b);
    }
  }
  if (!box.children.length) {
    const hint = document.createElement('span');
    hint.style.fontSize = '12px';
    hint.style.color = '#8fa5ba';
    hint.textContent = 'Clear lines to charge IMP Energy (100 = Perk Offer, 200 = Legendary). Press Y / RT or E to claim & fire perks!';
    box.append(hint);
  }
}

function render(d) {
  latestRoom = d;
  if (d.profile) {
    authState.profile = d.profile;
    authState.unlocked = d.unlockedCosmetics || authState.unlocked;
    updateAccountBadge();
  }
  processServerEvents(d);

  const me = d.players.find((p) => p.id === session?.id);
  if (!me) return;
  const effectiveSkin = debugSkinOverride || me.skin;
  const now = Date.now();
  const isHost = d.hostId === session.id;

  // Room header status & controls
  const stageName = STAGES[d.stage]?.name || d.stage;
  const soloHud =
    d.mode === 'solo' && me.soloLevel
      ? ` · LVL ${me.soloLevel} (${me.soloNextLines} TO NEXT)`
      : '';
  $('status').textContent =
    (d.mode === 'solo'
      ? `SOLO MARATHON · ${d.rules.toUpperCase()} · ${stageName}${soloHud} · ${d.phase.toUpperCase()}`
      : `ROOM ${d.code} · ${d.mode.toUpperCase()} · ${d.rules.toUpperCase()}${d.ranked ? ' [RANKED]' : ''} · ${stageName} · ${d.players.length}P · ${d.phase.toUpperCase()}`) +
    (d.winner ? ` · WINNER: ${d.winner}` : '');

  $('leave').hidden = false;
  $('start').hidden = d.phase !== 'lobby' || !isHost;
  $('rematch').hidden = d.phase !== 'ended' || !isHost;
  $('lobbyTools').hidden = d.phase !== 'lobby';
  $('switchTeamBtn').hidden = !d.mode.startsWith('team') || d.phase !== 'lobby';
  $('addBotBtn').hidden = !isHost || d.ranked || d.mode === 'solo' || d.phase !== 'lobby';
  if ($('lobbyBotDifficultyWrap')) $('lobbyBotDifficultyWrap').hidden = !isHost || d.ranked || d.mode === 'solo' || d.phase !== 'lobby';
  $('removeBotBtn').hidden = !isHost || d.ranked || d.mode === 'solo' || d.phase !== 'lobby' || !d.players.some((p) => p.isBot);
  $('lobbyStageWrap').hidden = !isHost || d.phase !== 'lobby';
  if ($('lobbyStage').value !== d.stage) $('lobbyStage').value = d.stage;

  $('controls').hidden = d.phase !== 'playing';
  $('matchLayout').hidden = false;
  $('matchLayout').classList.toggle('solo-mode', d.mode === 'solo');

  // Main player header & side rails
  const teamLabel = d.mode.startsWith('team') ? ` · Crew ${me.team + 1}` : d.mode === 'solo' && me.soloLevel ? ` · LVL ${me.soloLevel}` : '';
  $('mainName').textContent = `${me.name}${teamLabel}`;
  $('mainMeta').textContent =
    d.mode === 'solo' && me.board
      ? `LVL ${me.soloLevel || 1} (${me.soloNextLines ?? 10} LEFT) · ${me.board.score} PTS · ${me.board.lines || 0} LINES`
      : `${me.title || 'FORGE INITIATE'} · ${me.board ? me.board.score + ' PTS · ' + (me.board.lines || 0) + ' LINES' : 'READY'}`;
  $('energyFill').style.width = `${Math.min(100, me.energy || 0)}%`;
  $('energyMiniVal').textContent = `${me.energy || 0} EN`;

  // NEXT & HOLD mini canvases
  const blackout = (me.effects?.blackout || 0) > now;
  const lockdown = (me.effects?.lockdown || 0) > now;
  drawMiniPiece($('nextCanvas'), me.board?.next, blackout);
  drawMiniPiece($('holdCanvas'), me.board?.held, lockdown);
  $('preview').textContent =
    me.board && d.phase === 'playing'
      ? blackout
        ? 'NEXT: SIGNAL LOST'
        : 'NEXT: ' + (me.board.next !== null ? ['I', 'O', 'T', 'J', 'L', 'S', 'Z'][me.board.next] : '?')
      : '';

  // Live Approved IMP Presentation (V11.1 studio rig atlas, kept cleanly outside active board cells!)
  const activeFx = Object.entries(me.effects || {})
    .filter(([, exp]) => exp > now)
    .map(([k]) => k);
  const busyOneShot = ['perk', 'damage', 'victory', 'defeat'].includes(hudMascot.state);
  if (!busyOneShot) {
    const desiredState =
      d.phase === 'lobby' || (me.board && !me.board.alive)
        ? 'seated'
        : activeFx.length || impReactionUntil > now
          ? 'airborne'
          : 'idle';
    if (hudMascot.state !== desiredState) hudMascot.setState(desiredState);
  }
  drawImpCanvas($('mainImpCanvas'), effectiveSkin, settings.reducedMotion ? 0 : impAnimFrame);

  // Main panel effects & classes
  const mainPanel = $('mainPanel');
  const fxSig =
    activeFx.map((k) => k.toUpperCase()).join(' · ') +
    (me.shield ? ' · SHIELD' : '') +
    (me.reflect ? ' · REFLECT' : '') +
    (me.second ? ' · 2ND CHANCE' : '') +
    (me.incoming ? ` · INCOMING +${me.incoming}` : '');
  const fxEl = $('mainFx');
  if (fxEl.textContent !== fxSig) {
    fxEl.textContent = fxSig;
    if (!settings.reducedMotion && !settings.disableFlashes) {
      mainPanel.classList.remove('fx');
      void mainPanel.offsetWidth;
      mainPanel.classList.add('fx');
    }
  }
  mainPanel.classList.toggle('shielded', Boolean(me.shield));
  mainPanel.classList.toggle('reflected', Boolean(me.reflect));
  mainPanel.classList.toggle('danger', Boolean(me.board && me.board.grid.slice(0, 5).some((r) => r.some(Boolean))));

  // Render Main Board (Babylon 3D or Lightweight 2D Canvas)
  const wrap = $('mainCanvasWrap');
  const want3D = settings.quality === '3d' || settings.quality === '3d-low';
  wrap.classList.toggle('mode-2d', !want3D);

  if (want3D && me.board) {
    if (!activeRenderer && !rendererAttempted) {
      rendererAttempted = true;
      const glCanvas = document.createElement('canvas');
      glCanvas.id = 'mainBoardCanvas';
      glCanvas.width = 560;
      glCanvas.height = 740;
      wrap.replaceChildren(glCanvas);
      applyArenaBackdrop(d.stage);
      backdrop.setStaticMode(true);
      createRenderer(glCanvas, {
        stage: d.stage,
        skin: effectiveSkin,
        quality: settings.quality,
        reducedMotion: settings.reducedMotion,
        disableFlashes: settings.disableFlashes,
        show3DImp: settings.show3DImp,
        rimTheme: me.loadout?.rim || 'titanium-standard',
        trailTheme: me.loadout?.trail || 'cyan-spark',
        onFallback: (msg) => {
          settings.quality = '2d';
          $('quality').value = '2d';
          $('status').textContent = msg;
          disposeRenderer();
          if (latestRoom) render(latestRoom);
        },
      })
        .then((r) => {
          activeRenderer = r;
          activeRendererCanvas = glCanvas;
          lastSyncedStage = d.stage;
          if (latestRoom) {
            const cur = latestRoom.players.find((p) => p.id === session?.id);
            if (cur?.board) {
              activeRenderer.setImpSkin(debugSkinOverride || cur.skin);
              activeRenderer.draw(cur.board, cur.effects, {
                shield: cur.shield,
                reflect: cur.reflect,
                energy: cur.energy,
                incoming: cur.incoming,
              });
            }
          }
        })
        .catch(() => {
          settings.quality = '2d';
          $('quality').value = '2d';
          $('quality').title = 'WebGL 3D unavailable; Canvas 2D fallback active';
          rendererAttempted = false;
          if (latestRoom) render(latestRoom);
        });
    } else if (activeRenderer) {
      if (d.stage !== lastSyncedStage) {
        lastSyncedStage = d.stage;
        activeRenderer.setStage(d.stage);
        applyArenaBackdrop(d.stage);
      }
      activeRenderer.setImpSkin(effectiveSkin);
      activeRenderer.setOptions({
        rimTheme: me.loadout?.rim || 'titanium-standard',
        trailTheme: me.loadout?.trail || 'cyan-spark',
        show3DImp: settings.show3DImp,
      });
      activeRenderer.draw(me.board, me.effects, {
        shield: me.shield,
        reflect: me.reflect,
        energy: me.energy,
        incoming: me.incoming,
      });
    }
  } else {
    applyArenaBackdrop(d.stage);
    if (activeRenderer) {
      disposeRenderer();
      rendererAttempted = false;
    }
    let c2d = $('mainBoardCanvas');
    if (!c2d || c2d === activeRendererCanvas) {
      c2d = document.createElement('canvas');
      c2d.id = 'mainBoardCanvas';
      c2d.width = 240;
      c2d.height = 480;
      wrap.replaceChildren(c2d);
    }
    draw2DBoard(c2d, me.board, me.effects, me.incoming, true);
  }

  // Render Opponents (up to 5 thumbnails)
  const oppGrid = $('opponentsGrid');
  const others = d.players.filter((p) => p.id !== me.id);
  $('oppToggleBtn').textContent = `Opponents (${others.length}) ${opponentsCollapsed ? '▾' : '▴'}`;
  oppGrid.classList.toggle('collapsed', opponentsCollapsed);

  for (const el of [...oppGrid.children]) {
    if (!others.some((p) => 'opp-' + p.id === el.id)) el.remove();
  }
  const curTarget = $('target').value;
  for (const p of others) {
    let card = document.getElementById('opp-' + p.id);
    if (!card) {
      card = document.createElement('article');
      card.id = 'opp-' + p.id;
      card.className = 'panel opp-panel';
      card.innerHTML = `<div class="panel-header"><img alt=""><span class="opp-name"></span></div><canvas width="120" height="240"></canvas><div class="effect"></div>`;
      card.onclick = () => {
        const sel = $('target');
        if ([...sel.options].some((o) => o.value === p.id)) {
          sel.value = p.id;
          audio.playSelect();
          document.querySelectorAll('.opp-panel').forEach((x) => x.classList.toggle('selected-target', x === card));
        }
      };
      oppGrid.append(card);
    }
    const img = card.querySelector('img');
    const nameEl = card.querySelector('.opp-name');
    const c = card.querySelector('canvas');
    const fx = card.querySelector('.effect');

    const pFx = Object.entries(p.effects || {}).filter(([, exp]) => exp > now).map(([k]) => k);
    const pSpec = getSkinSpec(p.skin);
    if (!img.src.endsWith(pSpec.standing) && !img.src.endsWith(pSpec.standingPng)) {
      img.onerror = () => {
        if (!img.dataset.fb) {
          img.dataset.fb = '1';
          img.src = pSpec.standingPng;
        }
      };
      img.src = pSpec.standing;
      img.alt = `IMP ${pSpec.label}`;
    }

    const crew = d.mode.startsWith('team') ? ` C${p.team + 1}` : '';
    const statusTag = p.disconnected ? ' [DC]' : p.board && !p.board.alive ? ' OUT' : '';
    nameEl.textContent = `${p.name}${crew} · ${p.board ? p.board.score : 0}${statusTag}`;
    fx.textContent = pFx.join(' · ') + (p.shield ? ' · SHIELD' : '') + (p.incoming ? ` · +${p.incoming}` : '');
    card.classList.toggle('shielded', Boolean(p.shield));
    card.classList.toggle('danger', Boolean(p.board && p.board.grid.slice(0, 5).some((r) => r.some(Boolean))));
    card.classList.toggle('selected-target', p.id === curTarget);
    draw2DBoard(c, p.board, p.effects, p.incoming, false);
  }

  renderArsenal(d, me);

  // Results Card
  const resWrap = $('resultsWrap');
  if (d.phase === 'ended' && d.results) {
    resWrap.hidden = false;
    const myRes = d.results.find((x) => x.id === session.id);
    const matchKey = d.code + ':' + d.match;
    if (!recordedMatches.has(matchKey)) {
      recordedMatches.add(matchKey);
    }
    const prof = d.profile || authState.profile || { xp: 0, level: 1, wins: 0, rating: 1000 };
    const deltaStr =
      typeof myRes?.ratingDelta === 'number'
        ? ` · RANKED ELO ${myRes.rating} (${myRes.ratingDelta >= 0 ? '+' : ''}${myRes.ratingDelta})`
        : '';
    $('results').textContent = `${myRes?.won ? 'VICTORY' : 'MATCH COMPLETE'} · +${myRes?.xp || 0} XP · LEVEL ${prof.level} · ${prof.wins} WINS${deltaStr}`;
    const tbody = $('resultsBody');
    tbody.replaceChildren();
    const sorted = [...d.results].sort((a, b) => Number(b.won) - Number(a.won) || b.score - a.score);
    for (const [idx, row] of sorted.entries()) {
      const rowSkin = row.skin || d.players?.find((p) => p.id === row.id)?.skin || 'obsidian';
      const rowSpec = getSkinSpec(rowSkin);
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>#${idx + 1}</td><td><span class="result-imp-cell"><img src="${rowSpec.standing}" alt="IMP ${escapeHtml(rowSpec.label)}"><span>${escapeHtml(row.name)}</span></span></td><td>${d.mode.startsWith('team') ? 'Crew ' + (row.team + 1) : 'FFA'}</td><td>${row.score}</td><td>${row.lines}</td><td>+${row.xp} XP</td><td>${row.won ? 'WIN' : '—'}</td>`;
      tbody.append(tr);
    }
  } else {
    resWrap.hidden = true;
  }
}

// Modals: Account, Vault, Leaderboard, Settings
function openModal(id) {
  audio.unlock();
  audio.playSelect();
  $(id).hidden = false;
}
function closeModal(id) {
  $(id).hidden = true;
}

async function openVault() {
  openModal('vaultModal');
  await refreshProfile();
  const grid = $('vaultGrid');
  grid.replaceChildren();
  const prof = authState.profile || { level: 1, wins: 0, matches: 0, loadout: {} };
  const unlockedSet = new Set(authState.unlocked);
  const vSpec = getSkinSpec(skin);
  const vImg = $('vaultImpImg');
  if (vImg) {
    vImg.onerror = () => {
      if (!vImg.dataset.fb) {
        vImg.dataset.fb = '1';
        vImg.src = vSpec.standingPng;
      }
    };
    vImg.src = vSpec.standing;
    vImg.alt = `IMP ${vSpec.label}`;
  }
  const vTitle = $('vaultImpTitle');
  if (vTitle) vTitle.textContent = `IMP // ${vSpec.label} · ${prof.loadout?.title || 'FORGE INITIATE'}`;
  for (const item of COSMETIC_VAULT) {
    const unlocked = unlockedSet.has(item.id);
    const equipped = prof.loadout?.[item.slot] === item.id;
    const card = document.createElement('div');
    card.className = `vault-item ${unlocked ? 'unlocked' : ''} ${equipped ? 'equipped' : ''}`;
    const reqText = Object.entries(item.req).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(' · ');
    card.innerHTML = `<div style="font-size:10px;color:#00d9ff;letter-spacing:1.4px;text-transform:uppercase">${item.slot}</div><strong>${escapeHtml(item.name)}</strong><div style="font-size:12px;color:#8fa5ba">${escapeHtml(item.desc)}</div><div style="font-size:11px;color:${unlocked ? '#27d88a' : '#eab846'}">${unlocked ? 'UNLOCKED' : 'Requires: ' + reqText}</div>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = equipped ? 'Equipped' : unlocked ? 'Equip' : 'Locked';
    btn.disabled = !unlocked || equipped;
    btn.onclick = async () => {
      if (useLocalEngine) {
        const d = localEngine.equipVault({ [item.slot]: item.id });
        authState.profile = d.profile;
        audio.playSelect();
        openVault();
        return;
      }
      const r = await fetch('/api/vault/equip', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ profileKey: authState.profileKey, [item.slot]: item.id }),
      });
      if (r.ok) {
        const d = await r.json();
        authState.profile = d.profile;
        audio.playSelect();
        openVault();
      }
    };
    card.append(btn);
    grid.append(card);
  }
}

async function openLeaderboard() {
  openModal('leaderboardModal');
  const tbody = $('leaderboardBody');
  tbody.innerHTML = '<tr><td colspan="6">Loading standings...</td></tr>';
  try {
    const r = await fetch('/api/leaderboard');
    const d = await r.json();
    tbody.replaceChildren();
    if (!d.leaderboard?.length) {
      tbody.innerHTML = '<tr><td colspan="6">No ranked matches recorded yet. Queue Classic Ranked 1v1 to claim #1!</td></tr>';
      return;
    }
    for (const row of d.leaderboard) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>#${row.rank}</td><td><strong>${escapeHtml(row.displayName)}</strong><br><small style="color:#7b8a9c">${escapeHtml(row.title)}</small></td><td>${row.rating}</td><td>${escapeHtml(row.tier)}</td><td>${row.wins}/${row.matches}</td><td>LVL ${row.level}</td>`;
      tbody.append(tr);
    }
  } catch {
    tbody.innerHTML = '<tr><td colspan="6">Could not load leaderboard.</td></tr>';
  }
}

function renderSettingsModal() {
  const ap = audio.getPrefs();
  $('optMute').checked = ap.muted;
  $('optMaster').value = Math.round(ap.master * 100);
  $('optSfx').value = Math.round(ap.sfx * 100);
  $('optMusic').value = Math.round(ap.music * 100);
  if ($('optTrack')) $('optTrack').value = ap.track || 'playlist';
  $('optReduced').checked = settings.reducedMotion;
  $('optNoFlash').checked = settings.disableFlashes;
  $('optColorblind').checked = settings.colorblind;
  $('optTouch').checked = settings.touchGestures;
  if ($('optRumble')) $('optRumble').checked = settings.rumble;
  $('opt3DImp').checked = settings.show3DImp;
  $('optExpAtlas').checked = settings.experimentalAtlas;

  const kb = $('keybindsList');
  kb.replaceChildren();
  for (const [actKey, label] of [
    ['left', 'Move Left'],
    ['right', 'Move Right'],
    ['rotate', 'Rotate CW'],
    ['rotate_ccw', 'Rotate CCW'],
    ['down', 'Soft Drop'],
    ['drop', 'Hard Drop'],
    ['hold', 'Hold Piece'],
  ]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const shown = settings.keys[actKey] === ' ' ? 'SPACE' : settings.keys[actKey];
    btn.textContent = `${label}: ${rebindingAction === actKey ? 'Press key...' : shown}`;
    btn.onclick = () => {
      rebindingAction = actKey;
      renderSettingsModal();
    };
    kb.append(btn);
  }
  updateGamepadUI();
}

async function toggleRankedQueue() {
  audio.unlock();
  audio.playSelect();
  const btn = $('rankedBtn');
  if (rankedPolling) {
    clearInterval(rankedPolling);
    rankedPolling = null;
    await fetch('/api/ranked/queue', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ action: 'leave', profileKey: authState.profileKey }),
    });
    btn.textContent = 'Classic Ranked 1v1 Queue';
    $('status').textContent = 'Left Classic Ranked queue.';
    return;
  }

  const poll = async (action) => {
    const r = await fetch('/api/ranked/queue', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        action,
        profileKey: authState.profileKey,
        name: $('name').value || authState.username || 'IMP',
        skin,
      }),
    });
    const d = await r.json();
    if (d.matched) {
      clearInterval(rankedPolling);
      rankedPolling = null;
      btn.textContent = 'Classic Ranked 1v1 Queue';
      session = { code: d.code, token: d.token, id: d.id };
      sessionStorage.setItem('bw-session', JSON.stringify(session));
      lastEventId = 0;
      $('lobby').hidden = true;
      $('roomSection').hidden = false;
      connectSSE();
      if (d.state) render(d.state);
      return true;
    }
    $('status').textContent = `CLASSIC RANKED QUEUE · Searching (${d.queueSize} in queue · Rating ${d.rating || 1000})...`;
    return false;
  };

  btn.textContent = 'Cancel Ranked Queue';
  const immediate = await poll('join');
  if (!immediate) {
    rankedPolling = setInterval(() => {
      poll('status').catch(() => {});
    }, 1000);
  }
}

// Wire up all DOM buttons & inputs
function wireEvents() {
  const rawBotDiff = localStorage.getItem('bw-bot-diff') || 'medium';
  const savedBotDiff = ['easy', 'medium', 'hard'].includes(rawBotDiff) ? rawBotDiff : 'medium';
  if ($('botDifficulty')) {
    $('botDifficulty').value = savedBotDiff;
    $('botDifficulty').onchange = (e) => {
      localStorage.setItem('bw-bot-diff', e.target.value);
      if ($('lobbyBotDifficulty')) $('lobbyBotDifficulty').value = e.target.value;
    };
  }
  if ($('lobbyBotDifficulty')) {
    $('lobbyBotDifficulty').value = savedBotDiff;
    $('lobbyBotDifficulty').onchange = (e) => {
      localStorage.setItem('bw-bot-diff', e.target.value);
      if ($('botDifficulty')) $('botDifficulty').value = e.target.value;
    };
  }

  $('create').onclick = () => enter('create');
  if ($('soloMarathonBtn')) {
    $('soloMarathonBtn').onclick = () => enter('create', { mode: 'solo', autoStart: true });
  }
  $('soloBtn').onclick = () => enter('create', { mode: 'duel', bots: 1, botDifficulty: $('botDifficulty')?.value || 'medium' });
  $('join').onclick = () => enter('join');
  $('rankedBtn').onclick = toggleRankedQueue;
  $('start').onclick = () => { audio.playSelect(); act('start'); };
  $('rematch').onclick = () => { audio.playSelect(); act('rematch'); };
  $('switchTeamBtn').onclick = () => { audio.playSelect(); act('team'); };
  $('addBotBtn').onclick = () => { audio.playSelect(); act('add_bot', { botDifficulty: $('lobbyBotDifficulty')?.value || 'medium' }); };
  $('removeBotBtn').onclick = () => { audio.playSelect(); act('remove_bot'); };
  $('leave').onclick = async () => {
    try { await api('leave'); } catch {}
    if (sse) { sse.close(); sse = null; }
    disposeRenderer();
    rendererAttempted = false;
    lastSyncedStage = null;
    session = null;
    latestRoom = null;
    sessionStorage.removeItem('bw-session');
    audio.setMatchAmbience(false);
    applyArenaBackdrop(null);
    $('roomSection').hidden = true;
    $('controls').hidden = true;
    $('lobby').hidden = false;
    $('status').textContent = 'Returned to lobby.';
  };
  $('oppToggleBtn').onclick = () => {
    opponentsCollapsed = !opponentsCollapsed;
    if (latestRoom) render(latestRoom);
  };

  // Topbar Modals
  $('openVaultBtn').onclick = openVault;
  $('openLeaderboardBtn').onclick = openLeaderboard;
  $('openSettingsBtn').onclick = () => { openModal('settingsModal'); renderSettingsModal(); };
  $('openAccountBtn').onclick = () => openModal('accountModal');
  const syncTrackBtn = () => {
    const btn = $('quickTrackBtn');
    if (!btn) return;
    const cur = audio.getCurrentTrack();
    btn.textContent = cur.id === 'off' ? '♫ Music: OFF' : `♫ ${cur.label} ⏭`;
  };
  audio.onTrackChange(syncTrackBtn);
  syncTrackBtn();
  if ($('quickTrackBtn')) {
    $('quickTrackBtn').onclick = () => {
      audio.nextTrack();
      syncTrackBtn();
    };
  }
  $('quickMuteBtn').onclick = () => {
    audio.unlock();
    const next = !audio.getPrefs().muted;
    audio.setPrefs({ muted: next });
    $('quickMuteBtn').textContent = next ? 'Audio: OFF' : 'Audio: ON';
    syncTrackBtn();
  };
  $('quickMuteBtn').textContent = audio.getPrefs().muted ? 'Audio: OFF' : 'Audio: ON';

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.onclick = () => closeModal(btn.dataset.closeModal);
  });

  // Settings listeners
  $('optMute').onchange = (e) => {
    audio.setPrefs({ muted: e.target.checked });
    $('quickMuteBtn').textContent = e.target.checked ? 'Audio: OFF' : 'Audio: ON';
  };
  $('optMaster').oninput = (e) => audio.setPrefs({ master: Number(e.target.value) / 100 });
  $('optSfx').oninput = (e) => audio.setPrefs({ sfx: Number(e.target.value) / 100 });
  $('optMusic').oninput = (e) => audio.setPrefs({ music: Number(e.target.value) / 100 });
  if ($('optTrack')) {
    $('optTrack').onchange = (e) => {
      audio.unlock();
      audio.setPrefs({ track: e.target.value });
    };
  }
  $('optReduced').onchange = (e) => { settings.reducedMotion = e.target.checked; saveSettings(); };
  $('optNoFlash').onchange = (e) => { settings.disableFlashes = e.target.checked; saveSettings(); };
  $('optColorblind').onchange = (e) => { settings.colorblind = e.target.checked; saveSettings(); if (latestRoom) render(latestRoom); };
  $('optTouch').onchange = (e) => { settings.touchGestures = e.target.checked; saveSettings(); };
  if ($('optRumble')) $('optRumble').onchange = (e) => { settings.rumble = e.target.checked; saveSettings(); };
  $('opt3DImp').onchange = (e) => { settings.show3DImp = e.target.checked; saveSettings(); };
  $('optExpAtlas').onchange = (e) => { settings.experimentalAtlas = e.target.checked; saveSettings(); };

  // Account Auth forms
  async function submitAuth(endpoint) {
    const username = $('authUser').value.trim();
    const password = $('authPass').value;
    const msg = $('authMsg');
    msg.textContent = 'Authenticating...';
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, profileKey: authState.profileKey }),
      });
      const d = await r.json();
      if (!r.ok) {
        msg.textContent = d.error || 'Authentication failed';
        return;
      }
      authState.authToken = d.authToken;
      authState.username = d.username;
      authState.profileKey = d.profileKey;
      authState.profile = d.profile;
      authState.unlocked = d.unlockedCosmetics || [];
      localStorage.setItem('bw-auth-token', d.authToken);
      localStorage.setItem('bw-username', d.username);
      localStorage.setItem('bw-profile-key', d.profileKey);
      $('name').value = d.username;
      updateAccountBadge();
      msg.textContent = `Signed in as ${d.username}.`;
      setTimeout(() => closeModal('accountModal'), 500);
    } catch {
      msg.textContent = 'Network error';
    }
  }
  $('loginSubmit').onclick = () => submitAuth('/api/auth/login');
  $('registerSubmit').onclick = () => submitAuth('/api/auth/register');
  $('logoutBtn').onclick = () => {
    authState.authToken = null;
    authState.username = null;
    localStorage.removeItem('bw-auth-token');
    localStorage.removeItem('bw-username');
    updateAccountBadge();
    $('authMsg').textContent = 'Signed out (Guest mode active).';
  };

  // Mobile Touch Controls
  const controls = $('controls');
  controls.replaceChildren();
  for (const [label, moveAct] of [
    ['◀', 'left'],
    ['▶', 'right'],
    ['↻ Rotate', 'rotate'],
    ['▼ Down', 'down'],
    ['⤓ Drop', 'drop'],
    ['Hold', 'hold'],
  ]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.move = moveAct;
    b.textContent = label;
    b.onclick = () => {
      audio.unlock();
      if (moveAct === 'drop') audio.playDrop();
      else audio.playMove();
      act('move', { action: moveAct });
    };
    controls.append(b);
  }

  // Optional Swipe/Tap Gestures on main board canvas
  let touchStart = null;
  $('mainCanvasWrap').addEventListener(
    'touchstart',
    (e) => {
      if (!settings.touchGestures || !session || latestRoom?.phase !== 'playing') return;
      const t = e.changedTouches[0];
      touchStart = { x: t.clientX, y: t.clientY, time: Date.now() };
    },
    { passive: true }
  );
  $('mainCanvasWrap').addEventListener(
    'touchend',
    (e) => {
      if (!touchStart || !settings.touchGestures || !session || latestRoom?.phase !== 'playing') return;
      const t = e.changedTouches[0];
      const dx = t.clientX - touchStart.x;
      const dy = t.clientY - touchStart.y;
      const dt = Date.now() - touchStart.time;
      touchStart = null;
      if (Math.abs(dx) < 16 && Math.abs(dy) < 16 && dt < 240) {
        audio.playMove();
        act('move', { action: 'rotate' });
      } else if (Math.abs(dx) > Math.abs(dy)) {
        audio.playMove();
        act('move', { action: dx > 0 ? 'right' : 'left' });
      } else if (dy > 45) {
        audio.playDrop();
        act('move', { action: 'drop' });
      } else if (dy < -45) {
        audio.playSelect();
        act('move', { action: 'hold' });
      }
    },
    { passive: true }
  );

  const matchEmotes = {
    hype: { state: 'perk', cat: 'clear', label: 'HYPE' },
    smoke: { state: 'perk', cat: 'attack', label: 'TAUNT' },
    flex: { state: 'victory', cat: 'victory', label: 'FLEX' },
    lock: { state: 'takeoff', cat: 'lobby', label: 'LOCK IN' },
  };
  let emoteCycleIdx = 0;
  const matchEmoteOrder = ['hype', 'smoke', 'flex', 'lock'];
  function triggerMatchEmote(kind = null) {
    const k = kind || matchEmoteOrder[emoteCycleIdx++ % matchEmoteOrder.length];
    const em = matchEmotes[k] || matchEmotes.hype;
    audio.unlock();
    audio.playSelect();
    hudMascot.setState(em.state);
    if (activeRenderer) activeRenderer.setImpState(em.state);
    impReactionUntil = Date.now() + 950;
    speakImp(em.cat);
    triggerImpBurst(getSkinSpec(skin).accent, 1.0);
    backdrop.triggerPulse(getSkinSpec(skin).accent, 0.5);
    if (!$('roomSection')?.hidden) appendFeed(`IMP EMOTE: ${em.label}`);
  }
  window.__BW_EMOTE__ = triggerMatchEmote;
  if ($('matchEmotes')) {
    $('matchEmotes').querySelectorAll('button[data-match-emote]').forEach((btn) => {
      btn.onclick = () => triggerMatchEmote(btn.dataset.matchEmote);
    });
  }

  // Keyboard Controls + Live Key Remapping + Perk/Target/Emote Hotkeys
  addEventListener('keydown', (e) => {
    if (rebindingAction) {
      e.preventDefault();
      settings.keys[rebindingAction] = e.key;
      rebindingAction = null;
      saveSettings();
      renderSettingsModal();
      return;
    }
    if (!session || latestRoom?.phase !== 'playing') return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    // Quick perk fire/claim (E), target cycle (Tab), and IMP emotes (1-4)
    if (e.key === 'e' || e.key === 'E') {
      e.preventDefault();
      const offerBtn = document.querySelector('#perks button[data-perk-op="choose"]:not(:disabled)');
      const perkBtn = document.querySelector('#perks button[data-perk-op="perk"]:not(:disabled)');
      const btn = offerBtn || perkBtn;
      if (btn) btn.click();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const t = $('target');
      if (t && t.options.length > 1) {
        t.selectedIndex = (t.selectedIndex + 1) % t.options.length;
        t.dispatchEvent(new Event('change'));
        audio.playSelect();
      }
      return;
    }
    if (['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault();
      triggerMatchEmote(matchEmoteOrder[Number(e.key) - 1]);
      return;
    }

    const match = Object.entries(settings.keys).find(([, keyVal]) => keyVal.toLowerCase() === e.key.toLowerCase());
    if (match) {
      e.preventDefault();
      const mv = match[0];
      if (mv === 'drop') {
        audio.playDrop();
        impDropStomp = 1.0;
      } else audio.playMove();
      act('move', { action: mv });
    }
  });
}

// Wireless Xbox / Standard Gamepad controller integration
function updateGamepadUI(st = gamepadCtrl?.getStatus()) {
  const badge = $('gamepadBadge');
  const statusEl = $('gamepadStatus');
  const legendEl = $('gamepadLegend');
  if (badge) {
    badge.hidden = !st?.connected;
    if (st?.connected) badge.textContent = `🎮 ${st.label.toUpperCase()}`;
  }
  if (statusEl) {
    statusEl.textContent = st?.connected
      ? `Connected: ${st.label} (${st.id})`
      : 'No controller detected — press any button on your Xbox controller to connect.';
    statusEl.style.color = st?.connected ? '#27d88a' : '#9cb3c9';
  }
  if (legendEl && !legendEl.childElementCount) {
    for (const item of XBOX_CONTROLS_LEGEND) {
      const chip = document.createElement('span');
      chip.className = 'pill-badge';
      chip.style.fontSize = '11px';
      chip.innerHTML = `<strong>${item.input}</strong> · ${item.action}`;
      legendEl.append(chip);
    }
  }
}

function triggerRumble(strong, duration, weak = strong * 0.45) {
  if (!settings.rumble || settings.reducedMotion) return;
  gamepadCtrl.rumble(strong, duration, weak);
}

const gamepadCtrl = createGamepadController({
  onConnectionChange: (st) => {
    updateGamepadUI(st);
    if (st.connected) {
      triggerRumble(0.25, 70, 0.15);
    }
  },
  onAction: (action) => {
    audio.unlock();
    if (action === 'start') {
      if (session && latestRoom?.phase === 'lobby' && !$('start').hidden && !$('start').disabled) {
        $('start').click();
      } else if (session && latestRoom?.phase === 'ended' && !$('rematch').hidden && !$('rematch').disabled) {
        $('rematch').click();
      }
      return;
    }
    if (!session || latestRoom?.phase !== 'playing') return;

    if (['left', 'right', 'rotate', 'rotate_ccw', 'down', 'drop', 'hold'].includes(action)) {
      if (action === 'drop') {
        audio.playDrop();
        impDropStomp = 1.0;
        triggerRumble(0.32, 55, 0.12);
      } else {
        audio.playMove();
      }
      act('move', { action });
      return;
    }

    if (action === 'cycleTarget') {
      const t = $('target');
      if (t && t.options.length > 1) {
        t.selectedIndex = (t.selectedIndex + 1) % t.options.length;
        t.dispatchEvent(new Event('change'));
        audio.playSelect();
      }
      return;
    }

    if (action === 'emote') {
      if (typeof window.__BW_EMOTE__ === 'function') window.__BW_EMOTE__();
      triggerRumble(0.22, 55, 0.12);
      return;
    }

    if (action === 'usePerk') {
      const offerBtn = document.querySelector('#perks button[data-perk-op="choose"]:not(:disabled)');
      const perkBtn = document.querySelector('#perks button[data-perk-op="perk"]:not(:disabled)');
      const btn = offerBtn || perkBtn;
      if (btn) {
        btn.click();
        triggerRumble(0.45, 90, 0.25);
      }
    }
  },
});

addEventListener('gamepadconnected', () => {
  gamepadCtrl.poll(performance.now());
  updateGamepadUI();
});
addEventListener('gamepaddisconnected', () => {
  gamepadCtrl.poll(performance.now());
  updateGamepadUI();
});

// Single frame-rate-independent HUD animation loop driven by ImpPresentation (zero double clocks)
let lastRafTs = performance.now();
function hudAnimLoop(now) {
  const dt = Math.min(100, now - lastRafTs);
  lastRafTs = now;
  gamepadCtrl.poll(now);
  if (!settings.reducedMotion) {
    hudMascot.update(dt);
  }
  const frameToDraw = settings.reducedMotion ? 0 : impAnimFrame;
  if (!$('lobby').hidden) {
    drawImpCanvas($('impShowcaseCanvas'), skin, frameToDraw);
  } else if (!$('roomSection').hidden) {
    const me = latestRoom?.players?.find((p) => p.id === session?.id);
    drawImpCanvas($('mainImpCanvas'), debugSkinOverride || me?.skin || skin, frameToDraw);
  }
  requestAnimationFrame(hudAnimLoop);
}
requestAnimationFrame(hudAnimLoop);

// Telemetry FPS badge updater
setInterval(() => {
  const badge = $('fpsBadge');
  if (badge) {
    if (activeRenderer) {
      const st = activeRenderer.getStats();
      badge.textContent = `3D ${st.quality.toUpperCase()} · ${st.fps} FPS (${st.frameTimeMs}ms)`;
    } else {
      badge.textContent = `2D CANVAS · ${measured2dFps} FPS`;
    }
  }
}, 400);

// Resilient fallback poll (supplements SSE so state stays synced even behind strict proxies)
setInterval(async () => {
  if (!session || pollingBusy) return;
  pollingBusy = true;
  try {
    render(await api('state'));
  } catch (e) {
    $('status').textContent = e.message;
  } finally {
    pollingBusy = false;
  }
}, 500);

// Debug/verification hook for automated browser regression testing
window.__BW_DEBUG__ = {
  getSession: () => session,
  getState: () => latestRoom,
  getRendererStats: () => (activeRenderer ? activeRenderer.getStats() : { mode: '2d', fps: measured2dFps }),
  getAudioStatus: () => audio.getStatus(),
  getGamepadStatus: () => gamepadCtrl.getStatus(),
  setStage: (s) => {
    applyArenaBackdrop(s);
    return activeRenderer ? activeRenderer.setStage(s) : Promise.resolve();
  },
  setSkin: (s) => {
    if (s === null) {
      debugSkinOverride = null;
      return true;
    }
    if (!SKINS.includes(s)) return false;
    debugSkinOverride = s;
    skin = s;
    localStorage.setItem('bw-skin', s);
    ensureRigAtlas(s);
    const spec = getSkinSpec(s);
    if ($('impShowcaseLabel')) $('impShowcaseLabel').textContent = `IMP // ${spec.label}`;
    document.querySelectorAll('#skins button').forEach((x) => x.classList.toggle('selected', x.dataset.skin === s));
    if (activeRenderer) activeRenderer.setImpSkin(s);
    drawImpCanvas($('impShowcaseCanvas'), s, settings.reducedMotion ? 0 : impAnimFrame);
    drawImpCanvas($('mainImpCanvas'), s, settings.reducedMotion ? 0 : impAnimFrame);
    return true;
  },
  getLoadedImpAssets: () => {
    const me = latestRoom?.players?.find((p) => p.id === session?.id);
    const activeSkin = debugSkinOverride || me?.skin || skin;
    const spec = getSkinSpec(activeSkin);
    return {
      assetVersion: ASSET_VER,
      activeSkin,
      standingUrl: spec.standing,
      rigAtlasUrl: spec.rigAtlas,
      rigLoaded: Boolean(rigAtlasCache[activeSkin]?.complete && rigAtlasCache[activeSkin]?.naturalWidth >= 3840),
      rendererImpRig: activeRenderer ? activeRenderer.getStats().impRig : null,
    };
  },
  setImpState: (st, id) => {
    hudMascot.setState(st, id);
    return activeRenderer ? activeRenderer.setImpState(st, id) : false;
  },
  disposeRenderer: () => disposeRenderer(),
};

// Bootstrap
initLobbyControls();
wireEvents();
applyBodyPrefs();
updateGamepadUI();
refreshProfile();

try {
  const saved = JSON.parse(sessionStorage.getItem('bw-session') || 'null');
  if (saved?.code && saved?.token) {
    session = saved;
    $('lobby').hidden = true;
    $('roomSection').hidden = false;
    api('rejoin')
      .then((d) => {
        connectSSE();
        render(d);
      })
      .catch(() => {
        session = null;
        sessionStorage.removeItem('bw-session');
        $('roomSection').hidden = true;
        $('lobby').hidden = false;
      });
  }
} catch {}
