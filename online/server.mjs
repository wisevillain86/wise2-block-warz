import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID } from 'node:crypto';
import { Board, W, H } from '../prototype/core.mjs';
import { profileStore } from './profile-store.mjs';
import { publicBoard } from './privacy.mjs';
import { award, COSMETIC_VAULT, unlockedCosmetics, rankTier } from './progression.mjs';
import { init, reward, choose, use, action, rescue, enemies, pushEvent, PERK_META } from './arsenal.mjs';
import { createAuthStore } from './auth.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.DATA_DIR || path.join(root, 'data');
const profileFile = process.env.PROFILE_FILE || path.join(dataDir, 'profiles.json');
const authFile = process.env.AUTH_FILE || path.join(dataDir, 'accounts.json');

const profiles = profileStore(profileFile);
const auth = createAuthStore(authFile);

const rooms = new Map();
const rankedQueue = []; // { id, profileKey, name, skin, rating, joinedAt, matchedRoom, session }
const sseClients = new Map(); // code -> Set<{ res, playerId }>
const ipHits = new Map(); // ip -> number[] timestamps

const SKINS = ['ivory', 'crimson', 'cobalt', 'phantom', 'emerald', 'obsidian'];
const STAGES = ['forge', 'neon', 'horizon', 'distorted', 'temple', 'championship'];
const LIMITS = { solo: 1, duel: 2, ffa: 6, team2: 4, team3: 6 };
const SOLO_GRAV_MS = [800, 700, 610, 525, 445, 375, 310, 255, 210, 175, 145, 120, 100, 85, 72];
function soloGravityMs(level = 1) {
  return SOLO_GRAV_MS[Math.min(SOLO_GRAV_MS.length - 1, Math.max(0, (level || 1) - 1))];
}
const RULES = ['classic', 'arsenal', 'mayhem'];
const MATCH_CAP_MS = 8 * 60 * 1000;
const DISCONNECT_GRACE_MS = 30 * 1000;
const DISCONNECT_IDLE_MS = 14 * 1000;
const RATE_LIMIT_WINDOW_MS = 10_000;
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 600);
const BOT_NAMES = ['IMP-UNIT-01', 'IMP-FORGE-02', 'IMP-COBALT-03', 'IMP-NOVA-04', 'IMP-VEX-05'];
const BOT_TIERS = {
  easy:   { label: 'EASY',   intervalMs: 860, maxRots: 1, noise: 4.5, perkChance: 0.35, lineWeight: 6,  holeWeight: 3,  heightWeight: 0.8, bumpWeight: 0.2 },
  medium: { label: 'MEDIUM', intervalMs: 440, maxRots: 2, noise: 1.2, perkChance: 0.72, lineWeight: 16, holeWeight: 8,  heightWeight: 1.7, bumpWeight: 0.7 },
  hard:   { label: 'HARD',   intervalMs: 195, maxRots: 4, noise: 0.0, perkChance: 1.0,  lineWeight: 32, holeWeight: 15, heightWeight: 2.6, bumpWeight: 1.5 },
};
function normBotDifficulty(val) {
  if (val === 'rookie') return 'easy';
  if (val === 'pro') return 'medium';
  if (val === 'veteran' || val === 'boss') return 'hard';
  return Object.hasOwn(BOT_TIERS, val) ? val : 'medium';
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const CORS_ORIGINS = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function clientIp(req) {
  if (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']) {
    return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'local';
}

function checkRateLimit(ip, limit = RATE_LIMIT_MAX) {
  const now = Date.now();
  let arr = ipHits.get(ip);
  if (!arr) {
    arr = [];
    ipHits.set(ip, arr);
  }
  while (arr.length && now - arr[0] > RATE_LIMIT_WINDOW_MS) arr.shift();
  if (arr.length >= limit) return false;
  arr.push(now);
  if (ipHits.size > 2000) {
    for (const [k, v] of ipHits) {
      if (!v.length || now - v[v.length - 1] > RATE_LIMIT_WINDOW_MS) ipHits.delete(k);
    }
  }
  return true;
}

function securityHeaders(req) {
  const h = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self' blob:;",
  };
  const origin = req.headers.origin;
  if (origin && CORS_ORIGINS.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Vary'] = 'Origin';
  }
  return h;
}

function send(req, res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...securityHeaders(req),
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

async function readJson(req, maxBytes = 8192) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > maxBytes) {
      const err = new Error('Too large');
      err.status = 413;
      throw err;
    }
  }
  return raw ? JSON.parse(raw) : {};
}

function resolveIdentity(req, body = {}) {
  const headerAuth = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : null;
  const authToken = body.authToken || headerAuth;
  if (authToken) {
    const verified = auth.verifyToken(authToken);
    if (verified) {
      return {
        authenticated: true,
        username: verified.username,
        profileKey: verified.profileKey,
      };
    }
  }
  const guestKey =
    typeof body.profileKey === 'string' && /^[a-f0-9]{48}$/.test(body.profileKey)
      ? body.profileKey
      : randomBytes(24).toString('hex');
  return { authenticated: false, username: null, profileKey: guestKey };
}

function getHost(r) {
  return r.players.find((q) => q.token && !q.isBot) || null;
}

function balanceTeams(r) {
  if (!r.mode.startsWith('team')) return;
  const half = LIMITS[r.mode] / 2;
  const t0 = r.players.filter((p) => p.team === 0);
  const t1 = r.players.filter((p) => p.team === 1);
  while (t0.length > half && t1.length < half) {
    const moved = t0.pop();
    moved.team = 1;
    t1.push(moved);
  }
  while (t1.length > half && t0.length < half) {
    const moved = t1.pop();
    moved.team = 0;
    t0.push(moved);
  }
}

