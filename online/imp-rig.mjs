// WISE² BLOCK WARZ — V11.1 Approved IMP Visual Rig Controller (Babylon.js SpriteManager)
// Renders the ACTUAL APPROVED studio IMP artwork (assets/visual_v05/rig_atlases/{skin}_rig.webp)
// on an obsidian+colorway-lit pedestal beside the 3D playfield — ZERO generic procedural characters!
// Driven by a single authoritative ImpPresentation controller (30/60/120 FPS identical).

import { ImpPresentation } from './imp-presentation.mjs';

export const ASSET_VER = '11.1';

export const IMP_SKIN_MATERIALS = {
  ivory: {
    label: 'IVORY MARBLE',
    body: '#f2eee6',
    trim: '#e5b244',
    accent: '#00e5ff',
    standing: `/assets/visual_v05/imps/ivory_standing.webp?v=${ASSET_VER}`,
    standingPng: `/assets/visual_v05/imps/ivory_standing.png?v=${ASSET_VER}`,
    rigAtlas: `/assets/visual_v05/rig_atlases/ivory_rig.webp?v=${ASSET_VER}`,
    rigAtlasPng: `/assets/visual_v05/rig_atlases/ivory_rig.png?v=${ASSET_VER}`,
  },
  obsidian: {
    label: 'OBSIDIAN FORGED',
    body: '#0c0f15',
    trim: '#f0b840',
    accent: '#00ecff',
    standing: `/assets/visual_v05/imps/obsidian_standing.webp?v=${ASSET_VER}`,
    standingPng: `/assets/visual_v05/imps/obsidian_standing.png?v=${ASSET_VER}`,
    rigAtlas: `/assets/visual_v05/rig_atlases/obsidian_rig.webp?v=${ASSET_VER}`,
    rigAtlasPng: `/assets/visual_v05/rig_atlases/obsidian_rig.png?v=${ASSET_VER}`,
  },
  crimson: {
    label: 'CRIMSON FORGE',
    body: '#a80d24',
    trim: '#e0a93b',
    accent: '#ff334b',
    standing: `/assets/visual_v05/imps/crimson_standing.webp?v=${ASSET_VER}`,
    standingPng: `/assets/visual_v05/imps/crimson_standing.png?v=${ASSET_VER}`,
    rigAtlas: `/assets/visual_v05/rig_atlases/crimson_rig.webp?v=${ASSET_VER}`,
    rigAtlasPng: `/assets/visual_v05/rig_atlases/crimson_rig.png?v=${ASSET_VER}`,
  },
  cobalt: {
    label: 'COBALT REACTOR',
    body: '#1142c4',
    trim: '#d4dde8',
    accent: '#38b6ff',
    standing: `/assets/visual_v05/imps/cobalt_standing.webp?v=${ASSET_VER}`,
    standingPng: `/assets/visual_v05/imps/cobalt_standing.png?v=${ASSET_VER}`,
    rigAtlas: `/assets/visual_v05/rig_atlases/cobalt_rig.webp?v=${ASSET_VER}`,
    rigAtlasPng: `/assets/visual_v05/rig_atlases/cobalt_rig.png?v=${ASSET_VER}`,
  },
  phantom: {
    label: 'PHANTOM AMETHYST',
    body: '#551a9c',
    trim: '#dadfe8',
    accent: '#b77dff',
    standing: `/assets/visual_v05/imps/phantom_standing.webp?v=${ASSET_VER}`,
    standingPng: `/assets/visual_v05/imps/phantom_standing.png?v=${ASSET_VER}`,
    rigAtlas: `/assets/visual_v05/rig_atlases/phantom_rig.webp?v=${ASSET_VER}`,
    rigAtlasPng: `/assets/visual_v05/rig_atlases/phantom_rig.png?v=${ASSET_VER}`,
  },
  emerald: {
    label: 'EMERALD TEMPLE',
    body: '#0a7346',
    trim: '#e2ad3e',
    accent: '#27d88a',
    standing: `/assets/visual_v05/imps/emerald_standing.webp?v=${ASSET_VER}`,
    standingPng: `/assets/visual_v05/imps/emerald_standing.png?v=${ASSET_VER}`,
    rigAtlas: `/assets/visual_v05/rig_atlases/emerald_rig.webp?v=${ASSET_VER}`,
    rigAtlasPng: `/assets/visual_v05/rig_atlases/emerald_rig.png?v=${ASSET_VER}`,
  },
};

