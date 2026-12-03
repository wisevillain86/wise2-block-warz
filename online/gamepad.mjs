// WISE² BLOCK WARZ — Standard Gamepad / Wireless Xbox Controller Input Engine
// Supports Xbox Series X|S, Xbox One, Xbox 360, and any W3C Standard Gamepad over Bluetooth or USB.

export const XBOX_CONTROLS_LEGEND = [
  { input: 'D-Pad / Left Stick ◀ ▶', action: 'Move Left / Right' },
  { input: 'D-Pad / Left Stick ▼', action: 'Soft Drop' },
  { input: 'D-Pad ▲ or X', action: 'Hard Drop' },
  { input: 'A / B', action: 'Rotate CW / CCW' },
  { input: 'LB or LT', action: 'Hold Piece' },
  { input: 'RB', action: 'Cycle Target' },
  { input: 'Y or RT', action: 'Use / Claim Perk' },
  { input: 'View (Back) / RS', action: 'IMP Emote' },
  { input: 'Menu (Start)', action: 'Start / Rematch' },
];

export const DEFAULT_GAMEPAD_CONFIG = {
  deadzoneX: 0.45,
  deadzoneY: 0.5,
  triggerThreshold: 0.45,
  dasMs: 150,
  arrMs: 55,
  softDropDasMs: 70,
  softDropArrMs: 45,
};

function isPressed(btn, threshold = 0.45) {
  if (!btn) return false;
  if (typeof btn === 'number') return btn >= threshold;
  return Boolean(btn.pressed) || (typeof btn.value === 'number' && btn.value >= threshold);
}

export function formatGamepadName(id = '') {
  const s = String(id || '').trim();
  if (!s) return 'Standard Controller';
  if (/xbox|xinput|045e/i.test(s)) return 'Xbox Controller';
  if (/dualsense|dualshock|playstation|054c/i.test(s)) return 'PlayStation Controller';
  if (/pro controller|nintendo|057e/i.test(s)) return 'Nintendo Controller';
  return s.replace(/\s*\([^)]*\)\s*/g, ' ').trim().slice(0, 32) || 'Gamepad';
}

export function readGamepadSnapshot(gp, cfg = DEFAULT_GAMEPAD_CONFIG) {
  if (!gp || !gp.connected) return null;
  const b = gp.buttons || [];
  const axes = gp.axes || [];
  const ax = Number(axes[0] || 0);
  const ay = Number(axes[1] || 0);
  const t = cfg.triggerThreshold;

  const left = isPressed(b[14], t) || ax < -cfg.deadzoneX;
  const right = isPressed(b[15], t) || ax > cfg.deadzoneX;
  const down = isPressed(b[13], t) || ay > cfg.deadzoneY;
  // Never map Left Stick Up to Hard Drop to prevent accidental drops during fast horizontal play.
  const drop = isPressed(b[12], t) || isPressed(b[2], t);
  const rotate = isPressed(b[0], t);
  const rotate_ccw = isPressed(b[1], t);
  const hold = isPressed(b[4], t) || isPressed(b[6], t);
  const cycleTarget = isPressed(b[5], t);
  const usePerk = isPressed(b[3], t) || isPressed(b[7], t);
  const emote = isPressed(b[8], t) || isPressed(b[11], t);
  const start = isPressed(b[9], t);

  return {
    left: left && !right,
    right: right && !left,
    down,
    drop,
    rotate,
    rotate_ccw,
    hold,
    cycleTarget,
    usePerk,
    emote,
    start,
  };
}

export function createGamepadController({
  getGamepads = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []),
  onAction = () => {},
  onConnectionChange = () => {},
  config = {},
} = {}) {
  const cfg = { ...DEFAULT_GAMEPAD_CONFIG, ...config };
  let activeIndex = null;
  let activeId = null;
  let prev = null;
  const repeatTimers = {
    left: { held: false, nextAt: 0 },
    right: { held: false, nextAt: 0 },
    down: { held: false, nextAt: 0 },
  };

  function selectGamepad(pads) {
    const list = Array.from(pads || []).filter((p) => p && p.connected);
    if (!list.length) return null;
    if (activeIndex !== null) {
      const same = list.find((p) => p.index === activeIndex);
      if (same) return same;
    }
    const preferred = list.find((p) => /xbox|xinput|045e/i.test(p.id || '')) || list[0];
    return preferred;
  }

  function resetTimers() {
    for (const k of ['left', 'right', 'down']) {
      repeatTimers[k].held = false;
      repeatTimers[k].nextAt = 0;
    }
    prev = null;
  }

  function poll(now = performance.now()) {
    let pads;
    try {
      pads = getGamepads();
    } catch {
      pads = [];
    }
    const gp = selectGamepad(pads);
    const nextIndex = gp ? gp.index : null;
    const nextId = gp ? gp.id || 'Standard Controller' : null;

    if (nextIndex !== activeIndex || nextId !== activeId) {
      activeIndex = nextIndex;
      activeId = nextId;
      resetTimers();
      onConnectionChange(getStatus());
    }

    if (!gp) return [];
    const snap = readGamepadSnapshot(gp, cfg);
    if (!snap) return [];

    const emitted = [];
    const emit = (action) => {
      emitted.push(action);
      onAction(action, gp);
    };

    // Directional DAS / ARR repeat handling
    for (const dir of ['left', 'right', 'down']) {
      const st = repeatTimers[dir];
      const das = dir === 'down' ? cfg.softDropDasMs : cfg.dasMs;
      const arr = dir === 'down' ? cfg.softDropArrMs : cfg.arrMs;
      if (snap[dir]) {
        if (!st.held) {
          st.held = true;
          st.nextAt = now + das;
          emit(dir);
        } else if (now >= st.nextAt) {
          st.nextAt = now + arr;
          emit(dir);
        }
      } else {
        st.held = false;
        st.nextAt = 0;
      }
    }

    // Rising-edge actions (never auto-repeat)
    const edgeActions = ['rotate', 'rotate_ccw', 'drop', 'hold', 'cycleTarget', 'usePerk', 'emote', 'start'];
    for (const act of edgeActions) {
      if (snap[act] && !(prev && prev[act])) {
        emit(act);
      }
    }

    prev = snap;
    return emitted;
  }

  function rumble(strong = 0.35, duration = 70, weak = 0.15) {
    try {
      const pads = getGamepads();
      const gp = selectGamepad(pads);
      const act = gp?.vibrationActuator;
      if (act && typeof act.playEffect === 'function') {
        act.playEffect('dual-rumble', {
          startDelay: 0,
          duration,
          weakMagnitude: Math.max(0, Math.min(1, weak)),
          strongMagnitude: Math.max(0, Math.min(1, strong)),
        });
        return true;
      }
    } catch {}
    return false;
  }

  function getStatus() {
    return {
      connected: activeIndex !== null,
      index: activeIndex,
      id: activeId,
      label: activeId ? formatGamepadName(activeId) : null,
    };
  }

  return {
    poll,
    rumble,
    getStatus,
    reset: resetTimers,
  };
}