function pickTeam(r) {
  const c0 = r.players.filter((q) => q.team === 0).length;
  const c1 = r.players.filter((q) => q.team === 1).length;
  return c0 <= c1 ? 0 : 1;
}

function state(r, viewerId) {
  const viewer = r.players.find((p) => p.id === viewerId);
  const profile = viewer ? profiles.get(viewer.profileKey) : null;
  const now = Date.now();
  const host = getHost(r);
  return {
    profile,
    unlockedCosmetics: profile ? unlockedCosmetics(profile) : [],
    code: r.code,
    match: r.match,
    matchId: r.matchId || null,
    mode: r.mode,
    rules: r.rules,
    stage: r.stage,
    ranked: Boolean(r.ranked),
    phase: r.phase,
    hostId: host ? host.id : null,
    startedAt: r.startedAt || null,
    elapsedMs: r.startedAt && r.phase === 'playing' ? now - r.startedAt : 0,
    capMs: MATCH_CAP_MS,
    winner: r.winner || null,
    results: r.results || null,
    events: r.events || [],
    players: r.players.map((p) => {
      const prof = p.isBot ? null : profiles.get(p.profileKey);
      const pendingRows = (p.pendingGarbage || []).reduce((acc, g) => acc + g.rows, 0);
      return {
        id: p.id,
        name: p.name,
        skin: p.skin,
        team: p.team,
        isBot: Boolean(p.isBot),
        botDifficulty: p.isBot ? normBotDifficulty(p.botDifficulty) : null,
        soloLevel: r.mode === 'solo' ? (p.soloLevel || 1) : null,
        soloNextLines: r.mode === 'solo' ? 10 - ((p.b?.lines || 0) % 10) : null,
        soloSpeedMs: r.mode === 'solo' ? soloGravityMs(p.soloLevel || 1) : null,
        authenticated: Boolean(p.authenticated),
        title: prof?.loadout?.title || (p.isBot ? `${BOT_TIERS[normBotDifficulty(p.botDifficulty)].label} BOT` : 'FORGE INITIATE'),
        loadout: prof?.loadout || { rim: 'titanium-standard', trail: 'cyan-spark', title: 'FORGE INITIATE' },
        rating: prof?.rating || 1000,
        tier: rankTier(prof?.rating || 1000),
        disconnected: Boolean(p.disconnectedAt),
        graceRemainingMs: p.disconnectedAt ? Math.max(0, DISCONNECT_GRACE_MS - (now - p.disconnectedAt)) : 0,
        board: publicBoard(p.b, p.id === viewerId, (p.effects.blackout || 0) > now),
        energy: p.energy,
        offer: p.id === viewerId ? p.offer : [],
        inventory: p.id === viewerId ? p.inventory : [],
        effects: p.effects,
        shield: p.shield,
        reflect: p.reflect,
        second: p.second,
        incoming: pendingRows,
      };
    }),
  };
}

function broadcastRoom(r) {
  const subs = sseClients.get(r.code);
  if (!subs || !subs.size) return;
  for (const sub of [...subs]) {
    try {
      sub.res.write(`data: ${JSON.stringify(state(r, sub.playerId))}\n\n`);
    } catch {
      subs.delete(sub);
    }
  }
}

function startMatch(r) {
  const seed = randomBytes(4).readUInt32LE();
  r.match++;
  r.matchId = randomUUID();
  r.startedAt = Date.now();
  r.events = [];
  r.eventSeq = 0;
  r.winner = null;
  r.results = null;
  for (const q of r.players) {
    init(q);
    q.b = new Board(seed);
    q.soloLevel = 1;
    q.last = 0;
    q.lastMotion = 0;
    q.lastTick = r.startedAt;
    q.disconnectedAt = null;
  }
  r.phase = 'playing';
  pushEvent(r, { type: 'match_start', stage: r.stage, mode: r.mode, rules: r.rules });
  broadcastRoom(r);
}

