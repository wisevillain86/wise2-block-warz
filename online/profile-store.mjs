import fs from 'node:fs';
import path from 'node:path';
import { advance, COSMETIC_VAULT, isUnlocked, computeElo, rankTier } from './progression.mjs';

export function profileStore(file) {
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }

  const empty = () => ({
    xp: 0,
    level: 1,
    matches: 0,
    wins: 0,
    rating: 1000,
    rankedMatches: 0,
    rankedWins: 0,
    displayName: 'IMP',
    loadout: {
      rim: 'titanium-standard',
      trail: 'cyan-spark',
      title: 'FORGE INITIATE',
    },
  });

  function persist(next) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2), { mode: 0o600 });
    fs.renameSync(file + '.tmp', file);
    data = next;
  }

  function hydrate(entry) {
    const base = empty();
    const prof = entry?.profile || {};
    return {
      ...base,
      ...prof,
      loadout: { ...base.loadout, ...(prof.loadout || {}) },
    };
  }

  return {
    get(id) {
      return hydrate(data[id]);
    },
    setDisplayName(id, name) {
      if (!id || !name) return;
      const old = data[id] || { profile: empty(), matches: [] };
      const clean = String(name).trim().slice(0, 20) || 'IMP';
      const prof = hydrate(old);
      if (prof.displayName === clean) return prof;
      const next = { ...data, [id]: { ...old, profile: { ...prof, displayName: clean } } };
      persist(next);
      return next[id].profile;
    },
    equip(id, patch = {}) {
      const old = data[id] || { profile: empty(), matches: [] };
      const prof = hydrate(old);
      const nextLoadout = { ...prof.loadout };
      for (const slot of ['rim', 'trail', 'title']) {
        if (typeof patch[slot] === 'string') {
          const item = COSMETIC_VAULT.find((x) => x.slot === slot && x.id === patch[slot]);
          if (item && isUnlocked(item, prof)) {
            nextLoadout[slot] = item.id;
          }
        }
      }
      const next = { ...data, [id]: { ...old, profile: { ...prof, loadout: nextLoadout } } };
      persist(next);
      return next[id].profile;
    },
    award(id, match, xp, won) {
      const old = data[id] || { profile: empty(), matches: [] };
      if (old.matches.includes(match)) return hydrate(old);
      const base = hydrate(old);
      const stepped = advance(base, xp, won);
      const merged = { ...base, ...stepped };
      const matches = [...old.matches, match].slice(-500);
      const next = { ...data, [id]: { ...old, profile: merged, matches } };
      persist(next);
      return merged;
    },
    recordRanked(id, match, outcomeScore, opponentRating = 1000) {
      const old = data[id] || { profile: empty(), matches: [] };
      const rankedKey = 'ranked:' + match;
      if (old.matches.includes(rankedKey)) return hydrate(old);
      const base = hydrate(old);
      const nextRating = computeElo(base.rating, opponentRating, outcomeScore);
      const delta = nextRating - base.rating;
      const merged = {
        ...base,
        rating: nextRating,
        rankedMatches: (base.rankedMatches || 0) + 1,
        rankedWins: (base.rankedWins || 0) + (outcomeScore === 1 ? 1 : 0),
        lastDelta: delta,
      };
      const matches = [...old.matches, rankedKey].slice(-500);
      const next = { ...data, [id]: { ...old, profile: merged, matches } };
      persist(next);
      return merged;
    },
    leaderboard(limit = 25) {
      return Object.values(data)
        .map((entry) => hydrate(entry))
        .filter((p) => (p.rankedMatches || 0) > 0 || (p.matches || 0) > 0)
        .sort((a, b) => (b.rating - a.rating) || (b.wins - a.wins) || (b.xp - a.xp))
        .slice(0, limit)
        .map((p, idx) => ({
          rank: idx + 1,
          displayName: p.displayName || 'IMP',
          title: p.loadout?.title || 'FORGE INITIATE',
          rating: p.rating,
          tier: rankTier(p.rating),
          wins: p.wins,
          matches: p.matches,
          rankedWins: p.rankedWins || 0,
          rankedMatches: p.rankedMatches || 0,
          level: p.level,
        }));
    },
  };
}
