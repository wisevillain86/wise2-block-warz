// WISE² BLOCK WARZ — Standalone In-Browser Game Engine (GitHub Pages / Static Hosting)
// Runs Solo Marathon (Level Up 1-15+), Practice vs Easy/Medium/Hard Bots, FFA, 2v2, 3v3,
// all 17 Arsenal Perks, Mayhem, Classic, and local persistent XP/Vault progression with zero backend.

import { Board, W, H } from '../prototype/core.mjs';
import { publicBoard } from './privacy.mjs';
import { award, unlockedCosmetics, rankTier } from './progression.mjs';
import { init, reward, choose, use, action, rescue, enemies, pushEvent } from './arsenal.mjs';

const SKINS = ['ivory', 'crimson', 'cobalt', 'phantom', 'emerald', 'obsidian'];
const STAGES = ['forge', 'neon', 'horizon', 'distorted', 'temple', 'championship'];
const LIMITS = { solo: 1, duel: 2, ffa: 6, team2: 4, team3: 6 };
const RULES = ['classic', 'arsenal', 'mayhem'];
const BOT_NAMES = ['IMP-UNIT-01', 'IMP-FORGE-02', 'IMP-COBALT-03', 'IMP-NOVA-04', 'IMP-VEX-05'];
const SOLO_GRAV_MS = [800, 700, 610, 525, 445, 375, 310, 255, 210, 175, 145, 120, 100, 85, 72];
const BOT_TIERS = {
  easy:   { label: 'EASY',   intervalMs: 860, maxRots: 1, noise: 4.5, perkChance: 0.35, lineWeight: 6,  holeWeight: 3,  heightWeight: 0.8, bumpWeight: 0.2 },
  medium: { label: 'MEDIUM', intervalMs: 440, maxRots: 2, noise: 1.2, perkChance: 0.72, lineWeight: 16, holeWeight: 8,  heightWeight: 1.7, bumpWeight: 0.7 },
  hard:   { label: 'HARD',   intervalMs: 195, maxRots: 4, noise: 0.0, perkChance: 1.0,  lineWeight: 32, holeWeight: 15, heightWeight: 2.6, bumpWeight: 1.5 },
};

const PROFILE_STORAGE_KEY = 'bw-local-profile-v1';

function normDiff(v) {
  if (v === 'rookie') return 'easy';
  if (v === 'pro') return 'medium';
  if (v === 'veteran' || v === 'boss') return 'hard';
  return Object.hasOwn(BOT_TIERS, v) ? v : 'medium';
}

function soloGravityMs(lvl = 1) {
  return SOLO_GRAV_MS[Math.min(SOLO_GRAV_MS.length - 1, Math.max(0, (lvl || 1) - 1))];
}