function finish(r, forcedTimeout = false) {
  if (r.phase !== 'playing') return;
  const alive = r.players.filter((p) => p.b && p.b.alive);
  const sides = new Set(alive.map((p) => (r.mode.startsWith('team') ? p.team : p.id)));

  if (r.mode === 'solo') {
    if (!forcedTimeout && alive.length > 0) return;
  } else if (!forcedTimeout && sides.size > 1) {
    return;
  }

  r.phase = 'ended';
  let winningTeam = null;
  let winningId = null;
  let isDraw = false;

  if (sides.size === 1 && alive.length > 0) {
    if (r.mode.startsWith('team')) winningTeam = alive[0].team;
    else winningId = alive[0].id;
  } else if (sides.size === 0) {
    isDraw = true;
  } else if (forcedTimeout) {
    // 8-minute cap tiebreaker per GAME_SPEC: most living teammates, then score, else draw
    if (r.mode.startsWith('team')) {
      const counts = [0, 1].map((t) => ({
        team: t,
        alive: alive.filter((p) => p.team === t).length,
        score: r.players.filter((p) => p.team === t).reduce((s, p) => s + (p.b?.score || 0), 0),
      }));
      counts.sort((a, b) => b.alive - a.alive || b.score - a.score);
      if (counts[0].alive === counts[1].alive && counts[0].score === counts[1].score) isDraw = true;
      else winningTeam = counts[0].team;
    } else {
      const sorted = [...alive].sort((a, b) => b.b.score - a.b.score);
      if (sorted.length >= 2 && sorted[0].b.score === sorted[1].b.score) isDraw = true;
      else if (sorted[0]) winningId = sorted[0].id;
      else isDraw = true;
    }
  }

  r.results = r.players.map((p) => {
    const won =
      !isDraw &&
      (r.mode.startsWith('team') ? p.team === winningTeam : p.id === winningId);
    const xp = p.isBot ? 0 : award(p.b, won);
    return {
      id: p.id,
      name: p.name,
      skin: p.skin,
      team: p.team,
      score: p.b.score,
      lines: p.b.lines || 0,
      alive: p.b.alive,
      won,
      xp,
    };
  });

  const matchAwardKey = r.code + ':' + r.match;
  for (const result of r.results) {
    const player = r.players.find((p) => p.id === result.id);
    if (!player || player.isBot) continue;
    profiles.setDisplayName(player.profileKey, player.name);
    profiles.award(player.profileKey, matchAwardKey, result.xp, result.won);
  }

  // Classic Ranked Elo updates (1v1 human matches only)
  if (r.ranked && r.players.length === 2 && r.players.every((p) => !p.isBot)) {
    const [pA, pB] = r.players;
    const ratA = profiles.get(pA.profileKey).rating;
    const ratB = profiles.get(pB.profileKey).rating;
    const resA = r.results.find((x) => x.id === pA.id);
    const resB = r.results.find((x) => x.id === pB.id);
    const scoreA = isDraw ? 0.5 : resA.won ? 1 : 0;
    const scoreB = isDraw ? 0.5 : resB.won ? 1 : 0;
    const updA = profiles.recordRanked(pA.profileKey, r.matchId || matchAwardKey, scoreA, ratB);
    const updB = profiles.recordRanked(pB.profileKey, r.matchId || matchAwardKey, scoreB, ratA);
    resA.rating = updA.rating;
    resA.ratingDelta = updA.lastDelta || 0;
    resB.rating = updB.rating;
    resB.ratingDelta = updB.lastDelta || 0;
  }

  r.winner = isDraw
    ? 'Draw'
    : r.mode.startsWith('team')
      ? 'Crew ' + (winningTeam + 1)
      : r.players.find((p) => p.id === winningId)?.name || 'Draw';

  pushEvent(r, { type: 'match_end', winner: r.winner, isDraw });
  broadcastRoom(r);
}

function flushGarbage(r, p, now) {
  if (!p.b || !p.b.alive || !p.pendingGarbage?.length) return;
  const ready = [];
  const still = [];
  for (const g of p.pendingGarbage) {
    if (g.deliverAt <= now) ready.push(g);
    else still.push(g);
  }
  p.pendingGarbage = still;
  if (!ready.length) return;
  const total = ready.reduce((s, g) => s + g.rows, 0);
  const wasAlive = p.b.alive;
  p.b.garbage(total);
  rescue(p, r);
  pushEvent(r, { type: 'garbage_land', toId: p.id, rows: total });
  if (wasAlive && !p.b.alive) {
    pushEvent(r, { type: 'eliminated', toId: p.id, fromId: ready[0].fromId });
  }
}

function sendLineAttack(r, attacker, rows, now) {
  // Own attack cancels incoming pending garbage first per GAME_SPEC
  let remaining = rows;
  while (remaining > 0 && attacker.pendingGarbage?.length) {
    const head = attacker.pendingGarbage[0];
    if (head.rows <= remaining) {
      remaining -= head.rows;
      attacker.pendingGarbage.shift();
    } else {
      head.rows -= remaining;
      remaining = 0;
    }
  }
  if (remaining <= 0) {
    pushEvent(r, { type: 'attack_cancel', fromId: attacker.id, rows });
    return;
  }
  const targets = enemies(r, attacker);
  if (!targets.length) return;
  const target = targets.sort((a, b) => b.b.score - a.b.score)[0];

  if (target.shield) {
    target.shield = false;
    pushEvent(r, { type: 'attack_shielded', fromId: attacker.id, toId: target.id, rows: remaining });
    return;
  }
  if (target.reflect) {
    target.reflect = false;
    attacker.pendingGarbage.push({ rows: remaining, fromId: target.id, deliverAt: now + 1500 });
    pushEvent(r, { type: 'attack_reflected', fromId: target.id, toId: attacker.id, rows: remaining });
    return;
  }
  target.pendingGarbage.push({ rows: remaining, fromId: attacker.id, deliverAt: now + 1500 });
  pushEvent(r, { type: 'attack_sent', fromId: attacker.id, toId: target.id, rows: remaining });
}

