import assert from 'node:assert/strict';
import { ImpPresentation, bindBabylonPresentation } from './imp-presentation.mjs';

const clips = {
  idle: { start: 0, count: 8, fps: 12, loop: true },
  perk: { start: 8, count: 4, fps: 10, loop: false, next: 'idle' },
};

function run(hz) {
  let result;
  const c = new ImpPresentation({ clips, apply: (r) => (result = r) });
  c.snapshot({ seq: 1, x: 1, y: 0 });
  for (let i = 0; i < hz; i++) c.update(1000 / hz);
  return result;
}

for (const hz of [30, 120]) {
  assert.ok(Math.abs(run(hz).position.x - run(60).position.x) < 1e-10, `Position drift at ${hz}Hz`);
  assert.equal(run(hz).frame, run(60).frame, `Frame drift at ${hz}Hz`);
}

let result;
const c = new ImpPresentation({ clips, apply: (r) => (result = r) });
assert.equal(c.snapshot({ seq: 2, x: 2, y: 0 }), true);
assert.equal(c.snapshot({ seq: 1, x: 0, y: 0 }), false);
c.setState('perk', 1);
c.update(100);
assert.equal(c.setState('perk', 2), false);
c.update(100);
assert.equal(result.frame, 10);
c.update(100);
c.update(100);
assert.equal(c.state, 'idle');
c.setState('walk', 3);
c.update(20);
assert.equal(result.missing, true);
assert.ok(c.missing.has('walk'));
c.snapshot({ seq: 3, x: 20, y: 0, teleport: true });
c.update(0);
assert.equal(result.position.x, 20);

let removed = 0;
const scene = { onBeforeRenderObservable: { add: () => 1, remove: () => removed++ } };
const b = bindBabylonPresentation(scene, {}, { clips });
b.dispose();
b.dispose();
assert.equal(removed, 1);

console.log('PASS: ImpPresentation 30/60/120Hz determinism, stale packet guard, one-shot, teleport, disposal');
