// WISE² BLOCK WARZ — Genuine Articulated 3D IMP Skeletal Rig (Babylon.js)
// Follows the Rig Production Contract:
// - Single shared hierarchical joint skeleton:
//   root -> pelvis -> spine -> head (+ leftHorn, rightHorn, leftEar, rightEar, emissive cyan eyes)
//   shoulderL -> elbowL -> wristL | shoulderR -> elbowR -> wristR
//   hipL -> kneeL -> ankleL       | hipR -> kneeR -> ankleR
//   tail1 -> tail2 -> tail3 -> tailTip
// - Fixed ground pivot at root (y = 0) with grounded foot-contact locomotion
// - Non-mirrored W² chest emblem texture on torso front plate
// - Identical geometry with all 6 authentic PBR material colorways (no crowns, no halos)
// - Driven by a single ImpPresentation controller (frame-rate independent 30/60/120 FPS)

import { ImpPresentation } from './imp-presentation.mjs';

export const IMP_SKIN_MATERIALS = {
  ivory: {
    body: '#f2eee6',
    trim: '#e5b244',
    vein: '#eab846',
    emissive: '#00e5ff',
    metallic: 0.14,
    roughness: 0.24,
  },
  obsidian: {
    body: '#0c0f15',
    trim: '#f0b840',
    vein: '#f0b840',
    emissive: '#00ecff',
    metallic: 0.35,
    roughness: 0.18,
  },
  crimson: {
    body: '#a80d24',
    trim: '#e0a93b',
    vein: '#ff4242',
    emissive: '#00e5ff',
    metallic: 0.28,
    roughness: 0.22,
  },
  cobalt: {
    body: '#1142c4',
    trim: '#d4dde8',
    vein: '#00d9ff',
    emissive: '#38f2ff',
    metallic: 0.38,
    roughness: 0.2,
  },
  phantom: {
    body: '#551a9c',
    trim: '#dadfe8',
    vein: '#b77dff',
    emissive: '#4df5ff',
    metallic: 0.34,
    roughness: 0.18,
  },
  emerald: {
    body: '#0a7346',
    trim: '#e2ad3e',
    vein: '#27d88a',
    emissive: '#2bf2ff',
    metallic: 0.28,
    roughness: 0.22,
  },
};

// Clip timings for all 13 ImpPresentation states
export const RIG_CLIPS = Object.freeze({
  idle: { start: 0, count: 8, fps: 8, loop: true },
  walk: { start: 8, count: 12, fps: 12, loop: true },
  run: { start: 20, count: 12, fps: 16, loop: true },
  takeoff: { start: 32, count: 6, fps: 18, loop: false, next: 'airborne' },
  airborne: { start: 38, count: 8, fps: 12, loop: true },
  land: { start: 46, count: 6, fps: 18, loop: false, next: 'idle' },
  sitDown: { start: 52, count: 6, fps: 14, loop: false, next: 'seated' },
  seated: { start: 58, count: 8, fps: 8, loop: true },
  standUp: { start: 66, count: 6, fps: 14, loop: false, next: 'idle' },
  perk: { start: 72, count: 12, fps: 16, loop: false, next: 'idle' },
  damage: { start: 84, count: 6, fps: 15, loop: false, next: 'idle' },
  victory: { start: 90, count: 12, fps: 12, loop: false, next: 'idle' },
  defeat: { start: 102, count: 10, fps: 10, loop: false },
});