function move(r, p, a, now = Date.now()) {
  if (!p.b || !p.b.alive) return;
  const resolved = action(p, a, now);
  if (!resolved) return;
  const wasAlive = p.b.alive;
  const n = p.b.act(resolved);
  reward(r, p, n);
  rescue(p, r);
  if (wasAlive && !p.b.alive) {
    pushEvent(r, { type: 'eliminated', toId: p.id });
    return;
  }
  if (n > 0) {
    if (r.mode === 'solo') {
      const curLvl = p.soloLevel || 1;
      const basePts = [0, 100, 300, 500, 800][n] || 800;
      if (curLvl > 1) p.b.score += basePts * (curLvl - 1);
      const nextLvl = Math.floor(p.b.lines / 10) + 1;
      if (nextLvl > curLvl) {
        p.soloLevel = nextLvl;
        p.b.score += nextLvl * 250;
        if (nextLvl % 2 === 1) {
          r.stage = STAGES[Math.floor((nextLvl - 1) / 2) % STAGES.length];
        }
        pushEvent(r, {
          type: 'level_up',
          fromId: p.id,
          level: nextLvl,
          stage: r.stage,
          speedMs: soloGravityMs(nextLvl),
        });
      }
    }
    pushEvent(r, {
      type: 'line_clear',
      fromId: p.id,
      lines: n,
      rows: p.b.lastClearedRows || [],
      combo: p.b.combo || 1,
    });
    const baseAttack = [0, 0, 1, 2, 4][n] || 4;
    const comboBonus = Math.min(3, Math.floor((p.b.combo || 0) / 2));
    const totalAttack = baseAttack + (n >= 2 ? comboBonus : 0);
    if (totalAttack > 0) {
      sendLineAttack(r, p, totalAttack, now);
    }
  }
}

function rotateCellsCW(cells, times) {
  let c = cells.map(([x, y]) => [x, y]);
  for (let i = 0; i < (times % 4); i++) {
    c = c.map(([x, y]) => [-y, x]);
    const mx = Math.min(...c.map((p) => p[0]));
    const my = Math.min(...c.map((p) => p[1]));
    c = c.map(([x, y]) => [x - mx, y - my]);
  }
  return c;
}

// Multi-tier bot AI (Rookie / Pro / Veteran / Wise Boss)
function stepBot(r, bot, now) {
  if (!bot.b || !bot.b.alive) return;
  const tier = BOT_TIERS[normBotDifficulty(bot.botDifficulty)];

  // Auto-choose & use perks in Arsenal/Mayhem scaled by bot difficulty
  if (r.rules !== 'classic') {
    if (bot.offer.length) {
      choose(r, bot, bot.offer[0]);
    } else if (bot.inventory.length && (bot.cooldown || 0) <= now && Math.random() <= tier.perkChance) {
      const perk = bot.inventory[0];
      const foes = enemies(r, bot);
      const deadAlly = r.players.find((x) => x !== bot && x.team === bot.team && x.b && !x.b.alive);
      // Hard bots target the highest-scoring alive opponent
      const sortedFoes = normBotDifficulty(bot.botDifficulty) === 'hard'
        ? [...foes].sort((a, b) => (b.b?.score || 0) - (a.b?.score || 0))
        : foes;
      const targetId = perk === 'resurrect' ? deadAlly?.id : sortedFoes[0]?.id;
      use(r, bot, perk, targetId, now);
    }
  }

  // Evaluate rotation + column placement using tier heuristic
  if (!bot._plan || bot._planPiece !== bot.b.id) {
    let bestScore = -Infinity;
    let bestX = bot.b.x;
    let bestRot = 0;

    for (let rot = 0; rot < tier.maxRots; rot++) {
      const cells = rotateCellsCW(bot.b.cells, rot);
      for (let tx = 0; tx < W; tx++) {
        if (!bot.b.fits(tx, bot.b.y, cells)) continue;
        let ty = bot.b.y;
        while (bot.b.fits(tx, ty + 1, cells)) ty++;

        // Simulate landing to score clears, holes, height & bumpiness
        const sim = bot.b.grid.map((row) => row.slice());
        for (const [cx, cy] of cells) sim[ty + cy][tx + cx] = 1;

        let clears = 0;
        for (let ry = 0; ry < H; ry++) {
          if (sim[ry].every(Boolean)) clears++;
        }

        let holes = 0;
        let aggHeight = 0;
        const colH = [];
        for (let cx = 0; cx < W; cx++) {
          let seen = false;
          let h = 0;
          for (let ry = 0; ry < H; ry++) {
            if (sim[ry][cx]) {
              if (!seen) {
                seen = true;
                h = H - ry;
              }
            } else if (seen) {
              holes++;
            }
          }
          colH.push(h);
          aggHeight += h;
        }
        let bump = 0;
        for (let cx = 0; cx < W - 1; cx++) bump += Math.abs(colH[cx] - colH[cx + 1]);

        const clearBonus = clears >= 4 ? clears * tier.lineWeight * 1.6 : clears * tier.lineWeight;
        const heuristic =
          clearBonus -
          holes * tier.holeWeight -
          aggHeight * tier.heightWeight * 0.25 -
          bump * tier.bumpWeight +
          (Math.random() - 0.5) * tier.noise * 2;

        if (heuristic > bestScore) {
          bestScore = heuristic;
          bestX = tx;
          bestRot = rot;
        }
      }
    }
    bot._plan = { x: bestX, rotLeft: bestRot };
    bot._planPiece = bot.b.id;
  }

  if (bot._plan.rotLeft > 0) {
    bot._plan.rotLeft--;
    move(r, bot, 'rotate', now);
  } else if (bot.b.x < bot._plan.x) {
    move(r, bot, 'right', now);
  } else if (bot.b.x > bot._plan.x) {
    move(r, bot, 'left', now);
  } else {
    move(r, bot, 'drop', now);
    bot._plan = null;
  }
}

function gravityIntervalMs(r, now) {
  const mins = Math.floor(Math.max(0, now - (r.startedAt || now)) / 60000);
  return Math.max(150, 750 - mins * 90);
}

