export const perks = {
  freeze: 3000,
  flip: 4000,
  blackout: 6000,
  scramble: 0,
  overload: 5000,
  storm: 0,
  lockdown: 8000,
  phantom: 5000,
  fortress: 0,
  detonator: 0,
  reflect: 0,
  second: 0,
  clean: 0,
  horizon: 0,
  emp: 5000,
  resurrect: 0,
  chaos: 0,
};

export const PERK_META = {
  freeze: { name: 'Cryo Freeze', tier: 'standard', target: 'enemy', icon: '/assets/perks/freeze.svg', desc: 'Slows target horizontal/rotation cadence for 3s.' },
  flip: { name: 'Polarity Flip', tier: 'standard', target: 'enemy', icon: '/assets/perks/flip.svg', desc: 'Inverts target left/right controls for 4s.' },
  blackout: { name: 'Signal Blackout', tier: 'standard', target: 'enemy', icon: '/assets/perks/blackout.svg', desc: 'Blinds target NEXT piece preview for 6s.' },
  scramble: { name: 'Bag Scramble', tier: 'standard', target: 'enemy', icon: '/assets/perks/scramble.svg', desc: 'Resets and scrambles target piece queue.' },
  overload: { name: 'Gravity Overload', tier: 'standard', target: 'enemy', icon: '/assets/perks/overload.svg', desc: 'Doubles target gravity drop speed for 5s.' },
  storm: { name: 'Obsidian Storm', tier: 'standard', target: 'enemy', icon: '/assets/perks/storm.svg', desc: 'Strikes target with 3 forged garbage rows.' },
  lockdown: { name: 'Hold Lockdown', tier: 'standard', target: 'enemy', icon: '/assets/perks/lockdown.svg', desc: 'Locks out target Hold slot for 8s.' },
  phantom: { name: 'Phantom Drift', tier: 'standard', target: 'enemy', icon: '/assets/perks/phantom.svg', desc: 'Hides target ghost landing indicator for 5s.' },
  fortress: { name: 'Fortress Shield', tier: 'defense', target: 'self', icon: '/assets/perks/fortress.svg', desc: 'Absorbs next incoming perk or garbage attack.' },
  detonator: { name: 'Core Detonator', tier: 'defense', target: 'self', icon: '/assets/perks/detonator.svg', desc: 'Vaporizes your bottom 2 rows immediately.' },
  reflect: { name: 'Mirror Reflect', tier: 'defense', target: 'self', icon: '/assets/perks/reflect.svg', desc: 'Reflects the next incoming attack back at attacker.' },
  second: { name: 'Second Chance', tier: 'defense', target: 'self', icon: '/assets/perks/second.svg', desc: 'Auto-rescues you from top-out by clearing 4 rows.' },
  clean: { name: 'System Cleanse', tier: 'defense', target: 'self', icon: '/assets/perks/clean.svg', desc: 'Purges all active negative status effects.' },
  horizon: { name: 'Event Horizon', tier: 'legendary', target: 'enemy', icon: '/assets/perks/horizon.svg', desc: 'Legendary strike: sends 5 garbage rows to target.' },
  emp: { name: 'EMP Surge', tier: 'legendary', target: 'all-enemies', icon: '/assets/perks/emp.svg', desc: 'Legendary: locks all enemy perk activations for 5s.' },
  resurrect: { name: 'Crew Resurrect', tier: 'legendary', target: 'ally', icon: '/assets/perks/resurrect.svg', desc: 'Team Legendary: revives eliminated teammate with 3s shield.' },
  chaos: { name: 'Chaos Cascade', tier: 'legendary', target: 'all-enemies', icon: '/assets/perks/chaos.svg', desc: 'Legendary: hits every living opponent with 3 garbage rows.' },
};

const legendary = ['horizon', 'emp', 'resurrect', 'chaos'];

export function pushEvent(r, ev) {
  if (!r) return;
  if (!Array.isArray(r.events)) r.events = [];
  r.eventSeq = (r.eventSeq || 0) + 1;
  r.events.push({ id: r.eventSeq, ts: Date.now(), ...ev });
  if (r.events.length > 60) r.events.splice(0, r.events.length - 60);
}

export function init(p) {
  Object.assign(p, {
    energy: 0,
    offer: [],
    inventory: [],
    effects: {},
    shield: false,
    reflect: false,
    second: false,
    immune: 0,
    cooldown: 0,
    streak: 0,
    pendingGarbage: [],
  });
}

export function enemies(r, p) {
  return r.players.filter(
    (q) => q !== p && q.b && q.b.alive && (!r.mode.startsWith('team') || q.team !== p.team)
  );
}

export function reward(r, p, n) {
  if (r.rules === 'classic') return;
  if (!n) {
    // Strictly consecutive clear streak accounting on non-clearing locks
    p.streak = 0;
    return;
  }
  p.streak++;
  const perfectClear = p.b.grid.every((row) => row.every((v) => !v));
  const gain =
    (([0, 5, 15, 30, 50][n] || 50) +
      (p.streak % 5 === 0 ? 25 : 0) +
      (perfectClear ? 100 : 0)) *
    (r.rules === 'mayhem' ? 2 : 1);
  p.energy += gain;
  offer(r, p);
}

function offer(r, p) {
  if (p.energy < 100 || p.offer.length || p.inventory.length >= 2) return;
  const pool = Object.keys(perks).filter(
    (k) =>
      (!legendary.includes(k) || r.rules === 'mayhem' || p.energy >= 200) &&
      (k !== 'resurrect' || r.mode.startsWith('team'))
  );
  p.offer = [];
  while (p.offer.length < 3 && pool.length) {
    p.offer.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
  }
  p.energy -= p.offer.some((k) => legendary.includes(k)) && r.rules !== 'mayhem' ? 200 : 100;
}

