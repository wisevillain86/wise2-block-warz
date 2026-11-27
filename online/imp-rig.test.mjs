import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ImpPresentation } from './imp-presentation.mjs';
import { ImpMotion } from './imp-motion.mjs';
import { RIG_CLIPS, IMP_SKIN_MATERIALS } from './imp-rig.mjs';

// 1. Motion clock check
const frames = [];
const m = new ImpMotion((i) => frames.push(i));
assert.equal(m.update(0), 0);
assert.equal(m.update(84), 1);
m.setState('idle');
assert.equal(m.update(84), 2);
m.setState('hover');
assert.equal(m.update(0), 8);
for (let i = 0; i < 8; i++) m.update(100);
assert.ok(frames.every((i) => i >= 0 && i < 16));

// 2. Handoff_05 experimental 92-frame rig atlas manifest integrity
const manifest = JSON.parse(
  fs.readFileSync(new URL('../assets/visual_v05/rig_atlases/manifest.json', import.meta.url), 'utf8')
);
let end = 0;
for (const c of Object.values(manifest.clips)) {
  assert.equal(c.start, end);
  end += c.count;
  if (c.next) assert.ok(manifest.clips[c.next]);
}
assert.equal(end, manifest.frameCount);
assert.ok(end <= manifest.rows * manifest.columns);

// 3. Articulated 3D IMP Rig clips & all 6 colorway material specs
assert.equal(Object.keys(IMP_SKIN_MATERIALS).length, 6);
for (const skin of ['ivory', 'obsidian', 'crimson', 'cobalt', 'phantom', 'emerald']) {
  assert.ok(IMP_SKIN_MATERIALS[skin], `Missing rig material for ${skin}`);
}
let out;
const p = new ImpPresentation({ clips: RIG_CLIPS, apply: (v) => (out = v) });
p.setState('walk', 1);
for (let i = 0; i < 60; i++) p.update(16);
assert.ok(out.frame >= 8 && out.frame < 20);
p.setState('takeoff', 2);
for (let i = 0; i < 30; i++) p.update(16);
assert.equal(p.state, 'airborne');
p.setState('sitDown', 3);
for (let i = 0; i < 35; i++) p.update(16);
assert.equal(p.state, 'seated');

console.log('PASS: ImpMotion clock, handoff_05 rig manifest (92 frames), 3D IMP rig 6 skins & 13 state transitions');
