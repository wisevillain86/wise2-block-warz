import { build } from 'esbuild';
import fs from 'node:fs';

// Tree-shaken Babylon.js ESM vendor bundle for WISE² BLOCK WARZ.
// Includes only the Core modules + glTF 2.0 loader required for OBSIDIAN // FORGED 3D arenas.
const entrySource = `
export { Engine } from '@babylonjs/core/Engines/engine.js';
export { Scene } from '@babylonjs/core/scene.js';
export { Vector3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.vector.js';
export { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
export { Camera } from '@babylonjs/core/Cameras/camera.js';
export { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
export { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
export { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
export { PointLight } from '@babylonjs/core/Lights/pointLight.js';
export { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
export { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
export { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
export { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
export { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
export { Mesh } from '@babylonjs/core/Meshes/mesh.js';
export { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
export { SceneLoader } from '@babylonjs/core/Loading/sceneLoader.js';
export { GlowLayer } from '@babylonjs/core/Layers/glowLayer.js';
export { ParticleSystem } from '@babylonjs/core/Particles/particleSystem.js';
export { SpriteManager } from '@babylonjs/core/Sprites/spriteManager.js';
export { Sprite } from '@babylonjs/core/Sprites/sprite.js';

import '@babylonjs/core/Loading/Plugins/index.js';
import '@babylonjs/core/Materials/Textures/Loaders/index.js';
import '@babylonjs/core/Layers/effectLayerSceneComponent.js';
import '@babylonjs/core/Particles/particleSystemComponent.js';
import '@babylonjs/core/Sprites/spriteSceneComponent.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import '@babylonjs/loaders/glTF/index.js';
`;

fs.mkdirSync('vendor', { recursive: true });

const result = await build({
  stdin: {
    contents: entrySource,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'esm',
  outfile: 'vendor/babylon.mjs',
  minify: true,
  treeShaking: true,
  platform: 'browser',
  target: ['es2020'],
  legalComments: 'linked',
  metafile: true,
});

const outBytes = fs.statSync('vendor/babylon.mjs').size;
console.log(`Built vendor/babylon.mjs (${(outBytes / 1024 / 1024).toFixed(2)} MB)`);
