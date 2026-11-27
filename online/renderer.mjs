// WISE² BLOCK WARZ — OBSIDIAN // FORGED Babylon.js 3D Renderer
// Integrates all 6 Phase 2 arena stages, energy pylons, chamfered obsidian block GLBs,
// board frame, carbon weave texture, cinematic PBR lighting, glow, particles, and clean GPU disposal.
// Canvas 2D remains an instant lightweight fallback for low-power devices or WebGL unavailability.

export const STAGES = {
  forge: {
    name: 'Forge Reactor',
    file: 'stage_forge.glb',
    pylon: 'energy_pylon_cyan.glb',
    accent: '#00d9ff',
    secondary: '#1d4c66',
    clear: [0.024, 0.036, 0.058, 1],
  },
  neon: {
    name: 'Neon District',
    file: 'stage_neon.glb',
    pylon: 'energy_pylon_violet.glb',
    accent: '#a067ff',
    secondary: '#00d9ff',
    clear: [0.032, 0.022, 0.062, 1],
  },
  horizon: {
    name: 'Event Horizon',
    file: 'stage_horizon.glb',
    pylon: 'energy_pylon_blue.glb',
    accent: '#345fff',
    secondary: '#00d9ff',
    clear: [0.018, 0.028, 0.068, 1],
  },
  distorted: {
    name: 'Distorted Dimension',
    file: 'stage_distorted.glb',
    pylon: 'energy_pylon_red.glb',
    accent: '#d51e36',
    secondary: '#345fff',
    clear: [0.052, 0.02, 0.04, 1],
  },
  temple: {
    name: 'Silent Temple',
    file: 'stage_temple.glb',
    pylon: 'energy_pylon_green.glb',
    accent: '#27d88a',
    secondary: '#8ad8c4',
    clear: [0.018, 0.046, 0.042, 1],
  },
  championship: {
    name: 'Championship Arena',
    file: 'stage_championship.glb',
    pylon: 'energy_pylon_gold.glb',
    accent: '#eab846',
    secondary: '#00d9ff',
    clear: [0.042, 0.034, 0.02, 1],
  },
};

const BLOCK_FILES = [
  'obsidian_cyan.glb',   // 1: I
  'obsidian_gold.glb',   // 2: O
  'obsidian_violet.glb', // 3: T
  'obsidian_blue.glb',   // 4: J
  'obsidian_ivory.glb',  // 5: L
  'obsidian_green.glb',  // 6: S
  'obsidian_red.glb',    // 7: Z
];

const BLOCK_COLORS = [
  '#00d9ff',
  '#eab846',
  '#a067ff',
  '#345fff',
  '#ff8734',
  '#27d88a',
  '#d51e36',
  '#5d6878',
];

const RIM_COLORS = {
  'titanium-standard': '#bfc8d4',
  'cyan-forged': '#00d9ff',
  'obsidian-carbon': '#4d5b6a',
  'crimson-pulse': '#d51e36',
  'emerald-circuit': '#27d88a',
  'championship-gold': '#eab846',
};

const TRAIL_COLORS = {
  'cyan-spark': '#00d9ff',
  'plasma-arc': '#a067ff',
  'prism-burst': '#eab846',
  'void-dissolve': '#d51e36',
};

