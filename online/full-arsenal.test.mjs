import assert from 'node:assert/strict';
import { Board } from '../prototype/core.mjs';
import { perks, PERK_META, init, reward, choose, use, action, rescue } from './arsenal.mjs';

// Verify all 17 IMP Arsenal perks exist with complete UI metadata
const ALL_17 = [
  'freeze', 'flip', 'blackout', 'scramble', 'overload', 'storm', 'lockdown', 'phantom',
  'fortress', 'detonator', 'reflect', 'second', 'clean',
  'horizon', 'emp', 'resurrect', 'chaos',
];
assert.equal(Object.keys(perks).length, 17);
for (const k of ALL_17) {
  assert.ok(k in perks, `Missing perk: ${k}`);
  assert.ok(PERK_META[k]?.name && PERK_META[k]?.icon, `Missing metadata for ${k}`);
}

function makeRoom(mode = 'team2', rules = 'arsenal') {
  const players = [
    { id: 'p1', team: 0, b: new Board(11) },
    { id: 'p2', team: 0, b: new Board(11) },
    { id: 'e1', team: 1, b: new Board(11) },
    { id: 'e2', team: 1, b: new Board(11) },
  ];
  players.forEach(init);
  return { mode, rules, players, events: [], eventSeq: 0 };
}

let t = 50000;
const nextT = () => (t += 10000);

// 1. Offensive targeted perks + friendly-fire rejection
const r = makeRoom('team2', 'arsenal');
const [p1, p2, e1, e2] = r.players;

// Cannot target teammate with offensive perk
p1.inventory = ['freeze'];
assert.equal(use(r, p1, 'freeze', 'p2', nextT()), false, 'Must reject friendly fire');

// 1. freeze
assert.equal(use(r, p1, 'freeze', 'e1', nextT()), true);
assert.ok(e1.effects.freeze > t);
assert.equal(action(e1, 'left', t + 50), 'left');
assert.equal(action(e1, 'left', t + 100), null, 'Freeze must throttle motion within 250ms');

// 2. flip
e1.immune = 0;
p1.inventory = ['flip'];
assert.equal(use(r, p1, 'flip', 'e1', nextT()), true);
assert.equal(action(e1, 'left', t + 10), 'right');
assert.equal(action(e1, 'right', t + 10), 'left');

// 3. blackout
e1.immune = 0;
p1.inventory = ['blackout'];
assert.equal(use(r, p1, 'blackout', 'e1', nextT()), true);
assert.ok(e1.effects.blackout > t);

// 4. scramble
e1.immune = 0;
e1.b.bag = [1, 2, 3];
p1.inventory = ['scramble'];
assert.equal(use(r, p1, 'scramble', 'e1', nextT()), true);
assert.equal(e1.b.bag.length, 0);

// 5. overload
e1.immune = 0;
p1.inventory = ['overload'];
assert.equal(use(r, p1, 'overload', 'e1', nextT()), true);
assert.ok(e1.effects.overload > t);

// 6. storm (3 garbage rows)
e1.immune = 0;
p1.inventory = ['storm'];
assert.equal(use(r, p1, 'storm', 'e1', nextT()), true);
assert.equal(e1.b.grid.slice(-3).filter((row) => row.includes(8)).length, 3);

// 7. lockdown (disables hold)
e1.immune = 0;
p1.inventory = ['lockdown'];
assert.equal(use(r, p1, 'lockdown', 'e1', nextT()), true);
assert.equal(action(e1, 'hold', t + 50), null);

// 8. phantom (hides ghost)
e1.immune = 0;
p1.inventory = ['phantom'];
assert.equal(use(r, p1, 'phantom', 'e1', nextT()), true);
assert.ok(e1.effects.phantom > t);

// 9. fortress (self shield absorbs attack + grants 2s immunity)
p1.inventory = ['fortress'];
assert.equal(use(r, p1, 'fortress', null, nextT()), true);
assert.equal(p1.shield, true);
e1.inventory = ['horizon'];
e1.cooldown = 0;
assert.equal(use(r, e1, 'horizon', 'p1', nextT()), true);
assert.equal(p1.shield, false);
assert.equal(p1.b.grid.flat().filter((v) => v === 8).length, 0, 'Shield must block horizon garbage');

