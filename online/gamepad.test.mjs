import assert from 'node:assert/strict';
import { createGamepadController, formatGamepadName, readGamepadSnapshot } from './gamepad.mjs';

function makeXboxPad(overrides = {}) {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  for (const [idx, val] of Object.entries(overrides.buttons || {})) {
    buttons[Number(idx)] = typeof val === 'object' ? val : { pressed: Boolean(val), value: Number(val) };
  }
  return {
    index: overrides.index ?? 0,
    id: overrides.id ?? 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
    connected: overrides.connected ?? true,
    axes: overrides.axes ?? [0, 0, 0, 0],
    buttons,
    vibrationActuator: overrides.vibrationActuator ?? null,
  };
}

// 1. Friendly name formatting
assert.equal(formatGamepadName('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), 'Xbox Controller');
assert.equal(formatGamepadName('DualSense Wireless Controller (Vendor: 054c)'), 'PlayStation Controller');

// 2. Deadzone & left-stick-up safety (no accidental hard drop from analog stick up)
const slightDrift = readGamepadSnapshot(makeXboxPad({ axes: [0.2, -0.95, 0, 0] }));
assert.equal(slightDrift.left, false);
assert.equal(slightDrift.right, false);
assert.equal(slightDrift.drop, false, 'Left stick up must not trigger accidental hard drop');

// 3. Full button + DAS/ARR polling sequence
let currentPads = [];
const actions = [];
const connEvents = [];
const ctrl = createGamepadController({
  getGamepads: () => currentPads,
  onAction: (a) => actions.push(a),
  onConnectionChange: (st) => connEvents.push(st),
});

assert.deepEqual(ctrl.poll(0), []);
assert.equal(ctrl.getStatus().connected, false);

// Connect Xbox controller & press A (rotate) + D-Pad Left
currentPads = [makeXboxPad({ buttons: { 0: true, 14: true } })];
assert.deepEqual(ctrl.poll(100), ['left', 'rotate']);
assert.equal(ctrl.getStatus().connected, true);
assert.equal(ctrl.getStatus().label, 'Xbox Controller');
assert.equal(connEvents.length, 1);

// Hold A + Left for 100ms: neither should repeat yet (DAS=150ms, rotate is rising-edge only)
assert.deepEqual(ctrl.poll(200), []);

// Hold Left past DAS (100 + 150 = 250ms): left repeats, rotate still does not
assert.deepEqual(ctrl.poll(260), ['left']);
assert.deepEqual(ctrl.poll(320), ['left']);

// Release A & Left, press B (rotate_ccw), X (hard drop), LB (hold), RB (cycleTarget), RT (usePerk), Menu (start)
currentPads = [makeXboxPad({ buttons: { 1: true, 2: true, 4: true, 5: true, 7: { pressed: true, value: 0.9 }, 9: true } })];
assert.deepEqual(ctrl.poll(400), ['rotate_ccw', 'drop', 'hold', 'cycleTarget', 'usePerk', 'start']);

// Holding those buttons should NOT re-fire them
assert.deepEqual(ctrl.poll(600), []);

// Soft drop via Left Stick Down with fast ARR
currentPads = [makeXboxPad({ axes: [0, 0.85, 0, 0] })];
assert.deepEqual(ctrl.poll(700), ['down']);
assert.deepEqual(ctrl.poll(780), ['down']);
assert.deepEqual(ctrl.poll(830), ['down']);

// Rumble actuator invocation
let rumbleCalled = false;
currentPads = [
  makeXboxPad({
    vibrationActuator: {
      playEffect(type, opts) {
        assert.equal(type, 'dual-rumble');
        assert.ok(opts.duration > 0);
        rumbleCalled = true;
      },
    },
  }),
];
assert.equal(ctrl.rumble(0.4, 80, 0.2), true);
assert.equal(rumbleCalled, true);

// Disconnect
currentPads = [];
assert.deepEqual(ctrl.poll(900), []);
assert.equal(ctrl.getStatus().connected, false);
assert.equal(connEvents.length, 2);

console.log('online/gamepad.test.mjs passed (Xbox controller mapping, DAS/ARR, edge-trigger, rumble, disconnect)');