export async function createRenderer(canvas, options = {}) {
  const B = await import('/vendor/babylon.mjs');
  let disposed = false;
  let stageKey = STAGES[options.stage] ? options.stage : 'forge';
  let quality = options.quality === '3d-low' ? '3d-low' : '3d';
  let reducedMotion = Boolean(options.reducedMotion);
  let disableFlashes = Boolean(options.disableFlashes);
  let rimTheme = options.rimTheme || 'titanium-standard';
  let trailTheme = options.trailTheme || 'cyan-spark';

  const engine = new B.Engine(canvas, quality !== '3d-low', {
    preserveDrawingBuffer: true,
    stencil: true,
    powerPreference: quality === '3d-low' ? 'low-power' : 'high-performance',
    failIfMajorPerformanceCaveat: false,
  });

  const applyScaling = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, quality === '3d-low' ? 1 : 2);
    engine.setHardwareScalingLevel(quality === '3d-low' ? 1.35 : 1 / dpr);
  };
  applyScaling();

  const onContextLost = (ev) => {
    ev.preventDefault();
    if (typeof options.onFallback === 'function') {
      options.onFallback('WebGL context lost; switched to Canvas 2D fallback');
    }
  };
  canvas.addEventListener('webglcontextlost', onContextLost, false);

  const scene = new B.Scene(engine);
  const stageMeta = STAGES[stageKey];
  scene.clearColor = new B.Color4(...stageMeta.clear);

  // Camera placed at -Z looking toward +Z so +X is right, +Y is up, and glTF +Z faces the player.
  const baseCamPos = new B.Vector3(5, 10.4, -28.5);
  const camTarget = new B.Vector3(5, 9.8, 0);
  const camera = new B.FreeCamera('bwCamera', baseCamPos.clone(), scene);
  camera.setTarget(camTarget);
  camera.fov = 0.82;
  camera.minZ = 0.5;
  camera.maxZ = 150;

  // Cinematic OBSIDIAN // FORGED lighting rig
  const hemi = new B.HemisphericLight('hemiFill', new B.Vector3(0, 1, -0.5), scene);
  hemi.intensity = 0.65;
  hemi.diffuse = B.Color3.FromHexString('#cde8ff');
  hemi.groundColor = B.Color3.FromHexString('#121926');

  const keyLight = new B.DirectionalLight('keyDir', new B.Vector3(-0.35, -0.75, 0.85), scene);
  keyLight.intensity = 1.65;
  keyLight.diffuse = B.Color3.FromHexString('#eef6ff');

  const accentLight = new B.PointLight('accentPoint', new B.Vector3(5, 11, -9), scene);
  accentLight.diffuse = B.Color3.FromHexString(stageMeta.accent);
  accentLight.intensity = 2.6;
  accentLight.range = 42;

  const rimLightL = new B.PointLight('rimL', new B.Vector3(-3.5, 10, 2), scene);
  rimLightL.diffuse = B.Color3.FromHexString(stageMeta.accent);
  rimLightL.intensity = 2.2;
  rimLightL.range = 28;

  const rimLightR = new B.PointLight('rimR', new B.Vector3(13.5, 10, 2), scene);
  rimLightR.diffuse = B.Color3.FromHexString(stageMeta.secondary);
  rimLightR.intensity = 2.2;
  rimLightR.range = 28;

  let glowLayer = null;
  if (quality !== '3d-low') {
    glowLayer = new B.GlowLayer('bwGlow', scene, {
      mainTextureFixedSize: 128,
      blurKernelSize: 16,
    });
    glowLayer.intensity = 0.55;
  }

  // Carbon weave playfield backing + holographic grid lines
  const carbonTex = new B.Texture('/assets/phase2/carbon_weave.png', scene);
  carbonTex.uScale = 5;
  carbonTex.vScale = 10;

  const backMat = new B.PBRMaterial('backCarbonMat', scene);
  backMat.albedoTexture = carbonTex;
  backMat.albedoColor = B.Color3.FromHexString('#1a2230');
  backMat.metallic = 0.72;
  backMat.roughness = 0.42;

  const backplate = B.MeshBuilder.CreatePlane('boardBackplate', { width: 10.2, height: 20.2 }, scene);
  backplate.position.set(5, 10, 0.56);
  backplate.material = backMat;

  // Grid overlay lines (crisp cyan titanium grid behind blocks)
  const gridMat = new B.StandardMaterial('gridLineMat', scene);
  gridMat.emissiveColor = B.Color3.FromHexString('#295875');
  gridMat.disableLighting = true;
  gridMat.alpha = 0.62;
  const gridLines = [];
  for (let x = 0; x <= 10; x++) {
    const line = B.MeshBuilder.CreateBox('gv' + x, { width: 0.035, height: 20, depth: 0.02 }, scene);
    line.position.set(x, 10, 0.45);
    line.material = gridMat;
    line.freezeWorldMatrix();
    gridLines.push(line);
  }
  for (let y = 0; y <= 20; y++) {
    const line = B.MeshBuilder.CreateBox('gh' + y, { width: 10, height: 0.035, depth: 0.02 }, scene);
    line.position.set(5, y, 0.45);
    line.material = gridMat;
    line.freezeWorldMatrix();
    gridLines.push(line);
  }
  backplate.freezeWorldMatrix();

  // Rim accent bar (cosmetic reward vault finish)
  const rimMat = new B.PBRMaterial('rimTrimMat', scene);
  rimMat.albedoColor = B.Color3.FromHexString(RIM_COLORS[rimTheme] || '#bfc8d4');
  rimMat.emissiveColor = B.Color3.FromHexString(RIM_COLORS[rimTheme] || '#bfc8d4').scale(0.32);
  rimMat.metallic = 0.85;
  rimMat.roughness = 0.22;

  const rimGroup = new B.TransformNode('rimGroup', scene);
  const rimBars = [
    B.MeshBuilder.CreateBox('rimLBar', { width: 0.16, height: 20.4, depth: 0.32 }, scene),
    B.MeshBuilder.CreateBox('rimRBar', { width: 0.16, height: 20.4, depth: 0.32 }, scene),
    B.MeshBuilder.CreateBox('rimTBar', { width: 10.52, height: 0.16, depth: 0.32 }, scene),
    B.MeshBuilder.CreateBox('rimBBar', { width: 10.52, height: 0.16, depth: 0.32 }, scene),
  ];
  rimBars[0].position.set(-0.18, 10, 0.1);
  rimBars[1].position.set(10.18, 10, 0.1);
  rimBars[2].position.set(5, 20.18, 0.1);
  rimBars[3].position.set(5, -0.18, 0.1);
  for (const bar of rimBars) {
    bar.material = rimMat;
    bar.parent = rimGroup;
  }

  // Shield / Reflect holographic barrier around board
  const shieldMat = new B.StandardMaterial('shieldBarrierMat', scene);
  shieldMat.emissiveColor = B.Color3.FromHexString('#00d9ff');
  shieldMat.alpha = 0.28;
  shieldMat.disableLighting = true;
  shieldMat.wireframe = false;
  const shieldAura = B.MeshBuilder.CreateBox('shieldAura', { width: 10.9, height: 20.9, depth: 0.9 }, scene);
  shieldAura.position.set(5, 10, 0.05);
  shieldAura.material = shieldMat;
  shieldAura.isVisible = false;

  // Danger zone top-4-row pulse warning
  const dangerMat = new B.StandardMaterial('dangerZoneMat', scene);
  dangerMat.emissiveColor = B.Color3.FromHexString('#ff2942');
  dangerMat.alpha = 0.0;
  dangerMat.disableLighting = true;
  const dangerPlane = B.MeshBuilder.CreatePlane('dangerZone', { width: 10.05, height: 4.05 }, scene);
  dangerPlane.position.set(5, 18, 0.45);
  dangerPlane.material = dangerMat;

  // Incoming garbage telegraph gauge (outside right border of board)
  const telegraphMat = new B.StandardMaterial('telegraphMat', scene);
  telegraphMat.emissiveColor = B.Color3.FromHexString('#ff3b4e');
  telegraphMat.disableLighting = true;
  const telegraphBar = B.MeshBuilder.CreateBox('telegraphBar', { width: 0.28, height: 1, depth: 0.28 }, scene);
  telegraphBar.position.set(10.65, 0.5, 0.05);
  telegraphBar.material = telegraphMat;
  telegraphBar.isVisible = false;

  // Fallback PBR materials & instant box meshes while GLBs stream in
  const fallbackMats = BLOCK_COLORS.map((hex, i) => {
    const m = new B.PBRMaterial('fbBlock' + i, scene);
    m.albedoColor = B.Color3.FromHexString(hex);
    m.emissiveColor = B.Color3.FromHexString(hex).scale(i === 7 ? 0.06 : 0.28);
    m.metallic = i === 7 ? 0.78 : 0.55;
    m.roughness = i === 7 ? 0.45 : 0.24;
    return m;
  });

  // Ghost piece indicators (4 cells, hidden when phantom effect active)
  const ghostMat = new B.StandardMaterial('ghostMat', scene);
  ghostMat.emissiveColor = B.Color3.FromHexString('#00d9ff');
  ghostMat.alpha = 0.32;
  ghostMat.disableLighting = true;
  const ghostCells = Array.from({ length: 4 }, (_, i) => {
    const g = B.MeshBuilder.CreateBox('ghost' + i, { size: 0.9, depth: 0.48 }, scene);
    g.material = ghostMat;
    g.setEnabled(false);
    return g;
  });

  // Line-clear sweep VFX bars (up to 4 simultaneous cleared rows)
  const sweepMat = new B.StandardMaterial('sweepMat', scene);
  sweepMat.emissiveColor = B.Color3.FromHexString('#00f0ff');
  sweepMat.disableLighting = true;
  sweepMat.alpha = 0;
  const sweepBars = Array.from({ length: 4 }, (_, i) => {
    const s = B.MeshBuilder.CreateBox('sweep' + i, { width: 10.4, height: 0.92, depth: 0.9 }, scene);
    s.material = sweepMat;
    s.setEnabled(false);
    return s;
  });
  let activeSweeps = [];

  // Particle system for line clear / impact bursts (procedural soft glow dot texture)
  const pTex = new B.DynamicTexture('pGlowTex', 64, scene, false);
  const pCtx = pTex.getContext();
  const pGrad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pGrad.addColorStop(0, 'rgba(255,255,255,1)');
  pGrad.addColorStop(0.4, 'rgba(0,217,255,0.75)');
  pGrad.addColorStop(1, 'rgba(0,0,0,0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 64, 64);
  pTex.update();

  const particles = new B.ParticleSystem('bwParticles', quality === '3d-low' ? 40 : 160, scene);
  particles.particleTexture = pTex;
  particles.emitter = new B.Vector3(5, 10, -0.5);
  particles.minEmitBox = new B.Vector3(-4.5, -0.3, -0.2);
  particles.maxEmitBox = new B.Vector3(4.5, 0.3, 0.2);
  particles.minSize = 0.14;
  particles.maxSize = 0.42;
  particles.minLifeTime = 0.25;
  particles.maxLifeTime = 0.65;
  particles.emitRate = 0;
  particles.minEmitPower = 2.2;
  particles.maxEmitPower = 6.5;
  particles.direction1 = new B.Vector3(-3, 2, -3);
  particles.direction2 = new B.Vector3(3, 5, -1);
  particles.gravity = new B.Vector3(0, -9, 0);
  particles.start();

  // Asset management: pre-allocated cell pool + GLB containers (native glTF multi-part instancing)
  const containers = [];
  let stageContainer = null;
  let stageRoot = null;
  let pylonContainer = null;
  let pylonNodes = [];
  let frameContainer = null;
  const blockContainers = new Array(8).fill(null); // AssetContainers for values 1..7 (+8 garbage)
  const glbPools = Array.from({ length: 8 }, () => []); // reusable TransformNode instances per color
  let glbBlocksReady = false;
  let assetsLoaded = { frame: false, stage: false, pylons: false, blocks: 0 };

  // Fallback box pool (200 cells) used until GLB block templates finish loading
  const fallbackBoxes = Array.from({ length: 200 }, (_, i) => {
    const m = B.MeshBuilder.CreateBox('fbCell' + i, { width: 0.92, height: 0.92, depth: 0.62 }, scene);
    m.position.set((i % 10) + 0.5, 19.5 - Math.floor(i / 10), 0);
    m.setEnabled(false);
    return m;
  });

  function computeHierarchyBounds(rootNode) {
    rootNode.computeWorldMatrix(true);
    const meshes = rootNode.getChildMeshes(false);
    let min = new B.Vector3(Infinity, Infinity, Infinity);
    let max = new B.Vector3(-Infinity, -Infinity, -Infinity);
    for (const m of meshes) {
      m.computeWorldMatrix(true);
      const bi = m.getBoundingInfo();
      min = B.Vector3.Minimize(min, bi.boundingBox.minimumWorld);
      max = B.Vector3.Maximize(max, bi.boundingBox.maximumWorld);
    }
    if (!Number.isFinite(min.x)) {
      return { min: new B.Vector3(-1, -1, -1), max: new B.Vector3(1, 1, 1), size: new B.Vector3(2, 2, 2), center: B.Vector3.Zero() };
    }
    return { min, max, size: max.subtract(min), center: min.add(max).scale(0.5) };
  }

  async function loadFrame() {
    try {
      const container = await B.SceneLoader.LoadAssetContainerAsync('/assets/meshes/', 'board_frame.glb', scene);
      if (disposed) { container.dispose(); return; }
      container.addAllToScene();
      frameContainer = container;
      const root = new B.TransformNode('boardFrameRoot', scene);
      for (const m of container.rootNodes) m.parent = root;
      // Place frame backing strictly behind the z=0 playfield blocks so active cells are 100% unobstructed
      root.position.set(5, 10, 0.92);
      assetsLoaded.frame = true;
    } catch {
      // Rim bars remain clean structural frame fallback
    }
  }

  async function loadBlockTemplates() {
    const loaded = [];
    for (let i = 0; i < BLOCK_FILES.length; i++) {
      try {
        const container = await B.SceneLoader.LoadAssetContainerAsync('/assets/phase2/', BLOCK_FILES[i], scene);
        if (disposed) { container.dispose(); return; }
        containers.push(container);
        for (const mat of container.materials || []) {
          if (mat && mat.emissiveColor && (mat.emissiveColor.r + mat.emissiveColor.g + mat.emissiveColor.b) > 0.05) {
            mat.emissiveIntensity = 1.5;
          }
        }
        blockContainers[i] = container;
        assetsLoaded.blocks++;
        loaded.push(i);
      } catch {
        // Fallback box remains active if a GLB fails to load
      }
    }
    // Load ivory GLB separately for forged gunmetal garbage rows (value 8)
    try {
      const gCont = await B.SceneLoader.LoadAssetContainerAsync('/assets/phase2/', 'obsidian_ivory.glb', scene);
      if (!disposed) {
        containers.push(gCont);
        for (const m of gCont.meshes) {
          if (m.getTotalVertices && m.getTotalVertices() > 0) m.material = fallbackMats[7];
        }
        blockContainers[7] = gCont;
      } else {
        gCont.dispose();
      }
    } catch {}

    glbBlocksReady = loaded.length === BLOCK_FILES.length;
    if (glbBlocksReady) {
      for (const fb of fallbackBoxes) fb.setEnabled(false);
    }
  }

  async function loadStage(nextStageKey) {
    const key = STAGES[nextStageKey] ? nextStageKey : 'forge';
    stageKey = key;
    const meta = STAGES[key];

    // Dispose previous stage and pylon containers cleanly to prevent GPU memory leaks
    if (stageContainer) {
      stageContainer.removeAllFromScene();
      stageContainer.dispose();
      stageContainer = null;
    }
    if (stageRoot) {
      stageRoot.dispose();
      stageRoot = null;
    }
    if (pylonContainer) {
      pylonContainer.removeAllFromScene();
      pylonContainer.dispose();
      pylonContainer = null;
    }
    for (const n of pylonNodes) n.dispose();
    pylonNodes = [];

    scene.clearColor = new B.Color4(...meta.clear);
    accentLight.diffuse = B.Color3.FromHexString(meta.accent);
    rimLightL.diffuse = B.Color3.FromHexString(meta.accent);
    rimLightR.diffuse = B.Color3.FromHexString(meta.secondary);
    assetsLoaded.stage = false;
    assetsLoaded.pylons = false;

    try {
      const container = await B.SceneLoader.LoadAssetContainerAsync('/assets/phase2/', meta.file, scene);
      if (disposed) { container.dispose(); return; }
      container.addAllToScene();
      stageContainer = container;

      const root = new B.TransformNode('stageRoot_' + key, scene);
      stageRoot = root;
      for (const rn of container.rootNodes) rn.parent = root;

      // Stage GLBs are authored in Z-up; rotate -PI/2 on X to align with Babylon Y-up
      root.rotation.x = -Math.PI / 2;
      const bounds = computeHierarchyBounds(root);
      const spanX = Math.max(bounds.size.x, 1);
      const normScale = 24.0 / spanX;
      root.scaling.setAll(normScale);

      // Recompute after scaling to frame the 10x20 board cinematically from behind without ever occluding cells
      const scaledBounds = computeHierarchyBounds(root);
      const halfDepth = Math.max(scaledBounds.size.z * 0.5, 6);
      root.position.set(5 - scaledBounds.center.x, -1.8 - scaledBounds.min.y, halfDepth + 4.5 - scaledBounds.center.z);
      assetsLoaded.stage = true;
    } catch {
      assetsLoaded.stage = false;
    }

    // Flanking Energy Pylons matching stage accent
    try {
      const pCont = await B.SceneLoader.LoadAssetContainerAsync('/assets/phase2/', meta.pylon, scene);
      if (disposed) { pCont.dispose(); return; }
      pCont.addAllToScene();
      pylonContainer = pCont;

      const leftRoot = new B.TransformNode('pylonLeft', scene);
      for (const rn of pCont.rootNodes) rn.parent = leftRoot;
      leftRoot.rotation.x = -Math.PI / 2;
      leftRoot.scaling.setAll(1.55);
      leftRoot.position.set(-2.4, 2.2, 2.4);

      const rightRoot = new B.TransformNode('pylonRight', scene);
      for (const m of pCont.meshes) {
        if (m.getTotalVertices && m.getTotalVertices() > 0) {
          const clone = m.createInstance ? m.createInstance(m.name + '_R') : m.clone(m.name + '_R');
          clone.parent = rightRoot;
        }
      }
      rightRoot.rotation.x = -Math.PI / 2;
      rightRoot.scaling.setAll(1.55);
      rightRoot.position.set(12.4, 2.2, 2.4);
      pylonNodes.push(leftRoot, rightRoot);
      assetsLoaded.pylons = true;
    } catch {
      assetsLoaded.pylons = false;
    }
  }

  // Kick off async GLB loading immediately (non-blocking, smooth progressive upgrade)
  const readyPromise = Promise.all([loadFrame(), loadBlockTemplates(), loadStage(stageKey)]);

  // Live animation & FPS telemetry state
  let lastBoard = null;
  let lastEffects = {};
  let lastStateMeta = { shield: false, reflect: false, energy: 0, incoming: 0 };
  let shakeTime = 0;
  let shakeMag = 0;
  let animClock = 0;
  let lastFrameTs = performance.now();
  let frameCount = 0;
  let fpsAccum = 0;
  let measuredFps = 60;
  let measuredFrameMs = 16.6;

  function triggerLineClear(count, rowIndices = []) {
    if (disposed) return;
    const clamped = Math.max(1, Math.min(4, count || 1));
    const colorHex = clamped >= 4 ? '#eab846' : clamped === 3 ? '#a067ff' : TRAIL_COLORS[trailTheme] || '#00d9ff';
    const col = B.Color3.FromHexString(colorHex);
    sweepMat.emissiveColor = col;

    if (!disableFlashes) {
      activeSweeps = [];
      for (let i = 0; i < clamped; i++) {
        const row = rowIndices[i] ?? (19 - i);
        const bar = sweepBars[i];
        bar.position.set(5, 19.5 - row, -0.35);
        bar.scaling.set(1, 1, 1);
        bar.setEnabled(true);
        activeSweeps.push({ bar, t: 0 });
      }
    }

    if (!reducedMotion) {
      const burstRow = rowIndices[0] ?? 16;
      particles.emitter = new B.Vector3(5, 19.5 - burstRow, -0.5);
      particles.color1 = new B.Color4(col.r, col.g, col.b, 1);
      particles.color2 = new B.Color4(1, 1, 1, 1);
      particles.colorDead = new B.Color4(col.r, col.g, col.b, 0);
      particles.manualEmitCount = quality === '3d-low' ? 14 * clamped : 30 * clamped;
      shakeTime = 0.22;
      shakeMag = 0.12 * clamped;
    }
  }

  function triggerImpact(kind = 'attack') {
    if (disposed) return;
    const hex = kind === 'shield' ? '#00d9ff' : kind === 'reflect' ? '#a067ff' : '#d51e36';
    const col = B.Color3.FromHexString(hex);
    if (!reducedMotion) {
      particles.emitter = new B.Vector3(5, 10, -0.8);
      particles.color1 = new B.Color4(col.r, col.g, col.b, 1);
      particles.color2 = new B.Color4(1, 1, 1, 1);
      particles.manualEmitCount = quality === '3d-low' ? 18 : 42;
      shakeTime = 0.28;
      shakeMag = kind === 'shield' ? 0.14 : 0.28;
    }
    if (!disableFlashes) {
      accentLight.intensity = 4.6;
    }
  }

  function syncBoardMeshes(b, effects = {}, meta = {}) {
    if (!b) return;
    lastBoard = b;
    lastEffects = effects || {};
    lastStateMeta = { ...lastStateMeta, ...meta };

    const flat = b.grid.flat();
    if (b.alive && Array.isArray(b.cells)) {
      for (const [cx, cy] of b.cells) {
        const idx = (b.y + cy) * 10 + (b.x + cx);
        if (idx >= 0 && idx < 200) flat[idx] = b.id + 1;
      }
    }

    if (glbBlocksReady) {
      const counts = new Array(8).fill(0);
      for (let i = 0; i < 200; i++) {
        const v = flat[i];
        if (!v) continue;
        const ci = Math.min(7, Math.max(0, v - 1));
        const cont = blockContainers[ci] || blockContainers[0];
        if (!cont) continue;
        const slot = counts[ci]++;
        let node = glbPools[ci][slot];
        if (!node) {
          const res = cont.instantiateModelsToScene((name) => `${name}_${ci}_${slot}`, false);
          node = new B.TransformNode(`blk_${ci}_${slot}`, scene);
          for (const rn of res.rootNodes) rn.parent = node;
          // Rotate PI around Y so glTF +Z chamfered silver+glow bezel faces the -Z camera directly
          node.rotation.y = Math.PI;
          glbPools[ci][slot] = node;
        }
        node.position.set((i % 10) + 0.5, 19.5 - Math.floor(i / 10), 0);
        node.setEnabled(true);
      }
      for (let ci = 0; ci < 8; ci++) {
        for (let s = counts[ci]; s < glbPools[ci].length; s++) {
          glbPools[ci][s].setEnabled(false);
        }
      }
    } else {
      for (let i = 0; i < 200; i++) {
        const v = flat[i];
        fallbackBoxes[i].setEnabled(!!v);
        if (v) fallbackBoxes[i].material = fallbackMats[Math.min(7, v - 1)];
      }
    }

    // Ghost landing preview (hidden during Phantom perk)
    const now = Date.now();
    const showGhost = b.alive && Array.isArray(b.cells) && !(lastEffects.phantom > now);
    if (showGhost) {
      let gy = b.y;
      while (
        b.cells.every(
          ([x, y]) =>
            gy + 1 + y < 20 &&
            b.x + x >= 0 &&
            b.x + x < 10 &&
            !b.grid[gy + 1 + y][b.x + x]
        )
      ) {
        gy++;
      }
      const colHex = BLOCK_COLORS[b.id] || '#00d9ff';
      ghostMat.emissiveColor = B.Color3.FromHexString(colHex);
      for (let i = 0; i < 4; i++) {
        const pair = b.cells[i];
        if (pair) {
          ghostCells[i].position.set(b.x + pair[0] + 0.5, 19.5 - (gy + pair[1]), 0.15);
          ghostCells[i].setEnabled(true);
        } else {
          ghostCells[i].setEnabled(false);
        }
      }
    } else {
      for (const g of ghostCells) g.setEnabled(false);
    }

    // Shield / Reflect visual barrier
    const hasShield = Boolean(lastStateMeta.shield);
    const hasReflect = Boolean(lastStateMeta.reflect);
    shieldAura.isVisible = hasShield || hasReflect;
    if (shieldAura.isVisible) {
      shieldMat.emissiveColor = B.Color3.FromHexString(hasReflect ? '#a067ff' : '#00d9ff');
    }

    // Incoming garbage telegraph bar
    const incoming = Math.min(12, Number(lastStateMeta.incoming || 0));
    telegraphBar.isVisible = incoming > 0;
    if (incoming > 0) {
      telegraphBar.scaling.y = incoming;
      telegraphBar.position.y = incoming / 2;
    }
  }

  // Continuous 60Hz render loop for smooth animations, lighting, and accurate FPS measurement
  engine.runRenderLoop(() => {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastFrameTs) / 1000);
    lastFrameTs = now;
    animClock += dt;

    frameCount++;
    fpsAccum += dt;
    if (fpsAccum >= 0.5) {
      measuredFps = Math.round(frameCount / fpsAccum);
      measuredFrameMs = Number(((fpsAccum / frameCount) * 1000).toFixed(2));
      frameCount = 0;
      fpsAccum = 0;
    }

    // Smooth camera breathing + impact shake (honoring reducedMotion)
    let cx = baseCamPos.x;
    let cy = baseCamPos.y;
    let cz = baseCamPos.z;
    if (!reducedMotion && quality !== '3d-low') {
      cx += Math.sin(animClock * 0.55) * 0.42;
      cy += Math.cos(animClock * 0.4) * 0.22;
    }
    if (shakeTime > 0 && !reducedMotion) {
      shakeTime = Math.max(0, shakeTime - dt);
      const decay = shakeTime / 0.28;
      cx += (Math.random() - 0.5) * shakeMag * decay * 2;
      cy += (Math.random() - 0.5) * shakeMag * decay * 2;
    }
    camera.position.set(cx, cy, cz);
    camera.setTarget(camTarget);

    // Subtle stage atmosphere rotation (only on high quality without reducedMotion)
    if (stageRoot && !reducedMotion && quality !== '3d-low') {
      stageRoot.rotation.y = Math.sin(animClock * 0.22) * 0.08;
    }

    // Energy-reactive pylon pulse
    const energyRatio = Math.min(1, Number(lastStateMeta.energy || 0) / 100);
    const targetAccent = 2.2 + energyRatio * 1.6 + Math.sin(animClock * 3) * 0.25;
    accentLight.intensity += (targetAccent - accentLight.intensity) * Math.min(1, dt * 8);

    // Danger zone pulse when top 5 rows are occupied
    const inDanger = Boolean(lastBoard && lastBoard.grid.slice(0, 5).some((r) => r.some(Boolean)));
    if (inDanger) {
      dangerMat.alpha = disableFlashes ? 0.22 : 0.16 + Math.abs(Math.sin(animClock * 5.2)) * 0.22;
    } else {
      dangerMat.alpha = 0;
    }

    // Shield pulse
    if (shieldAura.isVisible) {
      shieldMat.alpha = disableFlashes ? 0.2 : 0.16 + Math.sin(animClock * 4.5) * 0.08;
    }

    // Update line-clear sweep animations
    if (activeSweeps.length) {
      let alive = 0;
      for (const sw of activeSweeps) {
        sw.t += dt * 3.8;
        if (sw.t >= 1) {
          sw.bar.setEnabled(false);
        } else {
          sw.bar.scaling.y = 1 - sw.t * 0.7;
          sw.bar.scaling.x = 1 + sw.t * 0.25;
          sweepMat.alpha = (1 - sw.t) * 0.88;
          alive++;
        }
      }
      if (!alive) activeSweeps = [];
    }

    scene.render();
  });

  const onResize = () => {
    if (!disposed) engine.resize();
  };
  window.addEventListener('resize', onResize);

  return {
    ready: readyPromise,
    draw(board, effects = {}, meta = {}) {
      if (disposed) return;
      syncBoardMeshes(board, effects, meta);
    },
    setStage(nextStage) {
      if (disposed || nextStage === stageKey) return Promise.resolve();
      return loadStage(nextStage);
    },
    setOptions(opts = {}) {
      if (disposed) return;
      if (typeof opts.reducedMotion === 'boolean') reducedMotion = opts.reducedMotion;
      if (typeof opts.disableFlashes === 'boolean') disableFlashes = opts.disableFlashes;
      if (opts.quality && opts.quality !== quality) {
        quality = opts.quality === '3d-low' ? '3d-low' : '3d';
        applyScaling();
        if (glowLayer) glowLayer.isEnabled = quality !== '3d-low';
      }
      if (opts.rimTheme && RIM_COLORS[opts.rimTheme]) {
        rimTheme = opts.rimTheme;
        const c = B.Color3.FromHexString(RIM_COLORS[rimTheme]);
        rimMat.albedoColor = c;
        rimMat.emissiveColor = c.scale(0.32);
      }
      if (opts.trailTheme && TRAIL_COLORS[opts.trailTheme]) {
        trailTheme = opts.trailTheme;
      }
    },
    triggerLineClear,
    triggerImpact,
    resize() {
      if (!disposed) engine.resize();
    },
    getStats() {
      return {
        fps: measuredFps,
        frameTimeMs: measuredFrameMs,
        stage: stageKey,
        quality,
        assetsLoaded: { ...assetsLoaded },
        glbBlocksReady,
        activeMeshes: scene.getActiveMeshes().length,
        totalMeshes: scene.meshes.length,
        disposed,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      engine.stopRenderLoop();
      particles.dispose(true);
      pTex.dispose();
      carbonTex.dispose();
      if (glowLayer) glowLayer.dispose();
      if (stageContainer) stageContainer.dispose();
      if (pylonContainer) pylonContainer.dispose();
      if (frameContainer) frameContainer.dispose();
      for (const c of containers) c.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}
