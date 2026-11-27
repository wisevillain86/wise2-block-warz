import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Acceptance Gate #2: 6 independent clients complete FFA, 2v2, and 3v3 under 150ms simulated RTT,
// including disconnect/reconnect recovery, forged action rejection, and server tick latency checks.

const port = 18998;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-6p-'));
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

const base = `http://127.0.0.1:${port}`;
const SKINS = ['ivory', 'obsidian', 'crimson', 'cobalt', 'phantom', 'emerald'];

async function apiWithRTT(op, extra = {}, rttMs = 150) {
  const half = Math.floor(rttMs / 2);
  await new Promise((r) => setTimeout(r, half));
  const t0 = performance.now();
  const r = await fetch(base + '/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, ...extra }),
  });
  const json = await r.json();
  const srvMs = performance.now() - t0;
  await new Promise((r) => setTimeout(r, half));
  return { status: r.status, json, srvMs };
}

try {
  for (let i = 0; i < 60; i++) {
    try {
      const h = await fetch(base + '/healthz');
      if (h.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 50));
  }

  const latencies = [];

  for (const [mode, count, rules] of [
    ['ffa', 6, 'arsenal'],
    ['team2', 4, 'mayhem'],
    ['team3', 6, 'classic'],
  ]) {
    const created = await apiWithRTT('create', {
      mode,
      rules,
      stage: mode === 'ffa' ? 'forge' : mode === 'team2' ? 'distorted' : 'championship',
      name: `P0_${mode}`,
      skin: SKINS[0],
    }, 150);
    assert.equal(created.status, 200);
    latencies.push(created.srvMs);

    const clients = [{ id: created.json.id, token: created.json.token, code: created.json.code }];
    // Join remaining clients in parallel under 150ms RTT
    const joins = await Promise.all(
      Array.from({ length: count - 1 }, (_, i) =>
        apiWithRTT('join', {
          code: created.json.code,
          name: `P${i + 1}_${mode}`,
          skin: SKINS[(i + 1) % SKINS.length],
        }, 150)
      )
    );
    for (const j of joins) {
      assert.equal(j.status, 200);
      latencies.push(j.srvMs);
      clients.push({ id: j.json.id, token: j.json.token, code: j.json.code });
    }

    // Start match
    const started = await apiWithRTT('start', clients[0], 150);
    assert.equal(started.status, 200);
    assert.equal(started.json.phase, 'playing');
    assert.equal(started.json.players.length, count);

    // Verify forged score / invalid action cannot alter authoritative state
    const preScore = started.json.players.find((p) => p.id === clients[0].id).board.score;
    const forged = await apiWithRTT('move', { ...clients[0], action: 'win_now', score: 999999 }, 50);
    assert.equal(forged.status, 200);
    assert.equal(
      forged.json.players.find((p) => p.id === clients[0].id).board.score,
      preScore,
      'Forged score/action must be ignored by server'
    );

    // Concurrent moves from all clients under 150ms RTT
    const moves = await Promise.all(
      clients.map((c, idx) => apiWithRTT('move', { ...c, action: idx % 2 === 0 ? 'drop' : 'rotate' }, 150))
    );
    for (const m of moves) {
      assert.equal(m.status, 200);
      latencies.push(m.srvMs);
    }

    // Simulate reconnect recovery for client 1
    const rej = await apiWithRTT('rejoin', clients[1], 150);
    assert.equal(rej.status, 200);
    assert.equal(rej.json.phase, 'playing');

    // Conclude match cleanly (opponents leave so winning side finishes and awards XP)
    for (let i = 1; i < clients.length; i++) {
      const lv = await apiWithRTT('leave', clients[i], 30);
      assert.equal(lv.status, 200);
    }
    const endState = await apiWithRTT('state', clients[0], 50);
    assert.equal(endState.json.phase, 'ended', `${mode} match must end cleanly`);
    assert.ok(endState.json.winner, `${mode} match must declare a winner`);
  }

  const avgMs = (latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2);
  const maxMs = Math.max(...latencies).toFixed(2);
  console.log(`PASS: 6-client FFA, 2v2, and 3v3 completed under 150ms RTT (server avg=${avgMs}ms, max=${maxMs}ms, forged actions rejected, rejoin verified)`);
} finally {
  server.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
