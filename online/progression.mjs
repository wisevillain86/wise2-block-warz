// Progression, Cosmetic Reward Vault (100% cosmetic, zero pay-to-win), and Classic Ranked Elo.

export function award(board, won) {
  return Math.min(500, 20 + Math.floor(board.score / 100) + (won ? 75 : 0));
}

export function advance(profile, xp, won) {
  const total = profile.xp + xp;
  return {
    xp: total,
    level: 1 + Math.floor(total / 250),
    matches: profile.matches + 1,
    wins: profile.wins + Number(won),
  };
}

export const COSMETIC_VAULT = [
  // Board Rim Finishes (purely cosmetic)
  { id: 'titanium-standard', slot: 'rim', name: 'Titanium Standard', req: { level: 1 }, desc: 'Brushed obsidian titanium frame.' },
  { id: 'cyan-forged', slot: 'rim', name: 'Cyan Forged Trim', req: { level: 2 }, desc: 'Charged cyan reactor bevel.' },
  { id: 'obsidian-carbon', slot: 'rim', name: 'Stealth Carbon', req: { matches: 3 }, desc: 'Matte woven carbon enclosure.' },
  { id: 'crimson-pulse', slot: 'rim', name: 'Crimson Pulse', req: { wins: 2 }, desc: 'High-contrast crimson arena frame.' },
  { id: 'emerald-circuit', slot: 'rim', name: 'Emerald Circuit', req: { level: 4 }, desc: 'Silent Temple emerald conduits.' },
  { id: 'championship-gold', slot: 'rim', name: 'Championship Gold', req: { wins: 5 }, desc: 'Forged metallic gold tournament trim.' },
  // VFX Trails (purely cosmetic)
  { id: 'cyan-spark', slot: 'trail', name: 'Cyan Spark', req: { level: 1 }, desc: 'Standard cyan line-clear energy.' },
  { id: 'plasma-arc', slot: 'trail', name: 'Plasma Arc', req: { level: 2 }, desc: 'Violet neon shockwave trail.' },
  { id: 'prism-burst', slot: 'trail', name: 'Prism Burst', req: { wins: 3 }, desc: 'Golden burst particles on clears.' },
  { id: 'void-dissolve', slot: 'trail', name: 'Void Dissolve', req: { level: 5 }, desc: 'Crimson event-horizon dissolve.' },
  // Battle Titles (purely cosmetic)
  { id: 'FORGE INITIATE', slot: 'title', name: 'FORGE INITIATE', req: { level: 1 }, desc: 'Starter OBSIDIAN // FORGED title.' },
  { id: 'OBSIDIAN STRIKER', slot: 'title', name: 'OBSIDIAN STRIKER', req: { matches: 2 }, desc: 'Earned after 2 completed matches.' },
  { id: 'ARSENAL TACTICIAN', slot: 'title', name: 'ARSENAL TACTICIAN', req: { level: 3 }, desc: 'Earned at Level 3.' },
  { id: 'CREW CAPTAIN', slot: 'title', name: 'CREW CAPTAIN', req: { wins: 3 }, desc: 'Earned after 3 victories.' },
  { id: 'HORIZON ELITE', slot: 'title', name: 'HORIZON ELITE', req: { level: 6 }, desc: 'Earned at Level 6.' },
];

export function isUnlocked(item, profile) {
  const p = profile || { level: 1, matches: 0, wins: 0 };
  const r = item.req || {};
  if (r.level && (p.level || 1) < r.level) return false;
  if (r.matches && (p.matches || 0) < r.matches) return false;
  if (r.wins && (p.wins || 0) < r.wins) return false;
  return true;
}

export function unlockedCosmetics(profile) {
  return COSMETIC_VAULT.filter((item) => isUnlocked(item, profile)).map((i) => i.id);
}

export function computeElo(ratingA = 1000, ratingB = 1000, scoreA = 1, k = 32) {
  const expected = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  return Math.max(100, Math.round(ratingA + k * (scoreA - expected)));
}

export function rankTier(rating = 1000) {
  if (rating >= 1600) return 'OBSIDIAN APEX';
  if (rating >= 1400) return 'HORIZON ELITE';
  if (rating >= 1200) return 'FORGED MASTER';
  if (rating >= 1050) return 'CYAN VANGUARD';
  if (rating >= 900) return 'TITANIUM STRIKER';
  return 'FORGE INITIATE';
}
