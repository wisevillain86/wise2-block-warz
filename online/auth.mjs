import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual, createHmac } from 'node:crypto';

// Secure local account store using Node's built-in scrypt + HMAC-SHA256 tokens.
// Zero third-party crypto dependencies; atomic 0o600 persistence; never exposes password hashes.

const USERNAME_RE = /^[a-zA-Z0-9_-]{3,20}$/;
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function createAuthStore(file, secretEnv = process.env.AUTH_SECRET) {
  let state = { secret: null, users: {} };
  try {
    state = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }

  function persist() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(state, null, 2), { mode: 0o600 });
    fs.renameSync(file + '.tmp', file);
  }

  if (!state.secret) {
    state.secret = secretEnv || randomBytes(32).toString('hex');
    persist();
  }
  const secret = secretEnv || state.secret;

  function hashPassword(password, salt) {
    return scryptSync(password, salt, 64).toString('hex');
  }

  function signToken(username, profileKey) {
    const payload = Buffer.from(
      JSON.stringify({ u: username, pk: profileKey, exp: Date.now() + TOKEN_TTL_MS })
    ).toString('base64url');
    const sig = createHmac('sha256', secret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyToken(token) {
    if (typeof token !== 'string' || !token.includes('.')) return null;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = createHmac('sha256', secret).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (!data.u || !data.pk || typeof data.exp !== 'number' || data.exp < Date.now()) {
        return null;
      }
      const user = state.users[data.u.toLowerCase()];
      if (!user || user.profileKey !== data.pk) return null;
      return { username: user.username, profileKey: user.profileKey, exp: data.exp };
    } catch {
      return null;
    }
  }

  function register(username, password, existingProfileKey = null) {
    const clean = String(username || '').trim();
    if (!USERNAME_RE.test(clean)) {
      return { ok: false, status: 400, error: 'Username must be 3–20 letters, numbers, _ or -' };
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return { ok: false, status: 400, error: 'Password must be 8–128 characters' };
    }
    const key = clean.toLowerCase();
    if (state.users[key]) {
      return { ok: false, status: 409, error: 'Username already registered' };
    }
    const salt = randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    const profileKey =
      typeof existingProfileKey === 'string' && /^[a-f0-9]{48}$/.test(existingProfileKey)
        ? existingProfileKey
        : randomBytes(24).toString('hex');
    state.users[key] = {
      username: clean,
      salt,
      hash,
      profileKey,
      createdAt: new Date().toISOString(),
    };
    persist();
    return {
      ok: true,
      username: clean,
      profileKey,
      authToken: signToken(clean, profileKey),
    };
  }

  function login(username, password) {
    const key = String(username || '').trim().toLowerCase();
    const user = state.users[key];
    if (!user || typeof password !== 'string') {
      return { ok: false, status: 401, error: 'Invalid username or password' };
    }
    const candidate = Buffer.from(hashPassword(password, user.salt), 'hex');
    const stored = Buffer.from(user.hash, 'hex');
    if (candidate.length !== stored.length || !timingSafeEqual(candidate, stored)) {
      return { ok: false, status: 401, error: 'Invalid username or password' };
    }
    return {
      ok: true,
      username: user.username,
      profileKey: user.profileKey,
      authToken: signToken(user.username, user.profileKey),
    };
  }

  return { register, login, verifyToken };
}