// Authoritative game loop (200ms cadence: handles gravity, overload, garbage telegraph, bots, disconnect grace, 8m cap)
setInterval(() => {
  const now = Date.now();
  // Prune stale ranked queue entries (>90s inactive)
  for (let i = rankedQueue.length - 1; i >= 0; i--) {
    if (now - rankedQueue[i].lastPoll > 90_000) rankedQueue.splice(i, 1);
  }

  for (const [code, r] of rooms) {
    if (now - r.last > 3_600_000) {
      rooms.delete(code);
      sseClients.delete(code);
      continue;
    }
    if (r.phase !== 'playing') continue;

    let changed = false;
    const gravMs = gravityIntervalMs(r, now);

    for (const p of r.players) {
      if (!p.b || !p.b.alive) continue;

      // Track disconnect grace for human players
      if (!p.isBot && p.lastSeen && now - p.lastSeen > DISCONNECT_IDLE_MS) {
        if (!p.disconnectedAt) {
          p.disconnectedAt = now;
          pushEvent(r, { type: 'player_disconnected', fromId: p.id, name: p.name });
          changed = true;
        } else if (now - p.disconnectedAt >= DISCONNECT_GRACE_MS) {
          p.b.alive = false;
          pushEvent(r, { type: 'eliminated', toId: p.id, reason: 'disconnect_timeout' });
          changed = true;
          continue;
        }
      }

      // Deliver matured telegraphed garbage
      const prevLen = p.pendingGarbage?.length || 0;
      flushGarbage(r, p, now);
      if ((p.pendingGarbage?.length || 0) !== prevLen) changed = true;

      // Progressive gravity (level-scaled in Solo Marathon, time-scaled in multiplayer; doubled under Overload)
      const baseGrav = r.mode === 'solo' ? soloGravityMs(p.soloLevel || 1) : gravMs;
      const effectiveGrav = (p.effects.overload || 0) > now ? Math.max(70, baseGrav / 2) : baseGrav;
      if (now - (p.lastTick || 0) >= effectiveGrav) {
        p.lastTick = now;
        move(r, p, 'down', now);
        changed = true;
      }

      // Bot step scaled by difficulty tier
      if (p.isBot) {
        const botInterval = BOT_TIERS[normBotDifficulty(p.botDifficulty)].intervalMs;
        if (now - (p.lastBotAct || 0) >= botInterval) {
          p.lastBotAct = now;
          stepBot(r, p, now);
          changed = true;
        }
      }
    }

    const timedOut = r.mode !== 'solo' && r.startedAt && now - r.startedAt >= MATCH_CAP_MS;
    finish(r, timedOut);
    if (changed) broadcastRoom(r);
  }
}, 80).unref();

function createPlayerObj({ name, skin, team, identity, isBot = false }) {
  const p = {
    id: randomBytes(8).toString('hex'),
    token: isBot ? null : randomBytes(24).toString('hex'),
    profileKey: isBot ? 'bot:' + randomBytes(8).toString('hex') : identity.profileKey,
    authenticated: !isBot && Boolean(identity.authenticated),
    name: String(name || identity.username || 'IMP').trim().slice(0, 20) || 'IMP',
    skin: SKINS.includes(skin) ? skin : 'ivory',
    team,
    isBot,
    b: null,
    last: 0,
    lastSeen: Date.now(),
    disconnectedAt: null,
  };
  init(p);
  if (!isBot) profiles.setDisplayName(p.profileKey, p.name);
  return p;
}

function tryMatchRankedQueue() {
  const waiting = rankedQueue.filter((e) => !e.matched);
  if (waiting.length < 2) return;
  waiting.sort((a, b) => a.rating - b.rating);
  const [a, b] = waiting;
  let code;
  do {
    code = randomBytes(3).toString('hex').toUpperCase();
  } while (rooms.has(code));
  const r = {
    code,
    mode: 'duel',
    rules: 'classic',
    stage: STAGES[Math.floor(Math.random() * STAGES.length)],
    ranked: true,
    players: [],
    match: 0,
    phase: 'lobby',
    last: Date.now(),
    events: [],
    eventSeq: 0,
  };
  const pA = createPlayerObj({
    name: a.name,
    skin: a.skin,
    team: 0,
    identity: { authenticated: a.authenticated, username: a.name, profileKey: a.profileKey },
  });
  const pB = createPlayerObj({
    name: b.name,
    skin: b.skin,
    team: 1,
    identity: { authenticated: b.authenticated, username: b.name, profileKey: b.profileKey },
  });
  r.players.push(pA, pB);
  rooms.set(code, r);
  startMatch(r);
  a.matched = { code, id: pA.id, token: pA.token, profileKey: pA.profileKey };
  b.matched = { code, id: pB.id, token: pB.token, profileKey: pB.profileKey };
}