export function createImpRig(scene, B, options = {}) {
  const initialSkin = IMP_SKIN_MATERIALS[options.skin] ? options.skin : 'obsidian';
  const basePos = options.position || { x: -3.25, y: 1.65, z: 0.65 };
  const scale = options.scale || 1.38;

  // Shared PBR materials (swapped in-place when skin changes, zero geometry rebuild)
  const bodyMat = new B.PBRMaterial('impBodyMat', scene);
  const trimMat = new B.PBRMaterial('impTrimMat', scene);
  const eyeMat = new B.StandardMaterial('impEyeMat', scene);
  eyeMat.disableLighting = true;

  // Non-mirrored W² chest emblem texture
  const emblemTex = new B.DynamicTexture('impW2EmblemTex', { width: 256, height: 256 }, scene, true);
  emblemTex.hasAlpha = true;
  const drawEmblem = (trimHex) => {
    const ctx = emblemTex.getContext();
    ctx.clearRect(0, 0, 256, 256);
    ctx.save();
    ctx.font = '900 132px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 14;
    ctx.strokeStyle = trimHex;
    ctx.fillStyle = '#07090d';
    ctx.strokeText('W', 106, 142);
    ctx.fillText('W', 106, 142);
    ctx.font = '900 72px "Segoe UI", system-ui, sans-serif';
    ctx.lineWidth = 9;
    ctx.strokeText('2', 186, 98);
    ctx.fillText('2', 186, 98);
    ctx.restore();
    emblemTex.update();
  };

  const emblemMat = new B.StandardMaterial('impW2EmblemMat', scene);
  emblemMat.diffuseTexture = emblemTex;
  emblemMat.emissiveTexture = emblemTex;
  emblemMat.emissiveColor = B.Color3.FromHexString('#ffd470');
  emblemMat.useAlphaFromDiffuseTexture = true;
  emblemMat.backFaceCulling = false;

  function applySkin(skinName) {
    const spec = IMP_SKIN_MATERIALS[skinName] || IMP_SKIN_MATERIALS.obsidian;
    bodyMat.albedoColor = B.Color3.FromHexString(spec.body);
    bodyMat.emissiveColor = B.Color3.FromHexString(spec.vein).scale(0.08);
    bodyMat.metallic = spec.metallic;
    bodyMat.roughness = spec.roughness;

    trimMat.albedoColor = B.Color3.FromHexString(spec.trim);
    trimMat.emissiveColor = B.Color3.FromHexString(spec.trim).scale(0.18);
    trimMat.metallic = 0.92;
    trimMat.roughness = 0.18;

    eyeMat.emissiveColor = B.Color3.FromHexString(spec.emissive);
    drawEmblem(spec.trim);
  }
  applySkin(initialSkin);

  // === HIERARCHICAL SKELETON (Fixed Ground Pivot at root y = 0) ===
  const root = new B.TransformNode('impRoot', scene);
  root.position.set(basePos.x, basePos.y, basePos.z);
  root.scaling.setAll(scale);
  root.rotation.y = -0.26; // subtle heroic angle toward camera & board

  // Obsidian pedestal beneath feet (keeps mascot visually grounded)
  const pedestal = B.MeshBuilder.CreateCylinder('impPedestal', { diameterTop: 1.75, diameterBottom: 2.0, height: 0.24, tessellation: 24 }, scene);
  pedestal.position.set(0, -0.12, 0);
  pedestal.material = bodyMat;
  pedestal.parent = root;

  const pedestalRing = B.MeshBuilder.CreateTorus('impPedestalRing', { diameter: 1.82, thickness: 0.06, tessellation: 32 }, scene);
  pedestalRing.position.set(0, 0.0, 0);
  pedestalRing.material = eyeMat;
  pedestalRing.parent = root;

  // Pelvis -> Spine -> Head
  const pelvis = new B.TransformNode('impPelvis', scene);
  pelvis.parent = root;
  pelvis.position.set(0, 0.72, 0);

  const spine = new B.TransformNode('impSpine', scene);
  spine.parent = pelvis;
  spine.position.set(0, 0.26, 0);

  // Compact original IMP torso + hoodie collar
  const torso = B.MeshBuilder.CreateSphere('impTorso', { diameterX: 0.74, diameterY: 0.78, diameterZ: 0.62, segments: 16 }, scene);
  torso.position.set(0, 0.12, 0);
  torso.material = bodyMat;
  torso.parent = spine;

  const collar = B.MeshBuilder.CreateTorus('impCollar', { diameter: 0.56, thickness: 0.11, tessellation: 20 }, scene);
  collar.position.set(0, 0.44, 0.02);
  collar.material = trimMat;
  collar.parent = spine;

  // Front W² chest emblem plate (faces -Z toward camera, never mirrored)
  const chestPlate = B.MeshBuilder.CreatePlane('impW2Plate', { width: 0.46, height: 0.46 }, scene);
  chestPlate.position.set(0, 0.15, -0.33);
  chestPlate.material = emblemMat;
  chestPlate.parent = spine;

  // Head (smooth round original IMP cranium — NO hair spike, NO crown, NO halo)
  const head = new B.TransformNode('impHead', scene);
  head.parent = spine;
  head.position.set(0, 0.88, 0);

  const skull = B.MeshBuilder.CreateSphere('impSkull', { diameterX: 1.06, diameterY: 0.96, diameterZ: 0.96, segments: 20 }, scene);
  skull.material = bodyMat;
  skull.parent = head;

  // Glowing cyan almond eyes (original silhouette)
  for (const side of [-1, 1]) {
    const eye = B.MeshBuilder.CreateSphere('impEye_' + side, { diameterX: 0.34, diameterY: 0.22, diameterZ: 0.14, segments: 12 }, scene);
    eye.position.set(side * 0.25, -0.04, -0.43);
    eye.rotation.z = side * 0.22;
    eye.rotation.y = -side * 0.25;
    eye.material = eyeMat;
    eye.parent = head;

    // Pointed IMP ears
    const ear = B.MeshBuilder.CreateCylinder('impEar_' + side, { diameterTop: 0.02, diameterBottom: 0.26, height: 0.46, tessellation: 10 }, scene);
    ear.position.set(side * 0.62, 0.04, 0.02);
    ear.rotation.z = -side * 1.15;
    ear.material = bodyMat;
    ear.parent = head;

    // Curved ribbed horns with 3 gold metallic bands (exact original silhouette)
    const hornBase = new B.TransformNode('impHorn_' + side, scene);
    hornBase.parent = head;
    hornBase.position.set(side * 0.34, 0.38, 0.02);
    hornBase.rotation.z = -side * 0.32;

    const hornLow = B.MeshBuilder.CreateCylinder('impHornLow_' + side, { diameterTop: 0.22, diameterBottom: 0.32, height: 0.34, tessellation: 12 }, scene);
    hornLow.position.set(0, 0.14, 0);
    hornLow.material = bodyMat;
    hornLow.parent = hornBase;

    const hornMid = B.MeshBuilder.CreateCylinder('impHornMid_' + side, { diameterTop: 0.14, diameterBottom: 0.22, height: 0.3, tessellation: 12 }, scene);
    hornMid.position.set(side * 0.06, 0.38, 0);
    hornMid.rotation.z = side * 0.35;
    hornMid.material = bodyMat;
    hornMid.parent = hornBase;

    const hornTip = B.MeshBuilder.CreateCylinder('impHornTip_' + side, { diameterTop: 0.01, diameterBottom: 0.14, height: 0.26, tessellation: 10 }, scene);
    hornTip.position.set(side * 0.02, 0.6, 0);
    hornTip.rotation.z = side * 0.65;
    hornTip.material = bodyMat;
    hornTip.parent = hornBase;

    for (let b = 0; b < 3; b++) {
      const band = B.MeshBuilder.CreateTorus(`impHornBand_${side}_${b}`, { diameter: 0.3 - b * 0.06, thickness: 0.042, tessellation: 16 }, scene);
      band.position.set(side * (b * 0.02), 0.1 + b * 0.17, 0);
      band.rotation.z = side * (b * 0.16);
      band.material = trimMat;
      band.parent = hornBase;
    }
  }

  // Arms: shoulder -> elbow -> wrist
  function buildArm(side) {
    const tag = side < 0 ? 'L' : 'R';
    const shoulder = new B.TransformNode('impShoulder' + tag, scene);
    shoulder.parent = spine;
    shoulder.position.set(side * 0.42, 0.34, 0);

    const upper = B.MeshBuilder.CreateCapsule('impUpperArm' + tag, { radius: 0.12, height: 0.32 }, scene);
    upper.position.set(side * 0.05, -0.14, 0);
    upper.material = bodyMat;
    upper.parent = shoulder;

    const elbow = new B.TransformNode('impElbow' + tag, scene);
    elbow.parent = shoulder;
    elbow.position.set(side * 0.08, -0.26, 0);

    const cuff = B.MeshBuilder.CreateTorus('impCuff' + tag, { diameter: 0.24, thickness: 0.05, tessellation: 14 }, scene);
    cuff.position.set(0, -0.14, 0);
    cuff.material = trimMat;
    cuff.parent = elbow;

    const wrist = new B.TransformNode('impWrist' + tag, scene);
    wrist.parent = elbow;
    wrist.position.set(0, -0.22, 0);

    const fist = B.MeshBuilder.CreateSphere('impFist' + tag, { diameter: 0.24, segments: 12 }, scene);
    fist.material = bodyMat;
    fist.parent = wrist;

    return { shoulder, elbow, wrist };
  }
  const armL = buildArm(-1);
  const armR = buildArm(1);

  // Legs: hip -> knee -> ankle (total length = 0.72 so feet rest strictly on root y = 0!)
  function buildLeg(side) {
    const tag = side < 0 ? 'L' : 'R';
    const hip = new B.TransformNode('impHip' + tag, scene);
    hip.parent = pelvis;
    hip.position.set(side * 0.2, -0.04, 0);

    const thigh = B.MeshBuilder.CreateCapsule('impThigh' + tag, { radius: 0.14, height: 0.36 }, scene);
    thigh.position.set(0, -0.18, 0);
    thigh.material = bodyMat;
    thigh.parent = hip;

    const knee = new B.TransformNode('impKnee' + tag, scene);
    knee.parent = hip;
    knee.position.set(0, -0.34, 0);

    const shin = B.MeshBuilder.CreateCapsule('impShin' + tag, { radius: 0.12, height: 0.3 }, scene);
    shin.position.set(0, -0.14, 0);
    shin.material = bodyMat;
    shin.parent = knee;

    const ankle = new B.TransformNode('impAnkle' + tag, scene);
    ankle.parent = knee;
    ankle.position.set(0, -0.28, 0);

    const bootRing = B.MeshBuilder.CreateTorus('impBootRing' + tag, { diameter: 0.25, thickness: 0.042, tessellation: 14 }, scene);
    bootRing.position.set(0, 0.05, 0);
    bootRing.material = trimMat;
    bootRing.parent = ankle;

    const foot = B.MeshBuilder.CreateSphere('impFoot' + tag, { diameterX: 0.28, diameterY: 0.16, diameterZ: 0.36, segments: 12 }, scene);
    foot.position.set(0, -0.02, -0.05);
    foot.material = bodyMat;
    foot.parent = ankle;

    return { hip, knee, ankle };
  }
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // 3-joint articulated devil tail: tail1 -> tail2 -> tail3 -> tip
  const tail1 = new B.TransformNode('impTail1', scene);
  tail1.parent = pelvis;
  tail1.position.set(0, 0.05, 0.28);

  const tSeg1 = B.MeshBuilder.CreateCapsule('impTailSeg1', { radius: 0.045, height: 0.36 }, scene);
  tSeg1.rotation.z = 0.7;
  tSeg1.position.set(-0.14, 0.02, 0.1);
  tSeg1.material = trimMat;
  tSeg1.parent = tail1;

  const tail2 = new B.TransformNode('impTail2', scene);
  tail2.parent = tail1;
  tail2.position.set(-0.28, 0.06, 0.16);

  const tSeg2 = B.MeshBuilder.CreateCapsule('impTailSeg2', { radius: 0.04, height: 0.34 }, scene);
  tSeg2.rotation.z = 0.35;
  tSeg2.position.set(-0.12, 0.12, 0.04);
  tSeg2.material = trimMat;
  tSeg2.parent = tail2;

  const tail3 = new B.TransformNode('impTail3', scene);
  tail3.parent = tail2;
  tail3.position.set(-0.22, 0.26, 0.06);

  const tip = B.MeshBuilder.CreateCylinder('impTailTip', { diameterTop: 0.01, diameterBottom: 0.22, height: 0.26, tessellation: 4 }, scene);
  tip.position.set(-0.04, 0.1, 0);
  tip.rotation.z = 0.35;
  tip.material = trimMat;
  tip.parent = tail3;

  // Apply articulated joint kinematics driven solely by ImpPresentation's single clock!
  let animPhase = 0;
  let reducedMotion = Boolean(options.reducedMotion);

  function applyPose({ position, state, frame }) {
    root.position.set(position.x, position.y, position.z);
    if (reducedMotion) {
      pelvis.position.y = 0.72;
      spine.rotation.set(0, 0, 0);
      head.rotation.set(0, 0, 0);
      armL.shoulder.rotation.set(0, 0, 0.25);
      armR.shoulder.rotation.set(0, 0, -0.25);
      legL.hip.rotation.set(0, 0, 0);
      legR.hip.rotation.set(0, 0, 0);
      return;
    }

    const clip = RIG_CLIPS[state] || RIG_CLIPS.idle;
    const localIdx = Math.max(0, frame - clip.start);
    const t = clip.count > 1 ? localIdx / clip.count : 0;
    const wave = Math.sin(t * Math.PI * 2);
    const wave2 = Math.cos(t * Math.PI * 2);
    animPhase += 0.04;

    // Reset baseline joints
    pelvis.position.y = 0.72;
    pelvis.rotation.set(0, 0, 0);
    spine.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    armL.shoulder.rotation.set(0.1, 0, 0.28);
    armR.shoulder.rotation.set(0.1, 0, -0.28);
    armL.elbow.rotation.set(-0.35, 0, 0);
    armR.elbow.rotation.set(-0.35, 0, 0);
    legL.hip.rotation.set(0, 0, 0);
    legR.hip.rotation.set(0, 0, 0);
    legL.knee.rotation.set(0, 0, 0);
    legR.knee.rotation.set(0, 0, 0);
    tail1.rotation.set(0, wave * 0.28, 0);
    tail2.rotation.set(0, wave2 * 0.35, 0);
    tail3.rotation.set(0, wave * 0.42, 0);

    if (state === 'idle') {
      pelvis.position.y = 0.72 + wave * 0.025;
      spine.rotation.x = wave * 0.04;
      head.rotation.y = wave2 * 0.1;
      head.rotation.z = wave * 0.04;
      armL.shoulder.rotation.z = 0.28 + wave * 0.06;
      armR.shoulder.rotation.z = -0.28 - wave * 0.06;
    } else if (state === 'walk' || state === 'run') {
      const amp = state === 'run' ? 0.72 : 0.42;
      pelvis.position.y = 0.72 + Math.abs(wave) * (state === 'run' ? 0.09 : 0.04);
      spine.rotation.x = state === 'run' ? 0.18 : 0.08;
      legL.hip.rotation.x = wave * amp;
      legR.hip.rotation.x = -wave * amp;
      legL.knee.rotation.x = Math.max(0, -wave) * amp * 0.85;
      legR.knee.rotation.x = Math.max(0, wave) * amp * 0.85;
      armL.shoulder.rotation.x = -wave * amp * 0.9;
      armR.shoulder.rotation.x = wave * amp * 0.9;
    } else if (state === 'takeoff' || state === 'airborne' || state === 'land') {
      const lift = state === 'airborne' ? 0.42 + wave * 0.1 : state === 'takeoff' ? t * 0.42 : (1 - t) * 0.3;
      pelvis.position.y = 0.72 + lift;
      spine.rotation.x = state === 'land' ? 0.22 : -0.1;
      armL.shoulder.rotation.z = 1.05 + wave * 0.12;
      armR.shoulder.rotation.z = -1.05 - wave * 0.12;
      legL.hip.rotation.x = -0.35;
      legR.hip.rotation.x = 0.25;
      legL.knee.rotation.x = 0.55;
      legR.knee.rotation.x = 0.35;
    } else if (state === 'seated' || state === 'sitDown' || state === 'standUp') {
      const sitAmt = state === 'seated' ? 1 : state === 'sitDown' ? t : 1 - t;
      pelvis.position.y = 0.72 - sitAmt * 0.32;
      legL.hip.rotation.x = -sitAmt * 1.15;
      legR.hip.rotation.x = -sitAmt * 1.15;
      legL.knee.rotation.x = sitAmt * 0.45;
      legR.knee.rotation.x = sitAmt * 0.45;
      head.rotation.y = wave * 0.14;
    } else if (state === 'perk') {
      const surge = Math.sin(t * Math.PI);
      pelvis.position.y = 0.72 + surge * 0.22;
      spine.rotation.x = -surge * 0.16;
      armL.shoulder.rotation.z = 0.35 + surge * 1.8;
      armR.shoulder.rotation.z = -0.35 - surge * 1.8;
      head.rotation.x = -surge * 0.2;
      tail1.rotation.y = Math.sin(t * Math.PI * 6) * 0.55;
    } else if (state === 'damage') {
      const recoil = Math.sin(t * Math.PI);
      pelvis.position.y = 0.72 - recoil * 0.1;
      spine.rotation.x = recoil * 0.34;
      spine.rotation.z = Math.sin(t * Math.PI * 4) * 0.22;
      head.rotation.x = recoil * 0.25;
      armL.shoulder.rotation.x = -recoil * 0.8;
      armR.shoulder.rotation.x = -recoil * 0.8;
    } else if (state === 'victory') {
      const hop = Math.abs(Math.sin(t * Math.PI * 2));
      pelvis.position.y = 0.72 + hop * 0.38;
      pelvis.rotation.y = t * Math.PI * 2;
      armL.shoulder.rotation.z = 2.15;
      armR.shoulder.rotation.z = -2.15;
      head.rotation.x = -0.18;
    } else if (state === 'defeat') {
      pelvis.position.y = 0.72 - t * 0.3;
      spine.rotation.x = t * 0.55;
      head.rotation.x = t * 0.42;
      armL.shoulder.rotation.x = t * 0.5;
      armR.shoulder.rotation.x = t * 0.5;
    }
  }

  // Single authoritative ImpPresentation controller per mascot (zero double clocks)
  const controller = new ImpPresentation({
    clips: RIG_CLIPS,
    initial: { ...basePos },
    smoothing: 14,
    snapDistance: 6,
    apply: applyPose,
  });

  const observer = scene.onBeforeRenderObservable.add(() => {
    controller.update(scene.getEngine().getDeltaTime());
  });

  let disposed = false;

  return {
    controller,
    root,
    setSkin(nextSkin) {
      if (!disposed) applySkin(nextSkin);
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
        state: controller.state,
        seq: controller.seq,
        lastEvent: controller.lastEvent,
        joints: 16,
        disposed,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.onBeforeRenderObservable.remove(observer);
      emblemTex.dispose();
      emblemMat.dispose();
      bodyMat.dispose();
      trimMat.dispose();
      eyeMat.dispose();
      root.dispose(false, true);
    },
  };
}