// Exact frame layout matching assets/visual_v05/rig_atlases/manifest.json (10x10 grid, 384px cells, 92 frames)
export const RIG_CLIPS = Object.freeze({
  idle: { start: 0, count: 8, fps: 8, loop: true },
  walk: { start: 8, count: 12, fps: 12, loop: true },
  run: { start: 20, count: 12, fps: 16, loop: true },
  takeoff: { start: 32, count: 6, fps: 18, loop: false, next: 'airborne' },
  airborne: { start: 38, count: 8, fps: 12, loop: true },
  land: { start: 46, count: 6, fps: 18, loop: false, next: 'idle' },
  // Seated falls back cleanly to approved idle frames (no standalone seated master supplied in handoff_05)
  sitDown: { start: 0, count: 8, fps: 8, loop: false, next: 'seated' },
  seated: { start: 0, count: 8, fps: 6, loop: true },
  standUp: { start: 0, count: 8, fps: 8, loop: false, next: 'idle' },
  perk: { start: 52, count: 12, fps: 18, loop: false, next: 'idle' },
  damage: { start: 64, count: 6, fps: 15, loop: false, next: 'idle' },
  victory: { start: 70, count: 12, fps: 12, loop: false, next: 'idle' },
  defeat: { start: 82, count: 10, fps: 10, loop: false },
});

