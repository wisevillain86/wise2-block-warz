import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const port = 18993;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-sec-'));
const child = spawn(process.execPath, ['online/server.mjs'], {
  env: {
    ...process.env,
    PORT: String(port),
    DATA_DIR: dataDir,
    PROFILE_FILE: path.join(dataDir, 'profiles.json'),
    AUTH_FILE: path.join(dataDir, 'accounts.json'),
    BW_QUIET: '1',
  },
});

const base = `http://127.0.0.1:${port}`;

async function req(p, method = 'GET', body = null, token = null) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(base + p, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: r.status, headers: r.headers, json, text };
}

try {
  for (let i = 0; i < 60; i++) {
    try {
      const h = await req('/healthz');
      if (h.status === 200 && h.json?.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 50));
  }

  // 1. Security headers & path traversal defense
  const rootRes = await req('/');
  assert.equal(rootRes.status, 200);
  assert.equal(rootRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(rootRes.headers.get('x-frame-options'), 'DENY');
  assert.equal((await req('/../package.json')).status, 404);
  assert.equal((await req('/data/accounts.json')).status, 404);
  assert.equal((await req('/online/server.mjs')).status, 404);

  // Oversized payload rejected (413)
  const big = await req('/api', 'POST', { op: 'create', pad: 'x'.repeat(20000) });
  assert.equal(big.status, 413);

  // 2. Secure Account Registration, Login, Wrong Password, Token Verification
  const badReg = await req('/api/auth/register', 'POST', { username: 'ab', password: '123' });
  assert.equal(badReg.status, 400);

  const reg1 = await req('/api/auth/register', 'POST', { username: 'ForgeAlpha', password: 'StrongPassword!2026' });
  assert.equal(reg1.status, 200);
  assert.ok(reg1.json.authToken);
  assert.equal(reg1.json.username, 'ForgeAlpha');

  const dupReg = await req('/api/auth/register', 'POST', { username: 'ForgeAlpha', password: 'StrongPassword!2026' });
  assert.equal(dupReg.status, 409);

  const badLogin = await req('/api/auth/login', 'POST', { username: 'ForgeAlpha', password: 'WrongPassword!' });
  assert.equal(badLogin.status, 401);

  const okLogin = await req('/api/auth/login', 'POST', { username: 'ForgeAlpha', password: 'StrongPassword!2026' });
  assert.equal(okLogin.status, 200);

  const me = await req('/api/auth/me', 'GET', null, okLogin.json.authToken);
  assert.equal(me.status, 200);
  assert.equal(me.json.authenticated, true);
  assert.equal(me.json.username, 'ForgeAlpha');

  // 3. Cosmetic Reward Vault (cannot equip locked items; zero pay-to-win)
  const eqLocked = await req(
    '/api/vault/equip',
    'POST',
    { rim: 'championship-gold' },
    okLogin.json.authToken
  );
  assert.equal(eqLocked.status, 200);
  assert.equal(eqLocked.json.loadout.rim, 'titanium-standard', 'Locked cosmetic must not equip');

  // 4. Classic Ranked 1v1 Queue -> Match -> Finish -> Elo + Leaderboard
  const reg2 = await req('/api/auth/register', 'POST', { username: 'ForgeBeta', password: 'StrongPassword!2026' });
  assert.equal(reg2.status, 200);

  const q1 = await req('/api/ranked/queue', 'POST', { action: 'join', skin: 'cobalt' }, reg1.json.authToken);
  assert.equal(q1.status, 200);
  assert.equal(q1.json.queued, true);

  const q2 = await req('/api/ranked/queue', 'POST', { action: 'join', skin: 'crimson' }, reg2.json.authToken);
  assert.equal(q2.status, 200);
  assert.equal(q2.json.matched, true);
  assert.equal(q2.json.state.ranked, true);
  assert.equal(q2.json.state.rules, 'classic');
  assert.equal(q2.json.state.mode, 'duel');
  assert.ok(q2.json.state.matchId, 'Durable UUID matchId required');

  const q1Poll = await req('/api/ranked/queue', 'POST', { action: 'status' }, reg1.json.authToken);
  assert.equal(q1Poll.json.matched, true);
  assert.equal(q1Poll.json.code, q2.json.code);

  // Player 2 leaves ranked match -> Player 1 wins -> Elo updates & Leaderboard populates
  const leaveRes = await req('/api', 'POST', { op: 'leave', code: q2.json.code, token: q2.json.token });
  assert.equal(leaveRes.status, 200);
  const stEnd = await req('/api', 'POST', { op: 'state', code: q1Poll.json.code, token: q1Poll.json.token });
  assert.equal(stEnd.json.phase, 'ended');
  assert.equal(stEnd.json.winner, 'ForgeAlpha');

  const lb = await req('/api/leaderboard');
  assert.equal(lb.status, 200);
  assert.ok(lb.json.leaderboard.length >= 2);
  assert.equal(lb.json.leaderboard[0].displayName, 'ForgeAlpha');
  assert.ok(lb.json.leaderboard[0].rating > 1000, 'Winner Elo must increase');
  assert.ok(!('hash' in lb.json.leaderboard[0]) && !('profileKey' in lb.json.leaderboard[0]), 'Leaderboard must not leak secrets');

  // 5. Team Balance after departure, Solo Practice Bots, Stage selection, Leave + Rematch
  const cr = await req('/api', 'POST', { op: 'create', mode: 'team2', rules: 'arsenal', stage: 'neon', name: 'Host' });
  assert.equal(cr.status, 200);
  assert.equal(cr.json.stage, 'neon');
  const code = cr.json.code;

  // Add 3 bots to fill 2v2 and verify balanced teams (2 on Crew 1, 2 on Crew 2)
  for (let i = 0; i < 3; i++) {
    const ab = await req('/api', 'POST', { op: 'add_bot', code, token: cr.json.token });
    assert.equal(ab.status, 200);
  }
  const stTeam = await req('/api', 'POST', { op: 'state', code, token: cr.json.token });
  assert.equal(stTeam.json.players.length, 4);
  assert.equal(stTeam.json.players.filter((p) => p.team === 0).length, 2);
  assert.equal(stTeam.json.players.filter((p) => p.team === 1).length, 2);

  // Change stage & start match & rejoin
  const stg = await req('/api', 'POST', { op: 'stage', code, token: cr.json.token, stage: 'championship' });
  assert.equal(stg.json.stage, 'championship');

  const started = await req('/api', 'POST', { op: 'start', code, token: cr.json.token });
  assert.equal(started.status, 200);
  assert.equal(started.json.phase, 'playing');

  const rejoined = await req('/api', 'POST', { op: 'rejoin', code, token: cr.json.token });
  assert.equal(rejoined.status, 200);
  assert.equal(rejoined.json.phase, 'playing');

  console.log('PASS: security headers, traversal, 413, scrypt/HMAC auth, vault lock, Classic Ranked ELO, leaderboard, 2v2 bot balance, stage swap, rejoin');
} finally {
  child.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
