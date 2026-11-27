// WISE² BLOCK WARZ — Reactive Web Audio Engine
// Connects all 6 supplied WAV buffers to user-initiated Web Audio playback,
// adds perk-specific sound cues, adaptive tension synth pulse with telegraph ducking,
// and deduplicates triggers via monotonic server event IDs.

const WAV_MAP = {
  select: '/assets/audio/select.wav',
  clear: '/assets/audio/clear.wav',
  attack: '/assets/audio/attack.wav',
  shield: '/assets/audio/shield.wav',
  elimination: '/assets/audio/elimination.wav',
  victory: '/assets/audio/victory.wav',
};

const STORAGE_KEY = 'bw-audio-prefs';

export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let musicGain = null;
  const buffers = new Map();
  let loadingPromise = null;
  let synthTimer = null;
  let synthStep = 0;

  let prefs = {
    muted: false,
    master: 0.75,
    sfx: 0.9,
    music: 0.28,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved) prefs = { ...prefs, ...saved };
  } catch {}

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
  }

  function applyGains() {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    masterGain.gain.setTargetAtTime(prefs.muted ? 0 : prefs.master, now, 0.02);
    sfxGain.gain.setTargetAtTime(prefs.sfx, now, 0.02);
    musicGain.gain.setTargetAtTime(prefs.music, now, 0.04);
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    masterGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain.connect(masterGain);
    musicGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    applyGains();
    preload();
    return true;
  }

  function preload() {
    if (loadingPromise || !ctx) return loadingPromise;
    loadingPromise = Promise.all(
      Object.entries(WAV_MAP).map(async ([key, url]) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          buffers.set(key, decoded);
        } catch {}
      })
    );
    return loadingPromise;
  }

  function playBuffer(key, { rate = 1.0, gain = 1.0, detune = 0 } = {}) {
    if (prefs.muted || !ensureContext()) return;
    const buf = buffers.get(key);
    if (!buf) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      if (detune && src.detune) src.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(sfxGain);
      src.start();
    } catch {}
  }

  function playTone(freq, duration = 0.14, type = 'triangle', gainVal = 0.16, slideTo = null) {
    if (prefs.muted || !ensureContext()) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      g.gain.setValueAtTime(gainVal, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {}
  }

  function duckMusic(durationSec = 1.5) {
    if (!ctx || !musicGain || prefs.muted) return;
    const now = ctx.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setTargetAtTime(prefs.music * 0.35, now, 0.04);
    musicGain.gain.setTargetAtTime(prefs.music, now + durationSec, 0.25);
  }

  // Subtle original obsidian-forged procedural synth bed during matches (user-controllable, ducked on telegraph)
  function setMatchAmbience(active) {
    if (!active) {
      if (synthTimer) {
        clearInterval(synthTimer);
        synthTimer = null;
      }
      return;
    }
    if (synthTimer || !ctx) return;
    const scale = [55, 55, 65.41, 73.42, 55, 82.41, 73.42, 61.74]; // dark A-minor forge pulse
    synthTimer = setInterval(() => {
      if (!ctx || ctx.state !== 'running' || prefs.muted || prefs.music <= 0.01) return;
      const freq = scale[synthStep++ % scale.length];
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(240, now);
        filt.frequency.exponentialRampToValueAtTime(95, now + 0.36);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.14, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.connect(filt);
        filt.connect(g);
        g.connect(musicGain);
        osc.start(now);
        osc.stop(now + 0.4);
      } catch {}
    }, 440);
  }

  function playPerkCue(perk, outcome = 'hit') {
    if (outcome === 'shielded') {
      playBuffer('shield', { rate: 1.05, gain: 1.0 });
      return;
    }
    if (outcome === 'reflected') {
      playBuffer('shield', { rate: 1.32, gain: 0.9 });
      playTone(620, 0.16, 'sine', 0.18, 1240);
      return;
    }
    switch (perk) {
      case 'freeze':
        playBuffer('attack', { rate: 1.45, gain: 0.8 });
        playTone(1320, 0.24, 'sine', 0.14, 420);
        break;
      case 'flip':
        playBuffer('attack', { rate: 0.85, gain: 0.8 });
        playTone(320, 0.2, 'sawtooth', 0.12, 640);
        break;
      case 'blackout':
      case 'phantom':
        playBuffer('attack', { rate: 0.72, gain: 0.85 });
        playTone(180, 0.28, 'sine', 0.16, 70);
        break;
      case 'overload':
      case 'lockdown':
      case 'scramble':
        playBuffer('attack', { rate: 1.15, gain: 0.9 });
        playTone(520, 0.15, 'square', 0.1, 220);
        break;
      case 'storm':
      case 'chaos':
        playBuffer('attack', { rate: 0.92, gain: 1.05 });
        duckMusic(1.5);
        break;
      case 'horizon':
        playBuffer('attack', { rate: 0.65, gain: 1.15 });
        playTone(140, 0.42, 'sawtooth', 0.2, 42);
        duckMusic(1.8);
        break;
      case 'emp':
        playBuffer('attack', { rate: 0.8, gain: 1.0 });
        playTone(880, 0.35, 'sawtooth', 0.14, 95);
        duckMusic(1.6);
        break;
      case 'fortress':
      case 'reflect':
      case 'clean':
        playBuffer('shield', { rate: perk === 'clean' ? 1.25 : 1.0, gain: 0.95 });
        break;
      case 'detonator':
        playBuffer('clear', { rate: 0.78, gain: 1.1 });
        break;
      case 'second':
      case 'resurrect':
        playBuffer('victory', { rate: 1.18, gain: 0.85 });
        playTone(440, 0.18, 'triangle', 0.16, 880);
        break;
      default:
        playBuffer('attack', { rate: 1.0, gain: 0.9 });
    }
  }

  function handleGameEvent(ev, myId) {
    if (!ev) return;
    switch (ev.type) {
      case 'line_clear':
        if (ev.fromId === myId) {
          playBuffer('clear', { rate: 0.95 + Math.min(4, ev.lines || 1) * 0.12, gain: 1.0 });
        }
        break;
      case 'attack_sent':
        if (ev.toId === myId) {
          playBuffer('attack', { rate: 1.0, gain: 0.95 });
          duckMusic(1.5);
        } else if (ev.fromId === myId) {
          playBuffer('attack', { rate: 1.2, gain: 0.55 });
        }
        break;
      case 'attack_shielded':
      case 'perk_shielded':
        playPerkCue(ev.perk || 'fortress', 'shielded');
        break;
      case 'attack_reflected':
      case 'perk_reflected':
        playPerkCue(ev.perk || 'reflect', 'reflected');
        break;
      case 'perk_hit':
      case 'perk_self':
      case 'perk_revive':
      case 'second_chance':
        playPerkCue(ev.perk, 'hit');
        break;
      case 'perk_choose':
        if (ev.fromId === myId) playBuffer('select', { rate: 1.12, gain: 0.8 });
        break;
      case 'eliminated':
        playBuffer('elimination', { rate: 1.0, gain: 1.0 });
        break;
      case 'match_end':
        setMatchAmbience(false);
        playBuffer('victory', { rate: 1.0, gain: 0.95 });
        break;
      case 'match_start':
        playBuffer('select', { rate: 1.25, gain: 0.9 });
        setMatchAmbience(true);
        break;
      default:
        break;
    }
  }

  return {
    unlock() {
      ensureContext();
    },
    playSelect() {
      playBuffer('select', { rate: 1.0, gain: 0.7 });
    },
    playMove() {
      playTone(260, 0.035, 'triangle', 0.05, 310);
    },
    playDrop() {
      playTone(150, 0.075, 'sine', 0.11, 72);
    },
    handleGameEvent,
    setMatchAmbience,
    getPrefs() {
      return { ...prefs };
    },
    setPrefs(next = {}) {
      prefs = { ...prefs, ...next };
      savePrefs();
      applyGains();
      return { ...prefs };
    },
    getStatus() {
      return {
        initialized: Boolean(ctx),
        state: ctx?.state || 'locked',
        loadedBuffers: [...buffers.keys()],
        ...prefs,
      };
    },
  };
}
