// WISE² BLOCK WARZ — Live Animated Block Warz Arena Backdrop Engine
// Renders colossal drifting obsidian tetromino monoliths, perspective cyber-forged grid,
// sweeping volumetric esports spotlights, and stage-specific atmospheric particles at 60 FPS.

const TETROMINOES = [
  [[0, 0], [1, 0], [2, 0], [3, 0]], // I
  [[0, 0], [1, 0], [0, 1], [1, 1]], // O
  [[0, 0], [1, 0], [2, 0], [1, 1]], // T
  [[0, 0], [1, 0], [2, 0], [0, 1]], // J
  [[0, 0], [1, 0], [2, 0], [2, 1]], // L
  [[0, 0], [1, 0], [1, 1], [2, 1]], // S
  [[1, 0], [2, 0], [0, 1], [1, 1]], // Z
];

export const STAGE_THEMES = {
  lobby: {
    primary: '#00d9ff',
    secondary: '#eab846',
    glow: 'rgba(0, 217, 255, 0.22)',
    grid: 'rgba(0, 217, 255, 0.24)',
    particleMode: 'embers',
    tagline: 'OBSIDIAN // FORGED — Select your IMP unit and enter the Block Warz coliseum.',
  },
  forge: {
    primary: '#ff8734',
    secondary: '#00d9ff',
    glow: 'rgba(255, 135, 52, 0.26)',
    grid: 'rgba(255, 135, 52, 0.24)',
    particleMode: 'embers',
    tagline: 'Molten obsidian forging hall — surging reactor heat and plasma conduits.',
  },
  neon: {
    primary: '#00f0ff',
    secondary: '#ff2a78',
    glow: 'rgba(0, 240, 255, 0.28)',
    grid: 'rgba(255, 42, 120, 0.24)',
    particleMode: 'rain',
    tagline: 'Cyberpunk skyline rooftop — neon tetromino towers and hyper-grid rain.',
  },
  horizon: {
    primary: '#3b82f6',
    secondary: '#eab846',
    glow: 'rgba(59, 130, 246, 0.26)',
    grid: 'rgba(0, 217, 255, 0.22)',
    particleMode: 'stars',
    tagline: 'High-altitude orbital battle deck overlooking a blazing solar horizon.',
  },
  distorted: {
    primary: '#a855f7',
    secondary: '#f43f5e',
    glow: 'rgba(168, 85, 247, 0.28)',
    grid: 'rgba(244, 63, 94, 0.22)',
    particleMode: 'rift',
    tagline: 'Zero-gravity dimensional rift — fractured obsidian monoliths and plasma arcs.',
  },
  temple: {
    primary: '#27d88a',
    secondary: '#eab846',
    glow: 'rgba(39, 216, 138, 0.26)',
    grid: 'rgba(234, 184, 70, 0.22)',
    particleMode: 'embers',
    tagline: 'Ancient-futuristic obsidian citadel pulsing with emerald energy channels.',
  },
  championship: {
    primary: '#eab846',
    secondary: '#00d9ff',
    glow: 'rgba(234, 184, 70, 0.30)',
    grid: 'rgba(234, 184, 70, 0.26)',
    particleMode: 'beams',
    tagline: 'World Finals esports coliseum — forged gold spotlights and championship thunder.',
  },
};

export const SKIN_ACCENTS = {
  obsidian: { accent: '#00d9ff', secondary: '#eab846' },
  ivory: { accent: '#e8eef7', secondary: '#00d9ff' },
  crimson: { accent: '#ff2e4c', secondary: '#ff8734' },
  cobalt: { accent: '#3b82ff', secondary: '#00d9ff' },
  phantom: { accent: '#b366ff', secondary: '#00d9ff' },
  emerald: { accent: '#27e894', secondary: '#eab846' },
};