export function createImpRig(scene, B, options = {}) {
  let currentSkin = IMP_SKIN_MATERIALS[options.skin] ? options.skin : 'obsidian';
  const basePos = options.position || { x: -3.25, y: 1.8, z: 0.55 };
  const spriteSize = options.spriteSize || 5.4;
  let reducedMotion = Boolean(options.reducedMotion);
  let visible = options.visible !== false;
  let disposed = false;

  // Forged obsidian pedestal beneath the approved IMP sprite (cleanly outside 10x20 grid)
  const root = new B.TransformNode('impPedestalRoot', scene);
  root.position.set(basePos.x, basePos.y, basePos.z);

  const pedMat = new B.PBRMaterial('impPedMat', scene);
  pedMat.albedoColor = B.Color3.FromHexString('#0d121a');
  pedMat.metallic = 0.78;
  pedMat.roughness = 0.28;

  const ringMat = new B.StandardMaterial('impPedRingMat', scene);
  ringMat.disableLighting = true;

  const pedestal = B.MeshBuilder.CreateCylinder(
    'impPedestal',
    { diameterTop: 3.1, diameterBottom: 3.6, height: 0.34, tessellation: 28 },
    scene
  );
  pedestal.position.set(0, -0.17, 0);
  pedestal.material = pedMat;
  pedestal.parent = root;

  const pedestalRing = B.MeshBuilder.CreateTorus(
    'impPedestalRing',
    { diameter: 3.22, thickness: 0.08, tessellation: 32 },
    scene
  );
  pedestalRing.position.set(0, 0.02, 0);
  pedestalRing.material = ringMat;
  pedestalRing.parent = root;

  let spriteManager = null;
  let sprite = null;
  let loadedAtlasUrl = '';

  function mountApprovedSprite(skinName) {
    const key = IMP_SKIN_MATERIALS[skinName] ? skinName : 'obsidian';
    currentSkin = key;
    const spec = IMP_SKIN_MATERIALS[key];
    ringMat.emissiveColor = B.Color3.FromHexString(spec.accent);

    if (sprite) {
      sprite.dispose();
      sprite = null;
    }
    if (spriteManager) {
      spriteManager.dispose();
      spriteManager = null;
    }

    loadedAtlasUrl = spec.rigAtlas;
    spriteManager = new B.SpriteManager(
      'impApprovedMgr_' + key,
      loadedAtlasUrl,
      1,
      { width: 384, height: 384 },
      scene
    );
    sprite = new B.Sprite('impApprovedSprite_' + key, spriteManager);
    sprite.width = spriteSize;
    sprite.height = spriteSize;
    sprite.position.set(basePos.x, basePos.y + spriteSize * 0.44, basePos.z - 0.15);
    sprite.cellIndex = 0;
    sprite.isVisible = visible;
  }

  mountApprovedSprite(currentSkin);

  let rigClock = 0;

  // Single authoritative ImpPresentation controller (never mirrored, frame-rate independent)
  const controller = new ImpPresentation({
    clips: RIG_CLIPS,
    initial: { ...basePos },
    smoothing: 14,
    snapDistance: 6,
    apply: ({ position, frame, state }) => {
      if (!sprite || disposed) return;
      root.position.set(position.x, position.y, position.z);
      let bobY = 0;
      let swayX = 0;
      let scaleX = 1;
      let scaleY = 1;
      let angle = 0;
      if (!reducedMotion) {
        const beat = Math.abs(Math.sin(rigClock * 3.8));
        if (state === 'perk' || state === 'victory') {
          bobY = 0.28 + Math.abs(Math.sin(rigClock * 8.5)) * 0.42;
          scaleX = 1.05;
          scaleY = 1.07;
          angle = Math.sin(rigClock * 7.5) * 0.08;
        } else if (state === 'takeoff' || state === 'airborne') {
          bobY = 0.48 + Math.sin(rigClock * 6.0) * 0.16;
          scaleX = 0.96;
          scaleY = 1.06;
        } else if (state === 'damage') {
          swayX = Math.sin(rigClock * 34.0) * 0.22;
          angle = Math.sin(rigClock * 28.0) * 0.12;
        } else {
          bobY = beat * 0.14;
          scaleX = 1 + (1 - beat) * 0.025;
          scaleY = 1 + beat * 0.025;
          angle = Math.sin(rigClock * 1.9) * 0.035;
        }
        pedestalRing.scaling.set(1 + beat * 0.04, 1 + beat * 0.04, 1);
      }
      sprite.position.set(position.x + swayX, position.y + spriteSize * 0.44 + bobY, position.z - 0.15);
      sprite.width = spriteSize * scaleX;
      sprite.height = spriteSize * scaleY;
      sprite.angle = angle;
      sprite.cellIndex = reducedMotion ? 0 : frame;
      sprite.invertU = false; // NEVER mirror W² emblem!
    },
  });

  const observer = scene.onBeforeRenderObservable.add(() => {
    if (!disposed) {
      const dt = scene.getEngine().getDeltaTime();
      if (!reducedMotion) rigClock += Math.min(0.1, Math.max(0, dt / 1000));
      controller.update(dt);
    }
  });

  return {
    controller,
    root,
    setSkin(nextSkin) {
      if (disposed || !IMP_SKIN_MATERIALS[nextSkin] || nextSkin === currentSkin) return;
      mountApprovedSprite(nextSkin);
    },
    setVisible(flag) {
      visible = Boolean(flag);
      root.setEnabled(visible);
      if (sprite) sprite.isVisible = visible;
    },
    setState(state, eventId) {
      if (!disposed) return controller.setState(state, eventId);
      return false;
    },
    snapshot(snap) {
      if (!disposed) return controller.snapshot(snap);
      return false;
    },
    reset() {
      controller.seq = -1;
      controller.lastEvent = -1;
      controller.state = 'idle';
      controller.time = 0;
    },
    setReducedMotion(flag) {
      reducedMotion = Boolean(flag);
    },
    getState() {
      return {
        mode: 'approved-v05-sprite-rig',
        skin: currentSkin,
        atlasUrl: loadedAtlasUrl,
        state: controller.state,
        seq: controller.seq,
        lastEvent: controller.lastEvent,
        frameCount: 92,
        disposed,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.onBeforeRenderObservable.remove(observer);
      if (sprite) sprite.dispose();
      if (spriteManager) spriteManager.dispose();
      pedMat.dispose();
      ringMat.dispose();
      root.dispose(false, true);
    },
  };
}