function randHex(len = 6) {
  let s = '';
  for (let i = 0; i < len; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s.toUpperCase();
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

export function createLocalEngine({ onState = () => {} } = {}) {
  let room = null;
  let tickTimer = null;

  function loadProfile() {
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) || 'null');
      if (saved && typeof saved === 'object') return saved;
    } catch {}
    return {
      xp: 0,
      level: 1,
      wins: 0,
      matches: 0,
      rating: 1000,
      displayName: 'IMP',
      loadout: { rim: 'titanium-standard', trail: 'cyan-spark', title: 'FORGE INITIATE' },
    };
  }

  function saveProfile(prof) {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(prof));
    } catch {}
  }

  function pickTeam(r) {
    if (!r.mode.startsWith('team')) return 0;
    const c0 = r.players.filter((p) => p.team === 0).length;
    const c1 = r.players.filter((p) => p.team === 1).length;
    return c0 <= c1 ? 0 : 1;
  }

  function makePlayer({ name, skin, team, isBot = false, botDifficulty = 'medium' }) {
    const p = {
      id: randHex(8).toLowerCase(),
      token: isBot ? null : randHex(16).toLowerCase(),
      name: String(name || 'IMP').trim().slice(0, 20) || 'IMP',
      skin: SKINS.includes(skin) ? skin : 'obsidian',
      team,
      isBot,
      botDifficulty: isBot ? normDiff(botDifficulty) : null,
      soloLevel: 1,
      b: null,
      last: 0,
      lastMotion: 0,
      lastTick: 0,
      lastBotAct: 0,
      pendingGarbage: [],
    };
    init(p);
    return p;
  }

  function serialize(r, viewerId) {
    const prof = loadProfile();
    const now = Date.now();
    const host = r.players.find((q) => !q.isBot) || r.players[0];
    return {
      profile: prof,
      unlockedCosmetics: unlockedCosmetics(prof),
      code: r.code,
      match: r.match,
      matchId: r.matchId,
      mode: r.mode,
      rules: r.rules,
      stage: r.stage,
      ranked: false,
      phase: r.phase,
      hostId: host ? host.id : null,
      startedAt: r.startedAt || null,
      elapsedMs: r.startedAt && r.phase === 'playing' ? now - r.startedAt : 0,
      capMs: 8 * 60 * 1000,
      winner: r.winner || null,
      results: r.results || null,
      events: r.events || [],
      players: r.players.map((p) => ({
        id: p.id,
        name: p.name,
        skin: p.skin,
        team: p.team,
        isBot: Boolean(p.isBot),
        botDifficulty: p.isBot ? normDiff(p.botDifficulty) : null,
        soloLevel: r.mode === 'solo' ? (p.soloLevel || 1) : null,
        soloNextLines: r.mode === 'solo' ? 10 - ((p.b?.lines || 0) % 10) : null,
        soloSpeedMs: r.mode === 'solo' ? soloGravityMs(p.soloLevel || 1) : null,
        authenticated: false,
        title: p.isBot ? `${BOT_TIERS[normDiff(p.botDifficulty)].label} BOT` : (prof.loadout?.title || 'FORGE INITIATE'),
        loadout: p.isBot ? { rim: 'titanium-standard', trail: 'cyan-spark', title: 'BOT' } : prof.loadout,
        rating: prof.rating || 1000,
        tier: rankTier(prof.rating || 1000),
        disconnected: false,
        graceRemainingMs: 0,
        board: publicBoard(p.b, p.id === viewerId, (p.effects.blackout || 0) > now),
        energy: p.energy,
        offer: p.id === viewerId ? p.offer : [],
        inventory: p.id === viewerId ? p.inventory : [],
        effects: p.effects,
        shield: p.shield,
        reflect: p.reflect,
        second: p.second,
        incoming: (p.pendingGarbage || []).reduce((acc, g) => acc + g.rows, 0),
      })),
    };
  }

  function flushGarbage(r, p, now) {
    if (!p.pendingGarbage?.length || !p.b || !p.b.alive) return;
    const ready = [];
    const keep = [];
    for (const g of p.pendingGarbage) {
      if (g.deliverAt <= now) ready.push(g);
      else keep.push(g);
    }
    p.pendingGarbage = keep;
    for (const g of ready) {
      if (!p.b.alive) break;
      p.b.garbage(g.rows);
      rescue(p, r);
      if (!p.b.alive) pushEvent(r, { type: 'eliminated', toId: p.id, fromId: g.fromId });
    }
  }

  function sendLineAttack(r, attacker, rows, now) {
    let remaining = rows;
    if (attacker.pendingGarbage?.length && remaining > 0) {
      while (attacker.pendingGarbage.length && remaining > 0) {
        const front = attacker.pendingGarbage[0];
        if (front.rows <= remaining) {
          remaining -= front.rows;
          attacker.pendingGarbage.shift();
        } else {
          front.rows -= remaining;
          remaining = 0;
        }
      }
    }
    if (remaining <= 0) return;
    const foes = enemies(r, attacker);
    if (!foes.length) return;
    const target = foes[0];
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

  function movePlayer(r, p, a, now) {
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
      if (totalAttack > 0 && r.mode !== 'solo') {
        sendLineAttack(r, p, totalAttack, now);
      }
    }
  }

  function stepBot(r, bot, now) {
    if (!bot.b || !bot.b.alive) return;
    const tier = BOT_TIERS[normDiff(bot.botDifficulty)];
    if (r.rules !== 'classic') {
      if (bot.offer.length) {
        choose(r, bot, bot.offer[0]);
      } else if (bot.inventory.length && (bot.cooldown || 0) <= now && Math.random() <= tier.perkChance) {
        const perk = bot.inventory[0];
        const foes = enemies(r, bot);
        const deadAlly = r.players.find((x) => x !== bot && x.team === bot.team && x.b && !x.b.alive);
        const sortedFoes = normDiff(bot.botDifficulty) === 'hard'
          ? [...foes].sort((a, b) => (b.b?.score || 0) - (a.b?.score || 0))
          : foes;
        const targetId = perk === 'resurrect' ? deadAlly?.id : sortedFoes[0]?.id;
        use(r, bot, perk, targetId, now);
      }
    }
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
          const sim = bot.b.grid.map((row) => row.slice());
          for (const [cx, cy] of cells) sim[ty + cy][tx + cx] = 1;
          let clears = 0;
          for (let ry = 0; ry < H; ry++) if (sim[ry].every(Boolean)) clears++;
          let holes = 0, aggHeight = 0;
          const colH = [];
          for (let cx = 0; cx < W; cx++) {
            let seen = false, h = 0;
            for (let ry = 0; ry < H; ry++) {
              if (sim[ry][cx]) { if (!seen) { seen = true; h = H - ry; } }
              else if (seen) holes++;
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
      movePlayer(r, bot, 'rotate', now);
    } else if (bot.b.x < bot._plan.x) {
      movePlayer(r, bot, 'right', now);
    } else if (bot.b.x > bot._plan.x) {
      movePlayer(r, bot, 'left', now);
    } else {
      movePlayer(r, bot, 'drop', now);
      bot._plan = null;
    }
  }

  function finishRoom(r) {
    if (r.phase !== 'playing') return;
    const alive = r.players.filter((p) => p.b && p.b.alive);
    const sides = new Set(alive.map((p) => (r.mode.startsWith('team') ? p.team : p.id)));
    if (r.mode === 'solo') {
      if (alive.length > 0) return;
    } else if (sides.size > 1) {
      return;
    }
    r.phase = 'ended';
    const winnerPlayer = alive[0] || null;
    r.winner = r.mode === 'solo' ? `LEVEL ${r.players[0]?.soloLevel || 1}` : (winnerPlayer?.name || 'DRAW');
    const prof = loadProfile();
    r.results = r.players.map((p) => {
      const won = r.mode === 'solo' ? (p.b?.lines || 0) >= 10 : Boolean(winnerPlayer && (r.mode.startsWith('team') ? p.team === winnerPlayer.team : p.id === winnerPlayer.id));
      const gained = award(prof, { won, score: p.b?.score || 0, lines: p.b?.lines || 0 });
      if (!p.isBot) {
        prof.xp = gained.profile.xp;
        prof.level = gained.profile.level;
        prof.wins = gained.profile.wins;
        prof.matches = gained.profile.matches;
        saveProfile(prof);
      }
      return {
        id: p.id,
        name: p.name,
        skin: p.skin,
        team: p.team,
        score: p.b?.score || 0,
        lines: p.b?.lines || 0,
        xp: gained.xp,
        won,
      };
    });
    pushEvent(r, { type: 'match_end', winner: r.winner });
  }

  function startMatch(r) {
    const seed = Math.floor(Math.random() * 0xffffffff) >>> 0;
    r.match++;
    r.matchId = randHex(10);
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
      q.lastBotAct = r.startedAt;
      q.pendingGarbage = [];
    }
    r.phase = 'playing';
    pushEvent(r, { type: 'match_start', stage: r.stage, mode: r.mode, rules: r.rules });
    ensureLoop();
  }

  function ensureLoop() {
    if (tickTimer) return;
    tickTimer = setInterval(() => {
      if (!room || room.phase !== 'playing') return;
      const now = Date.now();
      const mins = Math.floor(Math.max(0, now - (room.startedAt || now)) / 60000);
      const gravMs = Math.max(150, 750 - mins * 90);
      let changed = false;
      for (const p of room.players) {
        if (!p.b || !p.b.alive) continue;
        const prevG = p.pendingGarbage?.length || 0;
        flushGarbage(room, p, now);
        if ((p.pendingGarbage?.length || 0) !== prevG) changed = true;
        const baseGrav = room.mode === 'solo' ? soloGravityMs(p.soloLevel || 1) : gravMs;
        const effectiveGrav = (p.effects.overload || 0) > now ? Math.max(70, baseGrav / 2) : baseGrav;
        if (now - (p.lastTick || 0) >= effectiveGrav) {
          p.lastTick = now;
          movePlayer(room, p, 'down', now);
          changed = true;
        }
        if (p.isBot) {
          const iv = BOT_TIERS[normDiff(p.botDifficulty)].intervalMs;
          if (now - (p.lastBotAct || 0) >= iv) {
            p.lastBotAct = now;
            stepBot(room, p, now);
            changed = true;
          }
        }
      }
      finishRoom(room);
      if (changed || room.phase === 'ended') {
        const viewer = room.players.find((q) => !q.isBot);
        if (viewer) onState(serialize(room, viewer.id));
      }
    }, 80);
  }

  function handleApi(op, d = {}) {
    const now = Date.now();
    if (op === 'create') {
      const mode = Object.hasOwn(LIMITS, d.mode) ? d.mode : 'ffa';
      const rules = RULES.includes(d.rules) ? d.rules : 'arsenal';
      const stage = STAGES.includes(d.stage) ? d.stage : 'forge';
      room = {
        code: randHex(6),
        mode,
        rules,
        stage,
        players: [],
        match: 0,
        matchId: null,
        phase: 'lobby',
        events: [],
        eventSeq: 0,
      };
      const human = makePlayer({ name: d.name, skin: d.skin, team: 0, isBot: false });
      room.players.push(human);
      const botCount = Math.max(0, Math.min(LIMITS[mode] - 1, Number(d.bots || 0)));
      const diff = normDiff(d.botDifficulty);
      const tag = BOT_TIERS[diff].label;
      for (let i = 0; i < botCount; i++) {
        room.players.push(
          makePlayer({
            name: `${BOT_NAMES[i % BOT_NAMES.length]} [${tag}]`,
            skin: SKINS[(i + 1) % SKINS.length],
            team: pickTeam(room),
            isBot: true,
            botDifficulty: diff,
          })
        );
      }
      if (mode === 'solo' && d.autoStart) startMatch(room);
      return { ...serialize(room, human.id), id: human.id, token: human.token, profileKey: 'local' };
    }

    if (!room) throw new Error('Create a Solo Marathon or Practice vs Bot room to play on GitHub Pages.');
    const human = room.players.find((q) => !q.isBot);
    if (!human) throw new Error('Session expired');

    if (op === 'leave') {
      room = null;
      return { ok: true };
    }
    if (op === 'stage' && STAGES.includes(d.stage)) {
      room.stage = d.stage;
    } else if (op === 'team' && room.mode.startsWith('team')) {
      human.team = human.team === 0 ? 1 : 0;
    } else if (op === 'add_bot' && room.players.length < LIMITS[room.mode]) {
      const idx = room.players.filter((q) => q.isBot).length;
      const diff = normDiff(d.botDifficulty);
      const tag = BOT_TIERS[diff].label;
      room.players.push(
        makePlayer({
          name: `${BOT_NAMES[idx % BOT_NAMES.length]} [${tag}]`,
          skin: SKINS[room.players.length % SKINS.length],
          team: pickTeam(room),
          isBot: true,
          botDifficulty: diff,
        })
      );
    } else if (op === 'remove_bot') {
      const idx = [...room.players].reverse().findIndex((q) => q.isBot);
      if (idx >= 0) room.players.splice(room.players.length - 1 - idx, 1);
    } else if (op === 'start') {
      const minP = room.mode === 'solo' ? 1 : 2;
      if (room.players.length < minP) throw new Error('Add a bot first to start this match!');
      startMatch(room);
    } else if (op === 'rematch') {
      room.phase = 'lobby';
      room.winner = null;
      room.results = null;
      room.events = [];
      for (const q of room.players) {
        init(q);
        q.b = null;
      }
      if (room.mode === 'solo') startMatch(room);
    } else if (op === 'choose' && room.phase === 'playing') {
      choose(room, human, d.action);
    } else if (op === 'perk' && room.phase === 'playing') {
      use(room, human, d.action, d.target, now);
      finishRoom(room);
    } else if (op === 'move' && room.phase === 'playing') {
      movePlayer(room, human, d.action, now);
      finishRoom(room);
    }
    return serialize(room, human.id);
  }

  function getAuthMe() {
    const prof = loadProfile();
    return { authenticated: false, username: null, profileKey: 'local', profile: prof, unlockedCosmetics: unlockedCosmetics(prof) };
  }

  function equipVault(body = {}) {
    const prof = loadProfile();
    const unlocked = new Set(unlockedCosmetics(prof));
    for (const slot of ['rim', 'trail', 'title']) {
      if (body[slot] && unlocked.has(body[slot])) prof.loadout[slot] = body[slot];
    }
    saveProfile(prof);
    return { profile: prof };
  }

  return { handleApi, getAuthMe, equipVault };
}