const server = http.createServer(async (req, res) => {
  try {
    const ip = clientIp(req);
    const u = new URL(req.url, 'http://localhost');

    if (req.method === 'OPTIONS') {
      res.writeHead(204, securityHeaders(req));
      return res.end();
    }

    // Health check endpoint (compatible with Docker HEALTHCHECK & lifecycle tests)
    if (u.pathname === '/healthz') {
      return send(req, res, 200, {
        ok: true,
        version: '1.0.0-rc1',
        uptimeSec: Math.floor(process.uptime()),
        rooms: rooms.size,
        queuedRanked: rankedQueue.filter((e) => !e.matched).length,
      });
    }

    // Rate limit API endpoints
    if (u.pathname.startsWith('/api') && !checkRateLimit(ip)) {
      return send(req, res, 429, { error: 'Rate limit exceeded' }, { 'Retry-After': '2' });
    }

    // Real-time Server-Sent Events stream for active room
    if (u.pathname === '/events' && req.method === 'GET') {
      const code = String(u.searchParams.get('code') || '').toUpperCase();
      const token = u.searchParams.get('token') || '';
      const r = rooms.get(code);
      const p = r?.players.find((x) => x.token && x.token === token);
      if (!r || !p) return send(req, res, 403, { error: 'Invalid session' });
      p.lastSeen = Date.now();
      p.disconnectedAt = null;
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        ...securityHeaders(req),
      });
      res.write(`data: ${JSON.stringify(state(r, p.id))}\n\n`);
      let subs = sseClients.get(code);
      if (!subs) {
        subs = new Set();
        sseClients.set(code, subs);
      }
      const sub = { res, playerId: p.id };
      subs.add(sub);
      const keepAlive = setInterval(() => {
        p.lastSeen = Date.now();
        try { res.write(': ping\n\n'); } catch {}
      }, 8000);
      req.on('close', () => {
        clearInterval(keepAlive);
        subs.delete(sub);
      });
      return;
    }

    // Auth endpoints
    if (u.pathname === '/api/auth/register' && req.method === 'POST') {
      const body = await readJson(req);
      const resAuth = auth.register(body.username, body.password, body.profileKey);
      if (!resAuth.ok) return send(req, res, resAuth.status, { error: resAuth.error });
      profiles.setDisplayName(resAuth.profileKey, resAuth.username);
      const profile = profiles.get(resAuth.profileKey);
      return send(req, res, 200, {
        ok: true,
        username: resAuth.username,
        authToken: resAuth.authToken,
        profileKey: resAuth.profileKey,
        profile,
        unlockedCosmetics: unlockedCosmetics(profile),
      });
    }

    if (u.pathname === '/api/auth/login' && req.method === 'POST') {
      const body = await readJson(req);
      const resAuth = auth.login(body.username, body.password);
      if (!resAuth.ok) return send(req, res, resAuth.status, { error: resAuth.error });
      const profile = profiles.get(resAuth.profileKey);
      return send(req, res, 200, {
        ok: true,
        username: resAuth.username,
        authToken: resAuth.authToken,
        profileKey: resAuth.profileKey,
        profile,
        unlockedCosmetics: unlockedCosmetics(profile),
      });
    }

    if (u.pathname === '/api/auth/me' && req.method === 'GET') {
      const id = resolveIdentity(req, { profileKey: u.searchParams.get('profileKey') });
      const profile = profiles.get(id.profileKey);
      return send(req, res, 200, {
        authenticated: id.authenticated,
        username: id.username,
        profileKey: id.profileKey,
        profile,
        unlockedCosmetics: unlockedCosmetics(profile),
      });
    }

    // Cosmetic Reward Vault endpoints (100% cosmetic, zero pay-to-win)
    if (u.pathname === '/api/vault' && req.method === 'GET') {
      const id = resolveIdentity(req, { profileKey: u.searchParams.get('profileKey') });
      const profile = profiles.get(id.profileKey);
      return send(req, res, 200, {
        catalog: COSMETIC_VAULT,
        unlocked: unlockedCosmetics(profile),
        loadout: profile.loadout,
        profile,
      });
    }

    if (u.pathname === '/api/vault/equip' && req.method === 'POST') {
      const body = await readJson(req);
      const id = resolveIdentity(req, body);
      const updated = profiles.equip(id.profileKey, body);
      return send(req, res, 200, {
        ok: true,
        loadout: updated.loadout,
        unlocked: unlockedCosmetics(updated),
        profile: updated,
      });
    }

    // Classic Ranked Matchmaking Queue
    if (u.pathname === '/api/ranked/queue' && req.method === 'POST') {
      const body = await readJson(req);
      const id = resolveIdentity(req, body);
      const act = body.action || 'status';
      const idx = rankedQueue.findIndex((e) => e.profileKey === id.profileKey);

      if (act === 'leave') {
        if (idx >= 0) rankedQueue.splice(idx, 1);
        return send(req, res, 200, { queued: false, queueSize: rankedQueue.length });
      }

      if (act === 'join') {
        if (rankedQueue.length >= 200 && idx < 0) {
          return send(req, res, 503, { error: 'Ranked queue full' });
        }
        const prof = profiles.get(id.profileKey);
        if (idx < 0) {
          rankedQueue.push({
            profileKey: id.profileKey,
            authenticated: id.authenticated,
            name: String(body.name || id.username || prof.displayName || 'IMP').slice(0, 20),
            skin: SKINS.includes(body.skin) ? body.skin : 'ivory',
            rating: prof.rating || 1000,
            joinedAt: Date.now(),
            lastPoll: Date.now(),
            matched: null,
          });
        } else {
          rankedQueue[idx].lastPoll = Date.now();
        }
        tryMatchRankedQueue();
      }

      const entry = rankedQueue.find((e) => e.profileKey === id.profileKey);
      if (!entry) return send(req, res, 200, { queued: false, queueSize: rankedQueue.length });
      entry.lastPoll = Date.now();
      if (entry.matched) {
        const matched = entry.matched;
        const pos = rankedQueue.indexOf(entry);
        if (pos >= 0) rankedQueue.splice(pos, 1);
        const room = rooms.get(matched.code);
        return send(req, res, 200, {
          queued: false,
          matched: true,
          ...matched,
          state: room ? state(room, matched.id) : null,
        });
      }
      return send(req, res, 200, {
        queued: true,
        matched: false,
        queueSize: rankedQueue.filter((e) => !e.matched).length,
        rating: entry.rating,
      });
    }

    // Classic Ranked Leaderboard
    if (u.pathname === '/api/leaderboard' && req.method === 'GET') {
      return send(req, res, 200, { leaderboard: profiles.leaderboard(25) });
    }

    // Core Game Room API (preserves full backward compatibility with V0.11 tests!)
    if (u.pathname === '/api') {
      if (req.method !== 'POST') return send(req, res, 405, { error: 'POST required' });
      const d = await readJson(req, 16384);
      let r = rooms.get(d.code);

      if (d.op === 'create') {
        if (rooms.size >= 100) return send(req, res, 503, { error: 'Room limit' });
        let code;
        do {
          code = randomBytes(3).toString('hex').toUpperCase();
        } while (rooms.has(code));
        r = {
          code,
          mode: Object.hasOwn(LIMITS, d.mode) ? d.mode : 'ffa',
          rules: RULES.includes(d.rules) ? d.rules : 'arsenal',
          stage: STAGES.includes(d.stage) ? d.stage : 'forge',
          ranked: false,
          players: [],
          match: 0,
          matchId: null,
          phase: 'lobby',
          last: Date.now(),
          events: [],
          eventSeq: 0,
        };
        rooms.set(code, r);
      }

      if (!r) return send(req, res, 404, { error: 'Room not found' });

      if (d.op === 'join' || d.op === 'create') {
        if (r.phase !== 'lobby' || r.players.length >= LIMITS[r.mode]) {
          return send(req, res, 409, { error: 'Room unavailable' });
        }
        const identity = resolveIdentity(req, d);
        const p = createPlayerObj({
          name: d.name,
          skin: d.skin,
          team: pickTeam(r),
          identity,
        });
        r.players.push(p);
        r.last = Date.now();
        // Optional Solo Practice quick-fill with bots
        const botCount = d.op === 'create' ? Math.max(0, Math.min(LIMITS[r.mode] - 1, Number(d.bots || 0))) : 0;
        const botDiff = normBotDifficulty(d.botDifficulty);
        const botTag = BOT_TIERS[botDiff].label;
        for (let i = 0; i < botCount && r.players.length < LIMITS[r.mode]; i++) {
          const bSkin = SKINS[(i + 1) % SKINS.length];
          const botPlayer = createPlayerObj({
            name: `${BOT_NAMES[i % BOT_NAMES.length]} [${botTag}]`,
            skin: bSkin,
            team: pickTeam(r),
            identity: {},
            isBot: true,
          });
          botPlayer.botDifficulty = botDiff;
          r.players.push(botPlayer);
        }
        if (d.op === 'create' && r.mode === 'solo' && d.autoStart) {
          startMatch(r);
        } else {
          broadcastRoom(r);
        }
        return send(req, res, 200, {
          ...state(r, p.id),
          id: p.id,
          token: p.token,
          profileKey: p.profileKey,
        });
      }

      const p = r.players.find((x) => typeof d.token === 'string' && x.token === d.token);
      if (!p) return send(req, res, 403, { error: 'Invalid session' });

      const now = Date.now();
      r.last = now;
      p.lastSeen = now;
      if (p.disconnectedAt) {
        p.disconnectedAt = null;
        pushEvent(r, { type: 'player_rejoined', fromId: p.id, name: p.name });
      }

      if (d.op === 'leave') {
        if (r.phase === 'playing') {
          p.b.alive = false;
          pushEvent(r, { type: 'eliminated', toId: p.id, reason: 'left' });
          finish(r);
        } else {
          r.players = r.players.filter((q) => q !== p);
          balanceTeams(r);
          if (!r.players.some((q) => !q.isBot)) {
            rooms.delete(r.code);
            sseClients.delete(r.code);
          }
        }
        p.token = null;
        broadcastRoom(r);
        return send(req, res, 200, { ok: true });
      }

      if (d.op === 'rejoin') {
        p.disconnectedAt = null;
        return send(req, res, 200, state(r, p.id));
      }

      if (d.op === 'stage') {
        if (p !== getHost(r) || r.phase !== 'lobby') {
          return send(req, res, 409, { error: 'Host in lobby required' });
        }
        if (STAGES.includes(d.stage)) {
          r.stage = d.stage;
          broadcastRoom(r);
        }
        return send(req, res, 200, state(r, p.id));
      }

      if (d.op === 'team') {
        if (r.phase !== 'lobby' || !r.mode.startsWith('team')) {
          return send(req, res, 409, { error: 'Team switch requires team lobby' });
        }
        const want = p.team === 0 ? 1 : 0;
        const half = LIMITS[r.mode] / 2;
        if (r.players.filter((q) => q.team === want).length < half) {
          p.team = want;
          broadcastRoom(r);
        }
        return send(req, res, 200, state(r, p.id));
      }

      if (d.op === 'add_bot') {
        if (p !== getHost(r) || r.phase !== 'lobby' || r.ranked || r.players.length >= LIMITS[r.mode]) {
          return send(req, res, 409, { error: 'Cannot add bot' });
        }
        const idx = r.players.filter((q) => q.isBot).length;
        const botDiff = normBotDifficulty(d.botDifficulty);
        const botTag = BOT_TIERS[botDiff].label;
        const botPlayer = createPlayerObj({
          name: `${BOT_NAMES[idx % BOT_NAMES.length]} [${botTag}]`,
          skin: SKINS[(r.players.length) % SKINS.length],
          team: pickTeam(r),
          identity: {},
          isBot: true,
        });
        botPlayer.botDifficulty = botDiff;
        r.players.push(botPlayer);
        broadcastRoom(r);
        return send(req, res, 200, state(r, p.id));
      }

      if (d.op === 'remove_bot') {
        if (p !== getHost(r) || r.phase !== 'lobby') {
          return send(req, res, 409, { error: 'Host in lobby required' });
        }
        const lastBotIdx = [...r.players].reverse().findIndex((q) => q.isBot);
        if (lastBotIdx >= 0) {
          r.players.splice(r.players.length - 1 - lastBotIdx, 1);
          balanceTeams(r);
          broadcastRoom(r);
        }
        return send(req, res, 200, state(r, p.id));
      }

      if (d.op === 'rematch') {
        if (p !== getHost(r) || r.phase !== 'ended') {
          return send(req, res, 409, { error: 'Host and completed match required' });
        }
        r.players = r.players.filter((q) => q.token || q.isBot);
        balanceTeams(r);
        for (const q of r.players) {
          init(q);
          q.b = null;
          q.last = 0;
          q.lastMotion = 0;
        }
        r.phase = 'lobby';
        r.winner = null;
        r.results = null;
        r.events = [];
        broadcastRoom(r);
        return send(req, res, 200, state(r, p.id));
      }

      if (d.op === 'start') {
        const minPlayers = r.mode === 'solo' ? 1 : 2;
        if (
          p !== getHost(r) ||
          r.phase !== 'lobby' ||
          r.players.length < minPlayers ||
          (r.mode !== 'ffa' && r.players.length !== LIMITS[r.mode])
        ) {
          return send(req, res, 409, { error: 'Host and required players needed' });
        }
        startMatch(r);
        return send(req, res, 200, state(r, p.id));
      }

      if (r.phase === 'playing' && d.op === 'choose') {
        if (choose(r, p, d.action)) broadcastRoom(r);
      }
      if (r.phase === 'playing' && d.op === 'perk') {
        if (use(r, p, d.action, d.target, now)) {
          finish(r);
          broadcastRoom(r);
        }
      }
      if (
        d.op === 'move' &&
        r.phase === 'playing' &&
        ['left', 'right', 'rotate', 'rotate_ccw', 'down', 'drop', 'hold'].includes(d.action) &&
        now - p.last >= 30
      ) {
        p.last = now;
        move(r, p, d.action, now);
        finish(r);
        broadcastRoom(r);
      }

      return send(req, res, 200, state(r, p.id));
    }

    // Static asset serving with strict allowlist + path traversal defense
    const staticOk =
      /^\/(?:$|online\/(?:index\.html|progression\.mjs|arsenal\.mjs|renderer\.mjs|audio\.mjs|client\.mjs|gamepad\.mjs|backdrop\.mjs|paths\.mjs|local-engine\.mjs|privacy\.mjs|ui\.css|imp-presentation\.mjs|imp-motion\.mjs|imp-rig\.mjs)$|prototype\/core\.mjs$|assets\/|vendor\/babylon\.mjs(?:\.LEGAL\.txt)?$)/.test(
        u.pathname
      );
    if (!staticOk) return send(req, res, 404, { error: 'Not found' });

    let decoded;
    try {
      decoded = decodeURIComponent(u.pathname);
    } catch {
      return send(req, res, 404, { error: 'Not found' });
    }
    if (decoded.includes('..') || decoded.includes('\\')) {
      return send(req, res, 404, { error: 'Not found' });
    }
    const f = path.resolve(root, '.' + (decoded === '/' ? '/online/index.html' : decoded));
    if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) {
      return send(req, res, 404, { error: 'Not found' });
    }
    const ext = path.extname(f);
    const stat = fs.statSync(f);
    const total = stat.size;
    const cacheHeader =
      decoded.startsWith('/vendor/')
        ? 'public, max-age=3600'
        : decoded.startsWith('/assets/')
          ? 'public, max-age=60, must-revalidate'
          : 'no-store';
    const baseHeaders = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': cacheHeader,
      'Accept-Ranges': 'bytes',
      ...securityHeaders(req),
    };
    const range = req.headers.range;
    if (range && /^bytes=\d*-\d*$/.test(range)) {
      const [sStr, eStr] = range.replace(/^bytes=/, '').split('-');
      let start = sStr ? parseInt(sStr, 10) : 0;
      let end = eStr ? parseInt(eStr, 10) : total - 1;
      if (Number.isNaN(start) || start < 0) start = 0;
      if (Number.isNaN(end) || end >= total) end = total - 1;
      if (start > end || start >= total) {
        res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${total}` });
        return res.end();
      }
      res.writeHead(206, {
        ...baseHeaders,
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Content-Length': String(end - start + 1),
      });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(f, { start, end }).pipe(res);
    }
    res.writeHead(200, {
      ...baseHeaders,
      'Content-Length': String(total),
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(f).pipe(res);
  } catch (e) {
    const code = e?.status || 400;
    send(req, res, code, { error: code === 413 ? 'Too large' : 'Invalid request' });
  }
});

const port = Number(process.env.PORT || 8080);
server.listen(port, '0.0.0.0', () => {
  if (!process.env.BW_QUIET) {
    console.log(`WISE² BLOCK WARZ server listening on http://0.0.0.0:${port}`);
  }
});