export function choose(r, p, k) {
  if (!p.offer.includes(k) || p.inventory.length >= 2) return false;
  p.inventory.push(k);
  p.offer = [];
  pushEvent(r, { type: 'perk_choose', fromId: p.id, perk: k });
  offer(r, p);
  return true;
}

export function clearRows(p, n) {
  p.b.grid.splice(-n, n);
  while (p.b.grid.length < 20) p.b.grid.unshift(Array(10).fill(0));
}

export function rescue(p, r = null) {
  if (!p.b.alive && p.second) {
    p.second = false;
    clearRows(p, 4);
    p.b.alive = true;
    p.b.spawn(p.b.id);
    if (!p.b.alive) {
      p.b.grid = Array.from({ length: 20 }, () => Array(10).fill(0));
      p.b.alive = true;
      p.b.spawn(p.b.id);
    }
    pushEvent(r, { type: 'second_chance', toId: p.id, perk: 'second' });
    return true;
  }
  return false;
}

function hit(r, p, q, k, now) {
  if (q.immune > now) {
    pushEvent(r, { type: 'perk_immune', fromId: p.id, toId: q.id, perk: k });
    return;
  }
  if (q.shield) {
    q.shield = false;
    q.immune = now + 2000;
    pushEvent(r, { type: 'perk_shielded', fromId: p.id, toId: q.id, perk: k });
    return;
  }
  if (q.reflect) {
    q.reflect = false;
    const origAttacker = p;
    const reflector = q;
    pushEvent(r, { type: 'perk_reflected', fromId: reflector.id, toId: origAttacker.id, perk: k });
    p = reflector;
    q = origAttacker;
    if (q.shield) {
      q.shield = false;
      pushEvent(r, { type: 'perk_shielded', fromId: p.id, toId: q.id, perk: k });
      return;
    }
  }
  q.immune = now + Math.max(2500, perks[k] + 1000);
  const wasAlive = q.b.alive;
  if (k === 'storm' || k === 'horizon' || k === 'chaos') {
    const rows = k === 'horizon' ? 5 : 3;
    q.b.garbage(rows);
    pushEvent(r, { type: 'perk_hit', fromId: p.id, toId: q.id, perk: k, rows });
  } else if (k === 'scramble') {
    q.b.bag = [];
    pushEvent(r, { type: 'perk_hit', fromId: p.id, toId: q.id, perk: k });
  } else {
    q.effects[k] = now + perks[k];
    pushEvent(r, { type: 'perk_hit', fromId: p.id, toId: q.id, perk: k, duration: perks[k] });
  }
  rescue(q, r);
  if (wasAlive && !q.b.alive) {
    pushEvent(r, { type: 'eliminated', fromId: p.id, toId: q.id, perk: k });
  }
}

export function use(r, p, k, target, now = Date.now()) {
  if (
    r.rules === 'classic' ||
    !p.b.alive ||
    p.cooldown > now ||
    p.effects.emp > now ||
    !p.inventory.includes(k)
  ) {
    return false;
  }
  const foes = enemies(r, p);
  const q = foes.find((x) => x.id === target);
  const ally = r.players.find(
    (x) => x.id === target && x !== p && x.team === p.team && x.b && !x.b.alive
  );
  if (k === 'resurrect' && (!r.mode.startsWith('team') || !ally)) return false;
  if (
    ['freeze', 'flip', 'blackout', 'scramble', 'overload', 'storm', 'lockdown', 'phantom', 'horizon'].includes(k) &&
    !q
  ) {
    return false;
  }
  p.inventory.splice(p.inventory.indexOf(k), 1);
  p.cooldown = now + 2500;
  if (k === 'fortress') {
    p.shield = true;
    pushEvent(r, { type: 'perk_self', fromId: p.id, toId: p.id, perk: k });
  } else if (k === 'reflect') {
    p.reflect = true;
    pushEvent(r, { type: 'perk_self', fromId: p.id, toId: p.id, perk: k });
  } else if (k === 'second') {
    p.second = true;
    pushEvent(r, { type: 'perk_self', fromId: p.id, toId: p.id, perk: k });
  } else if (k === 'clean') {
    p.effects = {};
    pushEvent(r, { type: 'perk_self', fromId: p.id, toId: p.id, perk: k });
  } else if (k === 'detonator') {
    clearRows(p, 2);
    pushEvent(r, { type: 'perk_self', fromId: p.id, toId: p.id, perk: k, rows: 2 });
  } else if (k === 'resurrect') {
    ally.b.grid = Array.from({ length: 20 }, () => Array(10).fill(0));
    ally.b.alive = true;
    ally.b.spawn();
    ally.immune = now + 3000; // 3s spawn protection per GAME_SPEC
    p.energy += 30;
    pushEvent(r, { type: 'perk_revive', fromId: p.id, toId: ally.id, perk: k });
  } else if (k === 'emp' || k === 'chaos') {
    foes.forEach((foe) => hit(r, p, foe, k, now));
  } else {
    hit(r, p, q, k, now);
  }
  offer(r, p);
  return true;
}

export function action(p, a, now = Date.now()) {
  if (p.effects.lockdown > now && a === 'hold') return null;
  if (p.effects.freeze > now && ['left', 'right', 'rotate', 'rotate_ccw'].includes(a) && now - (p.lastMotion || 0) < 250) {
    return null;
  }
  if (['left', 'right', 'rotate', 'rotate_ccw'].includes(a)) p.lastMotion = now;
  if (p.effects.flip > now) return a === 'left' ? 'right' : a === 'right' ? 'left' : a;
  return a;
}