export function createBackdropEngine(canvas) {
  if (!canvas) {
    return { setStage() {}, setSkin() {}, setReducedMotion() {}, triggerPulse() {}, dispose() {} };
  }
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  let dpr = 1;
  let stageKey = 'lobby';
  let skinKey = 'obsidian';
  let reducedMotion = false;
  let staticMode = false;
  let pulse = 0;
  let pulseColor = '#00d9ff';
  let rafId = null;
  let t = 0;
  let lastTs = performance.now();

  const blocks = [];
  const particles = [];

  function seedEntities() {
    blocks.length = 0;
    particles.length = 0;
    const blockCount = 15;
    for (let i = 0; i < blockCount; i++) {
      // Favor outer left/right wings so the center stays clean and readable
      const wing = i % 2 === 0 ? Math.random() * 0.34 : 0.66 + Math.random() * 0.34;
      const xFrac = i % 5 === 0 ? 0.3 + Math.random() * 0.4 : wing;
      blocks.push({
        shape: TETROMINOES[i % TETROMINOES.length],
        x: xFrac,
        y: Math.random(),
        cell: 18 + Math.random() * 26,
        speed: 0.012 + Math.random() * 0.024,
        rot: Math.floor(Math.random() * 4) * (Math.PI / 2),
        rotSpeed: (Math.random() - 0.5) * 0.14,
        alpha: 0.14 + Math.random() * 0.22,
        useSecondary: i % 3 === 0,
        phase: Math.random() * Math.PI * 2,
      });
    }
    for (let i = 0; i < 42; i++) {
      particles.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.015,
        vy: -(0.02 + Math.random() * 0.055),
        size: 1.5 + Math.random() * 2.8,
        alpha: 0.25 + Math.random() * 0.55,
        useSecondary: i % 2 === 0,
      });
    }
  }

  function resize() {
    dpr = 1;
    w = Math.max(320, window.innerWidth);
    h = Math.max(320, window.innerHeight);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawSpotlights(theme, skinAccent) {
    const sweep1 = Math.sin(t * 0.42) * 0.18;
    const sweep2 = Math.cos(t * 0.36) * 0.18;

    const beams = [
      { ox: w * 0.08, oy: -40, tx: w * (0.36 + sweep1), ty: h * 0.95, color: theme.primary, a: 0.14 + pulse * 0.12 },
      { ox: w * 0.92, oy: -40, tx: w * (0.64 + sweep2), ty: h * 0.95, color: skinAccent.accent, a: 0.13 + pulse * 0.12 },
      { ox: w * 0.5, oy: -60, tx: w * (0.5 + sweep1 * 0.5), ty: h * 0.85, color: theme.secondary, a: 0.08 + pulse * 0.09 },
    ];

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of beams) {
      const grad = ctx.createLinearGradient(b.ox, b.oy, b.tx, b.ty);
      grad.addColorStop(0, b.color);
      grad.addColorStop(0.65, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = b.a;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(b.ox - 28, b.oy);
      ctx.lineTo(b.ox + 28, b.oy);
      ctx.lineTo(b.tx + w * 0.14, b.ty);
      ctx.lineTo(b.tx - w * 0.14, b.ty);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPerspectiveGrid(theme) {
    const horizonY = h * 0.68;
    const vanishX = w * 0.5;
    ctx.save();
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;

    // Horizontal receding lines (animated scrolling toward viewer)
    const rows = 9;
    const scroll = (t * 0.35) % 1;
    for (let i = 0; i < rows; i++) {
      const f = (i + scroll) / rows;
      const y = horizonY + Math.pow(f, 2.15) * (h - horizonY + 30);
      ctx.globalAlpha = Math.min(0.45, f * 0.45) * (1 + pulse * 0.5);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Radial perspective rays
    const cols = 14;
    for (let i = -cols; i <= cols; i++) {
      const bottomX = vanishX + (i / cols) * w * 1.35;
      ctx.globalAlpha = 0.22 * (1 + pulse * 0.4);
      ctx.beginPath();
      ctx.moveTo(vanishX, horizonY);
      ctx.lineTo(bottomX, h + 10);
      ctx.stroke();
    }

    // Glowing horizon seam
    const hGrad = ctx.createLinearGradient(0, horizonY, w, horizonY);
    hGrad.addColorStop(0, 'rgba(0,0,0,0)');
    hGrad.addColorStop(0.25, theme.primary);
    hGrad.addColorStop(0.5, theme.secondary);
    hGrad.addColorStop(0.75, theme.primary);
    hGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.28 + pulse * 0.2;
    ctx.strokeStyle = hGrad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();
    ctx.restore();
  }

  function drawMonoliths(theme, skinAccent, dtSec) {
    ctx.save();
    for (const b of blocks) {
      if (!reducedMotion) {
        b.y += b.speed * dtSec;
        b.rot += b.rotSpeed * dtSec;
        if (b.y > 1.18) {
          b.y = -0.18;
          const wing = Math.random() < 0.5 ? Math.random() * 0.33 : 0.67 + Math.random() * 0.33;
          b.x = Math.random() < 0.2 ? 0.34 + Math.random() * 0.32 : wing;
        }
      }
      const px = b.x * w;
      const py = b.y * h;
      const strokeCol = b.useSecondary ? theme.secondary : (b.phase > 3.1 ? skinAccent.accent : theme.primary);
      const shimmer = 0.85 + 0.15 * Math.sin(t * 2.1 + b.phase);

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(b.rot);
      const c = b.cell;

      for (const [cx, cy] of b.shape) {
        const bx = (cx - 1.5) * c;
        const by = (cy - 1) * c;

        // Obsidian forged core
        ctx.globalAlpha = b.alpha * 0.9 * shimmer;
        ctx.fillStyle = 'rgba(8, 12, 20, 0.88)';
        ctx.fillRect(bx + 1.5, by + 1.5, c - 3, c - 3);

        // Inner bevel specular highlight
        ctx.globalAlpha = b.alpha * 0.55 * shimmer;
        ctx.fillStyle = strokeCol;
        ctx.fillRect(bx + 3, by + 3, c - 6, 3);

        // Glowing neon-forged perimeter rim
        ctx.globalAlpha = (b.alpha + 0.14 + pulse * 0.18) * shimmer;
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(bx + 1.5, by + 1.5, c - 3, c - 3);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawParticles(theme, skinAccent, dtSec) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      if (!reducedMotion) {
        if (theme.particleMode === 'rain') {
          p.y += Math.abs(p.vy) * 4.5 * dtSec;
          if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
        } else if (theme.particleMode === 'stars') {
          p.x += 0.006 * dtSec;
          if (p.x > 1.02) p.x = -0.02;
        } else {
          p.x += p.vx * dtSec;
          p.y += p.vy * dtSec;
          if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
          if (p.x < -0.05) p.x = 1.05;
          if (p.x > 1.05) p.x = -0.05;
        }
      }
      const col = p.useSecondary ? theme.secondary : skinAccent.accent;
      ctx.fillStyle = col;
      ctx.strokeStyle = col;
      ctx.globalAlpha = p.alpha * (0.75 + pulse * 0.4);
      const px = p.x * w;
      const py = p.y * h;
      if (theme.particleMode === 'rain') {
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py + p.size * 7);
        ctx.stroke();
      } else {
        ctx.fillRect(px, py, p.size, p.size);
      }
    }
    ctx.restore();
  }

  function renderFrame(now) {
    const paused = reducedMotion || staticMode;
    const elapsedMs = now - lastTs;
    if (!paused && elapsedMs < 40) {
      rafId = requestAnimationFrame(renderFrame);
      return;
    }
    const dtSec = Math.min(0.08, Math.max(0.001, elapsedMs / 1000));
    lastTs = now;
    if (!paused) t += dtSec;
    if (pulse > 0) pulse = Math.max(0, pulse - dtSec * 2.2);

    const theme = STAGE_THEMES[stageKey] || STAGE_THEMES.lobby;
    const skinAccent = SKIN_ACCENTS[skinKey] || SKIN_ACCENTS.obsidian;

    ctx.clearRect(0, 0, w, h);

    // Subtle atmospheric radial aura behind everything
    const aura = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    aura.addColorStop(0, theme.glow);
    aura.addColorStop(0.55, 'rgba(5, 8, 14, 0.08)');
    aura.addColorStop(1, 'rgba(4, 6, 11, 0.45)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    drawSpotlights(theme, skinAccent);
    drawPerspectiveGrid(theme);
    drawMonoliths(theme, skinAccent, dtSec);
    drawParticles(theme, skinAccent, dtSec);

    if (pulse > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = pulse * 0.16;
      ctx.fillStyle = pulseColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (!reducedMotion && !staticMode) {
      rafId = requestAnimationFrame(renderFrame);
    } else {
      rafId = null;
    }
  }

  function start() {
    if (rafId || reducedMotion || staticMode) return;
    lastTs = performance.now();
    rafId = requestAnimationFrame(renderFrame);
  }

  resize();
  seedEntities();
  window.addEventListener('resize', resize);
  start();

  return {
    setStage(next) {
      stageKey = STAGE_THEMES[next] ? next : 'lobby';
      if (reducedMotion || staticMode) renderFrame(performance.now());
    },
    setSkin(next) {
      skinKey = SKIN_ACCENTS[next] ? next : 'obsidian';
      if (reducedMotion || staticMode) renderFrame(performance.now());
    },
    setStaticMode(flag) {
      const next = Boolean(flag);
      if (next === staticMode) return;
      staticMode = next;
      if (staticMode) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        renderFrame(performance.now());
      } else {
        start();
      }
    },
    setReducedMotion(flag) {
      reducedMotion = Boolean(flag);
      if (reducedMotion) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        renderFrame(performance.now());
      } else {
        start();
      }
    },
    triggerPulse(color = null, intensity = 0.75) {
      if (reducedMotion || staticMode) return;
      pulse = Math.min(1, Math.max(pulse, intensity));
      pulseColor = color || (STAGE_THEMES[stageKey]?.primary || '#00d9ff');
    },
    dispose() {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    },
  };
}