// 10. detonator (clears bottom 2 rows)
p1.b.grid[18] = Array(10).fill(8);
p1.b.grid[19] = Array(10).fill(8);
p1.inventory = ['detonator'];
assert.equal(use(r, p1, 'detonator', null, nextT()), true);
assert.equal(p1.b.grid[19].every((v) => v === 0), true);

// 11. reflect (bounces enemy attack back onto attacker)
p1.immune = 0;
p1.inventory = ['reflect'];
assert.equal(use(r, p1, 'reflect', null, nextT()), true);
assert.equal(p1.reflect, true);
e2.inventory = ['blackout'];
e2.cooldown = 0;
assert.equal(use(r, e2, 'blackout', 'p1', nextT()), true);
assert.equal(p1.reflect, false);
assert.ok(e2.effects.blackout > t, 'Reflected blackout must hit original attacker e2');

// 12. second (Second Chance auto-rescue on top-out)
p1.inventory = ['second'];
assert.equal(use(r, p1, 'second', null, nextT()), true);
assert.equal(p1.second, true);
p1.b.alive = false;
rescue(p1, r);
assert.equal(p1.b.alive, true);
assert.equal(p1.second, false);

// 13. clean (cleanses active negative effects)
p1.effects = { flip: t + 9999, blackout: t + 9999 };
p1.inventory = ['clean'];
assert.equal(use(r, p1, 'clean', null, nextT()), true);
assert.deepEqual(p1.effects, {});

// 14. horizon (legendary 5 garbage rows)
e2.b = new Board(11);
e2.immune = 0;
p1.inventory = ['horizon'];
assert.equal(use(r, p1, 'horizon', 'e2', nextT()), true);
assert.equal(e2.b.grid.slice(-5).filter((row) => row.includes(8)).length, 5);

// 15. emp (legendary locks all enemies' perks)
e1.immune = 0;
e2.immune = 0;
p1.inventory = ['emp'];
assert.equal(use(r, p1, 'emp', null, nextT()), true);
assert.ok(e1.effects.emp > t && e2.effects.emp > t);
e1.inventory = ['fortress'];
e1.cooldown = 0;
assert.equal(use(r, e1, 'fortress', null, t + 100), false, 'EMP must block perk usage');

// 16. resurrect (team-only revives dead ally with 3s immunity + 30 bonus energy)
p2.b.alive = false;
const preEnergy = p1.energy;
p1.inventory = ['resurrect'];
assert.equal(use(r, p1, 'resurrect', 'e1', nextT()), false, 'Cannot resurrect enemy');
assert.equal(use(r, p1, 'resurrect', 'p2', nextT()), true);
assert.equal(p2.b.alive, true);
assert.ok(p2.immune >= t + 3000, 'Resurrected ally must get 3s spawn protection');
assert.equal(p1.energy, preEnergy + 30);

// 17. chaos (legendary 3 garbage rows to all living enemies)
e1.b = new Board(11);
e2.b = new Board(11);
e1.immune = 0;
e2.immune = 0;
p1.inventory = ['chaos'];
assert.equal(use(r, p1, 'chaos', null, nextT()), true);
assert.equal(e1.b.grid.slice(-3).filter((row) => row.includes(8)).length, 3);
assert.equal(e2.b.grid.slice(-3).filter((row) => row.includes(8)).length, 3);

// Mayhem 2x energy + consecutive streak reset + perfect clear check
const rm = makeRoom('ffa', 'mayhem');
rm.players[0].b.grid[19][0] = 1; // non-empty board so no perfect-clear bonus
reward(rm, rm.players[0], 2); // 15 * 2 = 30
assert.equal(rm.players[0].energy, 30);
assert.equal(rm.players[0].streak, 1);
reward(rm, rm.players[0], 0); // non-clearing lock resets streak
assert.equal(rm.players[0].streak, 0);
rm.players[0].b.grid[19][0] = 0; // empty board triggers Perfect Clear (+100)*2 -> triggers offer (-100)
reward(rm, rm.players[0], 1); // 30 + (5+100)*2 = 240 - 100 offer = 140
assert.equal(rm.players[0].offer.length, 3);
assert.equal(rm.players[0].energy, 140);

// Verify monotonic event IDs recorded
assert.ok(r.events.length > 10);
for (let i = 1; i < r.events.length; i++) {
  assert.ok(r.events[i].id > r.events[i - 1].id, 'Event IDs must be strictly monotonic');
}

console.log('PASS: all 17 IMP Arsenal perks, countermeasures, targeting, Mayhem 2x, streak reset, monotonic events');
